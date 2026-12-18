from app.database.connection import connect_db
from fastapi import HTTPException


# =====================================================
# 1. SEARCH USERS
# =====================================================

def search_users(user_name, current_logged_user, limit=10, offset=0):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            '''
            SELECT
                u.user_id,
                u.user_name,
                u.user_profile_pic,
                up.bio,
                up.private_profile

            FROM users u

            LEFT JOIN user_profile up
                ON up.user_id = u.user_id

            WHERE u.user_name LIKE CONCAT('%%', %s, '%%')
            AND u.user_id != %s

            ORDER BY u.user_name ASC

            LIMIT %s OFFSET %s
            ''',
            (
                user_name,
                current_logged_user,
                limit,
                offset
            )
        )

        result = cursor.fetchall()

        return {
            "message": "Relevant search results",
            "result": result
        }

    finally:
        cursor.close()
        connection.close()


# =====================================================
# 2. EXPLORE USERS
# =====================================================

def explore_users(current_logged_user, limit=10, offset=0):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            '''
            SELECT
                u.user_id,
                u.user_name,
                u.user_profile_pic,
                up.bio,
                up.private_profile,
                s.story_id

            FROM users u

            LEFT JOIN user_profile up
                ON up.user_id = u.user_id

            LEFT JOIN stories s
                ON s.user_id = u.user_id

                -- Expose story ID only for public profiles
                AND COALESCE(up.private_profile, 0) = 0

                AND s.story_id = (
                    SELECT st.story_id
                    FROM stories st
                    WHERE st.user_id = u.user_id
                    AND st.expires_at > NOW()
                    ORDER BY st.created_at DESC
                    LIMIT 1
                )

            WHERE u.user_id <> %s

            -- Exclude users already followed or requested
            AND NOT EXISTS (
                SELECT 1
                FROM follows f
                WHERE f.follower_id = %s
                AND f.following_id = u.user_id
                AND f.status IN ('accepted', 'pending')
            )

            ORDER BY u.user_id DESC

            LIMIT %s OFFSET %s
            ''',
            (
                current_logged_user,
                current_logged_user,
                limit,
                offset
            )
        )

        return cursor.fetchall()

    finally:
        cursor.close()
        connection.close()


# =====================================================
# 3. GET USER PROFILE
# =====================================================

def get_user_profile(current_logged_user, target_user_id):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            '''
            SELECT
                u.user_id,
                u.user_name,
                u.user_profile_pic,
                u.user_cover_pic,
                -- Bio is visible to everyone
                up.bio,

                -- Location is restricted for private profiles
                CASE
                    WHEN COALESCE(up.private_profile, 0) = 0
                    OR u.user_id = %s

                    OR EXISTS (
                        SELECT 1
                        FROM follows fp
                        WHERE fp.follower_id = %s
                        AND fp.following_id = u.user_id
                        AND fp.status = 'accepted'
                    )

                    THEN up.location
                    ELSE NULL
                END AS location,

                up.private_profile,

                -- Accepted followers count
                (
                    SELECT COUNT(*)
                    FROM follows f
                    WHERE f.following_id = u.user_id
                    AND f.status = 'accepted'
                ) AS follower_count,

                -- Accepted following count
                (
                    SELECT COUNT(*)
                    FROM follows f
                    WHERE f.follower_id = u.user_id
                    AND f.status = 'accepted'
                ) AS following_count,

                -- Follow status of logged-in user
                CASE
                    WHEN u.user_id = %s
                    THEN 'self'

                    ELSE COALESCE(
                        (
                            SELECT f.status
                            FROM follows f
                            WHERE f.follower_id = %s
                            AND f.following_id = u.user_id
                            LIMIT 1
                        ),
                        'not_following'
                    )
                END AS follow_status

            FROM users u

            LEFT JOIN user_profile up
                ON up.user_id = u.user_id

            WHERE u.user_id = %s
            ''',
            (
                current_logged_user,
                current_logged_user,
                current_logged_user,
                current_logged_user,
                target_user_id
            )
        )

        result = cursor.fetchone()

        if not result:
            raise HTTPException(
                status_code=404,
                detail="User not found"
            )

        return result

    finally:
        cursor.close()
        connection.close()


# =====================================================
# 4. GET USER THOUGHTS
# =====================================================

def get_user_thoughts(current_logged_user, target_user_id):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            '''
            SELECT
                t.post_id,
                t.user_id,
                t.thought,
                (
                    SELECT COUNT(*)
                    FROM thought_likes tl
                    WHERE tl.thought_id = t.post_id
                ) AS like_count,
                (
                    SELECT COUNT(*)
                    FROM thought_comments tc
                    WHERE tc.thought_id = t.post_id
                ) AS comments_count,
                EXISTS (
                    SELECT 1
                    FROM thought_likes tl
                    WHERE tl.thought_id = t.post_id
                    AND tl.user_id = %s
                ) AS liked_by_me

            FROM thought t

            LEFT JOIN user_profile up
                ON up.user_id = t.user_id

            WHERE t.user_id = %s

            AND (
                -- Public profiles
                COALESCE(up.private_profile, 0) = 0

                -- Profile owner
                OR t.user_id = %s

                -- Accepted followers
                OR EXISTS (
                    SELECT 1
                    FROM follows f
                    WHERE f.follower_id = %s
                    AND f.following_id = t.user_id
                    AND f.status = 'accepted'
                )
            )

            ORDER BY t.post_id DESC
            ''',
            (
                current_logged_user,
                target_user_id,
                current_logged_user,
                current_logged_user
            )
        )

        return cursor.fetchall()

    finally:
        cursor.close()
        connection.close()