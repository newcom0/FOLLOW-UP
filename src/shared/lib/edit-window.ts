// How long a person may change what they wrote (Yasser, 14 December 2026: "all people can edit their messages or
// comments and delete them, but after 1 hour of writing they should not be able to"). Used by the chat and the task
// comments, on the screen and in the demo backend; the real server must keep the same rule (docs/backend.md).

export const EDIT_WINDOW_MINUTES = 60;

/** Is it still inside the hour after it was written? */
export function withinEditWindow(createdAt: string, now = Date.now()) {
  const age = now - Date.parse(createdAt);
  return age >= 0 && age < EDIT_WINDOW_MINUTES * 60_000;
}

/** Whole minutes left to change it (0 when the hour is over), for "you can change it for 12 more minutes". */
export function editMinutesLeft(createdAt: string, now = Date.now()) {
  const left = EDIT_WINDOW_MINUTES * 60_000 - (now - Date.parse(createdAt));
  return left > 0 ? Math.ceil(left / 60_000) : 0;
}
