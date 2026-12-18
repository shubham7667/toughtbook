from ..connection import connect_db
import pymysql
import logging

# create conversation
def create_conversations(user_id_1: int, user_id_2: int):

    connection = None
    cursor = None

    try:
        connection = connect_db()
        cursor = connection.cursor()

        # 1. Sort user IDs
        if user_id_1 > user_id_2:
            user_id_1, user_id_2 = user_id_2, user_id_1

        elif user_id_1 == user_id_2:
            return {
                'status': False,
                'message': 'Self conversation.',
                'result': []
            }

        # 2. Check whether both users exist
        cursor.execute(
            '''
            SELECT user_id
            FROM users
            WHERE user_id IN (%s, %s)
            ''',
            (user_id_1, user_id_2)
        )

        user_is_exist = cursor.fetchall()

        if len(user_is_exist) < 2:
            return {
                'status': False,
                'message': 'User not found.',
                'result': []
            }

        # 3. Check whether conversation already exists
        cursor.execute(
            '''
            SELECT conversation_id
            FROM conversations
            WHERE user_low_id = %s AND user_high_id = %s
            ''',
            (user_id_1, user_id_2)
        )

        conversation = cursor.fetchone()

        if conversation:
            return {
                'status': True,
                'message': 'Conversation already exists.',
                'result': conversation['conversation_id']
            }

        # 4. Try creating a new conversation
        try:
            cursor.execute(
                '''
                INSERT INTO conversations
                (user_low_id, user_high_id)
                VALUES (%s, %s)
                ''',
                (user_id_1, user_id_2)
            )

            conversation_id = cursor.lastrowid

        except pymysql.err.IntegrityError as e:

            # Handle duplicate conversation
            if e.args[0] == 1062:

                connection.rollback()

                # Retrieve the conversation created by the other request
                cursor.execute(
                    '''
                    SELECT conversation_id
                    FROM conversations
                    WHERE user_low_id = %s AND user_high_id = %s
                    ''',
                    (user_id_1, user_id_2)
                )

                conversation = cursor.fetchone()

                if conversation:
                    return {
                        'status': True,
                        'message': 'Conversation already exists.',
                        'result': conversation['conversation_id']
                    }

            connection.rollback()
            raise

        # 5. Insert both participants
        cursor.execute(
            '''
            INSERT INTO conversation_participants
            (conversation_id, user_id)
            VALUES (%s, %s), (%s, %s)
            ''',
            (conversation_id, user_id_1, conversation_id, user_id_2)
        )

        # 6. Commit both table changes
        connection.commit()

        return {
            'status': True,
            'message': 'Conversation created successfully.',
            'result': conversation_id
        }

    except Exception:
        if connection is not None:
            try:
                connection.rollback()
            except pymysql.MySQLError:
                logging.exception("Rollback failed during conversation creation")

        logging.exception("Error while creating conversation")
        raise
    finally:
        if cursor is not None:
            cursor.close()

        if connection is not None:
            connection.close()


# get conversation

def get_conversations(user_id):

    connection = None
    cursor = None

    try:
        connection = connect_db()
        cursor = connection.cursor()

        cursor.execute(
            '''
            SELECT
                c.conversation_id,
                m.sender_id,
                CASE
                    WHEN m.deleted_at IS NULL THEN m.message_text
                    ELSE NULL
                END AS message_text,
                m.deleted_at,
                m.created_at,
                cp.is_archived,
                cp.is_muted,
                mr.read_at,
                mr.delivered_at,
                u.user_name,
                u.user_profile_pic,

                (
                    SELECT COUNT(*)
                    FROM message_receipts msg_rcpt
                    JOIN messages msg
                        ON msg.message_id = msg_rcpt.message_id
                    WHERE msg_rcpt.read_at IS NULL
                        AND msg.deleted_at IS NULL
                        AND msg_rcpt.user_id = %s
                        AND msg.conversation_id = c.conversation_id
                ) AS unread_messages

            FROM conversations c

            JOIN conversation_participants cp
                ON cp.conversation_id = c.conversation_id
                AND cp.user_id = %s

            LEFT JOIN conversation_participants c_p
                ON c_p.conversation_id = c.conversation_id
                AND c_p.user_id <> %s

            LEFT JOIN users u
                ON c_p.user_id = u.user_id

            LEFT JOIN messages m
                ON m.conversation_id = c.conversation_id
                AND m.message_id = (
                    SELECT latest_message.message_id
                    FROM messages latest_message
                    WHERE latest_message.conversation_id = c.conversation_id
                    ORDER BY latest_message.created_at DESC,
                        latest_message.message_id DESC
                    LIMIT 1
                )

            LEFT JOIN message_receipts mr
                ON mr.message_id = m.message_id
                AND mr.user_id = CASE
                    WHEN m.sender_id = cp.user_id THEN c_p.user_id
                    ELSE cp.user_id
                END

            ORDER BY c.updated_at DESC

            ''',
            (user_id, user_id, user_id)
        )

        result = cursor.fetchall()

        return {
            'status': True,
            'message': 'Conversations fetched successfully.',
            'result': result
        }

    except pymysql.MySQLError:
        if connection is not None:
            connection.rollback()
        logging.exception("Database error while retrieving conversations.")
        raise
    except Exception:
        if connection is not None:
            connection.rollback()
        logging.exception("Application error while retrieving conversations.")
        raise
    finally:
        if cursor is not None:
            cursor.close()

        if connection is not None:
            connection.close()


