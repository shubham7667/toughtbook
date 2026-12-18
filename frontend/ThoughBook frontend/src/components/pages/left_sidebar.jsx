import { useNavigate } from "react-router-dom";
import {
  Bookmark,
  Compass,
  Home,
  Bell,
  UserRound,
  PenSquare,
  MessageCircle,
  Search,
  Settings,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const navItems = [
  { label: "Home", icon: Home, path: "/userfeed" },
  { label: "Search users", icon: Search, path: "/search" },
  { label: "Explore", icon: Compass, target: "feed-discovery", fallbackTarget: "stories" },
  { label: "Follow requests", icon: Bell, path: "/follow-requests" },
  { label: "Messages", icon: MessageCircle, path: "/messages" },
  { label: "Bookmarks", icon: Bookmark, comingSoon: true },
  { label: "Profile", icon: UserRound, path: "/profile" },
  { label: "Settings", icon: Settings, path: "/edit_profile" },
];

const LeftSidebar = ({
  userName,
  userHandle,
  profilePicture,
  heightClass = "h-screen",
  activeItem = "Profile",
  onCreatePost,
}) => {
  const auth = useAuth();
  const navigate = useNavigate();
  const authUser = auth?.user?.user ?? auth?.user;
  const displayName = userName ?? authUser?.USER_NAME ?? "Thoughtful writer";
  const displayHandle =
    userHandle ??
    (authUser?.USER_EMAIL_ID
      ? `@${authUser.USER_EMAIL_ID.split("@")[0]}`
      : "@yourhandle");
  const displayPicture = profilePicture ?? authUser?.USER_PROFILE_PIC;
  const userInitial = displayName.charAt(0).toUpperCase() || "U";

  const handleNavClick = (item) => {
    if (item.path) {
      navigate(item.path);
      return;
    }

    if (item.target) {
      const target = document.getElementById(item.target);
      if (target && target.offsetParent !== null) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        const fallbackTarget = document.getElementById(item.fallbackTarget);
        fallbackTarget?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };

  const handleCreatePost = () => {
    if (onCreatePost) {
      onCreatePost();
      return;
    }
    navigate("/userfeed");
  };

  return (
    <aside
      className={`hidden ${heightClass} w-[228px] shrink-0 border-r border-slate-200/80 bg-white px-3.5 py-4 lg:block`}
    >
      <div className="flex h-full flex-col">
        <nav aria-label="Main navigation" className="space-y-1">
          {navItems.map(({ label, icon: Icon, ...item }) => {
            const isActive = activeItem === label;
            const isDisabled = Boolean(item.comingSoon);

            return (
              <button
                key={label}
                type="button"
                disabled={isDisabled}
                onClick={() => handleNavClick(item)}
                aria-current={isActive ? "page" : undefined}
                title={isDisabled ? `${label} are coming soon` : label}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[12px] transition ${
                  isActive
                    ? "bg-indigo-50 font-semibold text-indigo-700"
                    : "font-medium text-slate-600 hover:bg-slate-50 hover:text-indigo-700"
                } ${
                  isDisabled
                    ? "cursor-not-allowed opacity-50 hover:bg-transparent hover:text-slate-600"
                    : ""
                }`}
              >
                <Icon size={18} strokeWidth={isActive ? 2.2 : 1.8} />
                <span className="flex-1">{label}</span>
                {isDisabled && (
                  <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                    Soon
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={handleCreatePost}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-[13px] font-semibold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700 hover:shadow-md focus:outline-none focus:ring-4 focus:ring-indigo-100"
        >
          <PenSquare size={17} />
          Create Post
        </button>

        <div className="mt-auto border-t border-slate-100 pt-4">
          <div className="flex items-center gap-3 rounded-2xl px-2 py-2">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-100 text-sm font-bold text-indigo-700 ring-2 ring-indigo-100">
              <span>{userInitial}</span>
              {displayPicture && (
                <img
                  src={displayPicture}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-slate-900">
                {displayName}
              </p>
              <p className="truncate text-[11px] text-slate-500">{displayHandle}</p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/edit_profile")}
              aria-label="Open settings"
              className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-indigo-600"
            >
              <Settings size={17} />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default LeftSidebar;
