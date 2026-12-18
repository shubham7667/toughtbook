import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Expand,
  LockKeyhole,
  MapPin,
  PenLine,
  RotateCw,
  X,
} from "lucide-react";
import { getUserProfile, getUserThoughts } from "../../api/followApi";
import FeedPostCard from "../feed/FeedPostCard";
import { useAuth } from "../context/AuthContext";
import FollowButton from "../follow/FollowButton";
import LeftSidebar from "./left_sidebar";
import Nav from "./nav";

const CARD = "rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_18px_rgba(30,41,59,0.03)]";

function ProfileAvatar({ src, name }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-50 text-3xl font-semibold text-indigo-700 ring-4 ring-white sm:h-32 sm:w-32 sm:text-4xl">
      {src && !failed ? (
        <img
          src={src}
          alt={`${name}'s profile`}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading profile...</span>
      <div className={`${CARD} overflow-hidden motion-safe:animate-pulse`} aria-hidden="true">
        <div className="h-28 bg-indigo-50 sm:h-36" />
        <div className="px-5 pb-6 sm:px-8">
          <div className="-mt-12 h-24 w-24 rounded-full bg-slate-100 ring-4 ring-white sm:-mt-16 sm:h-32 sm:w-32" />
          <div className="mt-4 h-6 w-44 rounded-full bg-slate-100" />
          <div className="mt-4 h-3 w-4/5 rounded-full bg-slate-100" />
          <div className="mt-2 h-3 w-3/5 rounded-full bg-slate-100" />
          <div className="mt-6 h-5 w-56 rounded-full bg-slate-100" />
        </div>
      </div>
    </div>
  );
}

function PostsSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading thoughts...</span>
      <div className="space-y-4 motion-safe:animate-pulse" aria-hidden="true">
        {[0, 1].map((item) => (
          <div key={item} className={`${CARD} p-5`}>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-slate-100" />
              <div className="h-3 w-32 rounded-full bg-slate-100" />
            </div>
            <div className="mt-5 h-3 w-full rounded-full bg-slate-100" />
            <div className="mt-2 h-3 w-2/3 rounded-full bg-slate-100" />
          </div>
        ))}
      </div>
    </div>
  );
}

function ErrorCard({ title, message, onRetry }) {
  return (
    <div className={`${CARD} px-6 py-10 text-center`} role="alert">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-rose-600">
        <AlertCircle size={24} aria-hidden="true" />
      </span>
      <p className="mt-4 text-base font-semibold text-slate-900">{title}</p>
      <p className="mt-1 break-words text-sm text-slate-500">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-5 inline-flex items-center gap-2 rounded-full bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200 active:scale-95"
      >
        <RotateCw size={15} aria-hidden="true" />
        Try again
      </button>
    </div>
  );
}

function isPrivateProfile(profile) {
  return profile.private_profile === true || Number(profile.private_profile) === 1;
}

function normalizedFollowStatus(status) {
  if (status === "accepted" || status === "following") return "following";
  if (status === "pending" || status === "requested") return "requested";
  return "follow";
}

