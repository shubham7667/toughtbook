import { apiRequest } from "./apiClient";

const userPath = (userId) => encodeURIComponent(userId);

export function getFollowStatus(userId) {
  return apiRequest(`/get_follow_status?following_id=${userPath(userId)}`);
}

export function sendFollowRequest(userId) {
  return apiRequest(`/${userPath(userId)}`, { method: "POST" });
}

export function unfollowUser(userId) {
  return apiRequest(`/unfollow/${userPath(userId)}`, { method: "POST" });
}

export function getSentFollowRequests() {
  return apiRequest("/get_sent_pending_requests");
}

export function cancelFollowRequest(followId) {
  return apiRequest(`/cancel_follow_request/${userPath(followId)}`, {
    method: "DELETE",
  });
}

export function getFollowers() {
  return apiRequest("/get_followers");
}

export function getFollowing() {
  return apiRequest("/get_following");
}

export function getPendingFollowRequests() {
  return apiRequest("/get_pending_request");
}

export function acceptFollowRequest(followId) {
  return apiRequest(`/accept_follow/${userPath(followId)}`, { method: "POST" });
}

export function rejectFollowRequest(followId) {
  return apiRequest(`/reject_follow/${userPath(followId)}`, { method: "POST" });
}

export function getUserFollowCounts(userId) {
  const query = `?user_id=${userPath(userId)}`;
  return Promise.all([
    apiRequest(`/follower_count${query}`),
    apiRequest(`/following_count${query}`),
  ]);
}

export function getPublicProfile(userId) {
  return apiRequest(`/public_profile/${userPath(userId)}`);
}

export function getUserProfile(userId, options = {}) {
  return apiRequest(`/user_profile/${userPath(userId)}`, options);
}

export function getUserThoughts(userId, options = {}) {
  return apiRequest(`/user_thoughts/${userPath(userId)}`, options);
}
