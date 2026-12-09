"""Owner dashboard: weekly HDP, FCR and mortality, alerts, and CSV/PDF exports (per farm)."""

import csv
import io
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Query, Response
from fpdf import FPDF
from sqlalchemy import func, select

from app.anomaly_service import latest_model_row_for_farm
from app.deps import DbSession, OwnerUser
from app.farm_time import farm_today
from app.health_pdf import FARM_NAME, latin, wita
from app.models import (
    Alert,
    ChickenHouse,
    ConflictStatus,
    DailyWeather,
    EggGrade,
    Farm,
    HealthObservation,
    ObservationStatus,
    SyncConflict,
    Treatment,
    VaccinationSchedule,
)
from app.reports import weekly_report
from app.routers.stock import get_feed_stock
from app.schemas import DashboardAlerts, WeeklyReport
from app.stock import egg_stock

router = APIRouter(prefix="/api/reports", tags=["reports"])

Weeks = Query(default=12, ge=1, le=104)

COLUMNS = [
    ("week_start", "Minggu mulai"),
    ("house_name", "Kandang"),
    ("days", "Hari tercatat"),
    ("eggs", "Telur (butir)"),
    ("hdp", "HDP (%)"),
    ("feed_kg", "Pakan (kg)"),
    ("fcr", "FCR"),
    ("feed_per_bird_g", "Pakan/ekor/hari (g)"),
    ("birds_start", "Ayam awal minggu"),
    ("dead", "Mati"),
    ("culled", "Afkir"),
    ("mortality_pct", "Kematian (%)"),
]


@router.get("/weekly")
def weekly(
    db: DbSession, owner: OwnerUser, weeks: int = Weeks, house_id: uuid.UUID | None = None
) -> WeeklyReport:
    return WeeklyReport(**weekly_report(db, owner.farm_id, farm_today(), weeks, house_id))


@router.get("/alerts")
def alerts(db: DbSession, owner: OwnerUser) -> DashboardAlerts:
    today = farm_today()
    feed = get_feed_stock(db, owner)
    vaccinations = (
        select(func.count())
        .select_from(VaccinationSchedule)
        .where(VaccinationSchedule.farm_id == owner.farm_id)
    )
    not_done = VaccinationSchedule.done_at.is_(None)
    house_names = {
        h.id: h.name
        for h in db.scalars(select(ChickenHouse).where(ChickenHouse.farm_id == owner.farm_id))
    }

    open_alerts_rows = list(
        db.scalars(
            select(Alert)
            .where(Alert.farm_id == owner.farm_id, Alert.status != "CLOSED")
            .order_by(Alert.record_date.desc())
            .limit(10)
        )
    )
    open_anomaly_alerts = [
        {
            "id": str(a.id),
            "house_name": house_names.get(a.house_id, ""),
            "record_date": a.record_date.isoformat(),
            "severity": a.severity,
            "summary": a.summary,
        }
        for a in open_alerts_rows
    ]

    # Active treatments / withdrawal periods covering today
    tr_rows = list(
        db.scalars(
            select(Treatment)
            .where(Treatment.farm_id == owner.farm_id, Treatment.start_date <= today)
            .order_by(Treatment.end_date.desc())
        )
    )
    active_withdrawals = []
    for t in tr_rows:
        sellable_from = t.end_date + timedelta(days=t.withdrawal_days + 1)
        if today < sellable_from:
            active_withdrawals.append(
                {
                    "id": str(t.id),
                    "house_name": house_names.get(t.house_id, ""),
                    "medicine_name": t.medicine_name,
                    "sellable_from": sellable_from.isoformat(),
                }
            )

    # This week's weather summary (last 7 days)
    w_rows = list(
        db.scalars(
            select(DailyWeather)
            .where(
                DailyWeather.farm_id == owner.farm_id,
                DailyWeather.weather_date >= today - timedelta(days=6),
                DailyWeather.weather_date <= today,
            )
            .order_by(DailyWeather.weather_date.asc())
        )
    )
    week_weather = None
    if w_rows:
        max_temps = [w.temp_max_c for w in w_rows if w.temp_max_c is not None]
        rains = [w.rain_mm for w in w_rows if w.rain_mm is not None]
        week_weather = {
            "days": len(w_rows),
            "avg_temp_max_c": round(sum(max_temps) / len(max_temps), 1) if max_temps else None,
            "max_temp_c": round(max(max_temps), 1) if max_temps else None,
            "total_rain_mm": round(sum(rains), 1) if rains else 0.0,
        }

    model_row = latest_model_row_for_farm(db, owner.farm_id)
    anomaly_model = (
        {
            "version": model_row.version,
            "method": model_row.method,
            "trained_at": model_row.trained_at.isoformat(),
        }
        if model_row is not None
        else {
            "version": "fallback-rules-v1",
            "method": "prd_thresholds",
            "trained_at": None,
        }
    )

    return DashboardAlerts(
        feed_low=feed.low,
        feed_days_left=feed.days_left,
        withheld_eggs=egg_stock(db, owner.farm_id)[EggGrade.WITHHELD],
        overdue_vaccinations=db.scalar(
            vaccinations.where(not_done, VaccinationSchedule.scheduled_date < today)
        ),
        vaccinations_today=db.scalar(
            vaccinations.where(not_done, VaccinationSchedule.scheduled_date == today)
        ),
        new_health_reports=db.scalar(
            select(func.count())
            .select_from(HealthObservation)
            .where(
                HealthObservation.farm_id == owner.farm_id,
                HealthObservation.status == ObservationStatus.NEW,
            )
        ),
        open_conflicts=db.scalar(
            select(func.count())
            .select_from(SyncConflict)
            .where(
                SyncConflict.farm_id == owner.farm_id,
                SyncConflict.status == ConflictStatus.OPEN,
            )
        ),
        open_anomaly_alerts=open_anomaly_alerts,
        active_withdrawals=active_withdrawals,
        week_weather=week_weather,
        anomaly_model=anomaly_model,
    )