# send message

def send_message(user_id:int, conversation_id:int, message_text:str, reply_to_message_id=None):
    connection = None
    cursor = None

    try:
        connection = connect_db()
        cursor = connection.cursor()

        cursor.execute(
            '''
            select user_id ,conversation_id
            from conversation_participants cp where
            cp.conversation_id =%s and cp.user_id =%s
            ''',(conversation_id,user_id)
        )

        current_participant = cursor.fetchone()

        if not current_participant:
              return {
        'status': False,
        'message': 'You are not a participant in this conversation.',
        'result': []
        }

        cursor.execute(
                '''
                SELECT user_id, conversation_id
                FROM conversation_participants
                WHERE conversation_id = %s AND user_id <> %s
                ''',
                     (conversation_id, user_id)
                     )

        other_participant = cursor.fetchone()

        if not other_participant:
            return {
                'status': False,
                'message': 'Other participant not found.',
                'result': []
            }

        recipient_id = other_participant['user_id']


        #  message_text validation

        if not isinstance(message_text,str):
            return {
                'status':False,
                'message':'message content must be string.',
                'result':None
            }
        message_text = message_text.strip()
        if not message_text:
            return{
                'status':False,
                'message':'message must not be empty.',
                'result':None

            }
        if len(message_text)>500:
            return {
                 'status':False,
                 'message':'message length exceeded.',
                 'result':None
            }

        if reply_to_message_id is not None:

            cursor.execute(
               '''
               select message_id
               from messages
               where conversation_id = %s and message_id =%s and deleted_at is null
               ''',(conversation_id,reply_to_message_id)

               )
            reply_target = cursor.fetchone()

            if not reply_target:
                return {
                    'status': False,
                    'message': 'Reply target not found or unavailable.',
                    'result': None
                }

        cursor.execute(

            '''
            insert into messages(
                conversation_id,
                sender_id,
                reply_to_message_id	,
                message_text,
                created_at
            )values(%s,%s,%s,%s,now())
            ''',(conversation_id,user_id,reply_to_message_id,message_text)

        )

        new_message_id = cursor.lastrowid


        if not new_message_id:
            connection.rollback()
            return {
                'status':False,
                'message':'message insertion failed.',
                'result':[]
            }



        cursor.execute(
            '''
            insert into message_receipts(
                message_id,
                user_id
            )values(%s,%s)
            ''',(new_message_id,recipient_id)
        )

        # A successful INSERT without an exception confirms the receipt was inserted.
        # Do not rely on lastrowid unless message_receipts has an AUTO_INCREMENT key.

        cursor.execute(
            '''
            update conversations
              set  updated_at =now()
                where conversation_id = %s

            ''',(conversation_id,)
        )

        # Do not treat rowcount == 0 as failure: MySQL may report zero changed
        # rows when the timestamp value does not change at the stored precision.
        connection.commit()
        return {
            "status": True,
            "message": "Message sent successfully.",
            "result": {
                "message_id": new_message_id,
                "recipient_id": recipient_id
            }
        }

    except pymysql.MySQLError:
        if connection is not None:
            connection.rollback()
        logging.exception('Database error while sending message.')
        raise
    except Exception:
        if connection is not None:
            connection.rollback()
        logging.exception("Application error while sending message.")
        raise
    finally:
        if cursor is not None:
         cursor.close()
        if connection is not None:
         connection.close()