export default function PublicProfilePage() {
  const { userId } = useParams();
  const auth = useAuth();
  const currentUser = auth?.user?.user ?? auth?.user;
  const currentUserId = currentUser?.USER_ID ?? currentUser?.user_id;
  const isOwnProfile =
    currentUserId != null && String(currentUserId) === String(userId);
  const [profileResult, setProfileResult] = useState({
    userId: null,
    profile: null,
    posts: [],
    error: "",
    postsError: "",
    postsLoading: false,
  });
  const [retryCount, setRetryCount] = useState(0);
  const [imageToView, setImageToView] = useState(null);
  const profileKey = String(userId);
  const loading = profileResult.userId !== profileKey;
  const profile = loading ? null : profileResult.profile;
  const error = loading ? "" : profileResult.error;

  useEffect(() => {
    if (!imageToView) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") setImageToView(null);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [imageToView]);

  useEffect(() => {
    if (isOwnProfile || auth?.loading || currentUserId == null) return undefined;

    let active = true;
    const controller = new AbortController();

    getUserProfile(userId, { signal: controller.signal })
      .then(async (profileData) => {
        if (!profileData || profileData.user_id == null) {
          throw new Error("The profile response was not in the expected format.");
        }

        const status = String(profileData.follow_status || "").toLowerCase();
        const canViewProfile =
          !isPrivateProfile(profileData) ||
          status === "accepted" ||
          status === "following" ||
          status === "self";

        if (active) {
          setProfileResult({
            userId: profileKey,
            profile: profileData,
            posts: [],
            error: "",
            postsError: "",
            postsLoading: canViewProfile,
          });
        }

        if (!canViewProfile) return;

        try {
          const posts = await getUserThoughts(userId, {
            signal: controller.signal,
          });
          if (!Array.isArray(posts)) {
            throw new Error("The user thoughts response was not in the expected format.");
          }
          if (active) {
            setProfileResult((current) =>
              current.userId === profileKey
                ? { ...current, posts, postsLoading: false }
                : current,
            );
          }
        } catch (postsError) {
          if (active && postsError.name !== "AbortError") {
            console.error("Failed to load user thoughts:", postsError);
            setProfileResult((current) =>
              current.userId === profileKey
                ? {
                    ...current,
                    postsLoading: false,
                    postsError:
                      postsError.message || "Unable to load this user's thoughts.",
                  }
                : current,
            );
          }
        }
      })
      .catch((loadError) => {
        if (active && loadError.name !== "AbortError") {
          console.error("Failed to load profile:", loadError);
          setProfileResult({
            userId: profileKey,
            profile: null,
            posts: [],
            error: loadError.message || "Unable to load this profile.",
            postsError: "",
            postsLoading: false,
          });
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [auth?.loading, currentUserId, isOwnProfile, profileKey, retryCount, userId]);

  const handleRetry = () => {
    setProfileResult((current) => ({ ...current, userId: null }));
    setRetryCount((count) => count + 1);
  };

  if (!auth?.loading && currentUserId == null) {
    return <Navigate to="/login" replace />;
  }
  if (isOwnProfile) return <Navigate to="/profile" replace />;

  const userName = profile?.user_name || "ThoughtBook member";
  const followStatus = normalizedFollowStatus(profile?.follow_status);
  const canViewProfile =
    profile &&
    (!isPrivateProfile(profile) ||
      followStatus === "following" ||
      profile.follow_status === "self");
  const postAuthor = profile
    ? {
        USER_NAME: profile.user_name,
        USER_PROFILE_PIC: profile.user_profile_pic,
      }
    : null;

  return (
    <div className="min-h-dvh bg-[#f7f8fc] text-slate-900">
      <Nav />
      <div className="mx-auto flex h-[calc(100dvh-64px)] max-w-[1600px]">
        <LeftSidebar heightClass="h-full" activeItem="Profile" />
        <main className="min-w-0 flex-1 overflow-y-auto px-4 pb-10 pt-4 sm:px-7 sm:pt-6 lg:px-10">
          <div className="mx-auto max-w-[680px]">
            <div className="mb-4 flex items-center gap-3">
              <Link
                to="/userfeed"
                aria-label="Back to Home"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-indigo-200 hover:text-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-100"
              >
                <ArrowLeft size={18} aria-hidden="true" />
              </Link>
              <h1 className="text-xl font-semibold tracking-tight text-slate-950">Profile</h1>
            </div>

            {loading ? (
              <ProfileSkeleton />
            ) : error ? (
              <ErrorCard title="Couldn't load this profile" message={error} onRetry={handleRetry} />
            ) : profile ? (
              <>
                <section className={`${CARD} overflow-hidden`}>
                  <div className="relative h-40 overflow-hidden bg-linear-to-br from-indigo-950 via-slate-800 to-slate-500 sm:h-56">
                    {profile.user_cover_pic ? (
                      <button
                        type="button"
                        onClick={() =>
                          setImageToView({
                            src: profile.user_cover_pic,
                            alt: `${userName}'s cover photo`,
                          })
                        }
                        aria-label={`View ${userName}'s cover photo`}
                        title="View cover photo"
                        className="group absolute inset-0 block h-full w-full cursor-zoom-in focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-white"
                      >
                        <img
                          src={profile.user_cover_pic}
                          alt=""
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                        />
                        <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-slate-950/65 px-3 py-1.5 text-xs font-medium text-white shadow-sm backdrop-blur-sm">
                          <Expand size={14} aria-hidden="true" />
                          View cover
                        </span>
                      </button>
                    ) : null}
                  </div>
                  <div className="px-5 pb-6 sm:px-8">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div className="relative z-10 -mt-12 sm:-mt-16">
                        {profile.user_profile_pic ? (
                          <button
                            type="button"
                            onClick={() =>
                              setImageToView({
                                src: profile.user_profile_pic,
                                alt: `${userName}'s profile photo`,
                              })
                            }
                            aria-label={`View ${userName}'s profile photo`}
                            title="View profile photo"
                            className="block cursor-zoom-in rounded-full focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300"
                          >
                            <ProfileAvatar
                              key={`${profile.user_id}-${profile.user_profile_pic}`}
                              src={profile.user_profile_pic}
                              name={userName}
                            />
                          </button>
                        ) : (
                          <ProfileAvatar
                            key={`${profile.user_id}-${profile.user_profile_pic}`}
                            src={profile.user_profile_pic}
                            name={userName}
                          />
                        )}
                      </div>
                      <div className="pt-3">
                        <FollowButton
                          key={profile.user_id}
                          userId={profile.user_id}
                          initialStatus={followStatus}
                          preferInitialStatus
                        />
                      </div>
                    </div>

                    <h2 className="mt-4 break-words text-2xl font-semibold tracking-tight text-slate-950">
                      {userName}
                    </h2>

                    {profile.bio ? (
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
                        {profile.bio}
                      </p>
                    ) : (
                      <p className="mt-2 text-sm text-slate-400">No bio added yet.</p>
                    )}

                    {canViewProfile && profile.location ? (
                      <p className="mt-3 flex items-center gap-1.5 text-sm text-slate-500">
                        <MapPin size={15} className="shrink-0" aria-hidden="true" />
                        {profile.location}
                      </p>
                    ) : null}

                    <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2 border-t border-slate-100 pt-4">
                      <div className="flex items-baseline gap-1.5">
                        <dt className="order-2 text-sm text-slate-500">Followers</dt>
                        <dd className="text-lg font-bold tabular-nums text-slate-900">
                          {profile.follower_count ?? "—"}
                        </dd>
                      </div>
                      <div className="flex items-baseline gap-1.5">
                        <dt className="order-2 text-sm text-slate-500">Following</dt>
                        <dd className="text-lg font-bold tabular-nums text-slate-900">
                          {profile.following_count ?? "—"}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </section>

                {canViewProfile ? (
                  <section className="mt-6">
                    <div className="mb-4 border-b border-slate-200">
                      <h2 className="-mb-px inline-block border-b-2 border-indigo-600 px-1 pb-3 text-sm font-semibold text-slate-900">
                        Thoughts
                      </h2>
                    </div>

                    {profileResult.postsLoading ? (
                      <PostsSkeleton />
                    ) : profileResult.postsError ? (
                      <ErrorCard
                        title="Couldn't load thoughts"
                        message={profileResult.postsError}
                        onRetry={handleRetry}
                      />
                    ) : profileResult.posts.length ? (
                      <div className="space-y-4">
                        {profileResult.posts.map((post, index) => (
                          <FeedPostCard
                            key={post.post_id ?? `${post.user_id}-${index}`}
                            post={post}
                            currentUser={postAuthor}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className={`${CARD} px-6 py-12 text-center`}>
                        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                          <PenLine size={22} aria-hidden="true" />
                        </span>
                        <p className="mt-4 text-base font-semibold text-slate-900">No thoughts yet</p>
                        <p className="mt-1 break-words text-sm text-slate-500">
                          {userName} hasn’t shared any thoughts.
                        </p>
                      </div>
                    )}
                  </section>
                ) : (
                  <section className={`${CARD} mt-4 px-6 py-12 text-center`}>
                    <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                      <LockKeyhole size={22} aria-hidden="true" />
                    </span>
                    <p className="mt-4 text-base font-semibold text-slate-900">This profile is private</p>
                    <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                      {followStatus === "requested"
                        ? "Your follow request is pending. Their location and thoughts are private."
                        : "Follow this member to see their location and thoughts."}
                    </p>
                  </section>
                )}
              </>
            ) : null}
          </div>
        </main>
      </div>
      {imageToView ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setImageToView(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={imageToView.alt}
            className="relative flex max-h-[92dvh] w-full max-w-5xl items-center justify-center rounded-2xl bg-slate-950 p-3 shadow-2xl sm:p-5"
          >
            <button
              type="button"
              autoFocus
              onClick={() => setImageToView(null)}
              aria-label="Close image"
              className="absolute right-3 top-3 z-10 rounded-full bg-black/55 p-2 text-white transition hover:bg-black/75 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X size={20} aria-hidden="true" />
            </button>
            <img
              src={imageToView.src}
              alt={imageToView.alt}
              className="max-h-[86dvh] max-w-full rounded-lg object-contain"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}