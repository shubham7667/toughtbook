from fastapi import APIRouter, HTTPException, UploadFile, File, Form, Depends, Request
import cloudinary.uploader
import uuid
from app.auth.jwt import decode_jwt
from app.database.stories.stories import upload_story as save_story,fetch_stories,fetch_particular_story,delete_story,fetch_story_viewers,record_story_view
from routes.me import get_current_user
router = APIRouter(prefix='/stories')
public_router = APIRouter()


# their are total 9 phases to be implemented today

# Upload stories.

@router.post('/message')
def greeting():
    return {'message':'kya re chodu.'}



@router.post('/upload')
async def upload_story(
    media: UploadFile = File(...),
    caption: str | None = Form(None),
    current_user = Depends(get_current_user)
):

    # Get authenticated user ID
    user_id = current_user["USER_ID"]

    # Validate media type
    content_type = media.content_type or ""

    if content_type.startswith("image/"):
        media_type = "image"

    elif content_type.startswith("video/"):
        media_type = "video"

    else:
        raise HTTPException(
            status_code=400,
            detail="Only image and video files are allowed."
        )

    # Generate unique Cloudinary public ID
    public_id = f"story_{uuid.uuid4().hex}"

    try:
        # Upload media to Cloudinary
        result = cloudinary.uploader.upload(
            media.file,
            folder="thoughtbook/stories",
            public_id=public_id,
            resource_type="auto"
        )

        story_url = result["secure_url"]
        cloudinary_public_id = result["public_id"]

        # Save story details in MySQL
        story_id = save_story(
            user_id,
            story_url,
            media_type,
            caption,
            cloudinary_public_id
        )

        return {
            "message": "Story uploaded successfully.",
            "story_id": story_id,
            "media_url": story_url,
            "media_type": media_type
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Story upload failed: {str(e)}"
        )

    finally:
        await media.close()


#  fetch stories.

@router.get('/get_user_stories')
async def fetch_stries(current_user=Depends(get_current_user)):
    user_id = current_user['USER_ID']
    stories = fetch_stories(user_id)
    return {
        'message':'story fetched successfully.',
        'stories':stories
    }


# fetch particular stories
@router.get('/particular_story/{story_id}')
def fetch_prticular_stry(story_id:int,current_user = Depends(get_current_user)):
    user_id = current_user['USER_ID']
    story =  fetch_particular_story(user_id,story_id)
    if not story:
        raise HTTPException(
            status_code=404,
            detail='Story not found or you do not have access.'
        )

    return {
        'message': 'Story fetched successfully.',
        'story': story
    }

# Delete story
@router.delete('/delete_story/{story_id}')
def delete(story_id: int, current_user=Depends(get_current_user)):

    user_id = current_user['USER_ID']

    story = delete_story(user_id, story_id)

    if not story:
        raise HTTPException(
            status_code=404,
            detail='Story not found or you are not authorized to delete it.'
        )

    cloudinary.uploader.destroy(
        story['cloudinary_public_id'],
        resource_type='image' if story['media_type'] == 'image' else 'video'
    )

    return {
        'message': 'Story deleted successfully.'
    }

# recording story views.
@router.get('/story_views/{story_id}')
@router.post('/story_views/{story_id}')
def rec_story_views(story_id: int, current_user=Depends(get_current_user)):
    viewer_id = current_user['USER_ID']
    story = fetch_particular_story(viewer_id, story_id)
    if not story:
        raise HTTPException(
            status_code=404,
            detail='Story not found or you do not have access.'
        )

    # Don't record views on your own stories
    if story['user_id'] == viewer_id:
        return {
            'message': 'Your own story view is not recorded.'
        }

    record_story_view(story_id, viewer_id)

    return {
        'message': 'Story view recorded successfully.'
    }


# fetch story viewers.
@router.get('/story_viewers/{story_id}')
def get_story_viewers(
    story_id: int,
    current_user=Depends(get_current_user)
):
    user_id = current_user['USER_ID']

    viewers = fetch_story_viewers(user_id, story_id)

    return {
        'message': 'Story viewers fetched successfully.',
        'viewers': viewers
    }


public_router.add_api_route('/get_user_stories', fetch_stries, methods=['GET'])
public_router.add_api_route('/particular_story/{story_id}', fetch_prticular_stry, methods=['GET'])
public_router.add_api_route('/delete_story/{story_id}', delete, methods=['DELETE'])
public_router.add_api_route('/story_views/{story_id}', rec_story_views, methods=['POST'])
public_router.add_api_route('/story_viewers/{story_id}', get_story_viewers, methods=['GET'])
