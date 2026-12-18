import cloudinary.uploader

from app.database.stories.stories import (
    fetch_expired_stories,
    delete_expired_stories
)


def cleanup_expired_stories():

    expired_stories = fetch_expired_stories()

    if not expired_stories:
        return {
            "message": "No expired stories found.",
            "deleted_count": 0
        }

    deleted_story_ids = []

    for story in expired_stories:

        try:
            resource_type = (
                "image" if story["media_type"] == "image" else "video"
            )

            result = cloudinary.uploader.destroy(
                story["cloudinary_public_id"],
                resource_type=resource_type
            )

            if result.get("result") in ["ok", "not found"]:
                deleted_story_ids.append(story["story_id"])

        except Exception as e:
            print(
                f"Failed to delete story {story['story_id']}: {e}"
            )

    deleted_count = delete_expired_stories(deleted_story_ids)

    return {
        "message": "Expired story cleanup completed.",
        "deleted_count": deleted_count
    }