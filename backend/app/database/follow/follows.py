from app.database.connection import connect_db
from fastapi import HTTPException
import pymysql
from app.database.notification_system.notification import create_notification

# 1. CREATE FOLLOW REQUEST

def create_follow(following_id: int, follower_id: int):

    if follower_id == following_id:
        raise HTTPException(
            status_code=400,
            detail="You cannot follow yourself."
        )

    connection = connect_db()
    cursor = connection.cursor()

    try:
        # Check whether target user exists and get profile privacy
        cursor.execute(
            """
            SELECT PRIVATE_PROFILE
            FROM user_profile
            WHERE user_id = %s
            """,
            (following_id,)
        )

        profile = cursor.fetchone()

        if not profile:
            raise HTTPException(
                status_code=404,
                detail="User not found."
            )

        # Determine follow status
        if profile["PRIVATE_PROFILE"] == 0:
            status = "accepted"

        elif profile["PRIVATE_PROFILE"] == 1:
            status = "pending"

        else:
            raise HTTPException(
                status_code=400,
                detail="Invalid profile privacy setting."
            )

        # Check existing relationship
        cursor.execute(
            """
            SELECT follow_id, status
            FROM follows
            WHERE follower_id = %s
            AND following_id = %s
            """,
            (follower_id, following_id)
        )

        existing = cursor.fetchone()

        if existing:

            if existing["status"] == "accepted":
                raise HTTPException(
                    status_code=400,
                    detail="You are already following this user."
                )

            if existing["status"] == "pending":
                raise HTTPException(
                    status_code=400,
                    detail="Follow request is already pending."
                )

        # Create relationship
        cursor.execute(
            """
            INSERT INTO follows (
                follower_id,
                following_id,
                status
            )
            VALUES (%s, %s, %s)
            """,
            (follower_id, following_id, status)
        )

        #  notification
        follow_id = cursor.lastrowid
        if status == 'accepted':
            notification_type = 'new_follower'
        elif status == 'pending':
            notification_type = 'follow_request'

        create_notification(
            following_id,
            follower_id,
            follow_id,
            cursor,
            notification_type,
            "follow",
        )

        connection.commit()

        return {
            "message": (
                "User followed successfully."
                if status == "accepted"
                else "Follow request sent successfully."
            ),
            "follow_id": cursor.lastrowid,
            "status": status
        }

    except HTTPException:
        connection.rollback()
        raise

    except pymysql.IntegrityError as error:
        connection.rollback()

        if error.args and error.args[0] == 1062:
            raise HTTPException(
                status_code=409,
                detail="A follow relationship already exists."
            )

        raise HTTPException(
            status_code=500,
            detail="Database integrity error."
        )

    except pymysql.MySQLError:
        connection.rollback()

        raise HTTPException(
            status_code=500,
            detail="Database error while creating follow request."
        )

    finally:
        cursor.close()
        connection.close()


# 2. UNFOLLOW USER

def create_unfollow(follower_id: int, following_id: int):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            """
            DELETE FROM follows
            WHERE follower_id = %s
            AND following_id = %s
            AND status = 'accepted'
            """,
            (follower_id, following_id)
        )

        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=404,
                detail="You are not following this user."
            )

        connection.commit()

        return {
            "message": "User unfollowed successfully."
        }

    except HTTPException:
        connection.rollback()
        raise

    except pymysql.MySQLError:
        connection.rollback()

        raise HTTPException(
            status_code=500,
            detail="Database error while unfollowing user."
        )

    finally:
        cursor.close()
        connection.close()


# 3. GET FOLLOW STATUS

def get_follow_status(follower_id: int, following_id: int):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            """
            SELECT status
            FROM follows
            WHERE follower_id = %s
            AND following_id = %s
            """,
            (follower_id, following_id)
        )

        relationship = cursor.fetchone()

        if not relationship:
            return "follow"

        if relationship["status"] == "accepted":
            return "following"

        if relationship["status"] == "pending":
            return "requested"

        return "follow"

    except pymysql.MySQLError:
        raise HTTPException(
            status_code=500,
            detail="Database error while checking follow status."
        )

    finally:
        cursor.close()
        connection.close()


