from fastapi import APIRouter, Depends

from app.database.feed.feed import get_user_feed
from routes.me import get_current_user


router = APIRouter(tags=["Feed"])


def _current_user_id(current_user):
    return current_user.get("USER_ID", current_user.get("user_id"))

@router.get("/feed")
def feed(current_user=Depends(get_current_user)):
    user_id = _current_user_id(current_user)
    return get_user_feed(user_id)