# get message

def get_messages(user_id:int , conversation_id:int):

    connection = None
    cursor = None
    try:
        connection = connect_db()
        cursor = connection.cursor()

        # verify user membership

        cursor.execute(
            '''
            select conversation_id , user_id
            from conversation_participants
            where conversation_id =%s and user_id =%s
            ''',(conversation_id,user_id)
            )

        is_exist = cursor.fetchone()
        if not is_exist:
            return {
                'status':False,
                'message':'no conversation found.',
                'result':[]
            }

        cursor.execute(
                    '''
                    SELECT
                        m.message_id,
                        m.sender_id,
                        CASE
                            WHEN m.deleted_at IS NULL THEN m.message_text
                            ELSE NULL
                        END AS message_text,
                        m.deleted_at,
                        m.reply_to_message_id,
                        m.created_at,
                        mr.delivered_at,
                        mr.read_at,
                        u.user_name,
                        u.user_profile_pic

                    FROM messages m

                    JOIN conversation_participants cp
                        ON cp.conversation_id = m.conversation_id
                        AND cp.user_id <> m.sender_id

                    join users u on u.user_id = m.sender_id
                    LEFT JOIN message_receipts mr
                        ON mr.message_id = m.message_id
                        AND mr.user_id = cp.user_id

                    WHERE m.conversation_id = %s
                    AND EXISTS (
                        SELECT 1
                        FROM conversation_participants
                        WHERE conversation_id = m.conversation_id
                        AND user_id = %s
                    )

                    ORDER BY m.created_at ASC, m.message_id ASC
                    ''',
                    (conversation_id, user_id)
                       )

        messages = cursor.fetchall()

        if not messages:
            return{
                'status':True,
                'message':'No messages',
                'result':[]
            }


        return {
                'status': True,
                'message': 'Messages retrieved successfully.',
                'result': messages
            }





    except pymysql.MySQLError:
        if connection is not None:
            connection.rollback()
        logging.exception("Database error while retrieving messages.")
        raise
    except Exception:
        if connection is not None:
            connection.rollback()
        logging.exception("Application error while retrieving messages.")
        raise
    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None:
            connection.close()


# mark message as delivered

def mark_message_as_delivered(user_id: int, conversation_id: int, message_id: int):
    connection = None
    cursor = None

    try:
        connection = connect_db()
        cursor = connection.cursor()

        # Verify conversation membership
        cursor.execute(
            '''
            SELECT user_id, conversation_id
            FROM conversation_participants
            WHERE user_id = %s
              AND conversation_id = %s
            ''',
            (user_id, conversation_id)
        )

        is_exist = cursor.fetchone()

        if not is_exist:
            return {
                'status': False,
                'message': 'Conversation not found.',
                'result': None
            }

        # Update delivery status
        cursor.execute(
            '''
            UPDATE message_receipts mr
            JOIN messages m
                ON mr.message_id = m.message_id
            SET mr.delivered_at = NOW()
            WHERE m.conversation_id = %s
              AND m.message_id = %s
              AND m.sender_id <> %s
              AND mr.delivered_at IS NULL
              AND mr.user_id = %s
            ''',
            (conversation_id, message_id, user_id, user_id)
        )

        updated_delivered_at = cursor.rowcount

        if not updated_delivered_at:

            # Check whether the message was already delivered
            cursor.execute(
                '''
                SELECT delivered_at
                FROM message_receipts
                WHERE user_id = %s
                  AND message_id = %s
                  AND delivered_at IS NOT NULL
                  AND EXISTS (
                      SELECT 1
                      FROM messages
                      WHERE messages.message_id = message_receipts.message_id
                        AND messages.conversation_id = %s
                        AND messages.sender_id <> %s
                  )
                ''',
                (user_id, message_id, conversation_id, user_id)
            )

            result = cursor.fetchone()

            if not result:
                connection.commit()
                return {
                    'status': False,
                    'message': 'Failed to update delivery status.',
                    'result': None
                }

            connection.commit()

            return {
                'status': True,
                'message': 'Delivery status already updated.',
                'result': result['delivered_at'] if isinstance(result, dict) else result[0]
            }

        # Commit successful update
        connection.commit()

        # Retrieve updated delivery timestamp
        cursor.execute(
            '''
            SELECT delivered_at
            FROM message_receipts
            WHERE message_id = %s
              AND user_id = %s
            ''',
            (message_id, user_id)
        )

        result = cursor.fetchone()
        delivered_at = result['delivered_at'] if isinstance(result, dict) else result[0]

        return {
            'status': True,
            'message': 'Delivery status updated successfully.',
            'result': delivered_at
        }

    except pymysql.MySQLError:
        if connection is not None:
            connection.rollback()
        logging.exception("Database error while updating message delivery status.")
        raise
    except Exception:
        if connection is not None:
            connection.rollback()
        logging.exception("Application error while updating message delivery status.")
        raise
    finally:
        if cursor is not None:
            cursor.close()

        if connection is not None:
            connection.close()


