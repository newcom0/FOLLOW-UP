// The website decides where a notification goes (words.ts, notificationLink): a web address such as "/tasks/12",
// "/performance/4#ratings" or "/monitoring?show=requests". The phone has the same pages under the same names, so the
// address is kept, without its "#…" and "?…" parts. A page the app has no screen for yet goes to the closest one it has
// ("/bugs/3" → the bugs page, "/chat/p-3" → the chats), never to a dead end.
const PAGES = new Set([
  "/",
  "/my-tasks",
  "/dashboard",
  "/chat",
  "/announcements",
  "/teams",
  "/monitoring",
  "/requests",
  "/inbox",
  "/bugs",
  "/admin",
  "/performance",
  "/ratings",
  "/reports",
  "/notifications",
]);
const ONE_OF = /^\/(tasks|projects|announcements|teams|performance)\/\d+$/;

export function appHref(web: string): string {
  const path = web.split(/[?#]/)[0] || "/";
  if (PAGES.has(path) || ONE_OF.test(path)) return path;
  const top = `/${path.split("/")[1] ?? ""}`;
  return PAGES.has(top) ? top : "/notifications";
}
