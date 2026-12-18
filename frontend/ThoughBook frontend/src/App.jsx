
import { lazy, Suspense } from "react"
import FrontPage from "./components/pages/user_profile"
import LoginPage from "./components/pages/loginPage"
import { BrowserRouter, Navigate, Routes, Route } from 'react-router-dom'
import Dashboard from "./components/pages/user_feed"
import EditProfile from "./components/pages/editProfile"
import ThoughtbookSays from "./components/admin/toughtbook_says"
import AdminUnauthorized from "./components/pages/not_authorize"
import AdminProtectedRoute from "./components/admin/AdminProtectedRoutes"
import PublicProfilePage from "./components/pages/public_profile"
import FollowRequestsPage from "./components/follow/FollowRequestsPage"
import { FollowProvider } from "./components/follow/FollowContext"
import SearchUsers from "./components/search_users"
import NotificationsPage from "./components/pages/notifications"
import MessageToast from "./components/messaging/MessageToast"
import { useAuth } from "./components/context/AuthContext"
import { Analytics } from '@vercel/analytics/react'
const MessagingPage = lazy(() => import("./components/messaging/MessagingPage"))

function App() {
  const auth = useAuth()
  const currentUser = auth?.user?.user ?? auth?.user
  const currentUserId = currentUser?.USER_ID ?? currentUser?.user_id

  return (
    <BrowserRouter>
      <FollowProvider>
        <MessageToast key={String(currentUserId ?? "anonymous")} />
        <Routes>

          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/profile" element={<FrontPage />} />
          <Route path="/profile/:userId" element={<PublicProfilePage />} />
          <Route path="/search" element={<SearchUsers />} />
          <Route path="/follow-requests" element={<FollowRequestsPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route
            path="/messages"
            element={
              <Suspense
                fallback={
                  <div
                    className="flex min-h-dvh items-center justify-center bg-[#f7f8fc] text-sm text-slate-500"
                    role="status"
                  >
                    Loading messages…
                  </div>
                }
              >
                <MessagingPage />
              </Suspense>
            }
          />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/userfeed" element={<Dashboard />} />
          <Route path="/edit_profile" element={<EditProfile />} />
          <Route element={<AdminProtectedRoute />}>
            <Route
              path="/thought_says"
              element={<ThoughtbookSays />}
            />
          </Route>
          <Route path="/unauthorized" element={<AdminUnauthorized />} />


        </Routes>
        <Analytics />
      </FollowProvider>

    </BrowserRouter>

  )
}

export default App
