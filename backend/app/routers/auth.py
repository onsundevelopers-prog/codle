from fastapi import APIRouter, Depends, Header, HTTPException

from app import store
from app.auth.service import create_access_token, decode_token, get_or_create_user, get_user, verify_google_token
from app.models import AuthResponse, GoogleAuthRequest, ProfileUpdate, UserProfile

router = APIRouter(prefix="/auth", tags=["auth"])


def get_current_user(authorization: str = Header(default="")) -> UserProfile:
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid token")
    token = authorization[7:]
    user_id = decode_token(token)
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    user = get_user(user_id)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


@router.post("/google", response_model=AuthResponse)
async def google_login(body: GoogleAuthRequest):
    google_data = await verify_google_token(body.id_token)
    if not google_data:
        raise HTTPException(status_code=401, detail="Invalid Google token")

    user = get_or_create_user(google_data)
    token = create_access_token(user.id)
    return AuthResponse(
        access_token=token,
        user={"id": user.id, "email": user.email, "name": user.name, "picture": user.picture, "plan": user.plan},
    )


@router.get("/me", response_model=UserProfile)
async def me(user: UserProfile = Depends(get_current_user)):
    return user


@router.patch("/me", response_model=UserProfile)
async def update_me(
    body: ProfileUpdate, user: UserProfile = Depends(get_current_user)
):
    updated = store.update_user_profile(user.id, name=body.name, picture=body.picture)
    if not updated:
        raise HTTPException(status_code=404, detail="User not found")
    return updated


@router.delete("/me", status_code=204)
async def delete_me(user: UserProfile = Depends(get_current_user)) -> None:
    if not store.delete_user(user.id):
        raise HTTPException(status_code=404, detail="User not found")
    return None
