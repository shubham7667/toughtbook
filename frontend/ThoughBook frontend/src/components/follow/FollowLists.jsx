import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Users, X } from "lucide-react";
import { getFollowers, getFollowing } from "../../api/followApi";
import FollowButton from "./FollowButton";

function FollowListDialog({ kind, onClose }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const isFollowers = kind === "followers";

  useEffect(() => {
    let active = true;
    const fetchUsers = isFollowers ? getFollowers : getFollowing;
    fetchUsers()
      .then((data) => {
        if (!Array.isArray(data)) {
          throw new Error("The follow list response was not in the expected format.");
        }
        if (active) setUsers(data);
      })
      .catch((loadError) => {
        if (active) {
          console.error(`Failed to load ${kind}:`, loadError);
          setError(loadError.message || `Unable to load ${kind}.`);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isFollowers, kind]);

  const removeIfUnfollowed = (userId) => (nextStatus) => {
    if (nextStatus === "follow" && !isFollowers) {
      setUsers((current) =>
        current.filter(
          (item) => String(item.following_id ?? item.user_id) !== String(userId),
        ),
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="follow-list-title"
      onClick={onClose}
    >
      <section
        className="flex max-h-[min(620px,85dvh)] w-full max-w-md flex-col overflow-hidden rounded-[22px] border border-slate-200 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 id="follow-list-title" className="text-base font-semibold text-slate-900">
              {isFollowers ? "Followers" : "Following"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              People in your ThoughtBook circle
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close list"
          >
            <X size={18} />
          </button>
        </header>

        <div className="min-h-40 overflow-y-auto p-3">
          {loading ? (
            <div className="space-y-3" aria-label={`Loading ${kind}`}>
              {[0, 1, 2, 3].map((item) => (
                <div key={item} className="flex items-center gap-3 rounded-xl p-2">
                  <div className="h-10 w-10 animate-pulse rounded-full bg-slate-100" />
                  <div className="h-3 w-28 animate-pulse rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl bg-rose-50 px-4 py-5 text-center text-sm text-rose-700" role="alert">
              {error}
            </div>
          ) : users.length ? (
            <ul className="space-y-1">
              {users.map((user) => {
                const userId = user.follower_id ?? user.following_id ?? user.user_id;
                const userName = user.user_name || user.USER_NAME || "ThoughtBook member";
                const picture = user.user_profile_pic || user.USER_PROFILE_PIC;
                const initialStatus = isFollowers
                  ? user.current_user_status === "accepted"
                    ? "following"
                    : user.current_user_status === "pending"
                      ? "requested"
                      : "follow"
                  : "following";
                if (userId == null) return null;

                return (
                  <li
                    key={userId}
                    className="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-slate-50"
                  >
                    <Link
                      to={`/profile/${encodeURIComponent(userId)}`}
                      onClick={onClose}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      {picture ? (
                        <img
                          src={picture}
                          alt=""
                          className="h-10 w-10 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-sm font-semibold text-indigo-700">
                          {userName.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <span className="truncate text-sm font-semibold text-slate-800">
                        {userName}
                      </span>
                    </Link>
                    <FollowButton
                      userId={userId}
                      initialStatus={initialStatus}
                      onStatusChange={removeIfUnfollowed(userId)}
                    />
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <Users size={20} />
              </span>
              <h3 className="mt-3 text-sm font-semibold text-slate-800">
                {isFollowers ? "No followers yet" : "Not following anyone yet"}
              </h3>
              <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">
                {isFollowers
                  ? "When someone follows you, they will appear here."
                  : "The people you follow will appear here."}
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export function FollowersList({ onClose }) {
  return <FollowListDialog kind="followers" onClose={onClose} />;
}

export function FollowingList({ onClose }) {
  return <FollowListDialog kind="following" onClose={onClose} />;
}
