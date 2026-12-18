import React, { useEffect, useState } from 'react'
import {
  Bell,
  MessageCircle,
  NotebookPen,
  Search,
} from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  getUnreadNotificationCount,
  NOTIFICATION_RECEIVED_EVENT,
  parseUnreadNotificationCount,
  UNREAD_COUNT_CHANGED_EVENT,
} from '../../api/notificationsApi'
import {
  getConversations,
  MESSAGING_CONVERSATIONS_REFRESH_EVENT,
  MESSAGING_NEW_MESSAGE_EVENT,
  MESSAGING_SOCKET_CONNECTED_EVENT,
  MESSAGING_UNREAD_COUNT_CHANGED_EVENT,
  sumUnreadMessages,
} from '../../api/messagingApi'
import { API_URL } from '../../api/apiClient'
import { useAuth } from '../context/AuthContext'

const Nav = () => {
  const [user, setUser] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [unreadMessageCount, setUnreadMessageCount] = useState(0)
  const navigate = useNavigate()
  const location = useLocation()
  const auth = useAuth()
  const authUser = auth?.user?.user ?? auth?.user
  const authUserId = authUser?.USER_ID ?? authUser?.user_id

  useEffect(() => {
    const getUser = async () => {
      try {
        const response = await fetch(`${API_URL}/me`, {
          credentials: 'include',
        })

        if (response.ok) {
          const data = await response.json()
          setUser(data.user)
        }
      } catch (error) {
        console.error('Failed to fetch user:', error)
      }
    }

    getUser()
  }, [])

  useEffect(() => {
    let active = true
    let refreshTimeout

    const refreshUnreadMessages = async () => {
      try {
        const response = await getConversations()
        if (response?.status !== true || !Array.isArray(response.result)) {
          throw new Error(
            response?.message ||
              'The conversations response was not in the expected format.',
          )
        }

        const count = sumUnreadMessages(response.result)
        if (active) setUnreadMessageCount(count)
      } catch (error) {
        if (active) {
          console.error('Failed to refresh unread messages:', error)
        }
      }
    }

    const handleUnreadCountChanged = (event) => {
      const count = Number(event.detail?.count)
      if (Number.isSafeInteger(count) && count >= 0) {
        setUnreadMessageCount(count)
      } else {
        console.error('Invalid unread message count event:', event.detail)
      }
    }

    const scheduleUnreadMessageRefresh = () => {
      if (location.pathname === '/messages') return
      window.clearTimeout(refreshTimeout)
      refreshTimeout = window.setTimeout(
        () => void refreshUnreadMessages(),
        100,
      )
    }

    window.addEventListener(
      MESSAGING_UNREAD_COUNT_CHANGED_EVENT,
      handleUnreadCountChanged,
    )
    window.addEventListener(
      MESSAGING_NEW_MESSAGE_EVENT,
      scheduleUnreadMessageRefresh,
    )
    window.addEventListener(
      MESSAGING_SOCKET_CONNECTED_EVENT,
      scheduleUnreadMessageRefresh,
    )
    window.addEventListener(
      MESSAGING_CONVERSATIONS_REFRESH_EVENT,
      scheduleUnreadMessageRefresh,
    )

    if (authUserId != null && location.pathname !== '/messages') {
      void refreshUnreadMessages()
    }

    return () => {
      active = false
      window.clearTimeout(refreshTimeout)
      window.removeEventListener(
        MESSAGING_UNREAD_COUNT_CHANGED_EVENT,
        handleUnreadCountChanged,
      )
      window.removeEventListener(
        MESSAGING_NEW_MESSAGE_EVENT,
        scheduleUnreadMessageRefresh,
      )
      window.removeEventListener(
        MESSAGING_SOCKET_CONNECTED_EVENT,
        scheduleUnreadMessageRefresh,
      )
      window.removeEventListener(
        MESSAGING_CONVERSATIONS_REFRESH_EVENT,
        scheduleUnreadMessageRefresh,
      )
    }
  }, [authUserId, location.pathname])

  useEffect(() => {
    let active = true
    let countChanged = false

    const handleUnreadCountChange = (event) => {
      try {
        countChanged = true
        setUnreadCount(parseUnreadNotificationCount(event.detail?.count))
      } catch (error) {
        console.error('Invalid unread notification count event:', error)
      }
    }
    const handleNotificationReceived = () => {
      countChanged = true
      getUnreadNotificationCount()
        .then((count) => setUnreadCount(parseUnreadNotificationCount(count)))
        .catch((error) => console.error('Failed to refresh unread notifications:', error))
    }

    window.addEventListener(UNREAD_COUNT_CHANGED_EVENT, handleUnreadCountChange)
    window.addEventListener(NOTIFICATION_RECEIVED_EVENT, handleNotificationReceived)
    getUnreadNotificationCount()
      .then((count) => {
        if (active && !countChanged) {
          setUnreadCount(parseUnreadNotificationCount(count))
        }
      })
      .catch((error) => {
        if (active) console.error('Failed to fetch unread notifications:', error)
      })

    return () => {
      active = false
      window.removeEventListener(UNREAD_COUNT_CHANGED_EVENT, handleUnreadCountChange)
      window.removeEventListener(NOTIFICATION_RECEIVED_EVENT, handleNotificationReceived)
    }
  }, [])

  const userName = user?.USER_NAME || 'Thoughtful writer'
  const userInitial = userName.charAt(0).toUpperCase()

  return (
    <header className="sticky top-0 z-10 flex min-h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 py-2 backdrop-blur sm:px-6">
      <div className="flex shrink-0 items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-700 text-white shadow-sm shadow-indigo-200">
          <NotebookPen size={18} strokeWidth={2} />
        </div>
        <span className="hidden bg-gradient-to-r from-indigo-700 to-violet-700 bg-clip-text text-[18px] font-bold tracking-[-0.035em] text-transparent sm:block">
          THOUGHTBOOK
        </span>
      </div>

      <div className="relative hidden w-full max-w-sm md:block">
        <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          placeholder="Search thoughts..."
          aria-label="Search thoughts"
          className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-9 pr-4 text-[13px] outline-none transition placeholder:text-slate-400 focus:border-indigo-300 focus:bg-white focus:ring-4 focus:ring-indigo-50"
        />
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => navigate('/messages')}
          aria-label={`Messages${unreadMessageCount ? `, ${unreadMessageCount} unread` : ''}`}
          title={unreadMessageCount ? `Messages (${unreadMessageCount} unread)` : 'Messages'}
          className="relative rounded-full p-2 text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200"
        >
          <MessageCircle size={18} />
          {unreadMessageCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute -right-1 -top-1 flex min-h-4 min-w-4 items-center justify-center rounded-full border-2 border-white bg-indigo-600 px-1 text-[9px] font-bold leading-none text-white"
            >
              {unreadMessageCount > 99 ? '99+' : unreadMessageCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => navigate('/notifications')}
          aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
          title="Notifications"
          className="relative rounded-full p-2 text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200"
        >
          <Bell size={18} />
          {unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute -right-1 -top-1 flex min-h-4 min-w-4 items-center justify-center rounded-full border-2 border-white bg-rose-500 px-1 text-[9px] font-bold leading-none text-white"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
        <div className="flex items-center gap-2">
          <div className="rounded-full bg-gradient-to-br from-indigo-600 to-violet-700 p-[2px]">
            {user?.USER_PROFILE_PIC ? (
              <img src={user.USER_PROFILE_PIC} alt={`${userName} profile`} className="h-8 w-8 rounded-full border-2 border-white object-cover" />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-indigo-50 text-xs font-semibold text-indigo-700">{userInitial}</div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}

export default Nav