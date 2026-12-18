
import logging
from typing import Any

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.auth.jwt import decode_jwt


router = APIRouter()
logger = logging.getLogger(__name__)


class ConnectionManager:

    def __init__(self):
        self.active_connections: dict[int, set[WebSocket]] = {}

    # Register a user's WebSocket connection
    async def connect(self, user_id: int, websocket: WebSocket):

        await websocket.accept()

        self.active_connections.setdefault(user_id, set()).add(websocket)

        logger.info("User %s connected through WebSocket", user_id)

    # Send JSON to all active connections of a specific user
    async def send_personal_json(
        self,
        message: dict[str, Any],
        user_id: int
    ):

        connections = tuple(self.active_connections.get(user_id, ()))

        for websocket in connections:

            try:
                await websocket.send_json(message)

            except (WebSocketDisconnect, RuntimeError):
                logger.warning(
                    "Removing disconnected WebSocket for user %s",
                    user_id
                )

                await self.disconnect(user_id, websocket)

    # Broadcast JSON to all connected users
    async def broadcast_json(self, message: dict[str, Any]):

        # Snapshot prevents dictionary modification during iteration
        for user_id, connections in tuple(self.active_connections.items()):

            for websocket in tuple(connections):

                try:
                    await websocket.send_json(message)

                except (WebSocketDisconnect, RuntimeError):
                    logger.warning(
                        "Removing disconnected WebSocket for user %s",
                        user_id
                    )

                    await self.disconnect(user_id, websocket)

    # Remove a specific WebSocket connection
    async def disconnect(self, user_id: int, websocket: WebSocket):

        connections = self.active_connections.get(user_id)

        if connections is None:
            return

        connections.discard(websocket)

        # Remove user entry when no connections remain
        if not connections:
            self.active_connections.pop(user_id, None)

        logger.info("WebSocket disconnected for user %s", user_id)


# Create one shared ConnectionManager instance
connection_manager = ConnectionManager()


# Existing WebSocket endpoint
@router.websocket("/ws")
async def connection(websocket: WebSocket):

    # Step 1: Get JWT cookie
    token = websocket.cookies.get("access_token")

    logger.debug(
        "WebSocket authentication token received: %s",
        bool(token)
    )

    if not token:
        await websocket.close(code=1008)
        return

    # Step 2: Decode JWT
    user = decode_jwt(token)

    if not user or "sub" not in user:
        await websocket.close(code=1008)
        return

    # Step 3: Extract user ID
    try:
        user_id = int(user["sub"])

    except (TypeError, ValueError):
        await websocket.close(code=1008)
        return

    # Step 4: Register connection
    await connection_manager.connect(user_id, websocket)

    try:
        # Step 5: Preserve existing text-based receive protocol
        while True:
            await websocket.receive_text()

    except WebSocketDisconnect:
        logger.info("User %s disconnected", user_id)

    finally:
        await connection_manager.disconnect(user_id, websocket)
