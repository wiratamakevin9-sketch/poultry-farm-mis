"""Development seed data. Run with: python -m app.seed"""

from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import SessionLocal
from app.models import ChickenHouse, Farm, Flock, Role, User
from app.security import hash_password

DEFAULT_FARM_NAME = "Peternakan Beneng Bahagia"
DEFAULT_FARM_ADDRESS = "Getakan, Klungkung, Bali"

DEV_USERS = [
    ("pemilik", "Pemilik Peternakan", "pemilik123", Role.OWNER),
    ("pekerja1", "Pekerja Satu", "pekerja123", Role.WORKER),
    ("pekerja2", "Pekerja Dua", "pekerja123", Role.WORKER),
]

# Example houses for development only; the real numbers come from the farm.
DEV_HOUSES = [("Kandang 1", 5000), ("Kandang 2", 5000), ("Kandang 3", 5000), ("Kandang 4", 5000)]


def seed(session: Session) -> Farm:
    farm = session.scalar(select(Farm).where(Farm.name == DEFAULT_FARM_NAME))
    if farm is None:
        farm = Farm(
            name=DEFAULT_FARM_NAME,
            address=DEFAULT_FARM_ADDRESS,
            latitude=-8.536,
            longitude=115.402,
            egg_weight_g=settings.egg_weight_g,
            eggs_per_tray=settings.eggs_per_tray,
            feed_low_days=settings.feed_low_days,
            timezone=settings.farm_timezone,
        )
        session.add(farm)
        session.flush()

    for username, full_name, password, role in DEV_USERS:
        if session.scalar(select(User).where(User.username == username)) is None:
            session.add(
                User(
                    farm_id=farm.id,
                    username=username,
                    full_name=full_name,
                    password_hash=hash_password(password),
                    role=role,
                )
            )

    for name, capacity in DEV_HOUSES:
        if (
            session.scalar(
                select(ChickenHouse).where(
                    ChickenHouse.farm_id == farm.id, ChickenHouse.name == name
                )
            )
            is None
        ):
            house = ChickenHouse(farm_id=farm.id, name=name, capacity=capacity)
            session.add(house)
            session.flush()
            session.add(
                Flock(
                    farm_id=farm.id,
                    house_id=house.id,
                    breed="Isa Brown",
                    placement_date=date(2026, 3, 1),
                    initial_bird_count=capacity,
                )
            )
    session.commit()
    return farm


if __name__ == "__main__":
    with SessionLocal() as db:
        seed(db)
    print("Seed data ready.")