def _all_rows(report: dict) -> list[dict]:
    return report["rows"] + report["farm"]


def _cell(value) -> str:
    return "" if value is None else str(value)


@router.get("/weekly.csv")
def weekly_csv(db: DbSession, owner: OwnerUser, weeks: int = Weeks) -> Response:
    report = weekly_report(db, owner.farm_id, farm_today(), weeks)
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow([title for _, title in COLUMNS])
    for row in _all_rows(report):
        writer.writerow([_cell(row[key]) for key, _ in COLUMNS])
    return Response(
        "﻿" + out.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="laporan-mingguan-{farm_today()}.csv"'
        },
    )


@router.get("/weekly.pdf")
def weekly_pdf(db: DbSession, owner: OwnerUser, weeks: int = Weeks) -> Response:
    farm = db.get(Farm, owner.farm_id)
    farm_name = farm.name if farm else FARM_NAME
    report = weekly_report(db, owner.farm_id, farm_today(), weeks)
    pdf = FPDF(orientation="landscape", format="A4")
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 15)
    pdf.cell(0, 8, latin(f"Laporan Produksi Mingguan - {farm_name}"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9)
    pdf.cell(
        0,
        6,
        f"{weeks} minggu terakhir · dibuat {wita(datetime.now(UTC))} · "
        f"FCR dengan berat telur {report['egg_weight_g']} g · HDP dan FCR memakai semua telur",
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.ln(2)

    def table(title: str, rows: list[dict]) -> None:
        pdf.set_font("Helvetica", "B", 11)
        pdf.cell(0, 7, latin(title), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 8)
        with pdf.table(
            col_widths=(20, 22, 12, 18, 13, 16, 12, 18, 18, 10, 10, 15),
            text_align="RIGHT",
            line_height=5,
        ) as t:
            t.row([latin(title) for _, title in COLUMNS])
            for row in rows:
                t.row([latin(_cell(row[key])) for key, _ in COLUMNS])
        pdf.ln(3)

    table("Seluruh peternakan", report["farm"])
    for house in sorted({r["house_name"] for r in report["rows"]}):
        table(house, [r for r in report["rows"] if r["house_name"] == house])

    return Response(
        bytes(pdf.output()),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="laporan-mingguan-{farm_today()}.pdf"'
        },
    )
