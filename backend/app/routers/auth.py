from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.deps import CurrentUser, DbSession, user_from_token
from app.models import Farm, Role, User
from app.schemas import (
    AuthConfig,
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    TokenPair,
    UserOut,
)
from app.security import create_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


def user_out(db: Session, user: User) -> UserOut:
    farm = db.get(Farm, user.farm_id)
    out = UserOut.model_validate(user)
    out.farm_name = farm.name if farm else ""
    return out


def token_pair(db: Session, user: User) -> TokenPair:
    return TokenPair(
        access_token=create_token(user.id, user.role, user.token_version, "access"),
        refresh_token=create_token(user.id, user.role, user.token_version, "refresh"),
        user=user_out(db, user),
    )


@router.get("/config")
def auth_config() -> AuthConfig:
    return AuthConfig(
        registration_enabled=settings.registration_enabled,
        gemini_enabled=bool(settings.gemini_api_key.strip()),
    )


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest, db: DbSession) -> TokenPair:
    """UC1: owner self-registration creates a farm and an OWNER account, then logs in."""
    if not settings.registration_enabled:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Pendaftaran akun baru sedang dinonaktifkan.",
        )
    username = body.username.strip().lower()
    if db.scalar(select(User).where(User.username == username)) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Username sudah dipakai.")

    farm = Farm(
        name=body.farm_name.strip(),
        egg_weight_g=settings.egg_weight_g,
        eggs_per_tray=settings.eggs_per_tray,
        feed_low_days=settings.feed_low_days,
        timezone=settings.farm_timezone,
    )
    db.add(farm)
    db.flush()
    user = User(
        farm_id=farm.id,
        username=username,
        full_name=body.owner_name.strip(),
        password_hash=hash_password(body.password),
        role=Role.OWNER,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Username sudah dipakai.") from None
    return token_pair(db, user)


@router.post("/login")
def login(body: LoginRequest, db: DbSession) -> TokenPair:
    user = db.scalar(select(User).where(User.username == body.username.strip().lower()))
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Username atau password salah.")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Akun Anda sudah dinonaktifkan.")
    return token_pair(db, user)


@router.post("/refresh")
def refresh(body: RefreshRequest, db: DbSession) -> TokenPair:
    # A new refresh token is issued every time, so an active worker stays logged in.
    user = user_from_token(db, body.refresh_token, "refresh")
    return token_pair(db, user)


@router.get("/me")
def me(db: DbSession, user: CurrentUser) -> UserOut:
    return user_out(db, user)