#  mark message as read

def mark_message_as_read(conversation_id:int,user_id:int,message_id:int):
    connection = None
    cursor = None
    try:
        connection = connect_db()
        cursor = connection.cursor()
        cursor.execute(
            '''select user_id ,conversation_id
            from conversation_participants
            where user_id =%s and conversation_id = %s''',(user_id,conversation_id)
        )
        is_exist = cursor.fetchone()
        if not is_exist:
            return {
                'status':False,
                'message':'user not found.',
                'result':[]
            }

        cursor.execute(
            '''
            update message_receipts mr
             join conversation_participants cp on cp.user_id =mr.user_id
             join messages m  on m.message_id = mr.message_id and m.conversation_id = cp.conversation_id
            set read_at =NOW()
            where m.message_id = %s and mr.user_id = %s and cp.conversation_id = %s and m.sender_id <> %s and mr.read_at is null

            ''',(message_id,user_id,conversation_id,user_id)

        )

        is_updated = cursor.rowcount
        cursor.execute(
                                '''
                                select read_at
                                from message_receipts mr
                                join conversation_participants cp on cp.user_id =mr.user_id
                                join messages m  on m.message_id = mr.message_id and m.conversation_id = cp.conversation_id
                                where m.message_id = %s and mr.user_id = %s and cp.conversation_id = %s and m.sender_id <> %s and mr.read_at is not null

                                ''',(message_id,user_id,conversation_id,user_id)

                            )
        updated_read_at = cursor.fetchone()
        if not is_updated:
            if not updated_read_at:
                return{
                    'status': False,
                    'message':'failed to update read_at timestamp.',
                    'result':[]
                }
            else:
                connection.commit()
                return{
                     'status': True,
                                        'message':'already updated read_at timestamp.',
                                        'result':updated_read_at.get('read_at')
                }
        connection.commit()
        return {
            'status': True,
            'message':'successfully updated read_at timestamp.',
            'result':updated_read_at.get('read_at')
        }

    except pymysql.MySQLError:
        if connection is not None:
            connection.rollback()
        logging.exception('Database error while marking message as read.')
        raise
    except Exception:
        if connection is not None:
            connection.rollback()
        logging.exception('Application error while marking message as read.')
        raise
    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None:
            connection.close()


# delete messages

def delete_message(user_id:int,conversation_id:int,message_id:int):
    connection = None
    cursor = None
    try:
        connection = connect_db()
        cursor = connection.cursor()

        cursor.execute(
            '''
            select user_id , conversation_id
            from conversation_participants
            where user_id =%s and conversation_id =%s
            ''',(user_id,conversation_id)
        )
        is_exist = cursor.fetchone()
        if not is_exist:
            return{
                'status': False,
                'message':'No conversation found.',
                'result':[]
            }

        cursor.execute(
            '''
            update messages
            set deleted_at = NOW()

            where deleted_at is NULL and message_id = %s  and conversation_id =%s and sender_id =%s
            ''',(message_id,conversation_id,user_id)

        )

        is_updated = cursor.rowcount

        cursor.execute(
            '''
            select m.deleted_at
            from messages  m
            where m.deleted_at is not NULL and m.message_id = %s  and m.conversation_id =%s and m.sender_id =%s
            ''',(message_id,conversation_id,user_id)

        )

        is_deleted = cursor.fetchone()

        if not is_updated:
            if is_deleted is None:
                return {
                    'status': False,
                    'message': 'Selected message does not exist or deletion is not permitted.',
                    'result': []
                }

            connection.commit()
            return {
                'status': True,
                'message': 'Message already deleted.',
                'result': is_deleted.get('deleted_at')
            }

        if is_deleted is None:
            raise RuntimeError(
                "Message was updated but its deletion timestamp could not be retrieved."
            )

        connection.commit()
        return {
            'status': True,
            'message': 'Message deleted successfully.',
            'result': is_deleted.get('deleted_at')
        }

    except pymysql.DatabaseError:
        if connection is not None:
            connection.rollback()
        logging.exception('Database Error.')
        raise
    except Exception:
        if connection is not None:
            connection.rollback()
        logging.exception('Application Error')
        raise
    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None:
            connection.close()


