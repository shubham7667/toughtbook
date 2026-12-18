from app.database.connection import connect_db
from app.database.notification_system.notification import create_notification


def insert_comment(post_id, user_id, comment_text):
    connection = connect_db()
    cursor = connection.cursor()

    notification_created = False
    notification_recipient_id = None

    try:
        # Check whether the post exists and get its owner
        cursor.execute(
            '''
            SELECT post_id, user_id
            FROM thought
            WHERE post_id = %s
            ''',
            (post_id,)
        )

        result = cursor.fetchone()

        if not result:
            return {
                "success": False,
                "comment_id": None,
                "message": "Post not found.",
                "notification_created": False,
                "notification_recipient_id": None
            }

        # Insert comment
        cursor.execute(
            '''
            INSERT INTO thought_comments
            (
                thought_id,
                user_id,
                comment,
                created_at
            )
            VALUES (%s, %s, %s, NOW())
            ''',
            (post_id, user_id, comment_text)
        )

        comment_id = cursor.lastrowid

        # Create notification only if commenter is not post owner
        if result['user_id'] != user_id:
            create_notification(
                result['user_id'],
                user_id,
                post_id,
                cursor,
                'post_comment',
                'thought'
            )

            notification_created = True
            notification_recipient_id = result['user_id']

        connection.commit()

        return {
            "success": True,
            "message": "Comment added successfully.",
            "comment_id": comment_id,
            "notification_created": notification_created,
            "notification_recipient_id": notification_recipient_id
        }

    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()



# get comment
def get_comment(post_id:int):
    connection = connect_db()
    cursor = connection.cursor()
    try:
        cursor.execute(
            '''
            select comment,tc.id,tc.user_id, u.user_name,u.user_profile_pic,tc.created_at
            from thought_comments as tc
            left join  thought as t on t.post_id = tc.thought_id
            left join users as u on tc.user_id = u.user_id
            where tc.thought_id=%s
            ''',(post_id,)

        )


        result = cursor.fetchall()
        if not result :
            return{
                'status':True,
                'message':'No comments found for this post.',
                'result':[]
            }
        return{
            'status':True,
            'message':'post found successfully.',
            'result':result
        }
    finally:
        cursor.close()
        connection.close()


# get comment by comment id
def get_comment_by_comment_id(comment_id:int):
    connection = connect_db()
    cursor = connection.cursor()
    try:
        cursor.execute(
            '''
            select tc.id,tc.comment ,u.user_id,u.user_profile_pic,u.user_name,tc.created_at
            from thought_comments tc
            left join users u on u.user_id = tc.user_id
            where tc.id =%s
            ''',(comment_id,)
        )
        result = cursor.fetchone()
        if not result :
            return {
                'status':False,
                'message':'comment not found',
                'result':[]
            }
        else:
             return {
                            'status':True,
                            'message':'comment fetched successfully.',
                            'result':result
                        }
    finally:
        cursor.close()
        connection.close()

# delete comment

def delete_comment(comment_id:int,user_id:int):
    connection = connect_db()
    cursor = connection.cursor()
    success=False
    try:
        cursor.execute(
            '''
            select thought_id from thought_comments
            where id =%s and user_id =%s
            ''',(comment_id,user_id,)

        )
        post_id = cursor.fetchone()
        if not post_id:
            return{
                'success':success,
                'message':'Comment not found or you are not authorized to delete it.',
                'comment_id':comment_id,
                'post_id':None
            }
        cursor.execute(
            '''
            delete from thought_comments
            where id =%s and user_id = %s
            ''',(comment_id,user_id)

        )
        if cursor.rowcount:
            success = True
            connection.commit()
            return {
                'success': success,
                'message':'comment deleted successfully.',
                'comment_id':comment_id,
                'post_id':post_id['thought_id']
            }
        else:
            connection.commit()
            return{
                'success': success,
                'message':'failed to delete comment',
                'comment_id':comment_id,
                'post_id':post_id['thought_id']
                }


    except Exception:
        connection.rollback()
        raise

    finally:
        cursor.close()
        connection.close()
