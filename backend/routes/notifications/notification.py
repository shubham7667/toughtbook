from fastapi import APIRouter, Depends, Query

from app.database.notification_system.notification import (
    delete_notification,
    get_notification,
    get_unread_count,
    mark_all_notification_read,
    mark_notification_read,
)
from ..me import get_current_user

router = APIRouter(prefix="/Notifications")

@router.get("/get_notification/")
def get_notifications(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user=Depends(get_current_user)
):
    user_id = current_user["USER_ID"]
    return get_notification(user_id, limit, offset)


@router.get('/unread_notifications')
def unread_notifications(current_user=Depends(get_current_user)):
    user_id = current_user['USER_ID']
    return get_unread_count(user_id)



@router.patch('/read_one_notification')
def one_notification(notification_id:int=Query(...),current_user=Depends(get_current_user)):
    user_id = current_user['USER_ID']
    return mark_notification_read(user_id,notification_id)




@router.patch('/read_all_notification')
def all_notification(current_user=Depends(get_current_user)):
    user_id = current_user['USER_ID']
    return mark_all_notification_read(user_id)




@router.delete('/delete_notification')
def delete(notification_id:int=Query(...),current_user=Depends(get_current_user)):
    user_id = current_user['USER_ID']

    return delete_notification(user_id,notification_id)