# archive conversation

def archive_conversation(user_id: int, conversation_id: int):
    connection = None
    cursor = None

    try:
        connection = connect_db()
        cursor = connection.cursor()

        # Verify conversation membership
        cursor.execute(
            '''
            SELECT conversation_id, user_id
            FROM conversation_participants
            WHERE conversation_id = %s AND user_id = %s
            ''',
            (conversation_id, user_id)
        )

        is_exist = cursor.fetchone()

        if not is_exist:
            return {
                'status': False,
                'message': 'Conversation not found.',
                'result': []
            }

        # Archive conversation for this user only
        cursor.execute(
            '''
            UPDATE conversation_participants
            SET archived_at = NOW(), is_archived = 1
            WHERE user_id = %s
              AND conversation_id = %s
              AND archived_at IS NULL
              AND is_archived = 0
            ''',
            (user_id, conversation_id)
        )

        is_updated = cursor.rowcount

        # Verify archive status
        cursor.execute(
            '''
            SELECT archived_at, is_archived
            FROM conversation_participants
            WHERE user_id = %s
              AND conversation_id = %s
              AND archived_at IS NOT NULL
              AND is_archived = 1
            ''',
            (user_id, conversation_id)
        )

        archived_at = cursor.fetchone()

        if not is_updated:
            if archived_at:
                connection.commit()
                return {
                    'status': True,
                    'message': 'Conversation already archived.',
                    'result': archived_at.get('archived_at')
                }

            return {
                'status': False,
                'message': 'Invalid archive operation.',
                'result': []
            }

        connection.commit()

        return {
            'status': True,
            'message': 'Conversation archived successfully.',
            'result': archived_at.get('archived_at')
        }

    except pymysql.MySQLError:
        if connection is not None:
            connection.rollback()
        logging.exception('Database error while archiving conversation.')
        raise

    except Exception:
        if connection is not None:
            connection.rollback()
        logging.exception('Application error while archiving conversation.')
        raise

    finally:
        if cursor is not None:
            cursor.close()

        if connection is not None:
            connection.close()


# unarchive conversation

def unarchive_conversation(user_id: int, conversation_id: int):
    connection = None
    cursor = None

    try:
        connection = connect_db()
        cursor = connection.cursor()

        # Verify conversation membership
        cursor.execute(
            '''
            SELECT conversation_id, user_id
            FROM conversation_participants
            WHERE conversation_id = %s AND user_id = %s
            ''',
            (conversation_id, user_id)
        )

        is_exist = cursor.fetchone()

        if not is_exist:
            return {
                'status': False,
                'message': 'Conversation not found.',
                'result': []
            }

        # Unarchive conversation for this user only
        cursor.execute(
            '''
            UPDATE conversation_participants
            SET archived_at = NULL, is_archived = 0
            WHERE user_id = %s
              AND conversation_id = %s
              AND archived_at IS not NULL
              AND is_archived = 1
            ''',
            (user_id, conversation_id)
        )

        is_updated = cursor.rowcount

        # Verify archive status
        cursor.execute(
            '''
            SELECT archived_at, is_archived
            FROM conversation_participants
            WHERE user_id = %s
              AND conversation_id = %s
              AND archived_at IS  NULL
              AND is_archived = 0
            ''',
            (user_id, conversation_id)
        )

        archived_at = cursor.fetchone()

        if not is_updated:
            if archived_at:
                connection.commit()
                return {
                    'status': True,
                    'message': 'Conversation already unarchived.',
                    'result': archived_at.get('archived_at')
                }

            return {
                'status': False,
                'message': 'Invalid unarchive operation.',
                'result': []
            }

        connection.commit()

        return {
            'status': True,
            'message': 'Conversation unarchived successfully.',
            'result': archived_at.get('archived_at')
        }

    except pymysql.MySQLError:
        if connection is not None:
            connection.rollback()
        logging.exception('Database error while unarchiving conversation.')
        raise

    except Exception:
        if connection is not None:
            connection.rollback()
        logging.exception('Application error while unarchiving conversation.')
        raise

    finally:
        if cursor is not None:
            cursor.close()

        if connection is not None:
            connection.close()


