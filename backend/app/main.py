from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import (
    anomaly,
    assistant,
    auth,
    biosecurity,
    conflicts,
    farm,
    flocks,
    health,
    houses,
    notebook,
    photos,
    records,
    reports,
    sales,
    stock,
    sync,
    test_data,
    treatments,
    users,
    vaccinations,
    voice,
)

app = FastAPI(title="Poultry Farm MIS API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(biosecurity.router)
app.include_router(farm.router)
app.include_router(users.router)
app.include_router(houses.router)
app.include_router(flocks.router)
app.include_router(records.router)
app.include_router(sync.router)
app.include_router(conflicts.router)
app.include_router(photos.router)
app.include_router(health.router)
app.include_router(vaccinations.router)
app.include_router(treatments.router)
app.include_router(stock.router)
app.include_router(sales.router)
app.include_router(reports.router)
app.include_router(notebook.router)
app.include_router(voice.router)
app.include_router(anomaly.router)
app.include_router(assistant.router)
app.include_router(test_data.router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
