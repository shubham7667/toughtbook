from .connection import connect_db


def insert_thoughtPost(user_id: int, thought: str):
    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            '''
            INSERT INTO thought(user_id, thought)
            VALUES(%s, %s)
            ''',
            (user_id, thought)
        )

        connection.commit()
        return cursor.lastrowid

    finally:
        cursor.close()
        connection.close()


def get_post_by_userId(user_id: int):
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
            WHERE t.user_id = %s
            ''',
            (user_id, user_id)
        )

        return cursor.fetchall()

    finally:
        cursor.close()
        connection.close()


def delete_post_by_post_id(post_id: int, user_id: int):
    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            '''
            DELETE FROM thought
            WHERE post_id = %s AND user_id = %s
            ''',
            (post_id, user_id)
        )

        connection.commit()

        return cursor.rowcount

    finally:
        cursor.close()
        connection.close()