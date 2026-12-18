import { useCallback, useEffect, useRef, useState } from "react";
import { Home as HomeIcon, PenSquare, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import Nav from "./nav";
import LeftSidebar from "./left_sidebar.jsx";
import RightSidebar from "./right_sidebar.jsx";
import FeedStories from "../feed/FeedStories";
import FeedPostCard from "../feed/FeedPostCard";
import ThoughtComposer from "../feed/ThoughtComposer";
import { getApiErrorMessage } from "../feed/apiErrors";
import { useAuth } from "../context/AuthContext";
import { getFriendsFeed } from "../../api/feedApi";
import { LIKE_UPDATED_EVENT } from "../../api/likeApi";

function PostSkeleton() {
  return (
    <div className="animate-pulse rounded-[18px] border border-slate-200/80 bg-white p-4">
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-full bg-slate-100" />
        <div className="space-y-2">
          <div className="h-3 w-28 rounded bg-slate-100" />
          <div className="h-2.5 w-16 rounded bg-slate-100" />
        </div>
      </div>
      <div className="mt-4 space-y-2.5">
        <div className="h-3 w-full rounded bg-slate-100" />
        <div className="h-3 w-5/6 rounded bg-slate-100" />
        <div className="h-3 w-2/3 rounded bg-slate-100" />
      </div>
      <div className="mt-5 h-10 rounded-xl bg-slate-50" />
    </div>
  );
}

export default function Home() {
  const auth = useAuth();
  const currentUser = auth?.user?.user ?? null;
  const [posts, setPosts] = useState([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [postsError, setPostsError] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const displayedPostIds = useRef(new Set());
  const likeUpdateRevisions = useRef(new Map());

  const rememberPosts = useCallback((nextPosts) => {
    const nextPostIds = new Set(
      nextPosts.map((post) => String(post.post_id)),
    );
    displayedPostIds.current = nextPostIds;
    likeUpdateRevisions.current = new Map(
      [...likeUpdateRevisions.current].filter(([postId]) =>
        nextPostIds.has(postId),
      ),
    );
    setPosts(nextPosts);
  }, []);

  const updatePostLikeCount = useCallback((postId, likeCount) => {
    const postKey = String(postId);
    if (!displayedPostIds.current.has(postKey)) return;

    setPosts((currentPosts) => {
      let changed = false;
      const nextPosts = currentPosts.map((post) => {
        if (String(post.post_id) !== postKey) return post;

        const currentCount = Number(post.like_count ?? post.likes_count);
        if (currentCount === likeCount) return post;

        changed = true;
        return { ...post, like_count: likeCount };
      });

      return changed ? nextPosts : currentPosts;
    });
  }, []);

  const getLikeUpdateRevision = useCallback(
    (postId) => likeUpdateRevisions.current.get(String(postId)) ?? 0,
    [],
  );

  const updateLikeCountFromApi = useCallback(
    (postId, likeCount, requestRevision) => {
      const postKey = String(postId);
      if (!displayedPostIds.current.has(postKey)) return;
      if ((likeUpdateRevisions.current.get(postKey) ?? 0) !== requestRevision) {
        return;
      }

      updatePostLikeCount(postId, likeCount);
    },
    [updatePostLikeCount],
  );

  const loadPosts = useCallback(async () => {
    try {
      rememberPosts(await getFriendsFeed());
      setPostsError("");
    } catch (loadError) {
      console.error("Failed to load thoughts:", loadError);
      setPostsError(getApiErrorMessage(loadError, "Unable to load the Friends Feed."));
    } finally {
      setPostsLoading(false);
    }
  }, [rememberPosts]);

  const handleLikeUpdated = useCallback(
    (event) => {
      const postId = Number(event.detail?.post_id);
      const likeCount = Number(event.detail?.like_count);
      if (
        !Number.isSafeInteger(postId) ||
        postId <= 0 ||
        !Number.isSafeInteger(likeCount) ||
        likeCount < 0
      ) {
        return;
      }

      const postKey = String(postId);
      if (!displayedPostIds.current.has(postKey)) return;

      const revision = likeUpdateRevisions.current.get(postKey) ?? 0;
      likeUpdateRevisions.current.set(postKey, revision + 1);
      updatePostLikeCount(postId, likeCount);
    },
    [updatePostLikeCount],
  );

  useEffect(() => {
    window.addEventListener(LIKE_UPDATED_EVENT, handleLikeUpdated);
    return () => {
      window.removeEventListener(LIKE_UPDATED_EVENT, handleLikeUpdated);
    };
  }, [handleLikeUpdated]);

  useEffect(() => {
    let active = true;
    getFriendsFeed()
      .then((nextPosts) => {
        if (active) rememberPosts(nextPosts);
      })
      .catch((loadError) => {
        if (active) {
          console.error("Failed to load thoughts:", loadError);
          setPostsError(getApiErrorMessage(loadError, "Unable to load the Friends Feed."));
        }
      })
      .finally(() => {
        if (active) setPostsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [rememberPosts]);

  const openComposer = useCallback(() => setComposerOpen(true), []);
  const closeComposer = useCallback(() => setComposerOpen(false), []);

  const retryPosts = () => {
    setPostsLoading(true);
    setPostsError("");
    loadPosts();
  };

  return (
    <div className="h-dvh overflow-hidden bg-[#f7f8fc] text-slate-900">
      <Nav />

      <div className="mx-auto flex h-[calc(100dvh-64px)] min-h-0 max-w-[1600px] overflow-hidden">
        <LeftSidebar
          heightClass="h-full"
          activeItem="Home"
          onCreatePost={openComposer}
        />

        <main className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 pb-24 pt-4 sm:px-5 lg:px-7 lg:pb-8">
          <div className="mx-auto flex max-w-[660px] flex-col gap-4">
            <header className="flex items-center justify-between gap-4 px-1">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-indigo-600">
                  A home for your thoughts
                </p>
                <h1 className="mt-0.5 text-[24px] font-semibold tracking-[-0.035em] text-slate-950">
                  Home
                </h1>
              </div>
              <button
                type="button"
                onClick={openComposer}
                className="inline-flex items-center gap-1.5 rounded-full border border-indigo-100 bg-white px-3 py-2 text-xs font-medium text-indigo-700 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50"
              >
                <PenSquare size={14} />
                <span>Write</span>
              </button>
            </header>

            <FeedStories currentUser={currentUser} />

            <section aria-labelledby="feed-heading" className="space-y-3">
              <div className="flex items-center justify-between gap-3 px-1 pt-1">
                <div>
                  <h2
                    id="feed-heading"
                    className="text-[16px] font-semibold tracking-tight text-slate-900"
                  >
                    Friends Feed
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    The latest from your circle
                  </p>
                </div>
                <span className="rounded-full bg-indigo-50/80 px-2.5 py-1 text-[11px] font-medium text-indigo-700">
                  Latest
                </span>
              </div>

              {postsLoading ? (
                <div className="space-y-4" aria-label="Loading thoughts">
                  <PostSkeleton />
                  <PostSkeleton />
                </div>
              ) : postsError ? (
                <div className="rounded-[18px] border border-rose-100 bg-white px-4 py-4">
                  <p className="text-sm text-rose-700" role="alert">{postsError}</p>
                  <button
                    type="button"
                    onClick={retryPosts}
                    className="mt-3 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    Try again
                  </button>
                </div>
              ) : posts.length ? (
                <div className="space-y-4">
                  {posts.map((post, index) => (
                    <FeedPostCard
                      key={post.post_id ?? `${post.user_id}-${index}`}
                      post={post}
                      currentUser={currentUser}
                      onLikeRequestStart={getLikeUpdateRevision}
                      onLikeCountChange={updateLikeCountFromApi}
                    />
                  ))}
                </div>
              ) : (
                <div className="flex flex-col gap-3 rounded-[16px] border border-slate-200/80 bg-white px-4 py-4 sm:flex-row sm:items-center">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                    <PenSquare size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[13px] font-semibold text-slate-900">
                      A little quiet here
                    </h3>
                    <p className="mt-0.5 text-[11px] leading-5 text-slate-500">
                      Share a thought or check back when your circle has posted.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openComposer}
                    className="self-start rounded-full bg-indigo-600 px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-100 sm:self-auto"
                  >
                    Write
                  </button>
                </div>
              )}
            </section>
          </div>
        </main>

        <RightSidebar heightClass="h-full" />
      </div>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-slate-200/80 bg-white/95 px-5 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 backdrop-blur-xl lg:hidden"
      >
        <Link
          to="/userfeed"
          aria-current="page"
          className="flex flex-col items-center gap-1 py-1 text-indigo-600"
        >
          <HomeIcon size={20} />
          <span className="text-[10px] font-semibold">Home</span>
        </Link>
        <button
          type="button"
          onClick={openComposer}

          className="flex flex-col items-center gap-1 py-1 text-slate-500 transition hover:text-indigo-600"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-200">
            <PenSquare size={17} />
          </span>
          <span className="text-[10px] font-semibold">Create</span>
        </button>
        <Link
          to="/profile"
          className="flex flex-col items-center gap-1 py-1 text-slate-500 transition hover:text-indigo-600"
        >
          <UserRound size={20} />
          <span className="text-[10px] font-semibold">Profile</span>
        </Link>
      </nav>

      {composerOpen && (
        <ThoughtComposer
          currentUser={currentUser}
          onPostCreated={loadPosts}
          onClose={closeComposer}
        />
      )}
    </div>
  );
}
