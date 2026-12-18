from app.database.connection import connect_db


# 1. Upload story
def upload_story(user_id, media_url, media_type, caption, cloudinary_public_id):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            '''
            INSERT INTO stories
            (user_id, media_url, media_type, caption, cloudinary_public_id, expires_at)
            VALUES (%s, %s, %s, %s, %s, DATE_ADD(NOW(), INTERVAL 24 HOUR))
            ''',
            (user_id, media_url, media_type, caption, cloudinary_public_id)
        )

        connection.commit()

        return cursor.lastrowid

    finally:
        cursor.close()
        connection.close()


# Fetch stories of currently followed users and own stories
def fetch_stories(user_id):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            '''
            SELECT
                s.story_id,
                u.user_id,
                u.user_name,
                u.user_profile_pic,
                s.media_url,
                s.media_type,
                s.caption,
                s.created_at,
                s.expires_at

            FROM stories s

            INNER JOIN users u
                ON u.user_id = s.user_id

            WHERE
                s.expires_at > NOW()

                AND (
                    s.user_id = %s

                    OR EXISTS (
                        SELECT 1
                        FROM follows f
                        WHERE f.follower_id = %s
                        AND f.following_id = s.user_id
                        AND f.status = 'accepted'
                    )
                )

            ORDER BY s.created_at DESC
            ''',
            (user_id, user_id)
        )

        return cursor.fetchall()

    finally:
        cursor.close()
        connection.close()

# Fetch a particular story with follow validation
def fetch_particular_story(user_id, story_id):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            '''
            SELECT
                s.story_id,
                s.user_id,
                u.user_name,
                u.user_profile_pic,
                s.media_url,
                s.media_type,
                s.caption,
                s.created_at,
                s.expires_at

            FROM stories s

            INNER JOIN users u
                ON u.user_id = s.user_id

            WHERE
                s.story_id = %s
                AND s.expires_at > NOW()

                AND (
                    s.user_id = %s

                    OR EXISTS (
                        SELECT 1
                        FROM follows f
                        WHERE f.follower_id = %s
                        AND f.following_id = s.user_id
                        AND f.status = 'accepted'
                    )
                )
            ''',
            (story_id, user_id, user_id)
        )

        return cursor.fetchone()

    finally:
        cursor.close()
        connection.close()
# 4. Delete story
def delete_story(user_id, story_id):
    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            '''
            SELECT cloudinary_public_id, media_type
            FROM stories
            WHERE user_id = %s AND story_id = %s
            ''',
            (user_id, story_id)
        )

        story = cursor.fetchone()

        if not story:
            return None

        cloudinary_public_id = story['cloudinary_public_id']
        media_type = story['media_type']

        cursor.execute(
            '''
            DELETE FROM stories
            WHERE user_id = %s AND story_id = %s
            ''',
            (user_id, story_id)
        )

        connection.commit()

        return {
            'cloudinary_public_id': cloudinary_public_id,
            'media_type': media_type
        }

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()

# 5. Record story view
def record_story_view(story_id, viewer_id):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            '''
            INSERT INTO story_views (story_id, viewer_id)
            VALUES (%s, %s)
            ON DUPLICATE KEY UPDATE view_id = view_id
            ''',
            (story_id, viewer_id)
        )

        connection.commit()

        return cursor.rowcount

    finally:
        cursor.close()
        connection.close()


# 6. Fetch story viewers
def fetch_story_viewers(user_id, story_id):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            '''
            SELECT
                u.user_id,
                u.user_name,
                u.user_profile_pic,
                sv.story_id,
                sv.viewed_at
            FROM story_views sv
            INNER JOIN users u
                ON u.user_id = sv.viewer_id
            INNER JOIN stories s
                ON s.story_id = sv.story_id
            WHERE
                s.user_id = %s
                AND sv.story_id = %s
            ORDER BY sv.viewed_at DESC
            ''',
            (user_id, story_id)
        )

        return cursor.fetchall()

    finally:
        cursor.close()
        connection.close()


# fetch expire stories
def fetch_expired_stories():
    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            '''
            SELECT
                story_id,
                cloudinary_public_id,
                media_type
            FROM stories
            WHERE expires_at <= NOW()
            '''
        )

        return cursor.fetchall()

    finally:
        cursor.close()
        connection.close()


# delete expire stories
def delete_expired_stories(story_ids):
    if not story_ids:
        return 0

    connection = connect_db()
    cursor = connection.cursor()

    try:
        placeholders = ','.join(['%s'] * len(story_ids))

        cursor.execute(
            f'''
            DELETE FROM stories
            WHERE story_id IN ({placeholders})
            ''',
            tuple(story_ids)
        )

        connection.commit()
        return cursor.rowcount

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()
