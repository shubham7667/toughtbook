import { apiRequest } from "./apiClient";

const NOTIFICATIONS_PATH = "/Notifications";

export const UNREAD_COUNT_CHANGED_EVENT =
  "thoughtbook:notifications-unread-count-changed";
export const NOTIFICATION_RECEIVED_EVENT =
  "thoughtbook:notification-received";

export function getNotifications(limit, offset, options = {}) {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  return apiRequest(
    `${NOTIFICATIONS_PATH}/get_notification/?${query.toString()}`,
    options,
  );
}

export function getUnreadNotificationCount(options = {}) {
  return apiRequest(`${NOTIFICATIONS_PATH}/unread_notifications`, options);
}

export function markNotificationRead(notificationId, options = {}) {
  const query = new URLSearchParams({
    notification_id: String(notificationId),
  });
  return apiRequest(
    `${NOTIFICATIONS_PATH}/read_one_notification?${query.toString()}`,
    { ...options, method: "PATCH" },
  );
}

export function markAllNotificationsRead(options = {}) {
  return apiRequest(`${NOTIFICATIONS_PATH}/read_all_notification`, {
    ...options,
    method: "PATCH",
  });
}

export function deleteNotification(notificationId, options = {}) {
  const query = new URLSearchParams({
    notification_id: String(notificationId),
  });
  return apiRequest(
    `${NOTIFICATIONS_PATH}/delete_notification?${query.toString()}`,
    { ...options, method: "DELETE" },
  );
}

export function parseUnreadNotificationCount(value) {
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error("The unread notification count was not in the expected format.");
  }
  return count;
}

export function publishUnreadNotificationCount(count) {
  window.dispatchEvent(
    new CustomEvent(UNREAD_COUNT_CHANGED_EVENT, {
      detail: { count },
    }),
  );
}
