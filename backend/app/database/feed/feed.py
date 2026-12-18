from app.database.connection import connect_db


def get_user_feed(user_id: int):
    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            """
            SELECT
                t.post_id,
                t.user_id,
                t.thought,
                u.user_name,
                u.user_profile_pic,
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

            JOIN users u
                ON t.user_id = u.user_id

            WHERE
                t.user_id = %s
                OR EXISTS (
                    SELECT 1
                    FROM follows f
                    WHERE f.follower_id = %s
                    AND f.following_id = t.user_id
                    AND f.status = 'accepted'
                )

            ORDER BY t.post_id DESC
            """,
            (user_id, user_id, user_id)
        )

        return cursor.fetchall()

    finally:
        cursor.close()
        connection.close()