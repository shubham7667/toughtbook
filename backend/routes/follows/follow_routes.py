from fastapi import APIRouter, Depends,Query
from pydantic import Field

from app.database.follow.follows import (
    create_follow,
    reject_follow_request,
    accept_follow_request,
    get_pending_request,
    following_count,
    follower_count,
    get_followers,
    get_following,
    get_follow_status,
    create_unfollow,
    cancel_follow_request,
    get_sent_pending_requests
)
from app.database.follow.discover_people import (
    search_users,
    explore_users,
    get_user_profile,
    get_user_thoughts,
)
from ..me import get_current_user

from websocket import connection_manager


router = APIRouter(tags=["Follow/Unfollow Routes"])


def _current_user_id(current_user):
    user = current_user.get("user", current_user)
    return user.get("user_id", user.get("USER_ID"))


@router.get("/followroutes")
def greet():
    return {
        "message": "Hello from follow/unfollow routes."
    }


# Send follow request
@router.post("/{following_id}")
async def create_follow_route(
    following_id: int,
    current_user=Depends(get_current_user)
):
    follower_id = _current_user_id(current_user)

    
    result = create_follow(
        following_id,
        follower_id
    )
    notification_type = {
        "accepted": "new_follower",
        "pending": "follow_request",
    }[result["status"]]

    await connection_manager.send_personal_json(
        {
            "event": "notification_created",
            "notification_type": notification_type,
        },
        following_id,
    )
    return result

# Reject follow request
@router.post("/reject_follow/{follow_id}")
def reject_follow(
    follow_id: int,
    current_user=Depends(get_current_user)
):
    current_user_id = _current_user_id(current_user)

    return reject_follow_request(
        follow_id,
        current_user_id
    )


# Accept follow request
@router.post("/accept_follow/{follow_id}")
async def accept_follow(
    follow_id: int,
    current_user=Depends(get_current_user)
):
    following_id = _current_user_id(current_user)

    result = accept_follow_request(
        follow_id,
        following_id
    )
    requester_id = result.pop("_notification_recipient_id")

    await connection_manager.send_personal_json(
        {
            "event": "notification_created",
            "notification_type": "follow_accepted",
        },
        requester_id,
    )
    return result


# Get pending follow requests
@router.get("/get_pending_request")
def pending_request(current_user=Depends(get_current_user)):
    following_id = _current_user_id(current_user)

    return get_pending_request(following_id)


# Get following count
@router.get("/following_count")
def get_following_count(
    user_id: int | None = None,
    current_user=Depends(get_current_user)
):
    user_id = user_id if user_id is not None else _current_user_id(current_user)

    return following_count(user_id)


# Get follower count
@router.get("/follower_count")
def get_follower_count(
    user_id: int | None = None,
    current_user=Depends(get_current_user)
):
    user_id = user_id if user_id is not None else _current_user_id(current_user)

    return follower_count(user_id)


# Get followers
@router.get("/get_followers")
def get_follower(current_user=Depends(get_current_user)):
    user_id = _current_user_id(current_user)

    return get_followers(user_id)


@router.get("/get_following")
def get_following_route(current_user=Depends(get_current_user)):
    user_id = _current_user_id(current_user)

    return get_following(user_id)


# Check follow status
@router.get("/get_follow_status")
def follow_status(
    following_id: int,
    current_user=Depends(get_current_user)
):
    follower_id = _current_user_id(current_user)

    return get_follow_status(
        follower_id,
        following_id
    )


# Unfollow a user
@router.post("/unfollow/{following_id}")
def unfollow(
    following_id: int,
    current_user=Depends(get_current_user)
):
    follower_id = _current_user_id(current_user)

    return create_unfollow(
        follower_id,
        following_id
    )

@router.delete('/cancel_follow_request/{follow_id}')
def cancel_request(
    follow_id: int,
    current_user=Depends(get_current_user)
):
    follower_id = _current_user_id(current_user)

    return cancel_follow_request(follow_id, follower_id)


@router.get('/get_sent_pending_requests')
def sent_pending_requests(current_user=Depends(get_current_user)):
    follower_id = _current_user_id(current_user)

    return get_sent_pending_requests(follower_id)

# Search users
@router.get('/search_users')
def search(
    user_name: str = Query(..., min_length=1),
    current_user=Depends(get_current_user)
):
    current_logged_user = current_user['USER_ID']

    return search_users(user_name, current_logged_user)


# Explore users
@router.get('/explore')
def explore(current_user=Depends(get_current_user)):
    current_user_id = current_user['USER_ID']

    return explore_users(current_user_id)


# Get user profile
@router.get('/user_profile/{target_user_id}')
def get_profile(
    target_user_id: int,
    current_user=Depends(get_current_user)
):
    current_user_id = current_user['USER_ID']

    return get_user_profile(current_user_id, target_user_id)


# Get thoughts for a profile, with visibility checked by the database helper.
@router.get('/user_thoughts/{target_user_id}')
def get_thoughts(
    target_user_id: int,
    current_user=Depends(get_current_user)
):
    current_user_id = current_user['USER_ID']

    return get_user_thoughts(current_user_id, target_user_id)