# 4. GET FOLLOWERS

def get_followers(user_id: int):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            """
            SELECT
                follows.follower_id,
                users.user_name,
                users.user_profile_pic,
                current_relationship.status AS current_user_status
            FROM follows
            INNER JOIN users
                ON users.user_id = follows.follower_id
            LEFT JOIN follows AS current_relationship
                ON current_relationship.follower_id = %s
                AND current_relationship.following_id = follows.follower_id
            WHERE follows.following_id = %s
            AND follows.status = 'accepted'
            ORDER BY follows.follow_id DESC
            """,
            (user_id, user_id)
        )

        return cursor.fetchall()

    except pymysql.MySQLError:
        raise HTTPException(
            status_code=500,
            detail="Database error while fetching followers."
        )

    finally:
        cursor.close()
        connection.close()


# 5. GET FOLLOWING

def get_following(user_id: int):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            """
            SELECT
                follows.following_id,
                users.user_name,
                users.user_profile_pic
            FROM follows
            INNER JOIN users
                ON users.user_id = follows.following_id
            WHERE follows.follower_id = %s
            AND follows.status = 'accepted'
            ORDER BY follows.follow_id DESC
            """,
            (user_id,)
        )

        return cursor.fetchall()

    except pymysql.MySQLError:
        raise HTTPException(
            status_code=500,
            detail="Database error while fetching following users."
        )

    finally:
        cursor.close()
        connection.close()


# 6. FOLLOWER COUNT

def follower_count(user_id: int):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            """
            SELECT COUNT(*) AS follower_count
            FROM follows
            WHERE following_id = %s
            AND status = 'accepted'
            """,
            (user_id,)
        )

        result = cursor.fetchone()

        return result["follower_count"]

    except pymysql.MySQLError:
        raise HTTPException(
            status_code=500,
            detail="Database error while counting followers."
        )

    finally:
        cursor.close()
        connection.close()


# 7. FOLLOWING COUNT

def following_count(user_id: int):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            """
            SELECT COUNT(*) AS following_count
            FROM follows
            WHERE follower_id = %s
            AND status = 'accepted'
            """,
            (user_id,)
        )

        result = cursor.fetchone()

        return result["following_count"]

    except pymysql.MySQLError:
        raise HTTPException(
            status_code=500,
            detail="Database error while counting following users."
        )

    finally:
        cursor.close()
        connection.close()


# 8. GET PENDING FOLLOW REQUESTS

def get_pending_request(following_id: int):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            """
            SELECT
                follows.follow_id,
                follows.follower_id,
                follows.following_id,
                users.user_name,
                users.user_profile_pic
            FROM follows
            INNER JOIN users
                ON users.user_id = follows.follower_id
            WHERE follows.following_id = %s
            AND follows.status = 'pending'
            ORDER BY follows.follow_id DESC
            """,
            (following_id,)
        )

        return cursor.fetchall()

    except pymysql.MySQLError:
        raise HTTPException(
            status_code=500,
            detail="Database error while fetching pending requests."
        )

    finally:
        cursor.close()
        connection.close()


# 9. ACCEPT FOLLOW REQUEST

