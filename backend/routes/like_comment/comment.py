from fastapi import APIRouter,Depends,HTTPException
from app.database.like_comment.comment import insert_comment,get_comment,delete_comment,get_comment_by_comment_id
from ..me import get_current_user
from pydantic import BaseModel,Field
from websocket import connection_manager
router = APIRouter(prefix='/comment')

'''
POST /comments/{post_id} — Create comment.
GET /comments/{post_id} — Fetch comments.
DELETE /comments/{comment_id} — Delete comment.
'''
class CommentRequest(BaseModel):
    comment_text : str =Field(
        ...,
        min_length=1,
        max_length=500,
        description='comment text'
    )

@router.post('/{post_id}')
async def post_comment(post_id:int,request:CommentRequest,current_user=Depends(get_current_user)):

    user_id = current_user['USER_ID']
    response= insert_comment(post_id,user_id,request.comment_text)
    if not response['success']:
        raise HTTPException(status_code=404, detail=response['message'])


    commenter_details = get_comment_by_comment_id(response['comment_id'])
    if not commenter_details['status']:
        raise HTTPException(status_code=404, detail=commenter_details['message'])
    # broadcasting details
    message ={
    "event": "comment_created",
    "post_id": post_id,
    "comment": {
        "id": commenter_details['result']['id'],
        "comment": commenter_details['result']['comment'],
        "user_id":commenter_details['result']['user_id'],
        "user_name": commenter_details['result']['user_name'],
        "user_profile_pic":commenter_details['result']['user_profile_pic'],
        "created_at": commenter_details['result']['created_at'].isoformat()
    }
}
    notification_message = {
    "event": "notification_created",
    "notification_type": "post_comment"
}
    await connection_manager.broadcast_json(message)
    if response['notification_created']:
     await connection_manager.send_personal_json(notification_message, response['notification_recipient_id'])
    return response


@router.get('/{post_id}')
def fetch_comment(post_id:int):

    response = get_comment(post_id)
    if not response['result']:
        return {
                'status': response['status'],
    'message': 'No comments yet.',
    'post_id': post_id,
    'result': []
        }

    return response


@router.delete('/delete_comment/{comment_id}')
async def del_comment(comment_id:int,current_user=Depends(get_current_user)):
    user_id = current_user['USER_ID']
    response =delete_comment(comment_id,user_id)

    if response['success'] == False:
       raise HTTPException(
           status_code=404,detail='comment does not exist'
       )
    message= {
        'event': 'comment_deleted',
'post_id': response['post_id'],
 'comment_id': response['comment_id']
    }
    await connection_manager.broadcast_json(message)
    return response
