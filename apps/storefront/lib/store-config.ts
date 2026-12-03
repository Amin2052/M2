/**
 * Store display name and support details are owner-supplied configuration
 * (workplan Decision D-18). They are never hard-coded brand claims.
 */
export const storeName = process.env.NEXT_PUBLIC_STORE_NAME?.trim() || "Your Store";

export const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim() || "http://localhost:4000";
