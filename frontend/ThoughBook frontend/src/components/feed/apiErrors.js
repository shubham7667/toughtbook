export function getApiErrorMessage(error, fallback) {
  if (error instanceof TypeError && error.message === "Failed to fetch") {
    return "Could not connect to ThoughtBook. Check that the backend is running and try again.";
  }

  return error?.message || fallback;
}
