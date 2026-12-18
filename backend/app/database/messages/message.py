import logging
from typing import Any

from fastapi import APIRouter, Depends, Path, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator
from websocket import connection_manager

from app.database.messages.messages import (
    send_message,
    get_messages,
    delete_message,
    mark_message_as_delivered,
    mark_message_as_read,
)

from ..me import get_current_user


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/messaging",
    tags=["Messaging"],
)


# --------------------------------------------------
# Database failure status mapping
# --------------------------------------------------

_DATABASE_FAILURE_STATUS_CODES = {
    "You are not a participant in this conversation.": status.HTTP_403_FORBIDDEN,
    "Other participant not found.": status.HTTP_404_NOT_FOUND,

    "message content must be string.": status.HTTP_400_BAD_REQUEST,
    "message must not be empty.": status.HTTP_400_BAD_REQUEST,
    "message length exceeded.": status.HTTP_400_BAD_REQUEST,
    "Reply target not found or unavailable.": status.HTTP_404_NOT_FOUND,
    "message insertion failed.": status.HTTP_500_INTERNAL_SERVER_ERROR,

    "no conversation found.": status.HTTP_404_NOT_FOUND,
    "Conversation not found.": status.HTTP_404_NOT_FOUND,
    "Failed to update delivery status.": status.HTTP_404_NOT_FOUND,

    "user not found.": status.HTTP_404_NOT_FOUND,
    "failed to update read_at timestamp.": status.HTTP_404_NOT_FOUND,

    "No conversation found.": status.HTTP_404_NOT_FOUND,
    "Selected message does not exist or deletion is not permitted.": (
        status.HTTP_404_NOT_FOUND
    ),
}



# Response models


class MessageActionResponse(BaseModel):
    status: bool
    message: str
    result: Any = None


class MessageListResponse(BaseModel):
    status: bool
    message: str
    result: list[dict[str, Any]]



# Request models


class SendMessageRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message_text: str = Field(min_length=1, max_length=500)
    reply_to_message_id: int | None = Field(default=None, gt=0)

    @field_validator("message_text")
    @classmethod
    def validate_message_text(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Message must not be empty.")

        if len(value) > 500:
            raise ValueError("Message cannot exceed 500 characters.")

        return value



# Error handling helpers


def _database_failure_response(db_result: dict) -> JSONResponse:
    message = db_result.get("message", "Unknown database error.")

    status_code = _DATABASE_FAILURE_STATUS_CODES.get(message)

    if status_code is None:
        logger.error("Unmapped database failure: %s", message)

        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "status": False,
                "message": "An internal server error occurred.",
                "result": None,
            },
        )

    return JSONResponse(
        status_code=status_code,
        content={
            "status": False,
            "message": message,
            "result": db_result.get("result"),
        },
    )


def _unexpected_error_response() -> JSONResponse:
    logger.exception("Unexpected error in messaging API.")

    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "status": False,
            "message": "An internal server error occurred.",
            "result": None,
        },
    )



# 1. Send message



@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=MessageActionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def send_message_route(
    payload: SendMessageRequest,
    conversation_id: int = Path(gt=0),
    current_user: dict = Depends(get_current_user),
):
    try:
        result = send_message(
            user_id=current_user["user_id"],
            conversation_id=conversation_id,
            message_text=payload.message_text,
            reply_to_message_id=payload.reply_to_message_id,
        )

        if not result["status"]:
            return _database_failure_response(result)

        message_data = result["result"]

        # Notify the recipient through WebSocket
        event = {
            "event": "new_message",
            "data": {
                "message_id": message_data["message_id"],
                "conversation_id": conversation_id,
                "sender_id": current_user["user_id"],
                "message_text": payload.message_text,
                "reply_to_message_id": payload.reply_to_message_id,
            },
        }

        try:
            await connection_manager.send_personal_json(
                message=event,
                user_id=message_data["recipient_id"],
            )
        except Exception:
            logger.exception(
                "Message saved, but WebSocket notification failed."
            )

        return {
            "status": True,
            "message": "Message sent successfully.",
            "result": {
                "message_id": message_data["message_id"],
            },
        }

    except Exception:
        return _unexpected_error_response()



# 2. Get messages


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=MessageListResponse,
)
def get_messages_route(
    conversation_id: int = Path(gt=0),
    current_user: dict = Depends(get_current_user),
):
    try:
        result = get_messages(
            user_id=current_user["user_id"],
            conversation_id=conversation_id,
        )

        if not result["status"]:
            return _database_failure_response(result)

        return {
            "status": True,
            "message": result["message"],
            "result": result["result"],
        }

    except Exception:
        return _unexpected_error_response()



# 3. Delete message


@router.delete(
    "/conversations/{conversation_id}/messages/{message_id}",
    response_model=MessageActionResponse,
)
def delete_message_route(
    conversation_id: int = Path(gt=0),
    message_id: int = Path(gt=0),
    current_user: dict = Depends(get_current_user),
):
    try:
        result = delete_message(
            user_id=current_user["user_id"],
            conversation_id=conversation_id,
            message_id=message_id,
        )

        if not result["status"]:
            return _database_failure_response(result)

        return {
            "status": True,
            "message": result["message"],
            "result": result["result"],
        }

    except Exception:
        return _unexpected_error_response()



# 4. Mark message as delivered


@router.patch(
    "/conversations/{conversation_id}/messages/{message_id}/delivered",
    response_model=MessageActionResponse,
)
def mark_message_as_delivered_route(
    conversation_id: int = Path(gt=0),
    message_id: int = Path(gt=0),
    current_user: dict = Depends(get_current_user),
):
    try:
        result = mark_message_as_delivered(
            user_id=current_user["user_id"],
            conversation_id=conversation_id,
            message_id=message_id,
        )

        if not result["status"]:
            return _database_failure_response(result)

        return {
            "status": True,
            "message": result["message"],
            "result": result["result"],
        }

    except Exception:
        return _unexpected_error_response()



# 5. Mark message as read
#

@router.patch(
    "/conversations/{conversation_id}/messages/{message_id}/read",
    response_model=MessageActionResponse,
)
def mark_message_as_read_route(
    conversation_id: int = Path(gt=0),
    message_id: int = Path(gt=0),
    current_user: dict = Depends(get_current_user),
):
    try:
        result = mark_message_as_read(
            conversation_id=conversation_id,
            user_id=current_user["user_id"],
            message_id=message_id,
        )

        if not result["status"]:
            return _database_failure_response(result)

        return {
            "status": True,
            "message": result["message"],
            "result": result["result"],
        }

    except Exception:
        return _unexpected_error_response()