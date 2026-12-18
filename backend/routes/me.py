
from fastapi import APIRouter, HTTPException, Request, Depends

from app.auth.jwt import decode_jwt
from app.database.users import get_user_by_user_id
from app.database.edit_profile import get_user_profile_by_user_id
from app.database.follow.follows import get_follow_status


router = APIRouter()


# Normalize database row
def normalize_row(row):
    if not row:
        return {}

    normalized = {}

    for key, value in row.items():
        if key is None:
            continue

        normalized[key] = value
        normalized[str(key).upper()] = value
        normalized[str(key).lower()] = value

    return normalized


# Reusable authentication dependency
async def get_current_user(request: Request):

    access_token = request.cookies.get("access_token")

    if not access_token:
        raise HTTPException(
            status_code=401,
            detail="Not authenticated"
        )

    payload = decode_jwt(access_token)

    if not payload:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )

    user_id = payload.get("sub")

    if not user_id:
        raise HTTPException(
            status_code=401,
            detail="Invalid token payload"
        )

    user = get_user_by_user_id(user_id)

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    return normalize_row(user)


# Fetch complete profile information
def get_complete_profile(user_id):

    profile_details = get_user_profile_by_user_id(user_id)

    user = get_user_by_user_id(user_id)

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    normalized_user = normalize_row(user)
    normalized_profile = normalize_row(profile_details)

    return {
        **normalized_user,

        "USER_BIO": normalized_profile.get("bio") or "",
        "USER_QUOTE": normalized_profile.get("quote") or "",
        "USER_LOCATION": normalized_profile.get("location") or "",
        "USER_WEBSITE": normalized_profile.get("website") or "",
        "USER_TWITTER": normalized_profile.get("twitter") or "",
        "USER_INSTAGRAM": normalized_profile.get("instagram") or "",
        "USER_LANGUAGES": normalized_profile.get("languages") or [],
        "USER_INTERESTS": normalized_profile.get("interests") or [],

        "USER_PRIVATE_PROFILE": normalized_profile.get("private_profile", False),
        "USER_SHOW_ACTIVITY": normalized_profile.get("show_activity", True),
        "USER_NOTIFY_FOLLOWERS": normalized_profile.get("notify_followers", True)
    }


# /me endpoint
@router.get("/me")
async def me(current_user=Depends(get_current_user)):

    user_id = current_user["USER_ID"]

    complete_user = get_complete_profile(user_id)

    return {
        "message": "Authenticated",
        "user": complete_user
    }


# /profile endpoint
@router.get("/profile")
async def get_profile(current_user=Depends(get_current_user)):

    user_id = current_user["USER_ID"]

    complete_user = get_complete_profile(user_id)

    return complete_user


@router.get("/public_profile/{profile_user_id}")
async def get_public_profile(
    profile_user_id: int,
    current_user=Depends(get_current_user)
):
    profile = get_complete_profile(profile_user_id)
    current_user_id = current_user["USER_ID"]
    is_own_profile = str(current_user_id) == str(profile_user_id)
    follow_status = (
        "following"
        if is_own_profile
        else get_follow_status(current_user_id, profile_user_id)
    )
    is_private = bool(profile.get("USER_PRIVATE_PROFILE"))
    can_view_profile = not is_private or is_own_profile or follow_status == "following"

    return {
        "user": {
            "USER_ID": profile.get("USER_ID"),
            "USER_NAME": profile.get("USER_NAME"),
            "USER_PROFILE_PIC": profile.get("USER_PROFILE_PIC"),
            "USER_BIO": profile.get("USER_BIO") if can_view_profile else "",
        },
        "is_private": is_private,
        "can_view_profile": can_view_profile,
    }
