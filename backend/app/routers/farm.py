"""UC3: farm profile and per-farm settings (location, egg weight, tray size, feed warning)."""

from fastapi import APIRouter, HTTPException, status

from app.deps import CurrentUser, DbSession, OwnerUser
from app.models import Farm
from app.schemas import FarmOut, FarmUpdate

router = APIRouter(prefix="/api/farm", tags=["farm"])


@router.get("")
def get_farm(db: DbSession, user: CurrentUser) -> FarmOut:
    farm = db.get(Farm, user.farm_id)
    if farm is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Peternakan tidak ditemukan.")
    return FarmOut.model_validate(farm)


@router.patch("")
def update_farm(body: FarmUpdate, db: DbSession, owner: OwnerUser) -> FarmOut:
    farm = db.get(Farm, owner.farm_id)
    if farm is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Peternakan tidak ditemukan.")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(farm, field, value.strip() if isinstance(value, str) else value)
    db.commit()
    db.refresh(farm)
    return FarmOut.model_validate(farm)
