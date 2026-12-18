import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ChevronRight, RotateCw, Search, Users, X } from "lucide-react";
import { apiRequest } from "../api/apiClient";
import LeftSidebar from "./pages/left_sidebar";
import Nav from "./pages/nav";

const CARD = "rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_18px_rgba(30,41,59,0.03)]";

function Avatar({ src, name }) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-12 w-12 shrink-0 rounded-full bg-slate-100 object-cover ring-1 ring-slate-200 sm:h-14 sm:w-14"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-lg font-semibold text-indigo-700 ring-1 ring-indigo-100 sm:h-14 sm:w-14"
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

function LoadingList() {
  return (
    <div role="status">
      <span className="sr-only">Searching users...</span>
      <ul className="space-y-3" aria-hidden="true">
        {[0, 1, 2, 3].map((item) => (
          <li key={item} className={`${CARD} flex items-center gap-4 p-4 motion-safe:animate-pulse`}>
            <span className="h-12 w-12 shrink-0 rounded-full bg-slate-100 sm:h-14 sm:w-14" />
            <span className="flex-1 space-y-2.5">
              <span className="block h-3.5 w-1/3 rounded-full bg-slate-100" />
              <span className="block h-3 w-2/3 rounded-full bg-slate-100" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StateCard({ icon: Icon, title, description, tone = "indigo", children }) {
  const toneClass = tone === "rose" ? "bg-rose-50 text-rose-600" : "bg-indigo-50 text-indigo-600";

  return (
    <div className={`${CARD} px-6 py-12 text-center sm:py-14`}>
      <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${toneClass}`}>
        <Icon size={24} aria-hidden="true" />
      </span>
      <p className="mt-4 text-base font-semibold text-slate-900">{title}</p>
      <p className="mx-auto mt-1 max-w-sm break-words text-sm text-slate-500">{description}</p>
      {children}
    </div>
  );
}

export default function SearchUsers() {
  const [searchInput, setSearchInput] = useState("");
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const query = searchInput.trim();
  const visibleUsers = users.filter((user) => user.user_id != null);

  useEffect(() => {
    if (!query) {
      return undefined;
    }

    let active = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      apiRequest(`/search_users?user_name=${encodeURIComponent(query)}`, {
        signal: controller.signal,
      })
        .then((data) => {
          const results = Array.isArray(data) ? data : data?.result;
          if (!Array.isArray(results)) {
            throw new Error("The search response was not in the expected format.");
          }
          if (active) setUsers(results);
        })
        .catch((loadError) => {
          if (active) {
            console.error("Failed to search users:", loadError);
            setUsers([]);
            setError(loadError.message || "Unable to search users.");
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [query, retryCount]);

  const updateSearch = (nextInput) => {
    const nextQuery = nextInput.trim();
    setSearchInput(nextInput);

    if (!nextQuery) {
      setUsers([]);
      setError("");
      setLoading(false);
    } else if (nextQuery !== query) {
      setUsers([]);
      setError("");
      setLoading(true);
    }
  };

  const handleRetry = () => {
    setError("");
    setLoading(true);
    setRetryCount((count) => count + 1);
  };

  let content;
  if (!query) {
    content = (
      <StateCard
        icon={Search}
        title="Enter a username to start searching"
        description="Matching ThoughtBook members will appear here."
      />
    );
  } else if (loading) {
    content = <LoadingList />;
  } else if (error) {
    content = (
      <div role="alert">
        <StateCard icon={AlertCircle} title="Search didn't work" description={error} tone="rose">
          <button
            type="button"
            onClick={handleRetry}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200 active:scale-95"
          >
            <RotateCw size={15} aria-hidden="true" />
            Try again
          </button>
        </StateCard>
      </div>
    );
  } else if (visibleUsers.length === 0) {
    content = (
      <StateCard
        icon={Users}
        title="No users found"
        description={`Nothing matched "${query}". Try another username.`}
      />
    );
  } else {
    content = (
      <>
        <p className="mb-3 px-1 text-xs font-medium text-slate-500">
          {visibleUsers.length} {visibleUsers.length === 1 ? "member" : "members"} found
        </p>
        <ul className="space-y-3">
          {visibleUsers.map((user) => {
            const userName = user.user_name || "ThoughtBook member";

            return (
              <li key={user.user_id}>
                <Link
                  to={`/profile/${encodeURIComponent(user.user_id)}`}
                  className={`${CARD} group flex items-center gap-4 p-4 transition duration-200 hover:border-indigo-200 hover:shadow-[0_8px_24px_rgba(30,41,59,0.08)] focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-100 motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0`}
                >
                  <Avatar
                    key={user.user_profile_pic}
                    src={user.user_profile_pic}
                    name={userName}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-slate-900 transition-colors group-hover:text-indigo-700">
                      {userName}
                    </span>
                    {user.bio ? (
                      <span className="mt-1 line-clamp-2 break-words text-sm leading-relaxed text-slate-500">
                        {user.bio}
                      </span>
                    ) : null}
                  </span>
                  <ChevronRight
                    size={18}
                    aria-hidden="true"
                    className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-600"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  return (
    <div className="min-h-dvh bg-[#f7f8fc] text-slate-900">
      <Nav />
      <div className="mx-auto flex h-[calc(100dvh-64px)] max-w-[1600px]">
        <LeftSidebar heightClass="h-full" activeItem="Search users" />
        <main className="min-w-0 flex-1 overflow-y-auto px-4 pb-10 sm:px-7 lg:px-10">
          <div className="mx-auto max-w-[680px]">
            <header className="pt-6 sm:pt-8">
              <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-indigo-600">
                Find your people
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                Search users
              </h1>
              <p className="mt-2 text-sm text-slate-500">Find ThoughtBook members by username.</p>
            </header>

            <div className="sticky top-0 z-10 bg-[#f7f8fc]/95 py-4 backdrop-blur">
              <div className="relative">
                <Search
                  size={18}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(event) => updateSearch(event.target.value)}
                  placeholder="Search usernames..."
                  aria-label="Search users by username"
                  aria-controls="search-results"
                  className="w-full rounded-full border border-slate-200 bg-white py-3.5 pl-12 pr-12 text-base shadow-[0_4px_18px_rgba(30,41,59,0.04)] outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-300 focus:ring-4 focus:ring-indigo-50 sm:text-sm [&::-webkit-search-cancel-button]:appearance-none"
                />
                {searchInput ? (
                  <button
                    type="button"
                    onClick={() => updateSearch("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>

            <section id="search-results" aria-live="polite">
              {content}
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}