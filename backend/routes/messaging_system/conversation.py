import logging
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Path, Response, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from app.database.messages.messages import (
    archive_conversation,
    create_conversations,
    get_conversations,
    mute_conversation,
    unarchive_conversation,
    unmute_conversation,
)
from ..me import get_current_user


router = APIRouter()
logger = logging.getLogger(__name__)

_DATABASE_FAILURE_STATUS_CODES = {
    "Self conversation.": status.HTTP_400_BAD_REQUEST,
    "User not found.": status.HTTP_404_NOT_FOUND,
    "Conversation not found.": status.HTTP_404_NOT_FOUND,
    "Invalid archive operation.": status.HTTP_400_BAD_REQUEST,
    "Invalid unarchive operation.": status.HTTP_400_BAD_REQUEST,
    "Invalid mute operation.": status.HTTP_400_BAD_REQUEST,
    "Invalid unmute operation.": status.HTTP_400_BAD_REQUEST,
}


class CreateConversationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    user_id: int = Field(gt=0)


class CreateConversationResponse(BaseModel):
    status: bool
    message: str
    result: int | list[Any]


class ConversationListResponse(BaseModel):
    status: bool
    message: str
    result: list[dict[str, Any]]


class ConversationActionResponse(BaseModel):
    status: bool
    message: str
    result: datetime | None | list[Any] = None


def _database_failure_response(
    database_response: dict[str, Any],
) -> JSONResponse:
    message = database_response["message"]
    response_status = _DATABASE_FAILURE_STATUS_CODES.get(message)

    if response_status is None:
        logger.error(
            "Unmapped database failure message from messaging route: %r",
            message,
        )
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "status": False,
                "message": "An unexpected error occurred while processing the conversation request.",
                "result": [],
            },
        )

    return JSONResponse(
        status_code=response_status,
        content={
            "status": False,
            "message": message,
            "result": database_response["result"],
        },
    )


def _unexpected_error_response(action: str, user_id: int) -> JSONResponse:
    logger.exception(
        "Unexpected error while %s. User ID: %s",
        action,
        user_id,
    )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "status": False,
            "message": "An unexpected error occurred while processing the conversation request.",
            "result": [],
        },
    )


@router.post(
    "/messaging/conversations",
    response_model=CreateConversationResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_conversation_route(
    request_data: CreateConversationRequest,
    response: Response,
    current_user=Depends(get_current_user),
):
    current_user_id = current_user["USER_ID"]
    other_user_id = request_data.user_id

    if current_user_id == other_user_id:
        response.status_code = status.HTTP_400_BAD_REQUEST
        return CreateConversationResponse(
            status=False,
            message="You cannot create a conversation with yourself.",
            result=[],
        )

    try:
        database_response = create_conversations(
            current_user_id,
            other_user_id,
        )

        if not database_response["status"]:
            return _database_failure_response(database_response)

        if database_response["message"] == "Conversation already exists.":
            response.status_code = status.HTTP_200_OK

        return CreateConversationResponse(
            status=database_response["status"],
            message=database_response["message"],
            result=database_response["result"],
        )

    except HTTPException:
        raise
    except Exception:
        return _unexpected_error_response(
            "creating conversation",
            current_user_id,
        )


@router.get(
    "/messaging/conversations",
    response_model=ConversationListResponse,
    status_code=status.HTTP_200_OK,
)
def get_conversations_route(current_user=Depends(get_current_user)):
    current_user_id = current_user["USER_ID"]

    try:
        database_response = get_conversations(current_user_id)

        if not database_response["status"]:
            return _database_failure_response(database_response)

        return ConversationListResponse(
            status=database_response["status"],
            message=database_response["message"],
            result=database_response["result"],
        )

    except HTTPException:
        raise
    except Exception:
        return _unexpected_error_response(
            "getting conversations",
            current_user_id,
        )


@router.patch(
    "/messaging/conversations/{conversation_id}/archive",
    response_model=ConversationActionResponse,
    status_code=status.HTTP_200_OK,
)
def make_archive_conversation(
    conversation_id: int = Path(gt=0),
    current_user=Depends(get_current_user),
):
    current_user_id = current_user["USER_ID"]

    try:
        database_response = archive_conversation(
            current_user_id,
            conversation_id,
        )

        if not database_response["status"]:
            return _database_failure_response(database_response)

        return ConversationActionResponse(
            status=database_response["status"],
            message=database_response["message"],
            result=database_response["result"],
        )

    except HTTPException:
        raise
    except Exception:
        return _unexpected_error_response(
            "archiving conversation",
            current_user_id,
        )


@router.patch(
    "/messaging/conversations/{conversation_id}/unarchive",
    response_model=ConversationActionResponse,
    status_code=status.HTTP_200_OK,
)
def make_unarchive_conversation(
    conversation_id: int = Path(gt=0),
    current_user=Depends(get_current_user),
):
    current_user_id = current_user["USER_ID"]

    try:
        database_response = unarchive_conversation(
            current_user_id,
            conversation_id,
        )

        if not database_response["status"]:
            return _database_failure_response(database_response)

        return ConversationActionResponse(
            status=database_response["status"],
            message=database_response["message"],
            result=database_response["result"],
        )

    except HTTPException:
        raise
    except Exception:
        return _unexpected_error_response(
            "unarchiving conversation",
            current_user_id,
        )


@router.patch(
    "/messaging/conversations/{conversation_id}/mute",
    response_model=ConversationActionResponse,
    status_code=status.HTTP_200_OK,
)
def make_mute_conversation(
    conversation_id: int = Path(gt=0),
    current_user=Depends(get_current_user),
):
    current_user_id = current_user["USER_ID"]

    try:
        database_response = mute_conversation(
            current_user_id,
            conversation_id,
        )

        if not database_response["status"]:
            return _database_failure_response(database_response)

        return ConversationActionResponse(
            status=database_response["status"],
            message=database_response["message"],
            result=database_response["result"],
        )

    except HTTPException:
        raise
    except Exception:
        return _unexpected_error_response(
            "muting conversation",
            current_user_id,
        )


@router.patch(
    "/messaging/conversations/{conversation_id}/unmute",
    response_model=ConversationActionResponse,
    status_code=status.HTTP_200_OK,
)
def make_unmute_conversation(
    conversation_id: int = Path(gt=0),
    current_user=Depends(get_current_user),
):
    current_user_id = current_user["USER_ID"]

    try:
        database_response = unmute_conversation(
            current_user_id,
            conversation_id,
        )

        if not database_response["status"]:
            return _database_failure_response(database_response)

        return ConversationActionResponse(
            status=database_response["status"],
            message=database_response["message"],
            result=database_response["result"],
        )

    except HTTPException:
        raise
    except Exception:
        return _unexpected_error_response(
            "unmuting conversation",
            current_user_id,
        )
