from fastapi import FastAPI
from .me import router
from .login import route as login_router
from .post_thoughts import router as thought_router
from starlette.middleware.sessions import SessionMiddleware
from fastapi.middleware.cors import CORSMiddleware
from .get_thought import router as get_post_router
import os
from dotenv import load_dotenv
from .profile import router as update_dp_router
from .edit_profile_route import router as edit_profile_router
from .admin.thoughtbook_says import router as thoughtbook_says_router
from .admin.me import router as admin_details_router
from .follows.follow_routes import router as follow_router
from .feed.feed import router as feed_router
from .stories.stories import router as story_router, public_router as public_story_router
from .notifications.notification import router as notifications_router
from contextlib import asynccontextmanager
from apscheduler.schedulers.background import BackgroundScheduler
from websocket import router as websocket_router
from app.services.story_cleanup import cleanup_expired_stories
from .like_comment.like import router as like_router
from .like_comment.comment import router as comment_router
from .messaging_system.conversation import router as conversation_router
from .messaging_system.messages import router as messaging_router
load_dotenv()

scheduler = BackgroundScheduler()


@asynccontextmanager
async def lifespan(app: FastAPI):

    scheduler.add_job(
        cleanup_expired_stories,
        trigger="interval",
        hours=1,
        id="story_cleanup",
        replace_existing=True
    )

    scheduler.start()

    yield

    scheduler.shutdown()


app = FastAPI(lifespan=lifespan)

# CORS
frontend_url = os.getenv("FRONTEND_URL", "http://localhost:5173")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        frontend_url,
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Session middleware for Google OAuth
session_secret = os.getenv("SESSION_SECRET_KEY")

app.add_middleware(
    SessionMiddleware,
    secret_key=session_secret
)

# Routes
app.include_router(router)
app.include_router(login_router)
app.include_router(thought_router)
app.include_router(get_post_router)
app.include_router(update_dp_router)
app.include_router(edit_profile_router)
app.include_router(thoughtbook_says_router)
app.include_router(admin_details_router)
app.include_router(follow_router)
app.include_router(feed_router)
app.include_router(story_router)
app.include_router(public_story_router)
app.include_router(notifications_router)
app.include_router(websocket_router)
app.include_router(like_router)
app.include_router(comment_router)
app.include_router(conversation_router)
app.include_router(messaging_router)
@app.get("/")
def home():
    return {
        "message": "hello this is home page."
    }