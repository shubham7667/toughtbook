from app.database.connection import connect_db
from app.database.notification_system.notification import create_notification


def create_like(current_user, post_id):
    connection = connect_db()
    cursor = connection.cursor()
    like_added = False

    try:
        # 1. Check whether post exists and retrieve owner
        cursor.execute(
            '''
            SELECT post_id, user_id
            FROM thought
            WHERE post_id = %s
            ''',
            (post_id,)
        )

        owner_details = cursor.fetchone()

        if not owner_details:
            return {
                "message": "Post not found.",
                "like_count": 0,
                "post_exists": False,
                "post_id": None,
                "post_owner_id": None,
                "like_added": False,
                "notification_created": False,
                "notification_recipient_id": None
            }

        post_owner_id = owner_details["user_id"]

        # 2. Check whether user already liked the post
        cursor.execute(
            '''
            SELECT user_id
            FROM thought_likes
            WHERE user_id = %s AND thought_id = %s
            ''',
            (current_user, post_id)
        )

        result = cursor.fetchone()

        notification_created = False
        notification_recipient_id = None

        if result:
            message = "Already liked this post."

        else:
            # 3. Insert like
            cursor.execute(
                '''
                INSERT INTO thought_likes (
                    thought_id, user_id, created_at
                )
                VALUES (%s, %s, NOW())
                ''',
                (post_id, current_user)
            )

            message = "Liked successfully."
            like_added = True

            # 4. Create notification if not self-like
            if post_owner_id != current_user:
                create_notification(
                    post_owner_id,
                    current_user,
                    post_id,
                    cursor,
                    "post_like",
                    "thought"
                )

                notification_created = True
                notification_recipient_id = post_owner_id

        # 5. Retrieve updated like count
        cursor.execute(
            '''
            SELECT COUNT(*) AS like_count
            FROM thought_likes
            WHERE thought_id = %s
            ''',
            (post_id,)
        )

        like_count = cursor.fetchone()["like_count"]

        # 6. Commit transaction
        connection.commit()

        return {
            "message": message,
            "like_count": like_count,
            "post_exists": True,
            "post_id": post_id,
            "post_owner_id": post_owner_id,
            "like_added": like_added,
            "notification_created": notification_created,
            "notification_recipient_id": notification_recipient_id
        }

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()


def dislike(user_id, post_id):

    connection = connect_db()
    cursor = connection.cursor()
    like_removed = False

    try:
        # 1. Check whether post exists
        cursor.execute(
            '''
            SELECT post_id
            FROM thought
            WHERE post_id = %s
            ''',
            (post_id,)
        )

        is_exist = cursor.fetchone()

        if not is_exist:
            return {
                "message": "Post not found.",
                "like_count": 0,
                "post_exists": False,
                "post_id": post_id,
                "status": 0,
                "like_removed": False
            }

        # 2. Check whether user liked the post
        cursor.execute(
            '''
            SELECT user_id
            FROM thought_likes
            WHERE user_id = %s AND thought_id = %s
            ''',
            (user_id, post_id)
        )

        is_liked = cursor.fetchone()

        if not is_liked:
            message = "Post not liked."
            status = 0

        else:
            # 3. Delete like
            cursor.execute(
                '''
                DELETE FROM thought_likes
                WHERE thought_id = %s AND user_id = %s
                ''',
                (post_id, user_id)
            )

            message = "Post disliked successfully."
            status = 1
            like_removed = True

        # 4. Retrieve updated like count
        cursor.execute(
            '''
            SELECT COUNT(*) AS like_count
            FROM thought_likes
            WHERE thought_id = %s
            ''',
            (post_id,)
        )

        like_count = cursor.fetchone()["like_count"]

        connection.commit()

        return {
            "message": message,
            "like_count": like_count,
            "post_exists": True,
            "post_id": post_id,
            "status": status,
            "like_removed": like_removed
        }

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()