def accept_follow_request(follow_id: int, current_user_id: int):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        # Lock the request while processing it
        cursor.execute(
            """
            SELECT follow_id, following_id, follower_id,status
            FROM follows
            WHERE follow_id = %s
            FOR UPDATE
            """,
            (follow_id,)
        )

        request = cursor.fetchone()

        if not request:
            raise HTTPException(
                status_code=404,
                detail="Follow request not found."
            )

        # Authorization check
        if request["following_id"] != current_user_id:
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to accept this request."
            )

        if request["status"] != "pending":
            raise HTTPException(
                status_code=400,
                detail="This request is no longer pending."
            )

        # Accept request
        cursor.execute(
            """
            UPDATE follows
            SET status = 'accepted'
            WHERE follow_id = %s
            AND status = 'pending'
            """,
            (follow_id,)
        )

        if cursor.rowcount != 1:
            raise HTTPException(
                status_code=409,
                detail="Follow request could not be accepted."
            )

        # create notification
        create_notification(request['follower_id'],request['following_id'],request['follow_id'],cursor,notification_type='follow_accepted',entity_type='follow')

        connection.commit()

        return {
            "message": "Follow request accepted successfully.",
            "_notification_recipient_id": request["follower_id"]
        }

    except HTTPException:
        connection.rollback()
        raise

    except pymysql.MySQLError:
        connection.rollback()

        raise HTTPException(
            status_code=500,
            detail="Database error while accepting follow request."
        )

    finally:
        cursor.close()
        connection.close()


# 10. REJECT FOLLOW REQUEST


def reject_follow_request(follow_id: int, current_user_id: int):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        # Lock the request while processing it
        cursor.execute(
            """
            SELECT follow_id, following_id, status
            FROM follows
            WHERE follow_id = %s
            FOR UPDATE
            """,
            (follow_id,)
        )

        request = cursor.fetchone()

        if not request:
            raise HTTPException(
                status_code=404,
                detail="Follow request not found."
            )

        # Authorization check
        if request["following_id"] != current_user_id:
            raise HTTPException(
                status_code=403,
                detail="You are not authorized to reject this request."
            )

        if request["status"] != "pending":
            raise HTTPException(
                status_code=400,
                detail="This request is no longer pending."
            )

        # Delete pending request
        cursor.execute(
            """
            DELETE FROM follows
            WHERE follow_id = %s
            AND status = 'pending'
            """,
            (follow_id,)
        )

        if cursor.rowcount != 1:
            raise HTTPException(
                status_code=409,
                detail="Follow request could not be rejected."
            )

        connection.commit()

        return {
            "message": "Follow request rejected successfully."
        }

    except HTTPException:
        connection.rollback()
        raise

    except pymysql.MySQLError:
        connection.rollback()

        raise HTTPException(
            status_code=500,
            detail="Database error while rejecting follow request."
        )

    finally:
        cursor.close()
        connection.close()

# 11. CANCEL FOLLOW REQUEST

def cancel_follow_request(follow_id: int, follower_id: int):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            """
            DELETE FROM follows
            WHERE follow_id = %s
            AND follower_id = %s
            AND status = 'pending'
            """,
            (follow_id, follower_id)
        )

        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=404,
                detail="Pending follow request not found or you are not authorized to cancel it."
            )

        connection.commit()

        return {
            "message": "Follow request cancelled successfully."
        }

    except HTTPException:
        connection.rollback()
        raise

    except pymysql.MySQLError:
        connection.rollback()

        raise HTTPException(
            status_code=500,
            detail="Database error while cancelling follow request."
        )

    finally:
        cursor.close()
        connection.close()

# Get follow requests sent by the logged-in user
def get_sent_pending_requests(follower_id: int):

    connection = connect_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            """
            SELECT
                follows.follow_id,
                follows.following_id,
                follows.status,
                users.user_name,
                users.user_profile_pic
            FROM follows
            INNER JOIN users
                ON users.user_id = follows.following_id
            WHERE follows.follower_id = %s
            AND follows.status = 'pending'
            ORDER BY follows.follow_id DESC
            """,
            (follower_id,)
        )

        return cursor.fetchall()

    except pymysql.MySQLError:
        raise HTTPException(
            status_code=500,
            detail="Database error while fetching sent follow requests."
        )

    finally:
        cursor.close()
        connection.close()
