// Browsers reach /api through the frontend host; Node-based tests use the local API.
export const API_ORIGIN = typeof window !== "undefined" && window.location?.origin
  ? window.location.origin
  : "http://localhost:5000";