# mute conversation

def mute_conversation(user_id: int, conversation_id: int, muted_until=None):
    connection = None
    cursor = None

    try:
        connection = connect_db()
        cursor = connection.cursor()

        # Verify conversation membership
        cursor.execute(
            '''
            SELECT conversation_id, user_id
            FROM conversation_participants
            WHERE conversation_id = %s AND user_id = %s
            ''',
            (conversation_id, user_id)
        )

        is_exist = cursor.fetchone()

        if not is_exist:
            return {
                'status': False,
                'message': 'Conversation not found.',
                'result': []
            }

        # Mute conversation for this user only
        cursor.execute(
            '''
            UPDATE conversation_participants
            SET is_muted = 1, muted_until = %s
            WHERE user_id = %s
              AND conversation_id = %s
              AND is_muted = 0
            ''',
            (muted_until, user_id, conversation_id)
        )

        is_updated = cursor.rowcount

        # Verify mute status
        cursor.execute(
            '''
            SELECT is_muted, muted_until
            FROM conversation_participants
            WHERE user_id = %s
              AND conversation_id = %s
              AND is_muted = 1
            ''',
            (user_id, conversation_id)
        )

        muted_status = cursor.fetchone()

        if not is_updated:
            if muted_status:
                connection.commit()
                return {
                    'status': True,
                    'message': 'Conversation already muted.',
                    'result': muted_status.get('muted_until')
                }

            return {
                'status': False,
                'message': 'Invalid mute operation.',
                'result': []
            }

        connection.commit()

        return {
            'status': True,
            'message': 'Conversation muted successfully.',
            'result': muted_status.get('muted_until')
        }

    except pymysql.MySQLError:
        if connection is not None:
            connection.rollback()
        logging.exception('Database error while muting conversation.')
        raise

    except Exception:
        if connection is not None:
            connection.rollback()
        logging.exception('Application error while muting conversation.')
        raise

    finally:
        if cursor is not None:
            cursor.close()

        if connection is not None:
            connection.close()


# unmute conversation


def unmute_conversation(user_id: int, conversation_id: int):
    connection = None
    cursor = None

    try:
        connection = connect_db()
        cursor = connection.cursor()

        # Verify conversation membership
        cursor.execute(
            '''
            SELECT conversation_id, user_id
            FROM conversation_participants
            WHERE conversation_id = %s AND user_id = %s
            ''',
            (conversation_id, user_id)
        )

        is_exist = cursor.fetchone()

        if not is_exist:
            return {
                'status': False,
                'message': 'Conversation not found.',
                'result': []
            }

        # Mute conversation for this user only
        cursor.execute(
            '''
            UPDATE conversation_participants
            SET is_muted = 0, muted_until = NULL
            WHERE user_id = %s
              AND conversation_id = %s
              AND is_muted = 1
            ''',
            (user_id, conversation_id)
        )

        is_updated = cursor.rowcount

        # Verify mute status
        cursor.execute(
            '''
            SELECT is_muted, muted_until
            FROM conversation_participants
            WHERE user_id = %s
              AND conversation_id = %s
              AND is_muted = 0
            ''',
            (user_id, conversation_id)
        )

        muted_status = cursor.fetchone()

        if not is_updated:
            if muted_status:
                connection.commit()
                return {
                    'status': True,
                    'message': 'Conversation already unmuted.',
                    'result': muted_status.get('muted_until')
                }

            return {
                'status': False,
                'message': 'Invalid unmute operation.',
                'result': []
            }

        connection.commit()

        return {
            'status': True,
            'message': 'Conversation unmuted successfully.',
            'result': muted_status.get('muted_until')
        }

    except pymysql.MySQLError:
        if connection is not None:
            connection.rollback()
        logging.exception('Database error while unmuting conversation.')
        raise

    except Exception:
        if connection is not None:
            connection.rollback()
        logging.exception('Application error while unmuting conversation.')
        raise

    finally:
        if cursor is not None:
            cursor.close()

        if connection is not None:
            connection.close()
