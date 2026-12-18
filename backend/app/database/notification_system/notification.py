from app.database.connection import connect_db


def create_notification(following_id , follower_id,entity_id,cursor,notification_type,entity_type):
        '''
        user A ---> user B then user A is follower_id and user B is following id .
        '''
        cursor.execute(
                '''
                insert into notification (
                    recipient_id ,
                    sender_id  ,
                    notification_type,
                    entity_id ,
                    entity_type ,
                    created_at
                )values(%s,%s,%s,%s,%s,NOW())
                ''',(following_id,follower_id,notification_type,entity_id,entity_type,)

            )

        return {
                'message':'notification created successfully.'
            }



def get_notification(current_logged_in_user,limit,offset):
    connection = connect_db()
    cursor = connection.cursor()
    try:
        cursor.execute(
            '''
            select u.user_name,u.user_profile_pic, n.notification_id ,n.notification_type,n.recipient_id , n.sender_id ,n.entity_id,n.entity_type,n.created_at,n.is_read
            from notification n
            left join users u on u.user_id = n.sender_id
            where n.recipient_id =%s
            order by n.created_at desc
            limit %s offset %s
            ''',(current_logged_in_user, limit, offset)

        )

        return cursor.fetchall()
    finally:
        cursor.close()
        connection.close()

def get_unread_count(current_user):
      connection = connect_db()
      cursor = connection.cursor()
      try:
          cursor.execute(
              '''
              select count(recipient_id) as unread_count
              from notification
              where recipient_id = %s and is_read = false
              ''',(current_user,)

          )
          result = cursor.fetchone()
          return result['unread_count']
      finally:
          cursor.close()
          connection.close()



def mark_notification_read(current_user,notification_id):
    connection = connect_db()
    cursor = connection.cursor()
    try:
        cursor.execute(
            '''
            update notification
            set is_read= TRUE
            where recipient_id = %s and notification_id = %s
            ''',(current_user,notification_id)
        )
        connection.commit()
        return cursor.rowcount
    finally:
        cursor.close()
        connection.close()


def mark_all_notification_read(current_user):
        connection = connect_db()
        cursor = connection.cursor()
        try:
            cursor.execute(
                '''
                update notification
                set is_read= TRUE
                where recipient_id = %s and is_read=FALSE
                ''',(current_user,)
            )
            connection.commit()
            return cursor.rowcount
        finally:
            cursor.close()
            connection.close()

def delete_notification (current_user,notification_id):

        connection = connect_db()
        cursor = connection.cursor()
        try:
            cursor.execute(
                '''
                delete from  notification
                where recipient_id = %s and notification_id = %s
                ''',(current_user,notification_id)
            )
            connection.commit()
            return cursor.rowcount
        finally:
            cursor.close()
            connection.close()
