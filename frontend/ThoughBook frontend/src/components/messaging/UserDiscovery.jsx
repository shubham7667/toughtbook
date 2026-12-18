import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  LoaderCircle,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";
import { searchUsers } from "../../api/messagingApi";
import { useAuth } from "../context/AuthContext";

function UserAvatar({ user }) {
  const [imageFailed, setImageFailed] = useState(false);
  const userName =
    typeof user.user_name === "string" ? user.user_name.trim() : "";
  const profilePicture =
    typeof user.user_profile_pic === "string" &&
    user.user_profile_pic.trim()
      ? user.user_profile_pic
      : null;

  return (
    <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">
      {userName.charAt(0).toUpperCase() || "?"}
      {profilePicture && !imageFailed && (
        <img
          src={profilePicture}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setImageFailed(true)}
        />
      )}
    </span>
  );
}

function DiscoveryState({ icon: Icon, title, description, children }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
        <Icon aria-hidden="true" size={21} />
      </span>
      <p className="mt-4 text-sm font-semibold text-slate-800">{title}</p>
      <p className="mt-1 max-w-xs break-words text-sm text-slate-500">
        {description}
      </p>
      {children}
    </div>
  );
}

export default function UserDiscovery({
  onClose,
  onSelectUser,
  selectionPending = false,
  selectionPendingUserId,
  selectionError,
  onRetrySelection,
}) {
  const auth = useAuth();
  const currentUser = auth?.user?.user ?? auth?.user;
  const currentUserId = currentUser?.USER_ID ?? currentUser?.user_id;
  const [searchInput, setSearchInput] = useState("");
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const latestRequestRef = useRef(0);
  const query = searchInput.trim();

  useEffect(() => {
    if (!query) {
      return undefined;
    }

    let active = true;
    const requestId = ++latestRequestRef.current;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      try {
        const response = await searchUsers(query, {
          signal: controller.signal,
        });
        if (!active || requestId !== latestRequestRef.current) return;
        if (
          !Array.isArray(response?.result) ||
          response.result.some(
            (user) =>
              !user ||
              user.user_id == null,
          )
        ) {
          throw new Error("The user search response was not in the expected format.");
        }

        setUsers(
          response.result.filter(
            (user) =>
              currentUserId == null ||
              String(user.user_id) !== String(currentUserId),
          ),
        );
        setError("");
      } catch (requestError) {
        if (
          active &&
          requestId === latestRequestRef.current &&
          requestError.name !== "AbortError"
        ) {
          console.error("Failed to search users for messaging:", requestError);
          setUsers([]);
          setError(requestError.message || "Unable to search users.");
        }
      } finally {
        if (active && requestId === latestRequestRef.current) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [currentUserId, query, retryCount]);

  const updateSearch = (value) => {
    latestRequestRef.current += 1;
    setSearchInput(value);
    setUsers([]);
    setError("");
    setLoading(Boolean(value.trim()));
  };

  const retrySearch = () => {
    setError("");
    setLoading(true);
    setRetryCount((count) => count + 1);
  };

  let content;
  if (!query) {
    content = (
      <DiscoveryState
        icon={Search}
        title="Find someone to message"
        description="Search by username to find ThoughtBook members."
      />
    );
  } else if (loading) {
    content = (
      <div
        className="flex flex-1 items-center justify-center gap-2 text-sm text-slate-500"
        role="status"
      >
        <LoaderCircle aria-hidden="true" className="animate-spin" size={18} />
        Searching users…
      </div>
    );
  } else if (error) {
    content = (
      <DiscoveryState
        icon={Users}
        title="User search failed"
        description={error}
      >
        <button
          type="button"
          onClick={retrySearch}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200"
        >
          <RefreshCw aria-hidden="true" size={15} />
          Try again
        </button>
      </DiscoveryState>
    );
  } else if (users.length === 0) {
    content = (
      <DiscoveryState
        icon={Users}
        title="No users found"
        description={`No ThoughtBook members matched "${query}".`}
      />
    );
  } else {
    content = (
      <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
        {users.map((user) => {
          const userName =
            typeof user.user_name === "string" && user.user_name.trim()
              ? user.user_name.trim()
              : "Username unavailable";
          const userContent = (
            <>
              <UserAvatar
                key={`${user.user_id}:${user.user_profile_pic ?? ""}`}
                user={user}
              />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">
                {userName}
              </span>
            </>
          );

          return (
            <li key={String(user.user_id)}>
              {onSelectUser ? (
                <button
                  type="button"
                  onClick={() => onSelectUser(user)}
                  disabled={selectionPending}
                  aria-busy={
                    selectionPending &&
                    String(selectionPendingUserId) === String(user.user_id)
                  }
                  className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 disabled:cursor-wait disabled:opacity-70"
                >
                  {userContent}
                  {selectionPending &&
                    String(selectionPendingUserId) ===
                      String(user.user_id) && (
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-indigo-600">
                        <LoaderCircle
                          aria-hidden="true"
                          className="animate-spin"
                          size={15}
                        />
                        Opening…
                      </span>
                    )}
                </button>
              ) : (
                <div className="flex items-center gap-3 px-5 py-3.5">
                  {userContent}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <section
      aria-label="Find users to message"
      className="flex h-full min-h-0 flex-col overflow-hidden bg-white"
    >
      <header className="border-b border-slate-200/80 px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              New Message
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Find a person by username
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={selectionPending}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <ArrowLeft aria-hidden="true" size={16} />
            Back
          </button>
        </div>
        <div className="relative mt-4">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            size={17}
          />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => updateSearch(event.target.value)}
            placeholder="Search usernames..."
            aria-label="Search users by username"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-10 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-300 focus:bg-white focus:ring-4 focus:ring-indigo-50 [&::-webkit-search-cancel-button]:appearance-none"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => updateSearch("")}
              aria-label="Clear username search"
              className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <X aria-hidden="true" size={15} />
            </button>
          )}
        </div>
      </header>
      {selectionError && (
        <div
          className="flex items-center justify-between gap-3 border-b border-rose-100 bg-rose-50 px-4 py-3"
          role="alert"
        >
          <p className="min-w-0 break-words text-sm text-rose-700">
            {selectionError}
          </p>
          <button
            type="button"
            onClick={onRetrySelection}
            disabled={selectionPending}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:cursor-wait disabled:opacity-60"
          >
            <RefreshCw aria-hidden="true" size={14} />
            Try again
          </button>
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col" aria-live="polite">
        {error ? (
          <div className="flex min-h-0 flex-1 flex-col" role="alert">
            {content}
          </div>
        ) : (
          content
        )}
      </div>
    </section>
  );
}
