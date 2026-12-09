"""UC5 Evaluation script: measure field extraction accuracy over a 30-photo notebook test set.

Expected CSV format (--labels):
    filename,date,house_name,eggs_good,eggs_cracked,eggs_dirty,eggs_rejected,feed_kg,dead,culled

Usage (requires GEMINI_API_KEY in backend/.env):
    cd backend
    uv run python -m ml.eval_notebook --photos path/to/photos --labels path/to/labels.csv --out docs/uc5-eval.json

Target (PRD section 1): >= 90% field extraction accuracy before worker edits.
"""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

from app import gemini_client

FIELDS = [
    "date",
    "house_name",
    "eggs_good",
    "eggs_cracked",
    "eggs_dirty",
    "eggs_rejected",
    "feed_kg",
    "dead",
    "culled",
]


def _normalize(field: str, value: object) -> str | float | int | None:
    if value is None or str(value).strip() == "":
        return None
    if field in {"eggs_good", "eggs_cracked", "eggs_dirty", "eggs_rejected", "dead", "culled"}:
        return int(float(str(value).strip()))
    if field == "feed_kg":
        return round(float(str(value).strip()), 2)
    return str(value).strip().lower()


def evaluate(photos_dir: Path, labels_csv: Path, houses: list[str]) -> dict:
    if not gemini_client.is_gemini_enabled():
        raise RuntimeError("GEMINI_API_KEY is empty. Set it in backend/.env before running evaluation.")

    with labels_csv.open("r", encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))

    per_field = {field: {"correct": 0, "total": 0} for field in FIELDS}
    details: list[dict] = []

    for row in rows:
        photo_path = photos_dir / row["filename"]
        img_bytes = photo_path.read_bytes()
        mime = "image/png" if photo_path.suffix.lower() == ".png" else "image/jpeg"
        result = gemini_client.extract_notebook_from_image(img_bytes, mime, houses)
        pred = result.records[0].model_dump() if result.records else {}

        item_report = {"filename": row["filename"], "fields": {}}
        for field in FIELDS:
            truth = _normalize(field, row.get(field))
            guess = _normalize(field, pred.get(field))
            if truth is None:
                continue
            per_field[field]["total"] += 1
            ok = truth == guess
            if ok:
                per_field[field]["correct"] += 1
            item_report["fields"][field] = {"truth": truth, "pred": guess, "match": ok}
        details.append(item_report)

    total_correct = sum(v["correct"] for v in per_field.values())
    total_fields = sum(v["total"] for v in per_field.values())
    overall_accuracy = (total_correct / total_fields) if total_fields else 0.0

    return {
        "model": gemini_client.active_model(),
        "photos_evaluated": len(rows),
        "overall_field_accuracy": round(overall_accuracy, 4),
        "per_field": {
            k: {
                **v,
                "accuracy": round(v["correct"] / v["total"], 4) if v["total"] else None,
            }
            for k, v in per_field.items()
        },
        "details": details,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate UC5 notebook photo extraction.")
    parser.add_argument("--photos", type=Path, required=True)
    parser.add_argument("--labels", type=Path, required=True)
    parser.add_argument("--houses", nargs="*", default=["Kandang 1", "Kandang 2", "Kandang 3", "Kandang 4"])
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()

    report = evaluate(args.photos, args.labels, args.houses)
    text = json.dumps(report, indent=2, ensure_ascii=False)
    if args.out:
        args.out.write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
