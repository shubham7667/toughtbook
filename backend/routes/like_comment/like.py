from fastapi import APIRouter,Depends,HTTPException
from app.database.like_comment.like import create_like,dislike
from ..me import get_current_user
from websocket import connection_manager

router = APIRouter()


@router.post("/likes/{post_id}")
async def like_post(
    post_id: int,
    current_user=Depends(get_current_user)
):
    user_id = current_user["USER_ID"]

    response = create_like(user_id, post_id)

    if not response["post_exists"]:
        raise HTTPException(
            status_code=404,
            detail="Post not found."
        )
    # broadcast
    if response['like_added']:
        await connection_manager.broadcast_json({
        "event": "like_updated",
        "post_id": post_id,
        "like_count": response['like_count']
    })
    # Send event only when a new notification was created
    if response["notification_created"]:

        await connection_manager.send_personal_json(
            {
                "event": "notification_created",
                "notification_type": "post_like"
            },
            response["notification_recipient_id"]
        )

    # Remove internal fields
    response.pop("post_exists")
    response.pop("notification_created")
    response.pop("notification_recipient_id")

    return response


@router.delete('/delete_like/{post_id}')
async def delete_post(
    post_id: int,
    current_user=Depends(get_current_user)
):
    user_id = current_user['USER_ID']

    response = dislike(user_id, post_id)

    if response['message'] == "Post not found.":
        raise HTTPException(
            status_code=404,
            detail=response['message']
        )
    if response['like_removed']:
        await connection_manager.broadcast_json({
    "event": "like_updated",
    "post_id": post_id,
    "like_count": response['like_count']
})
    if response['message'] == "Post not liked.":
        raise HTTPException(
            status_code=400,
            detail=response['message']
        )

    response.pop('post_exists')
    response.pop('status')
    response.pop('like_removed')
    return response
