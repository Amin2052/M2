/**
 * Notification copy lives in `@bd/contracts` so the worker renders exactly the
 * same text the API queued. Re-exported here to keep feature imports local.
 */
export { renderNotification, type RenderedNotification } from "@bd/contracts";
