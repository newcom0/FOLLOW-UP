# What the backend must provide

Everything the real backend has to do for the site to work as it works on the demo data.

**The reference already runs.** The site works today on a fake backend in the browser (`src/features/*/mock.ts`,
rules in `src/features/tasks/rules.ts` and `src/features/projects/counts.ts`, data in `src/mock/seed.ts`). It has the
same calls as the real one (`src/features/*/api.ts`: paths, bodies, answers; shapes in each feature's `types.ts` and
`src/shared/api/types.ts`). When something here is not
clear, the matching function there is the exact behaviour the pages expect. The unit tests
(`tests/unit/task-flow.test.ts`) list the rules one by one.

Switching the site to the backend: `NEXT_PUBLIC_USE_MOCK=false` and `NEXT_PUBLIC_API_URL=https://api…`, then rebuild.

## 0. Start here

**What the front end is:** a Next.js site built as plain files and hosted on **Cloudflare Pages**
(`docs/deploy-cloudflare.md`). It runs entirely in the browser and talks to the backend only through the calls
below, with a Bearer token. So the API must allow the site's addresses (CORS): `https://follow.newcom0.dev` and the
Cloudflare Pages preview address.

**The real server today** is `https://followapi.newcom0.dev` (since 1 January 2027; the site and the phone app both use it).
Compared with its OpenAPI on 21 November 2026, when it was at `followapi.ama8.uk`: the base `/api/v1`, Sanctum Bearer tokens, `Accept-Language`, the `{ success, data }` answer and the
error shape (`{ success: false, message, code, errors: { field: "message" } }`) all match the front end, and **73 of
the front end's 127 calls** are there (the 5 request and sharing calls, the 9 rating calls, the 2 push calls and the 6 admin console calls of 22 November, and the 3 celebration calls of 24 November are new, and so are the 15 calls of 14 December 2026: Overwatch, the morning reminder, comment and message editing, broadcast channels, the ratings log and the roles' order (with the admin-only server rules of section 11c); the 9 trial team calls of 24 November were removed on 14 December 2026, section 24). Still to build on the server (each is in its section below; the demo backend in
`src/features/<feature>/mock.ts` is the reference):

| Feature | Calls | Section |
|---|---|---|
| Group chats | `POST /chats/groups`, `PATCH /chats/:key`, `POST /chats/:key/leave` | 11 |
| Monitoring notes, requests, the CEO's inbox | `GET`/`POST /monitoring/notes` (with `share_ids`), `POST /monitoring/notes/:id/send`, `GET /ceo/inbox`, `POST /ceo/inbox/:id/answer` (with `reopen`), `GET /monitoring/report-facts` | 16 |
| Requests pass through monitoring; notes to anyone | `POST /monitoring/requests/:id/forward`, `POST /monitoring/requests/:id/answer`, `POST /monitoring/notes/:id/share`, `GET /monitoring/received`, `POST /monitoring/notes/:id/seen` | 16 |
| The CEO's advanced settings and new roles | `GET`/`PUT /ceo/advanced`, `GET /ceo/advanced/history`, `GET /site/live` | 17, 17.1 |
| Audit details | `GET /audit/:id`; `GET /audit` with `q`, `kind`, `ip`; `ip`, `user_agent`, `session_id`, `request_id` on every line | 14 |
| Quick search | `GET /search?q=` | 18 |
| Profile pictures | `PUT /me/avatar`, `DELETE /me/avatar`, `DELETE /users/:id/avatar` | 19 |
| The admin's console: sessions, security, import | `GET /admin/sessions`, `DELETE /admin/sessions/:id`, `DELETE /admin/users/:id/sessions`, `POST /admin/users/:id/unlock`, `GET /admin/security/summary`, `POST /admin/users/import` | 14.1, 14.2 |
| Passwords | `password` on `POST /admin/users` (required) and `PATCH /admin/users/:id` (optional), a `password` column in the import, `PUT /me/password`, `password_min` in `GET /site/live` | 14.5 |
| Birthdays | `birth_date` on the users calls (who sees the year), a daily job for `birthday_soon` and `birthday_today` | 20 |
| Quick ratings of teams and people, the team pages | `GET /teams/ratings/summary`, `GET /teams/:id`, `GET`/`POST /teams/:id/ratings`, `GET /people/ratings/summary`, `GET`/`POST /people/:id/ratings`, `PATCH`/`DELETE /ratings/:id` | 21 |
| Push notifications (the installed app, when it is closed) | `POST`/`DELETE /me/push-subscriptions`, sending Web Push with VAPID keys | 22 |
| Celebrations | `POST /celebrations`, `GET /me/celebrations`, `POST /celebrations/:id/seen`; the monitor's `GET`/`POST /admin/users` (14) | 23 |
| The trial mark («تجريبي») on teams and projects (it replaces the trial teams calls, which are gone) | `trial` on `Team` and `Project`, on `POST /admin/teams`, `PATCH /admin/teams/:id`, `POST /projects` and `PATCH /projects/:id`: set by the `monitor` and the `ceo` only | 2, 14, 24 |
| Overwatch on a project, the morning reminder (14 December 2026) | `PUT`/`DELETE /projects/:id/watch`, `Project.watching`, the kinds `watch_task_created`, `watch_task_done`, `daily_checkin` (a daily job at 10:00), `GET`/`PUT /notifications/checkin` | 7.1, 7.2 |
| Replies to comments; editing and deleting your own comments and messages within an hour (14 December 2026) | `parent_id` on `POST /tasks/:id/comments`, `PATCH`/`DELETE /comments/:id`, `PATCH /messages/:id`, the writer on `DELETE /messages/:id` | 2, 11 |
| Broadcast channels in chat (14 December 2026) | `POST /broadcasts`, `GET /broadcasts/discover`, `POST /broadcasts/:id/join`, `POST /broadcasts/:id/leave`, `PATCH`/`DELETE /broadcasts/:id`; the chat calls on `b-<id>` | 11f |
| The ratings page (14 December 2026) | `GET /ratings`, `praise` on ratings, seven new `reason_type` values | 21.0 |
| Comments on requests between the monitoring officer and the CEO (15 December 2026) | `POST /monitoring/notes/:id/comments`, `comments` on a request, the `note_comment` notification | 16 |
| The monitoring officer edits or deletes a request she sent the CEO (15 December 2026) | `PATCH`/`DELETE /monitoring/notes/:id`, `edited_at` on a note | 16 |
| Changing my own name (15 December 2026) | `PATCH /me {name, name_en}` | 14.5 |
| The person a task is given to moves it freely, Done included, with no approval (15 December 2026) | `POST /tasks/:id/status`: rule 6 now leaves out the assignee | 4 |
| Deleting stopped accounts (15 December 2026) | `DELETE /admin/users/:id`, `User.deleted_at`, the `user_deleted` audit action | 14 |
| A reason to cancel a task (16 December 2026) | `cancel_reason` on `POST /tasks/:id/status` (required into a cancelled status), `Task.cancel_reason` | 4 |
| When the CEO opened a note or request (16 December 2026) | `MonitorNote.ceo_seen_at`, set by the first `POST /ceo/inbox/:id/answer`, cleared by `/send` and `/forward` | 16 |
| Who moved a task to its column (16 December 2026) | `Task.moved_by` (user id), set with `moved_at` | 4 |
| The person who made a task moves, cancels and edits it (16 December 2026) | `POST /tasks/:id/status`, `PATCH /tasks/:id`, `PUT /tasks/:id/dependencies`: `created_by` allowed like a manager, for that task | 4 |
| A server's colour can be any colour (TSK-1105, 15 December 2026) | `banner` on `POST /servers` and `PATCH /servers/:id` also takes `#rrggbb` | 11b |
| Live updates (the Go service) | the WebSocket `/api/v1/ws`: `auth` first, close `4401`, six events | 25 |
| **New, 19 December 2026:** pictures and files in task comments | a new owner type `comment`: `GET`/`POST /comments/:id/attachments`, `attachments` on each `TaskComment`, files removed with their comment | 8 |
| **19 December 2026:** readable file names | a name sent percent-encoded (`%D8%AA…`) is saved decoded; `Content-Disposition` with `filename*=UTF-8''…` | 8 |
| **19 December 2026:** pictures can be copied | the CORS header on every picture address (files, profile pictures, banners, server pictures, emoji), also on signed links | 8 |
| **New, 21 December 2026:** the permissions page (TSK-1181) | `GET`/`PUT /site/roles` for the CEO, the system admin and the monitor; `read_pages` on a custom role (pages it only reads: **403 `READ_ONLY_PAGE`** on changes made there); `PATCH /admin/users/:id` takes `{ custom_role }` alone from the `monitor` | 17.2 |
| **New, 21 December 2026:** the monitor changes the leader of **any** project, the CEO too | `PATCH /projects/:id` with only `pm_id` (+ `note`) from the `monitor`: allowed on every project, not only the ones she created; she may pick an active `pm`, `lead` or the `ceo` | 6 |
| **New, 31 December 2026:** the monitor adds and removes people on **any** project | `PATCH /projects/:id` with only `member_ids` from the `monitor`: allowed on every project she sees, not only the ones she runs | 6 |
| **New, 21 December 2026:** a new job `viewer` («موظف», view only); `employee` is now called «مطوّر» (Developer) | a database change (`users.role` enum gets `viewer`); he sees what a `pm` sees, every change but chat answers 403 `VIEW_ONLY` | 2.1 |
| **New, 21 December 2026:** the monitor has the system admin's rights | `access.CanAdminister` also true for `monitor`; she never gives the job `ceo` (422) and never changes the CEO's account (403); the audit log, sessions, birth years, removing pictures and announcements as the admin | 14.0 |
| **New, 21 December 2026:** the monitor changes a member's job | `PATCH /admin/users/:id` also takes `{ role }` alone from the `monitor`: `pm`, `monitor`, `lead` or `employee`, never `ceo`/`admin`, not on the CEO, an admin or herself | 14 |
| **New, 23 December 2026:** pinned messages in the chat, like Discord (TSK-1241) | `GET /chats/:key/pins`, `PUT`/`DELETE /messages/:id/pin`, `Message.pinned`, `Message.notice`, and `pins` on `Conversation` and `Channel` (the site shows nothing about pins until `pins` is there) | 11g |
| **New, 29 December 2026:** a nudge in a private chat: the other person's screen shakes and shows an emoji (TSK-1507) | nothing required: it is an ordinary `POST /chats/:key/messages` whose body is one emoji and an unseen mark. Welcome: a limit on how often, and a longer `vibrate` in its push | 11i |
| **New, 27 December 2026:** forwarding messages and searching in one chat, like Telegram (TSK-1463) | `POST /chats/:key/forward`, `GET /chats/:key/search`, `Message.forwarded`, and `can` on `Conversation` and `Channel` (the site shows neither button until `can` names it) | 11h |
| **New, 23 December 2026:** a deleted account leaves every member list (TSK-1240); its data stays in the database | no new call: `member_ids`, `admin_ids`, `member_count`, `GET /servers/:id/members` and `GET /chats/:key/reads` skip accounts with `deleted_at` | 14 |
| **New, 27 December 2026:** the system admin's rights added to one person's own job | `users.admin_rights` (default false), on `PATCH /admin/users/:id`, `GET /admin/users`, `GET /me`, the sign-in answer and `me` in `GET /site/live`; whoever has it passes every check the `admin` passes and keeps their own job | 14.0.1 |
| **New, 22 December 2026:** one person may post announcements, whatever their job | `users.can_post_announcements`, on `PATCH /admin/users/:id`, `GET /admin/users` and `GET /me` | 9 |
| **24 December 2026:** PDF files open inside the site, with a Download button | nothing new: the CORS header that pictures already have, on every file address | 8 |
| **New, 27 December 2026:** online, idle, do not disturb and offline (TSK-1401), and my projects today (TSK-1417) | `POST /presence/beat`, `POST /presence/leave`, `PUT /presence/me`, `PUT /presence/today`; the socket event `presence`; no push to someone in `dnd` | 30 |
| **New, 27 December 2026:** the overview for the CEO, the monitor and the system admin (TSK-1400) | `GET /overview?from=`: the three histories in one list, every project's progress, the tasks in progress; the page key `overview` for custom roles | 31 |
| **19 December 2026:** every list in pages | nothing required now (the site pages on its side); `?limit`/`?offset` with a total welcome on the long lists | 27 |
| **New, 21 December 2026:** the monitor sends the CEO's answer on from her notification | `note_answered` with `queue: "monitor"` also carries `data.note_id` (the request's id). One line in `internal/monitoring/monitoring.go` (~673) | 16 |
| **19 December 2026:** the CEO's answer to a forwarded request goes back to the monitoring officer, who sends it on | `POST /monitoring/requests/:id/return`, `returned_at`/`returned_by`/`returned_reply`/`return_note`, `note_answered` with `queue: "monitor"`, the writer's view of `ceo_reply` | 16 |
| **New, 23 December 2026:** the monitoring officer sends on an answer the CEO wrote **only in the comments** | `from_ceo` and `sent_on_at` on a request's `comments`, `comment_ids` on `POST /monitoring/requests/:id/return` (no `ceo_reply` needed then). The site shows nothing new until `from_ceo` is there | 16 |
| **23 December 2026:** the reports archive takes **Excel and Word** reports too | nothing new (the server already takes them): the site now sends `format` = the file's ending, and downloads with `?download=1` | 12.1 |
| **New, 21 December 2026:** the reports archive (TSK-1178): reports with their date, and deleted reports kept 30 days | `GET`/`POST /reports/archive`, `DELETE /reports/archive/:id`, `GET /reports/archive/deleted`, `POST /reports/archive/:id/restore`, the 30-day clean-up, the `ArchivedReport` shape | 12.1 |

Also on existing calls: `Project.end` becomes **optional** (no deadline; `end: ""` on PATCH takes it away) (6, 14
December 2026); `Task` gets `moved_at`, a new task always gets a `start` day, and the task history gets the
kind `start` and the start day on `created` (4, 14 December 2026); `User` gets `avatar_url` (19), `custom_role` (17.1), `birth_date` and `birthday` (20), and `special_member`, `badge` and `banner` (21.1); `Notification` gets `team_id` and the kinds `team_rated`, `person_rated` (7, 21); the audit log gets `rating_changed`, `rating_deleted` (14); the custom roles' actions get `give_ratings` (17.1); `GET /admin/users` gets `created_at` and `GET /admin/health` gets `storage`, `storage_quota_bytes`, `backup` and `server_version` (14.3); error codes `FEATURE_OFF` (403) and
`READ_ONLY` (423) (17); `POST /projects` is allowed to the `monitor` too, who sends `pm_id` (2); `POST /chats/direct`
with the CEO as the other person is 403 for every job **except the `monitor`** (16); requests (`kind: "request"`) come from
every job except the CEO and **reach the monitoring officer first** (16, since 22 November 2026); the `pm` job is now
called «مدير القسم» / "Department manager" on every screen (the code `pm` is unchanged); `POST /messages/:id/attachments` also takes a chat **voice message** (an audio file and a
`voice` field with its length and waveform: 8, 11). The front end now calls `POST /auth/logout` when someone signs out (the server already
has it). `null` for an empty `name_en`, `phone` or `team_id` is fine: the front end treats it as empty. **Teams (14 December
2026):** `POST /admin/teams` and `PATCH /admin/teams/:id` take `member_ids` (the team's people) and are open to the
`monitor` as well as the `admin` and the `ceo` (the monitor's old "name only" limit is gone); the audit log gets the
fields `members_added` and `members_removed` (14).

**See every screen working before you build:** `npm ci`, then `NEXT_PUBLIC_USE_MOCK=true npm run dev`, open
http://localhost:3000 and sign in with any one-tap demo account (password `123456`). Each screen there is exactly
what your answers must make possible. The demo backend of a feature is `src/features/<feature>/mock.ts`: when this
document and the code disagree, the code is what the pages expect (and tell us, so we fix this document).

**Build it in this order** (each step makes a part of the site usable on the real server):

| Step | What | Sections | Then the site can… |
|---|---|---|---|
| 1 | Sign-in, `/me`, `/users`, the answer and error format, CORS | 1, 2 | sign people in |
| 2 | Projects, tasks, statuses, comments, history, the task rules | 3, 4, 5 | run the boards (the heart of the product) |
| 3 | Project setup: members, statuses, phases | 6 | set projects up |
| 4 | Notifications, made by the server on each action | 7 | tell people what happened |
| 5 | Files, announcements, bugs, chat | 8 to 11 | do the rest of the daily work |
| 6 | Dashboard and reports, performance | 12, 13 | give the management its numbers |
| 7 | Administration, the audit log, sign-in locking | 14 | run the platform |
| 8 | GitHub, monitoring notes and the CEO's inbox | 15, 16 | the extras |
| 9 | The CEO's advanced settings and what they switch | 17 | let the CEO run the rules without a developer |
| 10 | Profile pictures | 19 | let everyone put a face to their name |
| 11 | Birthdays: the field, who sees the year, the daily reminders | 20 | remind monitoring of everyone's birthday |
| 12 | Quick ratings of teams and people, the team pages | 21 | let monitoring rate any team or person, for any reason |
| 13 | Push notifications (Web Push) | 22 | reach phones while the app is closed |

**Rules that apply to everything:**
- **The server is the judge.** The menu hides what a job can't use, but the server must refuse it (**403**), and must
  answer **404** for anything a person may not see (as if it didn't exist).
- **The CEO rule** (§2): the `ceo` may see and do everything any other job can, today and in every call added later.
- Every list comes already filtered for the person. Every form's errors come per field, in Arabic and English.
- Notifications are made **by the server** as part of the action (§7). The front end never creates them.

### Every call, in one table

| § | Method | Path | Who (the `ceo` always may too) | What |
|---|---|---|---|---|
| 1 | `POST` | `/auth/login` | anyone | Sign in → `{ token, user }` |
| 1 | `POST` | `/auth/logout` | signed in | Sign out: cancel this token (the front end calls it, then forgets the token) |
| 1 | `GET` | `/me` | signed in | The signed-in person |
| 2 | `GET` | `/users` | signed in | Everyone's public profile (names, roles, teams, `avatar_url`, `birthday` "MM-DD") for pickers and avatars; the year (`birth_date`) only your own, or for the admin and the CEO (20) |
| 19 | `PUT` | `/me/avatar` | signed in (only yourself) | Set or replace my picture (`multipart/form-data`, field `file`) → the updated `User` |
| 19 | `DELETE` | `/me/avatar` | signed in (only yourself) | Remove my picture → the updated `User` |
| 19 | `DELETE` | `/users/:id/avatar` | admin, ceo | Remove someone's picture that is not appropriate → that `User` |
| 32 | `GET` | `/users/:id/profile` | signed in | Someone's profile: what they wrote about themself, their team, and their projects that this viewer sees too |
| 32 | `PATCH` | `/me/profile` | signed in (only yourself) | Change what I wrote: a few words, city, skills, links, birth date, whether colleagues see my phone |
| 5 | `GET` | `/projects` | see §2 | Projects this person may see, with counts |
| 5 | `GET` | `/projects/:id` | see §2 | One project with its statuses, phases, members |
| 6 | `POST` | `/projects` | ceo, pm, monitor | Create a project (a pm becomes its manager; the ceo and the monitor pick one) |
| 6 | `PATCH` | `/projects/:id` | its pm, ceo | Details, members, dates (changing `pm_id`: ceo only) |
| 7.1 | `PUT` | `/projects/:id/watch` | sees the project (not the admin) | Turn Overwatch on for me |
| 7.1 | `DELETE` | `/projects/:id/watch` | sees the project (not the admin) | Turn Overwatch off for me |
| 6 | `PUT` | `/projects/:id/statuses` | its pm, ceo | The project's statuses, in board order |
| 6 | `PUT` | `/projects/:id/phases` | its pm, ceo | The project's phases |
| 6 | `GET` | `/projects/:projectId/history` | see §2 | The project's setup history |
| 5 | `GET` | `/projects/:projectId/tasks` | see §2 | The board's tasks |
| 5 | `GET` | `/me/tasks` | signed in | My tasks in every project |
| 5 | `GET` | `/tasks/:id` | see §2 | One task |
| 5 | `POST` | `/projects/:projectId/tasks` | managers (§2) | Create a task |
| 5 | `PATCH` | `/tasks/:id` | managers (§2), the task's maker (§4) | Change a task |
| 5 | `PUT` | `/tasks/:id/dependencies` | managers (§2), the task's maker (§4) | The tasks it waits for (no loops) |
| 4 | `POST` | `/tasks/:id/status` | managers, assignee, participants | Move a task (a participant's Done becomes an approval request) |
| 4 | `POST` | `/tasks/:id/approval` | approvers (§2) | Approve or send back a completion |
| 5 | `GET` | `/tasks/:taskId/comments` | see §2 | Comments |
| 5 | `POST` | `/tasks/:taskId/comments` | takes part (§2) | Add a comment |
| 5 | `PATCH` | `/comments/:id` | its writer, within 60 minutes | Edit my comment (`edited_at`) |
| 5 | `DELETE` | `/comments/:id` | its writer, within 60 minutes | Delete my comment (kept as `deleted` when it has replies) |
| 5 | `GET` | `/tasks/:taskId/history` | see §2 | The task's history |
| 8 | `GET` | `/{tasks\|bugs\|projects\|messages}/:id/attachments` | sees the owner | Files |
| 8 | `POST` | `/{tasks\|bugs\|projects\|messages}/:id/attachments` | takes part | Upload one file (multipart); on a message, a voice recording with `voice` (§11) |
| 8 | `DELETE` | `/attachments/:id` | uploader, its pm, ceo | Remove a file |
| 7 | `GET` | `/notifications` | signed in | My notifications |
| 7 | `POST` | `/notifications/:id/read` | its owner | Mark one read |
| 7 | `POST` | `/notifications/read-all` | signed in | Mark all read |
| 7 | `GET` | `/notifications/preferences` | signed in | My notification choices |
| 7 | `PUT` | `/notifications/preferences` | signed in | Save them (required kinds stay on) |
| 7.2 | `GET` | `/notifications/checkin` | monitor, ceo | My morning reminder setting `{on, every_days, hour}` |
| 7.2 | `PUT` | `/notifications/checkin` | monitor, ceo | Change it |
| 22 | `POST` | `/me/push-subscriptions` | signed in | Keep this device's push address `{endpoint, keys: {p256dh, auth}, device}` (again: no change) |
| 22 | `DELETE` | `/me/push-subscriptions` | signed in | Forget this device's push address `{endpoint}` |
| 9 | `GET` | `/announcements` | signed in | Announcements, important first |
| 9 | `GET` | `/announcements/:id` | signed in | One announcement |
| 9 | `POST` | `/announcements` | ceo, admin, monitor, and people with `can_post_announcements` | Post one (everyone is told) |
| 9.2 | `PATCH` | `/announcements/:id` | its author, ceo, admin, monitor | Change one |
| 9 | `DELETE` | `/announcements/:id` | its author, ceo, admin | Remove one |
| 9 | `POST` | `/announcements/:id/seen` | signed in | I have seen it |
| 9 | `GET` | `/announcements/:id/reads` | its author, ceo, admin | Who has and hasn't seen it |
| 9.1 | `GET`, `PUT` | `/me/hidden-announcements` | signed in | The old announcements I put out of my sight |
| 9.3 | `PUT` | `/announcements/:id/vote` | signed in | My vote in its poll |
| 9.3 | `POST` | `/announcements/:id/poll/end` | its author, ceo, admin, monitor | End its poll |
| 9.3 | `GET` | `/announcements/:id/votes` | its author, ceo, admin, monitor | Who chose what |
| 9.4 | `POST` | `/announcements/media` | whoever may post, and who wrote one | Send one picture or video, before the announcement names it (not on the server yet) |
| 10 | `GET` | `/bugs?project_id=&task_id=` | see §2 | Bugs of the projects I see; one project's or one task's with the filters |
| 10 | `GET` | `/bugs/:id` | see §2 | One bug |
| 10 | `POST` | `/projects/:projectId/bugs` | takes part | Report a bug |
| 10 | `PATCH` | `/bugs/:id` | managers (§2) | Assign, severity, priority, day |
| 10 | `POST` | `/bugs/:id/status` | see §10 | Move a bug |
| 10 | `GET` | `/bugs/:id/history` | see §2 | The bug's history |
| 11 | `GET` | `/chats` | signed in | My chats (project, team, private; group chats: §11) |
| 11 | `GET` | `/chats/:key/messages` | its members | Messages, a page at a time (`?limit=30`, then `&before=<id>&limit=10` when scrolling up) |
| 11 | `POST` | `/chats/:key/messages` | its members | Send (with @mentions) |
| 11 | `POST` | `/chats/:key/read` | its members | Read up to here |
| 11e | `GET` | `/chats/:key/reads` | its members who are special members | Who has read how far (each other member's last read message) |
| 11 | `POST` | `/chats/direct` | signed in | Open a private chat with someone (only the CEO and the monitor start one with the CEO: 403) |
| 11 | `POST` | `/chats/groups` | monitor, pm, lead, ceo | Make a group chat `{name, member_ids}` |
| 11 | `PATCH` | `/chats/:key` | the group's maker, ceo | Rename a group, change its members |
| 11 | `POST` | `/chats/:key/leave` | its members | Leave a group |
| 11 | `PATCH` | `/messages/:id` | its writer, within 60 minutes | Edit my message (`edited_at`) |
| 11g | `GET` | `/chats/:key/pins` | its members | The pinned messages, the last pinned first |
| 11g | `PUT`, `DELETE` | `/messages/:id/pin` | its members; a channel's admins; a broadcast's owner and admins | Pin a message, unpin it |
| 11h | `POST` | `/chats/:key/forward` | whoever may write in that chat | Pass messages on to it |
| 11h | `GET` | `/chats/:key/search?q=` | its members | Messages of one chat that have these words |
| 11f | `POST` | `/broadcasts` | signed in (not admin) | Make a broadcast channel |
| 11f | `GET` | `/broadcasts/discover` | signed in (not admin) | Channels I'm not in, most members first |
| 11f | `POST` | `/broadcasts/:id/join` | signed in (not admin) | Join (all old posts count as read) |
| 11f | `POST` | `/broadcasts/:id/leave` | its members except the owner | Leave |
| 11f | `PATCH` | `/broadcasts/:id` | its owner, ceo | Name, description, admins, members (members: 15 December 2026) |
| 11f | `DELETE` | `/broadcasts/:id` | its owner, ceo | Delete it with its posts |
| 12 | `GET` | `/reports/overview` | ceo, pm, monitor, lead | Every number of the dashboard and the reports |
| 13 | `GET` | `/performance` | ceo, pm, monitor, lead | People and teams' numbers for a period |
| 13 | `GET` | `/performance/people/:userId` | see §13 | One person's numbers and reviews |
| 13 | `GET` | `/performance/criteria` | signed in | The review criteria |
| 13 | `PUT` | `/performance/criteria` | ceo | Change them |
| 13 | `POST` | `/performance/criteria/approve` | ceo | Approve them |
| 13 | `POST` | `/reviews` | see §13 | Write a review (draft) |
| 13 | `PATCH` | `/reviews/:id` | its reviewer, ceo | Change a draft |
| 13 | `POST` | `/reviews/:id/finalize` | its reviewer, ceo | Make it final (the person is told) |
| 14 | `GET` | `/admin/users` | admin, ceo | Accounts with their sign-in state |
| 14 | `POST` | `/admin/users` | admin, ceo | Add an account (an optional `birth_date`, §20) |
| 14 | `PATCH` | `/admin/users/:id` | admin, ceo | Change, stop, restart, unlock; give or clear a custom role (`custom_role`, §17.1); set or clear `birth_date` (§20); add or remove the admin's rights (`admin_rights`, §14.0.1) |
| 14 | `GET` | `/teams` | signed in | Teams |
| 14 | `POST` | `/admin/teams` | admin, ceo, monitor | Add a team `{name, name_en?, lead_id?, member_ids?, trial?}` (`trial`: monitor, ceo only, 24) |
| 14 | `PATCH` | `/admin/teams/:id` | admin, ceo, monitor | Change a team: its name, leader and people |
| 14 | `GET` | `/admin/settings` | admin, ceo | Platform settings |
| 14 | `PUT` | `/admin/settings` | admin, ceo | Save them |
| 14 | `GET` | `/admin/health` | admin, ceo | Data checks, storage by kind and quota, the last backup (14.3) |
| 14.1 | `GET` | `/admin/sessions` | admin, ceo | Every active sign-in session: person, IP, device, signed in, last seen, `current` |
| 14.1 | `DELETE` | `/admin/sessions/:id` | admin, ceo | Sign this session out (409 for your own current one) |
| 14.1 | `DELETE` | `/admin/users/:id/sessions` | admin, ceo | Sign a person out everywhere (but the session making the request) → `{ ended }` |
| 14 | `DELETE` | `/admin/users/:id` | admin, ceo, monitor | Delete a **stopped** account for good (15 December 2026; see below) |
| 14.1 | `POST` | `/admin/users/:id/unlock` | admin, ceo | End a sign-in lock now (409 when not locked) |
| 14.1 | `GET` | `/admin/security/summary` | admin, ceo | Failed sign-ins of the last 7 days by account and by IP, locked accounts, never signed in |
| 14.2 | `POST` | `/admin/users/import` | admin, ceo | `{ rows, dry_run }`: check every row; with `dry_run: false` create the valid ones |
| 14 | `GET` | `/audit` | admin, ceo | The audit log (filters: action, person, kind, IP, search, days), each line with IP and device |
| 14 | `GET` | `/audit/:id` | admin, ceo | One line with the same person's other lines that day and the subject's history (404 when none) |
| 15 | `GET` | `/projects/:projectId/github` | its pm, ceo | GitHub settings |
| 15 | `PUT` | `/projects/:projectId/github` | its pm, ceo | Save them |
| 15 | `GET` | `/{tasks\|bugs}/:id/github` | see §2 | Linked pull requests and commits |
| 16 | `GET` | `/monitoring/notes` | monitor, ceo | Her notes and everyone's requests (the CEO sees all) |
| 16 | `POST` | `/monitoring/notes` | monitor, ceo; every job but the ceo (requests only) | Write a report, feedback or a problem; a request to the CEO |
| 16 | `POST` | `/monitoring/notes/:id/send` | its writer, ceo | Send it to the CEO |
| 16 | `POST` | `/monitoring/notes/:id/share` | its writer, ceo | Send a report, feedback or problem to more people |
| 16 | `GET` | `/monitoring/received` | signed in | The notes sent to me |
| 16 | `POST` | `/monitoring/notes/:id/seen` | a person it was sent to | I opened it (the writer sees it) |
| 16 | `POST` | `/monitoring/notes/:id/comments` | monitor, ceo | Comment on a request that reached the CEO (15 December 2026) |
| 16 | `PATCH` | `/monitoring/notes/:id` | the monitor who sent the request | Change her own request to the CEO `{subject, title, body}` (15 December 2026) |
| 16 | `DELETE` | `/monitoring/notes/:id` | the monitor who sent the request | Delete her own request to the CEO (15 December 2026) |
| 16 | `POST` | `/monitoring/requests/:id/forward` | monitor, ceo | Send a waiting request on to the CEO (optional note) |
| 16 | `POST` | `/monitoring/requests/:id/answer` | monitor, ceo | Answer a waiting request herself (it never reaches the CEO) |
| 16 | `GET` | `/monitoring/report-facts` | monitor, ceo | The report builder: counted numbers about a team, person or project over a period |
| 16 | `GET` | `/ceo/inbox` | ceo | What monitoring sent |
| 16 | `POST` | `/ceo/inbox/:id/answer` | ceo | Answer, mark seen or done, or reopen |
| 18 | `GET` | `/search?q=` | everyone | Quick search (Ctrl+K): projects, tasks, bugs, announcements, people, teams |
| 17 | `GET` | `/ceo/advanced` | ceo | The advanced settings in force (defaults merged in) |
| 17 | `PUT` | `/ceo/advanced` | ceo | Save them (only what differs from the defaults; import, reset) |
| 17 | `GET` | `/ceo/advanced/history` | ceo | Every save, from → to, newest first |
| 17 | `GET` | `/site/live` | signed in | What this person must obey: features on/off, the banner for their job, read-only mode, the custom roles, their own job (`me`), the shortest password allowed (`password_min`) |
| 14.5 | `PUT` | `/me/password` | signed in | Change my own password `{current_password, password}` |
| 14.5 | `PATCH` | `/me` | signed in | Change my own name `{name, name_en}` (15 December 2026) |
| 17.2 | `GET` | `/site/roles` | ceo, admin, monitor | The permissions page: `{ roles, permissions, updated_at?, updated_by? }` (21 December 2026) |
| 17.2 | `PUT` | `/site/roles` | ceo, admin, monitor | Save the custom roles only `{ roles }`; the other settings stay; same checks and history as `rules.roles` |
| 17.1 | `PUT` | `/ceo/advanced` (`rules.roles`) | ceo | Make, change, copy or remove the CEO's custom roles (a role in use can't be removed: 409) |
| 21 | `GET` | `/teams/ratings/summary` | signed in | The teams this person may see, each with its members count, its ratings in numbers (or null) and `can_rate` |
| 21 | `GET` | `/teams/:id` | ceo, monitor, pm, admin; lead and employee: their own team | One team, its active members (the leader first), `can_see_ratings` and the members' task numbers (`tasks`, or null) |
| 21 | `GET` | `/teams/:id/ratings` | see §21 | The team's quick ratings this person may read, newest first, and `can_rate` |
| 21 | `POST` | `/teams/:id/ratings` | monitor, ceo; pm: teams in their projects | Rate a team (the leader is told `team_rated` unless private) |
| 21 | `GET` | `/people/ratings/summary` | signed in | The people whose ratings this person may read, each with the numbers and `can_rate` |
| 21 | `GET` | `/people/:id/ratings` | see §21 | A person's quick ratings this person may read, and `can_rate` |
| 21 | `POST` | `/people/:id/ratings` | monitor, ceo; pm: people in their projects (never yourself) | Rate a person (they are told `person_rated` unless private) |
| 21 | `PATCH` | `/ratings/:id` | its writer (24 h), ceo | Change a rating |
| 21 | `DELETE` | `/ratings/:id` | its writer (24 h), ceo | Remove a rating (always written in the audit log) |
| 21.0 | `GET` | `/ratings` | ceo, monitor | The ratings log: every rating this person may read (teams and people), newest first |
| 21.1 | `PATCH` | `/me/special` | a special member | Pick my badge and banner design |
| 21.1 | `PUT` | `/me/banner` | a special member | My own banner picture (multipart `file`, at most 400 KB) |
| 21.1 | `DELETE` | `/me/banner` | a special member | Back to the first banner design |
| 30 | `POST` | `/presence/beat` | signed in | This tab is open (`idle`: nothing done in it); answers with everyone's status and today's projects |
| 30 | `POST` | `/presence/leave` | signed in | This tab closes |
| 30 | `PUT` | `/presence/me` | signed in | My status, for a while or until I change it |
| 30 | `PUT` | `/presence/today` | who is given work | The projects I work on today |
| 31 | `GET` | `/overview?from=` | ceo, monitor, admin | What was done since that day, every project's progress, and the tasks in progress |
| 18.2 | `GET`, `PUT` | `/me/shortcuts` | signed in | My own keyboard shortcuts (the site does not use it yet) |
| 18.3 | `GET`, `PUT` | `/me/hidden-requests` | signed in | The requests I put out of my sight |
| 33 | `GET` | `/project-folders` | signed in | My folders of projects |
| 33 | `POST` | `/project-folders` | signed in | Make a folder `{name, project_ids}` |
| 33 | `PATCH` | `/project-folders/:id` | whose folder it is | Its name, or its projects |
| 33 | `DELETE` | `/project-folders/:id` | whose folder it is | Remove it; its projects stay |
| 33 | `PUT` | `/projects/:id/folders` | who may see the project | The project in exactly these folders of mine |
| 33.1 | `GET`, `PUT` | `/me/priority-projects` | signed in | The projects I made a priority of mine |

### Who may do what (summary)

| | ceo | pm | monitor | lead | employee | admin |
|---|---|---|---|---|---|---|
| See projects | all | the ones they run or are in | all | the ones they're in | the ones they're in | all |
| Manage a project's tasks | ✓ | their projects | | projects they're in | | |
| Approve a completion | ✓ | their projects | | projects they're in | | |
| Comment, add files, report bugs | ✓ | ✓ | ✓ | ✓ | ✓ | |
| Create projects | ✓ | ✓ | | | | |
| Change a project's manager | ✓ | | | | | |
| Dashboard, reports, performance | ✓ | ✓ | ✓ | ✓ | their own page | |
| Review criteria | ✓ | | | | | |
| Post announcements | ✓ | | ✓ | | | ✓ |
| Accounts, settings, sessions, import, health, audit log | ✓ | | | | | ✓ |
| Make and change teams (name, leader, people) | ✓ | | ✓ | | | ✓ |
| Set or remove my own picture | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Remove someone else's picture | ✓ | | | | | ✓ |
| Monitoring notes | ✓ | | ✓ | | | |
| The CEO's inbox | ✓ | | | | | |
| Quick ratings: give (§21) | ✓ | teams and people in their projects | any team, anyone | | | |
| Quick ratings: read | ✓ | the ones they may give | ✓ | their team's, their own | their team's, their own | |

---

---

## 1. The basics (every call)

| Topic | What the site expects |
|---|---|
| Base URL | `{NEXT_PUBLIC_API_URL}/api/v1` + the paths below. JSON in, JSON out. |
| Success | `{ "success": true, "data": … }` (the site reads `data`). |
| Failure | `{ "success": false, "message": "نص للمستخدم", "code": "VALIDATION", "errors": { "field": "نص" } }` with the right HTTP status. `errors` keys are the form's field names (`title`, `blocked_reason`, `note`…): each shows under its field. |
| Codes | `VALIDATION` 422 · `UNAUTHENTICATED` 401 · `FORBIDDEN` 403 · `NOT_FOUND` 404 · `BAD_STATE` 409 (not allowed in this state) · `RATE_LIMITED` 429 · `FEATURE_OFF` 403 (the CEO switched the feature off) · `READ_ONLY` 423 (read-only mode, section 17). |
| Language | Every request has `Accept-Language: ar` or `en`. `message` and `errors` come in that language (Arabic: Modern Standard Arabic). |
| Sign in | `POST /auth/login {identifier, password}` → `{ token, user }`. `identifier` is the email (a phone may come later). Every other call: `Authorization: Bearer <token>`. A `401` signs the person out. Wrong email and wrong password give **the same** message. Rate-limit it. |
| Dates | ISO 8601 with time zone; days are `YYYY-MM-DD`. The working day is Baghdad time (UTC+3). |
| Passwords | Hashed (argon2/bcrypt). Never sent back. |
| CORS | Allow the site's domains only. |
| Demo data | The demo accounts (`@demo.test`, password `123456`) exist only in the demo build. Never on the real database. |

## 2. Jobs and who sees what

`role`: `ceo`, `pm` (department manager), `monitor` (monitoring & evaluation), `lead` (team leader), `employee`
(shown as «مطوّر», Developer, since 21 December 2026), `viewer` («موظف», Employee: view only, §2.1), `admin`.

### 2.1 The view-only employee: `viewer` (21 December 2026)

Yasser: "the old employee will be called dev, and a new one called employee: he can see everything but can't do
anything, only chat; things just for the CEO he can't see, and things for the system admin he can't see".

- **Names only change for `employee`:** the key stays `employee`, its name is now «مطوّر» / Developer. Nothing else
  about it changes. In a CSV import, `employee`, `dev`, `developer` and «مطوّر» are the developer; «موظف» and
  `viewer` are the new job.
- **The database:** `users.role` is an enum (docs/schema.sql: `enum('ceo','pm','monitor','lead','employee','admin')`):
  add `'viewer'`. Also the job lists in Go: `internal/admin/admin.go` `importRoles` and `mapImportRole`,
  `internal/advanced/advanced.go` `BaseJobs` / `StaffRoles` and the pages table (§17), so a custom role can be based on it.
- **What he sees** (the same as a `pm` sees, without being anyone's manager): **every** project and its tasks, bugs
  and files (like the `monitor`); every team; the dashboard; performance (the people list and their pages, final
  reviews only); reports; announcements; chat. Add `viewer` where these are checked (`access.CanSeeProject`,
  `CanSeeTeam`, the performance and reports checks).
- **What he never sees:** what is only for the `ceo` (the advanced settings, the monitoring notes inbox, private
  ratings, drafts) and only for the `admin` (administration, the audit log, sessions, birth years). No change needed:
  those checks don't list him.
- **What he does: only chat.** Every `POST`/`PUT`/`PATCH`/`DELETE` by a `viewer` answers **403** with
  `code: "VIEW_ONLY"`, **except**:
  - chat: `/chats…`, `/messages…`, `/servers…`, `/broadcasts…`, `/channels…`, `/categories…`, `/emoji…`,
    `/roles…` (a server's roles), `POST /requests/:id/accept|deny`, and an attachment whose owner is a `message`
    (a chat picture, file or voice message);
  - his own bookkeeping: `/auth/logout`, reading notifications (`/notifications/:id/read`, `/notifications/read-all`),
    `/notifications/preferences`, `/me/avatar`, `/me/banner`, `/me/special`, `/me/push-subscriptions`,
    `/me/password`, `POST /announcements/:id/seen`, `PUT /announcements/:id/vote` (section 9.3), their folders (`/project-folders…`, `/projects/:id/folders`),
    `/me/priority-projects`, `/me/hidden-requests`, `/me/hidden-announcements`.
  - **not** in chat: making a group, a server or a broadcast channel (`POST /chats/groups`, `/servers`,
    `/broadcasts`). The server refuses these (597ddec) and the site shows no button for them (22 December 2026).
  One middleware after sign-in is enough (the method + the path). The site refuses the same calls before sending them
  (`viewerMay` in `src/shared/lib/access.ts`), so the 403 is a safety net.
- **He is never given work:** not a task's assignee or participant, not a project member or manager, not rated or
  reviewed (422 on those fields, like the `admin`). He may be in a team (`team_id`) for the team pages.
- **Messages:** `message: "حسابك للاطلاع فقط: تستطيع المحادثة، ولا يُحفظ أي تغيير آخر."` (English: "Your account is
  view only: you can chat, and no other change is saved.").
- The demo account is نور جاسم (`viewer@demo.test`, id 9).

The server must filter, not only the pages:

- **The CEO rule** (the client, 21 November 2026): the `ceo` may see and do **everything any other job can**, including the system admin's work (accounts, teams, settings), and every rule added later must allow the `ceo` too. The only exception: other people's private one-to-one chats and group chats the `ceo` is not in. The `ceo` is a member of every project chat and team chat.

- **Projects:** `ceo`, `monitor` and `admin` see all. Everyone else sees the projects they are in (`pm_id` or `member_ids`).
- A project or a task you may not see answers **404, the same as one that doesn't exist** (nobody learns what exists).
- **Manage tasks** (create, edit any field, move any task): the project's PM, a `lead` who is a member, the `monitor`
  (in **every** project: the client, 7 December 2026, "a monitor can make tasks like a team leader"), and the `ceo`.
  The managers also approve completions, set dependencies and change due days (the `change_due` permission, §17.1).
- **Who a task can be given to** (`assignee_id`): anyone active, except the `admin`. Someone who is not in the project
  is added to its members by the server when the task is saved: a `member_added` line in the project's history and a
  `project_added` notification to them (the client, 21 November 2026). 422 on `assignee_id` for a stopped account or the admin.
- **Move a task:** the managers above, or the task's assignee **or one of its participants** (`helper_ids`, §4) if
  they are a member.
- **Approve completion:** the managers above, and the `ceo`. *(Not confirmed by the client yet: BRIEF question 5.)*
- **Comment:** everyone who can see the project, except `admin`.
- **Create a project:** `ceo`, `pm` and `monitor` (the client, 21 November 2026: the monitoring officer creates projects too). A `pm` always becomes the new project's manager (`pm_id` = themselves, whatever was sent); the `ceo` and the `monitor` must send `pm_id`, an active `pm` **or `lead`** (the client, 29 November 2026: she can choose a team leader or a department head; 422 on `pm_id` otherwise). The monitor sees every project already; she doesn't manage the one she creates (its `pm_id` does). **The monitor may also choose the `ceo`** as `pm_id` when she creates a project (the client, 7 December 2026: "the monitor can choose the CEO as a project leader when creating a new project"); nobody else may (the `ceo` creating one, or a later change of leader: still an active `pm` or `lead`, 422). On `PATCH /projects/:id` a `pm_id` equal to the current one is **not a change** and is not checked (a project the CEO leads can be saved from its settings); the site now sends `pm_id` only when it changes. Rule: `mayLeadNewProject` in `src/features/projects/rules.ts`.
- **Change a project's setup** (details, members, statuses, phases): the project's PM and the `ceo`. **Change the PM:** `ceo` only. *(Assumptions, to confirm with the client.)*

## 3. Task statuses

- Each project has its own `statuses: [{key, name, name_en, tone}]`, in board order. New projects start with
  the eight defaults (`src/shared/lib/statuses.ts` `DEFAULT_STATUSES`): `new`, `todo`, `in_progress`, `in_review`, `testing`, `completed`, `blocked`, `cancelled`
  («ملغاة», tone `cancelled`, added 15 December 2026). **Existing projects need `cancelled` added at the end of their list once.**
- `tone` is the family: `new`, `todo`, `progress`, `review`, `testing`, `done`, `blocked`, `cancelled`. The rules work by
  family, so a project's own status (for example «بانتظار موافقة الإدارة», tone `review`) follows them too.
- A task's `status` is one of its project's keys.
- The base statuses stay in every project (the brief), with their names and families. A project's own
  statuses can be added, renamed, moved and removed (see section 6).
- **Cancelled tasks** (15 December 2026): a task in a `cancelled`-family status stays in the project and on the board
  (its own column), but it is no longer work. It counts **nowhere**: not open, not late, not blocked, not done, not
  in `total` (so it doesn't lower a progress percentage), not in a person's or team's numbers, no overdue
  notice. A task that waits for a cancelled one is no longer held up by it (it can be marked done).
  The projects list may add `cancelled: number` next to `total` in its counts.

## 4. The task rules (the brief)

**The person who made a task owns it** (Yasser, 16 December 2026: "if someone made a task he should be able to move or
edit it as he wants"). `created_by`, while they are still in the project (its PM or a member) and not an `admin`,
may do everything a manager may do **to that task**: move it (rule 1), cancel it or bring it back (rule 3a), mark it
done with no approval (rule 7), edit it (`PATCH /tasks/:id`) and set what it waits for
(`PUT /tasks/:id/dependencies`). Like any non-manager, they may put only people already in the project on it: an
`assignee_id` or `helper_ids` from outside → **422** on that field («اختر من أعضاء المشروع.»). Someone else → 403, as
before. They don't approve other people's requests and don't edit other tasks.

**Moving** (`POST /tasks/:id/status {status, blocked_reason?, cancel_reason?}` → `{task, outcome}`):

1. Not allowed to move it → 403.
2. A status the project doesn't have → 422 on `status`.
3. The same status → `outcome: "moved"`, nothing changes.
3a. Moving a task **into** a `cancelled`-family status, or **out of** one, by someone who doesn't manage the project's
   tasks (the PM, its team leaders, the monitoring officer, the CEO: `canManageTasks`) and **didn't make the task** → 403 «إلغاء المهمة أو إرجاعها
   لقائد الفريق ومدير القسم.». It is an ordinary move otherwise (log `status`, set `moved_at`).
3b. **A reason to cancel** (Yasser, 16 December 2026: "when a card moves to cancelled it needs a reason, just like
   stopped"). Moving **into** a `cancelled`-family status without `cancel_reason` (spaces don't count; `blocked_reason`
   doesn't stand in for it) → **422 on `cancel_reason`** «اكتب سبب إلغاء المهمة.» / "Write why the task is cancelled.".
   With one (trimmed, ≤ 300 letters, else 422 on `cancel_reason`): save it on the task as **`Task.cancel_reason`** and put
   it as `note` on the `status` history line. Moving **out of** a cancelled status needs no reason and clears
   `cancel_reason`. Check 3a (403) before this 422. The site shows it in red on the card and the task page,
   «سبب الإلغاء: …».
4. A `blocked`-family status without `blocked_reason` (spaces don't count) → 422 on `blocked_reason`.
   With one: save it on the task (≤ 300 letters) and log `blocked` with the reason as `note`.
5. Leaving a blocked status clears `blocked_reason` and logs `unblocked`.
6. A `done`-family status by someone who **may not approve**, is **not the task's assignee** and **didn't make it** (a participant): the status does **not** change. Save
   `approval = {state: "pending", from: <current status>, to: <the done status>, requested_by, requested_at}`,
   log `approval_requested`, and answer `outcome: "approval_requested"`.
7. A `done`-family status by someone who **may** approve, **or by the task's assignee** or **its maker** (`created_by`, 16 December 2026) (`assignee_id`; Yasser, 15 December
   2026: "anyone doing a task can move it how he wants"): move it, save `approval.state = "approved"` with
   `decided_by`/`decided_at`, and log `approved`.
8. Moving a task with a pending request to any other non-done status cancels the request.

**Approving** (`POST /tasks/:id/approval {approve, note?}` → the task):

- Only someone who may approve (403 otherwise). No pending request → 409 `BAD_STATE`.
- `approve: true` → the task moves to `approval.to`, `state: "approved"`, log `approved`.
- `approve: false` needs `note` (422 on `note`). The task goes **back to `approval.from`** (the brief: back to
  review or testing), `state: "rejected"` with the note, log `rejected` with the note.

**Creating** (`POST /projects/:id/tasks`) and **editing** (`PATCH /tasks/:id`): managers only (403).

**Except creating: every member of the project may add a task** (the client, 7 December 2026: "any employee in a
project can create a task and add people who are with them in the project"). A member is the project's `pm_id` or in
`member_ids`; the system `admin` never (403). Someone who is **not** a manager (`canManageTasks` false) may only give
the task to people already in the project: `assignee_id` outside it gives **422 on `assignee_id`**, any of
`helper_ids` outside it **422 on `helper_ids`**, and nobody joins the project through their task. The managers still
bring people in as before. Editing, approving and dependencies stay the managers'; the maker is `created_by`. Rules:
`canAddTasks` and `canBringIntoProject` in `src/features/tasks/rules.ts`; tests: `tests/unit/member-add-tasks.test.ts`.

- `title`: required, trimmed, ≤ 160 letters (422 on `title`). `description` ≤ 5000.
- `assignee_id`: any active person but the admin (422 on `assignee_id`); someone outside the project **joins it** (section 2). On PATCH, `null` takes the task off the person.
- `due` not before `start` (422 on `due`).
- A new task starts in the project's first status, or a given one that is **not** blocked or done (422 on `status`).
- `code` is made by the server (`TSK-…`), unique.
- Edits log one event per changed field: `title`, `description` (without the texts), `assignee` (ids),
  `priority`, `due` (old and new days, with `due_note` as `note`, the reason for the change), `start` (old and new
  days, 14 December 2026). An unchanged field logs nothing.
- **The timeline** (29 November 2026, the project page's "Timeline" tab, `?view=timeline`) draws each task from `start` to
  `due` and needs **no new call**. Dragging a bar sends the ordinary `PATCH /tasks/:id` with `start`, `due` or both in one
  body (moving a whole bar changes both). The same rules apply: managers only, the `change_due` permission when `due`
  changes (§17.1), `due` not before `start`, and a `due` change logs `due` and tells the assignee (`task_due_changed`).
  A `start` change logs `start` (since 14 December 2026, see "Start day, made and moved" below), with no notification.
  Like Jira (30 November 2026) it also uses, still with **no new call**: `POST /projects/:id/tasks` with only `title`,
  `priority` and the group's `phase_id` / `assignee_id` ("+ Task" in a group: a task with no days);
  `PATCH /tasks/:id {start, due}` (a click on an empty row schedules it for 5 days); `PATCH /tasks/:id {assignee_id}`
  and the status change from the side panel; `PUT /tasks/:id/dependencies` (a link drawn from bar to bar, or removed from
  an arrow), with the same checks: no loop, at most 10, same project.

**Optional due day** (the client, 14 December 2026: "the limit date should have a button near it, if ticked it enables
us to write a date"). `due` was already optional on tasks; the form now has a tick box next to it ("لها موعد تسليم").
Unticked, a new task is sent without `due`, and an edit sends `due: ""` (or `null`), which **takes the due day away**
(logs `due` with `to` left out, and `task_due_changed` as before). A task without `due` is never late. No new call.

**The open count on "All tasks"** (14 December 2026): the board's "كل المهام" tab shows how many of the project's tasks
are open (not in a `done`-family status), from the same `GET /projects/:id/tasks` list. No new call.

**Start day, made and moved** (the client, 14 December 2026: "when I make a task it always has a starting date, the
day I started it, and every task shows when it was created and when it moved, with a log"):

- **`start` on a new task.** The site fills the form with today **in the person's own time zone** and always sends
  `start` on `POST /projects/:id/tasks`; the person may choose another day. If a call leaves it out, the server sets
  the day the task is made, in the company's time zone (`Asia/Baghdad`); when `due` is earlier than that day, `start` =
  `due` (so `due` is never before `start`).
- **`start` can move, not be emptied.** `PATCH /tasks/:id {start: ""}` (or `null`) on a task that has a `start` →
  **422 on `start`** ("اختر تاريخ البدء." / "Choose the start date."). A task without one (made before this rule)
  may stay without one. A change logs `start` with the old and new days (`from` / `to`).
- **`Task.moved_at`** (new, ISO 8601 time): when the task last **changed status** (moved to another column). Set to
  `created_at` when the task is made (the very same value), and to the time of the change each time the status really
  changes: `POST /tasks/:id/status` that moves it (events `status`, `blocked`, `unblocked`, `approved`), and
  `POST /tasks/:id/approval` (both `approve: true` and sending back). **Not** changed by an approval request (the status
  stays), the same status, comments or other edits (those change `updated_at` only). Old tasks: fill it once from
  the history (the latest `status`/`blocked`/`unblocked`/`approved`/`rejected` event, else `created_at`). Until the
  server sends it, the site shows `created_at` and "not moved yet", so nothing breaks.
- **`Task.moved_by`** (new, user id, 16 December 2026): **who** made the change `moved_at` records, set at the very same
  moments as `moved_at`: the person who moved it (`POST /tasks/:id/status`), or who approved it or sent it back
  (`POST /tasks/:id/approval`). On a new task it is `created_by`. Not changed by anything that leaves `moved_at` alone.
  Old tasks: fill it once from the same history line as `moved_at` (its `actor_id`), else `created_by`. The card shows
  "في هذا العمود منذ 3 ساعات · بواسطة <name>" ("In this column for 3 h · by <name>"); until the server sends it, the
  card shows the time alone.
- **`created_at` must be sent** on every `Task` (the site shows it with the time, on the card, the "My tasks" row and the
  task page).
- **The log is the existing history** (`GET /tasks/:id/history`), no new call: the `created` event now carries the
  start day in `to` (`"2026-12-14"`), and the new kind `start`. The site shows each line as who + what + the date and
  time + how long ago, in Arabic and English. The rules: `defaultStart`, `movedAt`, `hasMoved`, `MOVE_KINDS` and
  `movedAtFrom` in `src/features/tasks/rules.ts`; tests: `tests/unit/task-times.test.ts`.

**Comments** (`POST /tasks/:id/comments {body, mentions?}`): trimmed, not empty, ≤ 2000 letters (422 on `body`); log `comment`. `mentions`: user ids called with @ (29 November 2026); keep only the project's **PM and members**, never the writer, and store them on the comment (`TaskComment.mentions`, left out when empty).

**Replies, editing and deleting** (14 December 2026). `POST /tasks/:id/comments` also takes `parent_id`: a **reply** to a comment
of the same task that is not itself a reply and not deleted (one level; else 422 on `parent_id`). It notifies like any comment
(the parent's writer is among "everyone who already commented"). The screen folds replies under their comment.
`PATCH /comments/:id {body, mentions?}` and `DELETE /comments/:id`: **only the writer**, and only **within 60 minutes** of
`created_at` (after that, or someone else's → 403; a deleted or unseen one → 404). Editing sets `edited_at` (shown as "edited")
and keeps the same checks as a new comment; it sends no new notification. Deleting removes the comment, unless it has
replies: then it stays with `deleted: true` and an empty `body`, so the replies keep their place. Not in the task's history.

**History** (`GET /tasks/:id/history`): every event `{id, task_id, actor_id, kind, from?, to?, note?, at}`.
**It can't be edited or deleted by anyone through the API**, and normal users can't hide it (the brief).
`kind`: `created` (`to`: the start day, 14 December 2026), `status`, `blocked`, `unblocked`, `approval_requested`, `approved`, `rejected`,
`assignee`, `due`, `start` (old and new days), `priority`, `title`, `description`, `phase` (old and new phase ids), `comment`, `attachment_added` (`to`: the file name),
`attachment_removed` (`from`: the file name), `helpers` (`from` / `to`: the participants' ids, comma-separated), `dependency_added` (`to`: a task code), `dependency_removed` (`from`: a task code).

**Participants** (the client, 7 December 2026: "choose more than one person in a task"). `Task.helper_ids?: number[]`:
the people who work on the task **with** its main person (`assignee_id` stays the one person it belongs to; the reports
and the performance numbers still count the main person only).

- Sent in `POST /projects/:id/tasks` and `PATCH /tasks/:id` as the **whole list** (`[]` = none); left out on PATCH =
  unchanged. Managers only (403), and a custom role needs `reassign_task` to change it (§17.1).
- The server keeps it clean: each id once, **never the main person** (a participant who becomes the main person leaves
  the list, also when only `assignee_id` is sent), at most **8**. Each one active and not the `admin`, else 422 on
  `helper_ids`. Someone outside the project **joins it**, as for the assignee (section 2).
- Log one `helpers` event when the list changes: `from` / `to` = the whole list before and after, ids joined by
  commas (`"6,7"`; none = left out). Sending the same list logs nothing.
- The participants are treated like the assignee for: `GET /me/tasks` (the task is in their tasks), moving it,
  and the notifications `task_assigned` (only the ones just added), `task_status`, `task_comment`,
  `task_due_changed`, `task_due_soon`, `task_overdue` and `dependency_done` (section 7).
- Until the server keeps `helper_ids`, the site still sends it; if the task comes back without it, the site says
  "the server doesn't keep participants yet" (nothing breaks).

**Dependencies** (the brief: "a task waits for another one"). `Task.depends_on`: the ids of the tasks it waits for.

- Set with `PUT /tasks/:id/dependencies {depends_on: number[]}` (replaces the list): managers only (403). Every id
  is a task of **the same project**, not itself, at most **10**, and **no loop** (A waits for B that waits, through any
  chain, for A): 422 on `depends_on`. Log `dependency_added` (`to`: the code) / `dependency_removed` (`from`).
- **A task can't be done while any task it waits for isn't done** (status not in the `done` family): moving it to a
  done status, asking for that approval, or approving it → **409 `BAD_STATE`**, naming the codes.
- When a task is done, every task that waited for it **and now waits for nothing** tells its assignee:
  `dependency_done` (section 7). *(Assumption: a dependency doesn't stop starting a task, only finishing it.)*

**Phases on tasks:** `phase_id` (on create and PATCH) must be one of the project's phases (422 on `phase_id`).
On PATCH, `null` takes the task out of its phase.

Every change updates the task's `updated_at`.

## 5. Endpoints

| Method and path | Who | Answer |
|---|---|---|
| `POST /auth/login` | anyone | `Session` |
| `GET /me` | signed in | `User` |
| `GET /users` | signed in | `User[]` |
| `GET /users/:id/profile`, `PATCH /me/profile` | signed in; the change: their own only | `Profile` (section 32) |
| `PUT /me/avatar`, `DELETE /me/avatar`, `DELETE /users/:id/avatar` | yourself; removing someone's: `admin`, `ceo` | `User` (section 19) |
| `GET /projects` | signed in (filtered) | `ProjectSummary[]`, with `tasks_total`, `tasks_done`, `tasks_late`, `tasks_blocked` |
| `GET /projects/:id` | can see it | `Project` |
| `GET /projects/:id/tasks` | can see it | `Task[]` |
| `POST /projects/:id/tasks` | managers, and every member of the project (people in it only) | `Task` |
| `GET /tasks/:id` | can see its project | `Task` |
| `PATCH /tasks/:id` | managers | `Task` |
| `POST /tasks/:id/status` | managers, assignee | `{task, outcome}` |
| `POST /tasks/:id/approval` | managers, CEO | `Task` |
| `PUT /tasks/:id/dependencies` `{depends_on}` | managers | `Task` (section 4) |
| `GET /tasks/:id/comments` | can see its project | `TaskComment[]` |
| `POST /tasks/:id/comments` | see section 2 | `TaskComment` (`parent_id` for a reply) |
| `PATCH /comments/:id`, `DELETE /comments/:id` | its writer, within 60 minutes | `TaskComment` / nothing |
| `GET /tasks/:id/history` | can see its project | `TaskEvent[]` |
| `POST /projects` | `ceo`, `pm` | `Project` |
| `PATCH /projects/:id` | its PM, `ceo`; the `monitor` for `{name, name_en}`, for `{pm_id, note}` or for `{member_ids}` alone (section 6) | `Project` |
| `POST /projects/:id/end` `{note?}` | its PM (lead), `ceo`, `monitor` (the client, 29 November 2026) | `Project` with `state: "done"`; already done → 409 `BAD_STATE`; `note` ≤ 300 (422); logs a `state` event `active → done` with the note |
| `POST /projects/:id/reopen` `{note?}` | the same people as `/end`: its PM (lead), `ceo`, `monitor` (the client, 7 December 2026: "the monitor can un-complete a completed project") | `Project` with `state: "active"` (back in the lists of projects at work; tasks and members as they were); not `done` → 409 `BAD_STATE`; others → 403; `note` ≤ 300 (422); logs a `state` event `done → active` with the note. Rule: `canReopenProject` |
| `GET /projects/:id/notes` | can see the project | `ProjectNote[]` oldest first: `{id, project_id, author_id, body, created_at}` (30 November 2026: the closing notes of a completed project) |
| `POST /projects/:id/notes` `{body}` | `monitor`, `ceo` (403 others) | `ProjectNote` (201); only on a **completed** project (`state: "done"`, else 409 `BAD_STATE`); `body` trimmed, 1–2000 (422 on `body`) |
| `DELETE /project-notes/:id` | its writer, `ceo` (403 others; 404 if the project can't be seen) | nothing |
| `PUT /projects/:id/statuses` | its PM, `ceo` | `Project` |
| `PUT /projects/:id/phases` | its PM, `ceo` | `Project` |
| `GET /performance` `?from&to` | `ceo`, `pm`, `monitor`, `lead` | `{people, teams}` (section 13) |
| `GET /performance/people/:id` `?from&to` | see section 13 | `PersonDetail` |
| `GET /performance/criteria`, `PUT …`, `POST …/approve` | read: signed in; change: `ceo` | `Criteria` |
| `POST /reviews`, `PATCH /reviews/:id`, `POST /reviews/:id/finalize` | the direct manager (section 13) | `Review` |
| `GET /admin/users`, `POST /admin/users`, `PATCH /admin/users/:id` | `admin` (the `monitor`: list, add, and `{ active }` or `{ role }` only, see below) | `AdminUser[]` / `User` (section 14) |
| `DELETE /admin/users/:id` | whoever may stop the account (`admin`, `ceo`; the `monitor` for the jobs she may stop), never their own | `{ success: true, data: null }` |
| `GET /teams`, `POST /admin/teams`, `PATCH /admin/teams/:id` | read: signed in; make and change: `admin`, `ceo`, `monitor` | `Team` |
| `GET /admin/settings`, `PUT /admin/settings`, `GET /admin/health` | `admin` | `Settings` / `DataHealth` |
| `GET /audit` `?action&actor_id&from&to` | `ceo`, `admin` | `AuditEntry[]` |
| `GET /projects/:id/github`, `PUT /projects/:id/github` | read: can see it; change: its PM, `ceo` | `GithubSettings` (section 15) |
| `GET /tasks/:id/github`, `GET /bugs/:id/github` | can see its project | `GithubLinks` |
| `GET /reports/overview` | `ceo`, `pm`, `monitor`, `lead` | `Overview` (section 12) |
| `GET /projects/:id/history` | can see it | `ProjectEvent[]` |
| `GET /me/tasks` | signed in | `Task[]`: the tasks assigned to me **or that I take part in** (`helper_ids`), in projects I can see |
| `GET /notifications` | signed in | `Notification[]`, mine only, newest first (the latest 100). The notifications page shows them 10 a page (`?page=2`); the paging is on the site, so nothing changes here |
| `POST /notifications/:id/read` | its owner | nothing (someone else's → 404) |
| `POST /notifications/read-all` | signed in | nothing |
| `GET /notifications/preferences` | signed in | `{ [kind]: boolean }` |
| `PUT /notifications/preferences` | signed in | the saved preferences |
| `GET /tasks/:id/attachments`, `GET /projects/:id/attachments` | can see the project | `Attachment[]` |
| `POST /tasks/:id/attachments`, `POST /projects/:id/attachments` | takes part in the project (see section 8) | `Attachment` |
| `DELETE /attachments/:id` | the uploader, the project's PM, `ceo` | nothing |
| `GET /announcements` | signed in | `Announcement[]`, important first, then newest |
| `GET /announcements/:id` | signed in | `Announcement` |
| `POST /announcements` | `ceo`, `admin` | `Announcement` |
| `PATCH /announcements/:id` | whoever may remove it (section 9.2) | `Announcement` |
| `DELETE /announcements/:id` | its author, `ceo`, `admin` | nothing |
| `POST /announcements/:id/seen` | signed in | nothing |
| `GET /announcements/:id/reads` | its author, `ceo`, `admin` | `{ seen: [{user_id, at}], not_seen: number[] }` |
| `GET /bugs?project_id=&task_id=` | signed in (filtered by project; both filters optional) | `Bug[]` |
| `GET /bugs/:id` | can see its project | `Bug` |
| `POST /projects/:id/bugs` | takes part in the project | `Bug` |
| `PATCH /bugs/:id` | the project's PM and team leaders | `Bug` |
| `POST /bugs/:id/status` | see section 10 | `Bug` |
| `GET /bugs/:id/history` | can see its project | `BugEvent[]` |
| `GET /bugs/:id/attachments`, `POST /bugs/:id/attachments` | as for tasks (section 8) | |
| `GET /chats` | signed in | `Conversation[]`, my chats only, the newest message first |
| `GET /chats/:key/messages` | the chat's members | `Message[]`, oldest first. `?limit=N` (1–100): only the newest N. `?before=<id>&limit=N`: the N just older than that message. Neither: all. |
| `POST /chats/:key/messages` | the chat's members | `Message` (section 11) |
| `POST /chats/:key/read` | the chat's members | nothing |
| `POST /chats/direct` `{user_id}` | signed in | `Conversation`: the existing private chat with that person, or a new one |
| `GET /messages/:id/attachments`, `POST /messages/:id/attachments` | members see; only its writer adds (section 11) | |
| `GET /notes/:id/attachments`, `POST /notes/:id/attachments` | a monitoring note or a request: who sees the note sees its files; its writer adds, and on a request the monitoring officer or the CEO (section 8, *Files on notes*) | |

**Changing a member's job from a team's page** (21 December 2026, Yasser: the CEO and the monitor open a team, choose a
member and make them team leader, department manager…, never CEO). The site sends `PATCH /admin/users/:id` with
`{ "role": "lead" }` and nothing else. The CEO and the admin may already do this. **New for the `monitor`:**
- She may send `{ role }` alone (with any other field: **403**, as today), and only `pm`, `monitor`, `lead` or
  `employee`: `ceo` or `admin` → **403** `FORBIDDEN`.
- Not on the CEO's or a system admin's account (**403**), and not on her own (**409**, as for anyone).
- The usual guards stay: a PM who still manages unfinished projects keeps the job (**409**); the change goes in the
  audit log with the old and new job, like any job change.
- A changed job drops a `custom_role` whose base is another job (as the backend already does).

**Deleting an account** (the monitor, 15 December 2026: "able to delete users"): only a **stopped** account (`active:
false`; an active one → 422 "Stop the account first"), so a delete is always a second step. Keep the row and set
`deleted_at`: the person's name must still show on their old tasks, comments, messages and the audit log (`GET /users`
keeps sending them for that, with `deleted_at`). From then on: not in `GET /admin/users` nor in the counts of stopped
accounts, can't sign in, can't be changed or restarted (404), and the email is **free** for a new account (the
"email is used" check skips deleted accounts). Log `user_deleted` on the person. 403 for anyone else, 404 when it
doesn't exist or is already deleted.

**A deleted account is nobody's member** (23 December 2026, TSK-1240): leave it out of **every** `member_ids` the server
sends (projects, project chats, groups, servers and their private channels, broadcast channels and their `admin_ids`),
out of `GET /servers/:id/members` and `GET /chats/:key/reads`, and out of every `member_count`. **Delete no row**: filter when
reading (`JOIN users u … AND u.deleted_at IS NULL`), so all the person's data stays in the database. Nobody can mention
them, and they get no notification. A **private chat** keeps both people, so its history can still be read under their
name. A group whose manager (`created_by`) was deleted is managed by its next member, as when a manager leaves. The site
already hides them on its side (`withoutDeleted` in `src/features/chat/rules.ts`), so this can come later; the counts
in Explore and the group's manager need the server.

**Counts:** a task is *late* when it has a `due` day before today and is not in a `done` status
(`src/features/projects/counts.ts` `lateDays`). `planned_ratio` = days gone / the plan's length, between 0 and 1 (`plannedRatio`).

## 6. Project setup

`Project` now also has `phases: [{id, name}]`, in order (`[]` = the project doesn't use phases; the brief says
they are optional). Shapes: `src/features/projects/types.ts`. Rules: `src/features/projects/rules.ts`.
The demo backend (`src/features/projects/mock.ts`) is the exact reference.

**Creating** (`POST /projects {name, name_en?, description, pm_id, member_ids, start, end?, priority}`):

- `name` required, trimmed, ≤ 120 (422 on `name`). `description` ≤ 5000. `start` a required day. **`end` (the deadline)
  is optional since 14 December 2026** (the form has a tick box next to it, "له موعد إنجاز"): left out = no deadline,
  stored and sent back as no `end` (or `null`). When given it is a day, not before `start` (422 on `end`).
- On `PATCH /projects/:id`, `end: ""` (or `null`) **takes the deadline away**; left out keeps it. Like a date change, it
  logs `dates` (`"2026-12-01 → -"`: `-` = no deadline) and sends `project_plan`.
- A project with no `end` is **never overdue** (`overdue: false`), plans nothing by a day (`planned_ratio: 0`, so never
  `behind`), and is left out of the "planned" averages of the monitoring report (§16) and the team numbers (§13).
  The site shows "بلا موعد نهائي" / "No deadline" where the day was.
- `pm_id`: an active user with role `pm` or `lead` (422 on `pm_id`); the site calls it the project lead. A `lead` who runs a project has the same project powers as a `pm` there (everything that checks `pm_id`). `member_ids`: active users, never an `admin`
  (422 on `member_ids`). The PM is always added to `member_ids`.
- The server makes `code` (`PRJ-…`), starts the project with the seven base statuses and `phases: []`, and sets
  `state` to `active`, also when the start is in the future. **There is no `planned`** (Yasser, 29 December 2026: "remove the
  planned… all old and new projects should be active"): old ones become `active`, and `planned` sent in a change → 422 on
  `state`. Until the server does this, the site reads `planned` as `active` (`src/features/projects/from-server.ts`) and
  makes a new project active right after creating it. Log `created`.

**Changing** (`PATCH /projects/:id`, any of the fields above plus `state` and `note`):

- Same checks as creating. `note` (≤ 300) is the reason; it goes into the history events below.
- `pm_id` changed by someone who isn't the `ceo` → 403, **except the `monitor`, on any project** (the client,
  8 December 2026, on the projects she created; Yasser, 21 December 2026: "the monitor can assign the CEO as
  مسؤول المشروع", on every project): a body with only `pm_id` and/or `note` → 200; she may choose an active `pm`,
  `lead`, or the `ceo` (others 422 on `pm_id`); any other field from her → 403. The old PM **stays a member** (their
  tasks keep working). On the server: `canChangeLeader` and `allowCEO` in `internal/projects/projects.go` drop the
  `CreatedBy == u.ID` condition for the monitor.
- **`Project.created_by`** (new, 8 December 2026): the id of who created it, set by the server on `POST /projects` and
  returned with every project. For older projects fill it from their `created` history event if you can; (it no longer limits the monitor). Rule: `canChangeLeader` in `src/features/projects/rules.ts`.
- **The `monitor` renames any project** (the client, 7 December 2026: "make the monitor can change the name of the
  project when she wants"): a body with only `name` and/or `name_en` → 200, same checks as above (422 on `name`), logged
  as a `details` event with her as the actor. Any other field from her → 403. Rule: `canRenameProject` in
  `src/features/projects/rules.ts`; the site shows her a "غيّر الاسم" (Rename) button on the project's board.
- **The `monitor` changes who works on any project** (Yasser, 31 December 2026: "make the monitor see a button to add
  people to a project even if the monitor wasn't its leader"): a body with only `member_ids` → 200, with the same checks as
  above (its PM always stays in; someone with open tasks there can't be taken out: 409 `BAD_STATE`), the same
  `member_added` and `member_removed` events with her as the actor, and `project_added` to the new ones. `member_ids`
  together with any other field from her → 403. On the server: `membersOnly` beside `nameOnly` and `leaderOnly` in
  `internal/projects/projects.go`. Until then it answers 403 and the site says so in the window. Rule: `canChangeMembers`
  in `src/features/projects/rules.ts`; her button is "أضف أشخاصاً" (Add people).
- **The system admin's rights make a `planned` project active** (Yasser, 29 December 2026: "give me a permission to do it,
  like change from planned to active"): a body with only `{ "state": "active" }` on a project whose state is `planned`, from
  anyone with the system admin's rights (`HasAdminRights`: the `admin`, the `monitor`, or `admin_rights` on their own
  job) → 200, logged as a `state` event with them as the actor. Any other field, or another state, from them → 403 as
  before. Not needed any more once no project is `planned`. Rule: `canMakeActive` in `src/features/projects/rules.ts`;
  the site offers it in a project's right-click menu and in the "today" window, and says so when the server answers 403.
- **Members:** removing someone who still has open (not done) tasks in the project → **409 `BAD_STATE`**, with their
  name in the message: the tasks must go to another member first. The PM can't be removed while they are the PM.
- **History events** (the brief's edge cases: a changed team or PM, a plan changed after work started):
  `member_added` (`to`: user id), `member_removed` (`from`), `pm` (`from`/`to`), `dates`
  (`from`/`to` as `"start → end"`, with the `note`), `state` (`from`/`to`), `details` (`to`: the changed
  field names, comma-separated).

**Statuses** (`PUT /projects/:id/statuses {statuses: [{key?, name, name_en, tone}]}`, the whole list in board order):

- Every base status the project has must still be there, with the same `tone` (422 on `statuses`). Base names
  can't change.
- A new status has no `key`: the server makes one that never changes (the site never sends its own).
- Names: not empty, ≤ 40, unique in the project. `name_en` empty → the Arabic name. At most 15 statuses.
  The first status can't be in the `blocked`, `done` or `cancelled` family (new tasks start there). All: 422 on `statuses`.
- Removing a status that tasks are in → **409**, with the count. Log `statuses` (`from`/`to`: the names).

**Phases** (`PUT /projects/:id/phases {phases: [{id?, name}]}`, the whole list in order):

- A new phase has no `id`. Names not empty, ≤ 80, unique; at most 20 (422 on `phases`).
- Removing a phase that tasks are in → **409**, with the count. Log `phases`.

**No sprints** (27 December 2026): the site no longer uses them. The server may drop their endpoints, fields (`uses_sprints`, `sprint_id`) and report rows, or keep them and ignore them; it must not require them.

**No project templates** (27 December 2026): the site no longer uses them. The server may drop their endpoints and `template_id`, or keep them and ignore them.

**History** (`GET /projects/:id/history`): `[{id, project_id, actor_id, kind, from?, to?, note?, at}]`. Like the
task history, nobody can edit or hide it through the API.

**Completed projects** (the client, 30 November 2026: "any completed project we don't want it to show anywhere, but make
a place for them; the monitor can add PDFs and notes to the completed projects"):

- The site leaves `state: "done"` projects out of the projects list, the dashboards, My tasks, the reports table and the
  bug form, and shows them on their own page (`/?show=done`). `GET /projects` keeps returning them; nothing changes there.
- **Closing files:** the PDFs are the project's ordinary files (section 8, `POST /attachments` with the project as owner).
  Uploading to a **done** project must stay allowed for the `monitor` and the `ceo` (do not block it by state).
- **Closing notes:** `GET/POST /projects/:id/notes`, `DELETE /project-notes/:id` (the table above). Store
  `project_notes {id, project_id, author_id, body, created_at}`. No notification.

## 7. Notifications

Shapes: `src/features/notifications/types.ts`; the kinds and which are required: `src/shared/api/notification-kinds.ts`.
The demo server makes them in `src/mock/notify.ts`: that file is the exact reference for **who gets what**.

`Notification`: `{id, user_id, kind, actor_id?, project_id?, task_id?, announcement_id?, bug_id?, chat_key?, data, at, read}`. `data` is a **copy taken when it was
made** (`task_code`, `task_title`, `project_name`, `project_name_en`, `status`, `status_en`, `due`, `decision`, `note`, `pm_id`),
so the text stays right after the task changes. The site writes the sentence from `kind` + `data` in the reader's language.

**General rules:** nobody is told about their own action (`actor_id` never gets it); one notification per person per event;
a kind the person turned off isn't sent (unless it is required). Each person reads only their own.

| `kind` | When | Who gets it |
|---|---|---|
| `task_assigned` | a task is created with an assignee or participants, its assignee changes, or participants are added | the new assignee; the participants just added |
| `task_status` | a task moves (data: `status`, `status_en`, and the blocked reason as `note`) | the assignee, the participants and the project's PM |
| `task_comment` | a comment is added | (the client, 29 November 2026) the task's **creator**, its assignee and participants, the project's **members** and PM, and everyone who commented on that task before; once each, never the writer, and not the people mentioned (they get `task_mention`). `data.note` = the first 120 letters of the comment |
| `task_mention` | a comment calls someone with @ | the people in `mentions` (once each). Same `data` as `task_comment`. Not required: it can be turned off |
| `task_due_changed` | the due day changes (data: `due`, the reason as `note`) | the assignee and the participants |
| `task_due_soon` | the due day is tomorrow or today, and the task isn't done | the assignee and the participants, **once per task and due day** |
| `task_overdue` | the due day has passed, and the task isn't done | the assignee and the participants, once per task and due day |
| `approval_requested` | someone asks to mark a task done | the project's PM and its team leaders (`lead` members). *Assumption: not the CEO.* |
| `approval_decided` | the request is approved (also by moving the task to done) or sent back (data: `decision`, `note`) | the person who asked |
| `project_added` | a project is created with you in it, or you are added | the new member |
| `project_pm` | the PM changes (data: `pm_id`, `note`) | every member, the new PM included |
| `project_plan` | the project's dates change (data: `due` = the new end, `note`) | every member |
| `announcement` | a new announcement is posted (`announcement_id`; data: `title`) | every active person except the author |
| `bug_reported` | a bug is reported (`bug_id`; data: `bug_code`, `bug_title`) | the project's PM and team leaders |
| `bug_assigned` | a bug is given to a developer | the developer |
| `bug_status` | a bug moves (data: `bug_status`, the send-back reason as `note`) | its reporter, its developer, the project's PM |
| `bug_late` | the expected fix day has passed and the bug isn't closed (a daily reminder, like `task_overdue`) | the developer and the PM, once per bug and day |
| `github_pr_merged` | a pull request that mentions your task is merged (data: `note` = "repo #n") | the task's assignee |
| `team_joined` | you are put in a team or made its leader (`team_id`, so the notification opens the team, 29 November 2026; data: `note` = the team's name) | that person |
| `account_locked` | an account locks after wrong passwords (data: `note` = the person's name) | every active admin |
| `review_final` | a performance review of you is made final (data: `note` = the period) | the reviewed person |
| `dependency_done` | the last unfinished task another task waited for is done (`task_id` = the waiting task; data: `note` = the finished task's code) | the waiting task's assignee and participants |
| `chat_mention` | someone writes @ and your name in a chat (`chat_key`; data: `note` = the message's start) | the mentioned members (section 11) |
| `birthday_soon` | a colleague's birthday is exactly 7 days away (data: `person_id`, `person_name`, `person_name_en`, `due`) | every active `monitor` and the `ceo`, once per person and year (section 20) |
| `birthday_today` | a colleague's birthday is today (the same data) | the same, once per person and year (section 20) |
| `rating_given` | the **monitoring officer** gives a quick rating, private ones too (30 November 2026: "whenever she rates, it shows for the CEO"); `team_id` for a team; data: `score`, `note` = the reason's start, `factors` = `"quality:5,deadlines:3"`, and `team_name`/`team_name_en` or `person_id`/`person_name`/`person_name_en` | every active `ceo`; not required |
| `team_rated` | a team gets a quick rating that isn't private, or one is made visible (`team_id`; data: `team_name`, `team_name_en`, `score`, `note` = the reason's start) | the team's leader (section 21) |
| `person_rated` | a person gets a quick rating that isn't private, or one is made visible (data: `score`, `note` = the reason's start) | that person (section 21) |
| `watch_task_created` | a task is created in a project (data: the task's words) | everyone with **Overwatch** on in that project (section 7.1) |
| `daily_checkin` | the morning reminder: "check your tasks and add the new ones" (data: `due` = the day, `note` = how many open projects) | everyone in an open project, every day at 10:00 (section 7.2). **Required** |
| `watch_task_done` | a task in that project becomes done: moved to a done status, or its completion approved | the same (section 7.1) |

**Reminders** (`task_due_soon`, `task_overdue`, and the birthdays of section 20) come from the calendar, not from an action: the real server should make
them **once a day** (a scheduled job). The demo makes them when someone opens their notifications.

**Preferences** (`PUT /notifications/preferences`, `{ [kind]: boolean }`; a missing kind means on): **required kinds can't be
turned off** (`false` → 422 on `prefs`), and unknown kinds → 422. *Assumption, to confirm with the client:* the required ones
are `task_assigned`, `task_overdue`, `approval_requested`, `approval_decided`, `project_added`, `announcement` (the brief says
employees receive a notification for each new announcement), `bug_assigned`.

### 7.1 Overwatch: follow a whole project (14 December 2026)

Yasser: "anyone can enable a button in projects, called Overwatch, and make it notify who enabled it every new task or a task
completed". A switch on the project's page, **for the person themselves**: anyone who may see the project may turn it on or off
(not the system admin, who sees no projects). It is a personal choice, so it works in read-only mode too.

- `PUT /projects/:id/watch` turns it on, `DELETE /projects/:id/watch` turns it off. Both return the `Project`; 404 when the person
  can't see the project. Doing it twice is not an error.
- `Project.watching` (boolean, in `GET /projects` and `GET /projects/:id`): is it on **for the person asking**. Store it as
  `(project_id, user_id)` pairs; nobody else's list is ever shown.
- While on, the person gets `watch_task_created` and `watch_task_done` for that project (the table above), never for their own
  action, and like any kind they can turn those two off in their preferences. Not required.
- When someone leaves the project or loses sight of it, drop their pair.

### 7.2 The morning reminder (14 December 2026)

Yasser: "for anyone in an open project, the site sends them a notification every day at 10 am reminding them to check tasks
and make new ones; monitor and CEO can turn it off for themselves or change the period".

- **Who:** every active person who is the manager or a member of a project that is not `done` (active or paused),
  plus every active `monitor` and the `ceo` while any project is open (they follow every project). Never the system admin.
- **When:** a scheduled job, **once a day at 10:00 Asia/Baghdad**. One `daily_checkin` per person per day; `data.due` = that day,
  `data.note` = how many open projects they are in. It opens `/my-tasks` (the projects page for the monitor and the CEO).
- **Required** for everyone: not in the ordinary preferences (`daily_checkin: false` there → 422).
- **The monitor's and the CEO's own setting:** `GET /notifications/checkin` → `{on, every_days, hour}` (default
  `{on: true, every_days: 1, hour: 10}`); `PUT /notifications/checkin` with the same shape. `every_days` ∈ 1, 2, 3, 7;
  `hour` 0–23 (the site offers 7–16). Anyone else → 403 (they always get the default). Bad values → 422 on that field.
  With `on: false` they get none; otherwise one at `hour` once `every_days` days have passed since the last one.
- The demo makes it when the list is read (the open app reads it every 30 s), from the hour on.

Live updates: the bell should update without a reload. Today the site refreshes when this browser saves something, and the
open app asks `GET /notifications` and `GET /chats` again **every 30 seconds** (to ring and show a system notification for
what is new: section 22); with the server's WebSocket (section 25), the message `notification` tells the site to load
the list again at once. The bell also lists the chats with unread messages (from `unread` in `GET /chats`, nothing
stored), so `unread` must be right: messages from others after the person's last `POST /chats/:key/read`.

## 8. File attachments

Shapes: `src/features/attachments/types.ts`. Rules (types and sizes): `src/features/attachments/rules.ts`. The demo backend
(`src/features/attachments/mock.ts`) is the reference. Files belong to a **task**, a **project**, a **bug** (section 10) or a
chat **message** (section 11, its own rules for who may add and remove).

`Attachment`: `{id, owner_type: "task" | "project" | "bug" | "message" | "note", owner_id, name, size, mime, url, uploaded_by, at, voice?}`. `url` is where the site
downloads it from (a short-lived signed link is fine). The site shows a preview for `image/png|jpeg|gif|webp` only.

**Signed links (22 November 2026):** please give the **same** link for a file for a while (for example round the
`expires` time to the next hour, so the signature does not change on every request). The chat asks for messages every
3 seconds; a link that changed each time made a voice message start loading again every 3 seconds ("I have to press it
a lot"). The site now keeps the first link it got for a file until it stops working (`src/shared/lib/stable-url.ts`),
but a stable link also saves downloads and lets the browser cache pictures. Serve files with `Accept-Ranges: bytes`.
`voice` (`{duration_s, peaks}`) is there only on a chat voice message's recording (section 11, *Voice messages*): the site
shows it as a player instead of a file.

**Uploading** (`POST /tasks/:id/attachments` or `POST /projects/:id/attachments`, `multipart/form-data` with one field `file`):

- Who: everyone who **takes part** in the project: its members, `ceo`, `monitor`; **not** `admin` (403). A task's project
  is the one checked. A project or task you can't see → 404.
- **Types** (by extension, and the server must also check the real content): `png jpg jpeg gif webp pdf doc docx xls xlsx ppt
  pptx txt csv md zip jam` (`md` = Markdown, `text/markdown`, added 29 November 2026; the Go server already allows it. `jam` added 8 December 2026: stored and downloaded as `application/octet-stream`, never opened; its content can't be checked like a picture's, so only the extension and size are checked). **Never SVG or HTML** (they can run code in a browser). Other types → 422 on `file`.
- **Size:** up to **50 MB** per file (raised from 10 MB on 8 December 2026: "send files more than 10 MB"; the server, its proxy and Cloudflare must all let a 50 MB upload through); an empty file → 422 on `file`. At most **30 files** per task or project (422).
  *(Assumptions, BRIEF question 13: the client hasn't said sizes, types or where files are stored.)*
- Keep the original `name` (≤ 200 letters) for showing it; store the file under a server-made name. Serve downloads with
  `Content-Disposition: attachment` so the browser downloads instead of opening them.
- Log `attachment_added` in the task's or project's history (`to`: the name).

**Voice recordings** go through the same call, on a chat message only, with a second form field `voice`. Their own types
and limits (not the list above) are in section 11, *Voice messages*. An audio file sent **without** `voice` is refused like
any type not in the list (422 on `file`).

**Files on notes (14 December 2026, Yasser: "when a monitor sends a request to the CEO she should be able to add a file
with it").** A monitoring note or a request to the CEO (section 7, `MonitorNote`) may carry files: `GET` and `POST
/notes/:id/attachments`, same types and sizes as above, at most **5** per note (the site stops at 5).
- **See:** whoever may see the note (its writer, the CEO, the people it was shared with, and the monitoring officer for
  requests); anyone else → 404. **But** a request's writer sees only **their own** files: the files the monitoring
  officer adds when she sends it on are for the CEO, like her `forward_note`.
- **Add:** the note's writer; on a request also the monitoring officer and the CEO. Others → 403.
- The site saves the note first, then uploads each file to it (`POST /monitoring/notes` or
  `POST /monitoring/requests/:id/forward`, then `POST /notes/:id/attachments`). No history line for note files.
- **Removing:** only the person who uploaded it.

**Removing** (`DELETE /attachments/:id`): the person who uploaded it, the project's PM, or the `ceo` (403 otherwise). Log
`attachment_removed` (`from`: the name). The history keeps the name even after the file is gone.

**Pictures and files in task comments (19 December 2026, Yasser: "make it we can put pics in the task comments
too"). Done on the server the same day (backend commit a809c16), and used by the site.** The owner type **`comment`**,
like `message` and `note`:
- `GET /comments/:id/attachments` and `POST /comments/:id/attachments` (multipart, one field `file`): the same types and
  sizes as task files (above), at most **10** per comment. `DELETE /attachments/:id` as it is.
- **See:** whoever can see the comment's task; anyone else → 404. **Add:** only the comment's writer (403 otherwise),
  while the comment is not deleted. The site posts the comment first, then uploads each file to it, like a chat message.
  A comment may be sent with files and no text: `body` stays required, and the site sends **"📎"** as its text (it
  doesn't show that text under the comment).
- **Remove:** the person who uploaded it, the project's PM or the `ceo`, like task files.
- **On the comment itself:** `attachments: Attachment[]` on each `TaskComment` in `GET /tasks/:id/comments`, like
  chat messages. The site uses it; when it is missing, it asks `GET /comments/:id/attachments` for that comment.
- **When a comment is deleted** (or kept as `deleted` because it has replies), its files go too.
- No history line of their own (the comment is already in the history).
On the site: the comment and reply boxes take up to 10 files (the button, a drop on the box, or Ctrl+V); pictures show
under the comment, open in the viewer and can be copied.

**File names as they were written (19 December 2026, TSK-1146).** A file sent from a phone showed in the list as
`%D8%AA%D9%82%D9%8A…` instead of its Arabic name: the name reached the server percent-encoded and was saved that way.
Please, when saving `name`: if it holds `%XX` codes and decodes to valid UTF-8 with no `/` or `\`, save the decoded
name (the site now also shows such names decoded, `src/shared/lib/file-name.ts`, and sends decoded names itself). On
download, send the name both ways, so every browser saves it with the right Arabic name:
`Content-Disposition: attachment; filename="<ASCII fallback>"; filename*=UTF-8''<percent-encoded name>` (RFC 6266).

**Copying pictures (19 December 2026, Yasser: "everywhere that contains pics, make it able to copy and paste").** Every
picture on the site now has a copy button (task, project, bug and request files, the chat's pictures, profile pictures,
banners, server pictures, custom emoji). To copy, the browser **fetches the picture** with `fetch(url)` and puts it on
the clipboard; for that, the answer must carry `Access-Control-Allow-Origin` for the site's address. The API's CORS
middleware already does it for addresses on the API itself. **Please check that the same header comes back on every
place a picture is served from**: signed links, a storage bucket or a CDN host (for example R2), profile pictures,
banners, server pictures and emoji. Without it, the copy button says "couldn't copy" (nothing else breaks).

**PDF files open inside the site (24 December 2026, Yasser: "make me a preview for PDF and I can click a button for
download").** A PDF in a task, a project, a bug, a request, a comment, the chat or the reports archive opens in a window
of the site with a Download button. The browser reads it with `fetch(url)`, like a picture that is copied, so nothing new
is needed: the same `Access-Control-Allow-Origin` header on every file address, signed links too, and
`Content-Disposition: attachment` as before (the site shows the bytes it read, never the address). A file that isn't a real
PDF is not shown, only downloaded. A link whose `expires` has passed says "couldn't open it, refresh the page".

## 9. Announcements

Shapes: `src/features/announcements/types.ts`. Rules: `src/features/announcements/rules.ts`. The demo backend
(`src/features/announcements/mock.ts`) is the reference.

`Announcement`: `{id, title, body, important, author_id, created_at, seen, seen_count, audience_count}`. `seen` is for the
person asking; `seen_count` / `audience_count` count active people only.

- **Who posts** (`POST /announcements {title, body, important}`): `ceo`, `admin` and `monitor` (403 for others). The monitoring officer posts too (the client, 21 November 2026).
  `title` required, trimmed, ≤ 160 (422 on `title`); `body` ≤ 5000. *(Assumption, to confirm with the client.)*
- **One person's right to post (22 December 2026):** a new `users` column `can_post_announcements` (boolean, default false).
  With it a `pm`, `lead` or `employee` may post too, also when their custom role has the action off; never a `viewer`. It
  gives nothing else: removing others' announcements and the seen lists stay as they are.
  - Send it, always as true or false, in `GET /me`, in the sign-in answer and in `GET /admin/users`. The site shows the
    switch on the account only when `GET /admin/users` has the field.
  - `PATCH /admin/users/:id` takes `can_post_announcements` from whoever may change the account (`admin`, `ceo`, `monitor`; 403
    for others). Audit: a `can_post_announcements` line on `user_changed`, `to: "yes"` or `"no"`.
  - Rules: `canPostAnnouncements` and `postsByOwnRight` in `src/features/announcements/rules.ts`.
- **Audience:** every active person in the company. The author counts as having seen it. Everyone else gets the
  `announcement` notification (section 7), which can't be turned off.
- **Seen:** `POST /announcements/:id/seen` when someone opens it. Only the first time counts (keep its time).
- **Who has seen it** (`GET /announcements/:id/reads`): the author, `ceo`, `admin` (403 for others). `seen` in the order
  people opened it, `not_seen` = active people who haven't.
- **Order:** important ones first, then newest first.
- **Removing:** `DELETE /announcements/:id` (author, `ceo`, `admin`). The audit log records it.
- **Changing** one that is posted: section 9.2.

### 9.1 Old announcements a person hid (on the server since 2 January 2027)

On «الإعلانات» each person may put old announcements out of their own sight, after a question, and bring them back. Nobody
else's list changes and nothing is removed: `GET /announcements` stays as it is, with all of them. It works exactly like the
hidden requests (18.3): `GET /me/hidden-announcements` and `PUT /me/hidden-announcements` (signed in, one's own only, also
for a `viewer` and in read-only mode), the same body both ways:

```text
{ hidden: { [announcement_id: string]: string } }        // at most 500 (422 on `hidden`); the text is kept as it is sent
```

- `PUT` replaces the whole list. The server only keeps it; the site compares.
- Until the call is there (404) the list stays in the browser, and goes up once when it is.

### 9.2 Changing an announcement (TSK-1616; on the server since 2 January 2027)

After it is posted an announcement could only be removed. Now its words can be put right or brought up to date, and it can
stop being (or become) an important one.

- `PATCH /announcements/:id` `{ title, body, important }`, for whoever may remove it (`CanManageAnnouncement`; 403 for
  others, 404 when it is not there). The same checks as `POST`: `title` required, trimmed, ≤ 160; `body` ≤ 5000 (422 on the
  field). The site always sends all three. The answer is the `Announcement`.
- A new column `edited_at` (a time, empty at first), set when something really changed: saving the same words changes nothing.
- **`edited_at` in every `Announcement`** the server sends (`GET /announcements`, `GET /announcements/:id`, and the answers to
  `POST` and `PATCH`): the time, or `null`. The site shows "edited" beside the date, and **shows the "Edit" button only when
  the field is there**, so nothing has to be released for it.
- Nobody is told again, and who has seen it stays as it is. Like every change it goes out on the WebSocket.
- Audit: `announcement_changed`, with the title it has now.

### 9.3 A poll in an announcement (TSK-1655; on the server since 2 January 2027)

Whoever writes an announcement can add a poll to it, and everyone it is for votes. Shapes: `Poll`, `PollInput`, `PollVote` in
`src/features/announcements/types.ts`; rules: `src/features/announcements/poll.ts`; the demo backend shows every case.

**`poll` in every `Announcement`** the server sends (the lists, one, and the answers to `POST`, `PATCH` and the calls below):
`null` when there is none, otherwise

```text
{ question: string,                                   // "" = the announcement's title is the question
  options: [{ id: number, text: string, votes: number }],   // in the order they were written
  multiple: boolean,                                  // more than one option may be chosen
  ends_on: "YYYY-MM-DD" | null,                       // the last day one can vote, in the company's time zone
  ended: boolean,                                     // that day is over, or it was ended by hand
  voters: number,                                     // how many people have voted
  mine: number[] }                                    // the options I chose
```

`votes` and `voters` count active people only, like `seen_count`. **The site offers a poll only when the field is there**, so
nothing has to be released for it.

- **Writing one:** `POST` and `PATCH /announcements…` take `poll`: `{ question, options: string[], multiple, ends_on }`, or `null`
  for none. When it is left out, `POST` makes none and `PATCH` leaves the poll as it is. Trim the texts and drop empty options. 422
  on `poll_question` (over 160 letters), `poll_options` (fewer than 2, more than 10, one over 100 letters, or two the same), and
  `poll_ends_on` (a day before today, unless it is the day it had).
- **Changing one:** while nobody has voted everything can change, and `null` takes it out. After the first vote only `ends_on`
  can: another question, other options, another `multiple` or `null` answer 409 `BAD_STATE`, and the options keep their ids. A new
  `ends_on` opens a poll again that was ended by hand. A change to the poll is a change to the announcement (`edited_at`).
- **Voting:** `PUT /announcements/:id/vote` `{ options: number[] }`, everyone signed in, **also a `viewer` and in read-only mode**
  (add it to `isOwnBookkeepingRoute`, beside `/seen`). It replaces this person's vote; an empty list takes it back. 404 without a
  poll, 409 `BAD_STATE` when it has ended, 422 on `options` for an unknown option or for two when `multiple` is off. The answer is
  the `Announcement`. **It never changes `edited_at`** (a hidden announcement would come back), and nobody is told; it goes out on
  the WebSocket like `seen`.
- **Ending it:** `POST /announcements/:id/poll/end`, for whoever may change the announcement (403 for others); the answer is the
  `Announcement`. Already ended: nothing changes. Audit: `announcement_changed`.
- **Who chose what:** `GET /announcements/:id/votes` → `[{ user_id, options: number[], at }]` in the order they voted, for whoever may
  change the announcement (403 for others). The site tells people this before they vote.
- Removing the announcement removes its votes.

### 9.4 Pictures and videos in an announcement (2 January 2027, TSK-1659): not on the server yet

Whoever writes an announcement can add up to 10 pictures and videos to it, and everyone sees them in it. Shapes: `Media`,
`AnnouncementInput` in `src/features/announcements/types.ts`; rules: `src/features/announcements/media.ts`; the demo backend
shows every case.

**`media` in every `Announcement`** the server sends (the lists, one, and the answers to `POST`, `PATCH`, the vote and the
poll's end): `[]` when there are none, otherwise in the order they were given

```text
[{ id: number, name: string,
   size: number,                       // in bytes
   mime: "image/…" | "video/…",
   url: string,                        // a signed address, like the files of section 8
   width: number | null, height: number | null }]   // in points, as the site sent them
```

**The site offers pictures and videos only when the field is there**, so nothing has to be released for it.

- **Sending one:** `POST /announcements/media`, multipart: `file`, and `width` and `height` when the site knows them → 201 with its
  `Media`. For whoever may post (`CanPostAnnouncements`), and for who wrote an announcement and changes it; 403 for others. The
  files go up **first**, while the words are being written, and the announcement then names them: so nobody is told about an
  announcement whose pictures are still on their way.
- **What may be sent** (422 on `file`), known by the file's first bytes and not by its name: PNG, JPEG, GIF, WebP up to 50 MB; MP4,
  WebM, MOV up to 95 MB (Cloudflare takes no request over 100 MB). No SVG: it can hold a script. There is no limit on a
  video's length. An ordinary video can take minutes to arrive on a slow line, so this call needs the same long read limit as the
  project's video (section 29).
- **Naming them:** `POST` and `PATCH /announcements…` take `media: number[]`, the ids in the order they show. When it is left out,
  `POST` has none and `PATCH` leaves them as they are; `[]` takes them all out. 422 on `media`: more than 10, the same one twice,
  one that isn't there, one that somebody else sent, or one that is in another announcement. Those that were in the announcement
  already may stay in it, whoever sent them.
- What a `PATCH` leaves out is removed, the file too. A change to them is a change to the announcement (`edited_at`); the same ids
  in the same order change nothing. Audit: `announcement_changed`, field `media`.
- **The signed addresses** are read by an `<img>` and a `<video>`, so they need no `Authorization`. They answer `Range` requests
  (`Accept-Ranges: bytes`; without it a video can't be moved forward, and an iPhone doesn't play it at all), and come with
  `Content-Disposition: inline`, the file's true `Content-Type` and `X-Content-Type-Options: nosniff`: the phone app opens a video
  in the phone's own player. Everyone signed in may read them, as they may read the announcement.
- An address stays the same for an hour, as those of section 8 do (otherwise every reload of the page would download all of them
  again), **and is good for at least one hour more**: one that ends at the next full hour would stop a video in the middle.
  Pictures also carry the CORS header, like every other picture, so that they can be copied.
- **Not used:** one that no announcement names after 24 hours is removed, the file too. Removing the announcement removes its
  files.

## 10. Bug tracker

Shapes: `src/features/bugs/types.ts`. Rules (who may do what, which status follows which): `src/features/bugs/rules.ts`.
The demo backend (`src/features/bugs/mock.ts`) is the reference.

`Bug`: `{id, code, project_id, phase_id?, task_id?, title, description, severity, priority, status, reported_by, assignee_id?,
due?, created_at, updated_at, closed_at?}`. `code` is made by the server (`BUG-…`). `severity`: `critical`, `high`, `medium`,
`low` (how bad); `priority`: `high`, `medium`, `low` (how soon). `due` is the expected fix day.

**Reporting** (`POST /projects/:id/bugs {title, description, severity, priority, phase_id?, task_id?, assignee_id?, due?}`):
everyone who takes part in the project (403 for `admin`). `title` required ≤ 160; `severity` required; the phase and the task
must be of this project, the developer a member (422 on the field). `assignee_id` and `due` are kept **only when a manager
reports** (the PM or a team leader in the project, or the `monitor`); from anyone else they are ignored. Starts `assigned` when it has a
developer, else `reported`. Notify `bug_reported` and, with a developer, `bug_assigned`.

**Changing** (`PATCH /bugs/:id`): the project's PM and team leaders, and the `monitor` on every project (her «إجراءات سريعة» / Quick actions page, the client 22 November 2026: every open bug on one line, assign, severity, priority, day and the next move, all with these same calls). "Managers" below includes her. Log `severity`, `priority`, `due`, `assignee`, and
`edited` for the title or description. Giving a `reported` bug a developer also moves it to `assigned` (logged).

**The flow** (`POST /bugs/:id/status {status, note?}`), from the brief:

| From | To | Who |
|---|---|---|
| `reported` | `assigned` (needs a developer, 422 on `assignee_id`) | managers |
| `assigned` | `fixing` | the developer, managers |
| `fixing` | `testing` | the developer, managers |
| `testing` | `closed`, or `reopened` | the reporter, managers |
| `reopened` | `fixing` | the developer, managers |
| `closed` | `reopened` | the reporter, managers |

Any other move → 422 on `status`; a move this person may not make → 403. `reopened` **needs `note`** (why it isn't fixed,
≤ 300; 422 on `note`). `closed` sets `closed_at`; leaving `closed` clears it. Log `status` (`from`, `to`, `note`); notify
`bug_status`. *(Who may do what is an assumption, to confirm with the client.)*

**Late:** `due` before today and not `closed`. The site counts and filters these; the server sends `bug_late` once a day.

**Inside projects and tasks** (Yasser, 14 December 2026): the bugs are no longer a page of their own in the menu. Each
project has its Bugs list (`/projects/:id/bugs`) and each task's page lists the bugs about it, so the site asks
`GET /bugs?project_id=5` and `GET /bugs?task_id=42`. Both filters are optional and may come together; without them the
answer is as before (every bug in the projects this person sees). A project or task this person can't see answers an
**empty list** (200), like an unknown one, never its bugs. Reporting from a task's page sends that task's `task_id` (already
in `POST /projects/:id/bugs`; it must be a task of this project, 422 on `task_id`).

**Reports** (the brief: open, closed, late; by project and team): the site builds them from `GET /bugs` (the totals page
`/bugs`, opened from the CEO's and the monitor's dashboards; each project row there opens that project's list). **By team** waits for
the client's answer on what a team is (BRIEF question 6); today the site shows **by project** and **by developer**.

## 11. Chat

Shapes: `src/features/chat/types.ts`. Rules (keys, limits, mentions): `src/features/chat/rules.ts`. The demo backend
(`src/features/chat/mock.ts`, and who belongs to which chat in `src/mock/chat.ts`) is the reference.

**The chats** (the brief: project, team and private chats; the client added group chats). A chat's key is safe in a web
address: `p-3` (project 3), `t-1` (team 1), `d-7` (private chat 7), `g-2` (group 2); a server's channel is `c-12` (section 11b) and a
broadcast channel `b-4` (section 11f).

| Kind | Members | Exists |
|---|---|---|
| project | the project's PM and members, **read each time** (someone removed from the project stops seeing its chat), plus every active `ceo` and `monitor` | always, one per project |
| team | the active people with that `team_id`, plus every active `ceo` and `monitor` | always, one per team |
| private | the two people | made by `POST /chats/direct` the first time; **one per pair** |
| group | the people picked by its maker (stored: `groups: {id, name, created_by, member_ids, created_at}`) | made by `POST /chats/groups` |

The monitoring and evaluation officer (`monitor`) is in every project and team chat, like the `ceo`, so she can follow all
the work's conversations (the client). Private chats and groups stay closed to anyone who isn't in them.

`Team`: `{id, name, name_en?, lead_id?}` (`src/shared/api/types.ts`). *Assumption, BRIEF question 6 is open:* a team is
fixed, not made per project. `GET /teams` will come with the admin part.

**Who:** only a chat's members read it, write in it, see its files and are counted in it. **Not a member, or no such chat
→ 404** (the same answer, so nobody learns which chats exist). No role sees other people's chats, not the CEO either
(*assumption*: the audit log of a later part decides if the admin may).

`Conversation`: `{key, kind, title, title_en?, member_ids, created_by?, last_message?, unread}`. `kind` is `project`,
`team`, `direct` or `group`. `title` is the project's, team's or group's name (empty for a private chat: the site names it
after the other person). `created_by` (groups only) is the person who manages the group. `unread` = messages from others
after the last one this person read.

`Message`: `{id, chat, author_id, body, reply_to?, mentions, created_at, files, reactions?, deleted?}`. `files` are its attachments (section 8,
owner type `message`).

**Pages (22 November 2026):** a chat opens with its newest 30 messages (`GET /chats/:key/messages?limit=30`, also
every 3 seconds while it is open), and scrolling to the top asks `?before=<oldest id shown>&limit=10` (10 at a time) until a page comes
back with fewer than 10. Always oldest first inside a page. A reply's original that is not loaded yet is reached by
asking older pages the same way.

**Sending** (`POST /chats/:key/messages {body, reply_to?, mentions?}`):

- `body` trimmed, ≤ **4000** (422 on `body`). An empty `body` is allowed only because the site uploads the files right
  after (`POST /messages/:id/attachments`); the real server may prefer one `multipart` call with the files.
- **When a file doesn't get through** (2 January 2027, TSK-1620, TSK-1623) the message is there without it. The site and
  the phone app keep what is missing in the writing box, and sending again puts it on **the same message** (changed words
  go with `PATCH /messages/:id`). It first asks what the server has of it (`GET …/messages?before=<id + 1>&limit=1`): a file
  may have arrived though its answer didn't, and then it is not sent again. If the person takes it out of the box or leaves the chat, a message with no words and
  no files is deleted (`DELETE /messages/:id`); one with words or other files stays.
- Until its file is there, a message with `body: ""`, `files: []` and not `deleted` shows as "Sending a file…", and
  after 5 minutes as "The file did not arrive" (`missingFile` in `src/features/chat/rules.ts`). Nobody sees an empty bubble.
  Please **remove a deleted message completely** when it never had words or a file, instead of leaving "This message was
  deleted" in its place, and clean away such messages older than about an hour (the app closed in the middle).
- **Time:** an upload may take minutes. The site gives up only when nothing of the file has moved for 30 seconds
  (`src/shared/api/post-file.ts`; also the project's video and the reports archive), so a proxy in front of the server should
  not cut a request that is still moving.
- `reply_to` must be a message **of the same chat** (422 on `reply_to`).
- `mentions`: user ids. The server keeps only **members of the chat**, never the writer (nobody outside learns what was
  said). Each one gets `chat_mention` (section 7) with `chat_key` and `data.note` = the first 120 letters.
- The writer has read their own message (move their read mark).

**Read marks** (`POST /chats/:key/read`): saves the newest message's id for this person. Send it when a chat is opened and
when a new message arrives in the open chat. Keep one mark per person per chat (`chat_reads: {chat, user_id, last_id}`).

**Files in a chat:** `POST /messages/:id/attachments` only by **the message's writer**; members see them; only the writer
removes them (no PM override). The same types and sizes as section 8; **no history entry** (a chat isn't a task).

**Voice messages** (the client: "voice messages in our chat"). A voice message is an ordinary message with **no text**
and **one audio file**, sent with the same two calls as a message with files, so every chat rule above applies to it
unchanged: members only (404 otherwise), the CEO private-chat rule (403), a read-only chat has no microphone, `reply_to`
works, `mentions` don't apply (there is no text), and read marks and unread counts count it like any message.

1. `POST /chats/:key/messages {body: "", reply_to?}` → the `Message` (as today).
2. `POST /messages/:id/attachments`, `multipart/form-data` with two fields:
   - `file`: the recording. The browser records with `MediaRecorder` in the best format it has: `audio/webm;codecs=opus`
     (Chrome, Edge, Firefox), `audio/mp4` (AAC: Safari on iPhone and Mac), else `audio/ogg;codecs=opus`; mono, about
     **32 kbps** (about 240 KB a minute). Named `voice-<date>.webm`, `.m4a` or `.ogg`.
   - `voice`: a JSON text `{"duration_s": 12.4, "peaks": [0, 14, 100, …]}`: the length in seconds (one decimal) and
     **48** whole numbers 0–100, the loudness of each slice from the start to the end, worked out in the browser, so a
     bubble draws its bars and its length without downloading the audio.
   - Answer: the `Attachment` with `voice` (`{duration_s, peaks}` as stored) and `mime` the **real** type.

The server checks (each → **422** on the field in brackets, unless said):

| Check | Rule |
|---|---|
| Owner | a `message` only (a task, bug or project → 422 on `voice`); only the message's **writer** (403); a member of its chat (404) |
| One per message | a message that already has a recording (`file`) |
| Type, by name | `webm weba ogg oga opus mp4 m4a aac mp3` (`file`) |
| Type, by content | the first bytes must be WebM/Matroska `1A 45 DF A3`, Ogg `OggS`, MP4 `....ftyp` (check it has sound and no video), MP3 `ID3` or an MPEG frame, or AAC ADTS `FF F1`/`FF F9`. Store `mime` from **this**, not from the name or the browser: `audio/webm`, `audio/ogg`, `audio/mp4`, `audio/mpeg`, `audio/aac` (`file`) |
| Size | not empty, at most **5 MB** (`file`) |
| Length | `duration_s` more than 0 and at most **300** (5 minutes) (`voice`). The site stops recording at 5:00. The server may measure the real length (ffprobe) and keep that instead |
| Waveform | `peaks`: exactly **48** whole numbers 0–100 (`voice`) |

- Store the file like other files (a server-made name, `Content-Disposition: attachment` on download) and keep `voice`
  beside it. No history entry (a chat isn't a task). Removing follows *Files in a chat* above.
- Serve the audio so a browser can play it from its link: the right `Content-Type` and **range requests**
  (`Accept-Ranges: bytes`), so Safari plays it and people can jump in it. The site loads it only when someone presses play.
- The rules are in `src/features/attachments/rules.ts` (`MAX_VOICE_SECONDS`, `MAX_VOICE_BYTES`, `VOICE_EXTENSIONS`,
  `sniffAudio`, `voiceProblem`); the demo backend's `addVoice` (`src/features/attachments/mock.ts`) is the reference.
- *Later, if wanted:* one `multipart` call that makes the message and its recording together (no empty message is left if
  the upload fails); a "voice message" text for new-message alerts (a voice message is a `Message` with `body: ""` whose
  `files[]` has `voice`); and a "listened" mark kept on the server (today it is kept in the receiver's browser only).
- *The demo* keeps the audio as a `data:` link in the browser's storage, at most 1.5 MB each, and only the newest **6**
  recordings keep their audio (an older one keeps its bubble, length and bars; its `url` becomes empty), because the
  browser's storage holds about 5 MB for all the demo data.

**Group chats** (the client asked that the monitoring officer can "use chat and make group chats"):

| Call | Body | Answer | Who |
|---|---|---|---|
| `POST /chats/groups` | `{name, member_ids}` | the new `Conversation` | `monitor`, `pm`, `lead` and the `ceo` (`canCreateGroupChat`); others → **403** |
| `PATCH /chats/:key` | `{name?, member_ids?}` | the changed `Conversation` | a member who manages the group (`created_by`), or the `ceo` if she is a member (`canManageGroupChat`); other members → **403** |
| `POST /chats/:key/leave` | none | nothing | any member |

- `name`: trimmed, required, ≤ **60** letters (422 on `name`).
- `member_ids`: the other people. The maker (on create) or the manager (on change) is **always added**, whatever was
  sent; repeats are dropped. Each must be an **active** person who is **not the system admin**, and there must be **at
  least 2** besides the maker/manager (422 on `member_ids`). On `PATCH`, `member_ids` is the **whole new list**: people
  left out are removed and stop seeing the group at once.
- Not a member, no such group, or a key that isn't a group (`p-1` on `PATCH` or `/leave`) → **404**, like the other chats.
  The `ceo` does not see groups she is not in (*assumption*, like private chats).
- **Leaving:** the person is taken out and their read mark removed. If the manager leaves, the next member in the list
  manages the group, so it never has nobody to change it. A group whose last member left is not shown to anyone.
- Messages, mentions, read marks and files work in a group exactly as in the other chats.
- *Not built yet:* a notification when someone is added to a group (no notification kind for it yet), deleting a group,
  and a group picture.

**Reactions (the client, 28 November 2026: "react to a message with emoji"):** `Message` gets
`reactions?: [{emoji, user_ids}]`, in the order each emoji was first used; leave it out when there are none.

| Call | Body | Answer | Who |
|---|---|---|---|
| `PUT /messages/:id/reaction` | `{emoji}`, or `{emoji: null}` to take one's reaction away | the changed `Message` | any member of the message's chat (404 otherwise) |

- **One reaction per person per message:** a new emoji replaces theirs; the same one again from the site sends `null`.
- `emoji` must be **one** emoji (with its skin tone or joiners), at most 16 characters (422 on `emoji`): the site's
  `isOneEmoji` (`src/features/chat/rules.ts`). A deleted message takes no reactions (422 on `emoji`).
- No notification and no history entry. Store it as `message_reactions: {message_id, user_id, emoji, created_at}`, one
  row per person per message, and group the rows by emoji (the oldest first) in the answer.

**Deleting messages (the client, 28 November 2026: "the one that made the group chat can delete a message for all;
everyone else deletes messages on their end only"):**

| Call | Answer | Who |
|---|---|---|
| `POST /messages/:id/hide` | nothing | any member of the message's chat: it goes for **this person only** |
| `DELETE /messages/:id` | the `Message`, now deleted | **its writer within 60 minutes of sending it, in any chat** (14 December 2026); otherwise the person who **manages the group** (`created_by`), or the `ceo` if she is in the group, in a **group** chat only (in a server's channel: `manage_messages`); anyone else → **403**; not a member → 404 |
| `PATCH /messages/:id {body}` | the `Message`, with `edited_at` | its writer, within 60 minutes of sending it, not deleted; else **403**. Same text checks as sending; no new notification |

- **For me:** keep `message_hidden: {message_id, user_id}`; `GET /chats/:key/messages`, `GET /chats` (`last_message`,
  `unread`) and `GET /chats/:key/shared` leave out the messages this person hid. The others still see them.
- **For everyone:** the message stays in its place (replies to it still point somewhere) with `deleted: true`, `body: ""`,
  `mentions: []`, no `reactions`, no `pinned` (section 11g), and its files removed (delete the attachment rows and the stored files). The site shows
  "this message was deleted". Doing it again answers the same message (no error).
- The CEO may do it too in a group she is in (the CEO rule: she may do everything any job can). A note in the audit log
  is welcome but not needed by the site.

**What was shared (the client, 28 November 2026: "press on someone and see what they sent before, their media and docs,
like Telegram or WhatsApp"):** `GET /chats/:key/shared?from=<user id>` → `Shared` (`src/features/chat/types.ts`):

```json
{
  "media": [{ "file": { /* Attachment */ }, "message_id": 41, "author_id": 5, "created_at": "…" }],
  "files": [{ "file": { /* Attachment */ }, "message_id": 40, "author_id": 2, "created_at": "…" }],
  "links": [{ "link": "www.example.org", "href": "https://www.example.org", "message_id": 39, "author_id": 5, "created_at": "…" }]
}
```

- Members only (404 otherwise). Newest first. `from` (optional): only what that person sent.
- `media`: the pictures (`png jpg gif webp`). `files`: the other files. Voice messages are in neither. Messages deleted for
  everyone, or hidden by this person, are left out.
- `links`: every `http(s)://…` or `www.…` address in the messages' text, found the same way as the site's `splitLinks`
  (`src/features/chat/rules.ts`): a full stop, comma or unmatched closing bracket at the end is not part of it; `www.…`
  opens as `https://www.…`; nothing but http and https.
- *Later, if a chat gets very long:* `?kind=media&before=<message id>&limit=60` pages. The site shows everything it gets.

**Muting a chat (the client, 29 November 2026: "someone can mute any chat or any group"):** `PUT /chats/:key/mute
{for: "8h" | "1w" | "always" | null}` → the `Conversation`. Members only (404 otherwise); any other `for` → 422 on `for`.

- Store `chat_mutes: {chat, user_id, until?}` (`until` = now + 8 hours or 7 days; none for "always"); `null` deletes it.
- `Conversation.muted`: `{until?}` while the mute lasts (leave it out when not muted or when `until` has passed).
- **While muted: no push for that chat's new messages to that person** (`QueueForChatMessage` skips them). The unread
  count still counts, and a `chat_mention` still reaches them (the site says so). The site also makes no sound or alert
  and leaves the chat out of the bell's unread-chat reminders.

**The chat messages preference (29 November 2026):** besides the notification kinds, `PUT /notifications/preferences`
now takes `chat_message: false`: **no push for any new chat message** to that person (mentions are their own kind,
`chat_mention`). Save and return it like a kind. The site groups the preferences (chats, comments, announcements, tasks,
approvals, projects, bugs, monitoring, people, accounts) with one switch per group: `src/features/notifications/pref-groups.ts`.

**GIF search (the client, 28 November 2026; GIPHY, because Google closed the Tenor API):** the key stays on the server
(`GIF_API_KEY`), never in the browser. Built by the server on 28 November 2026.

| Call | Answer | Who |
|---|---|---|
| `GET /gifs/trending?limit=24&pos=` | `GifPage` `{items: [{id, title, preview_url, width, height}], next?}` | signed-in, feature `gifs` on |
| `GET /gifs/search?q=&limit=24&pos=` | the same | the same |
| `POST /messages/:id/gif` `{gif_id}` | **201** the `Attachment` (`mime: "image/gif"`) | the message's writer (403), a member (404) |

- The site asks `trending` when the search box is empty, `search` otherwise, and `pos` = the last page's `next`.
- Safest content (`rating=g`), `lang=ar` for Arabic. Sending downloads a rendition under 10 MB and keeps it like an
  uploaded file, so the chat keeps it if GIPHY removes it. The site sends a GIF as a message of its own: `POST
  /chats/:key/messages {body: "", reply_to?}`, then this call.
- No key, or GIPHY down → **503** `GIFS_UNAVAILABLE`: the panel says so and still offers "from your device". An unknown
  `gif_id` → 422 on `gif_id`. Feature `gifs` off → 403 `FEATURE_OFF` (the CEO is exempt); the site then shows only the
  "GIF from your device" button.
- `preview_url` is GIPHY's own small preview, loaded from GIPHY by the viewer's browser; the panel shows "Powered by
  GIPHY" (its terms). *The demo* has a dozen moving pictures of its own (`src/features/chat/gifs-demo.ts`).

**Live (22 November 2026: "people see the message without refreshing"):** the site reloads the open chat when data
changes in this browser, and, for other people's messages, **asks again while the chat is shown**: `GET /chats/:key/messages`
every **3 seconds** and `GET /chats` every **10 seconds**, only while the tab is visible (and at once when it is shown again).
Please keep both calls light (an index on `messages(chat, id)`; `ETag`/`304` is welcome). With the server's WebSocket
(section 25), `chat_message {chat}` tells the site to load at once, and the asking drops to once a minute. The demo
keeps one signed-in person per tab, so two tabs can be two people.

**Not built yet** (*the brief doesn't ask*): editing and deleting messages, reactions, typing dots, search in chats,
written versions of voice messages.

## 11b. Servers and channels (like Discord, 14 December 2026)

Yasser asked for the chat to work like Discord: **servers** with **channels** inside them, made by the people who lead.
The chats above (project, team, private, group) stay as they are, under "Home" (like Discord's private messages).
Shapes: `Server`, `ServerCategory`, `Channel` in `src/features/chat/types.ts`; rules (`canCreateServer`,
`canManageServer`, `channelName`, `SERVER_LIMITS`) in `src/features/chat/rules.ts`; the demo backend in
`src/features/chat/mock.ts` and `channelPeople` in `src/mock/chat.ts` is the reference.

**Who:**
- **Makes a server:** roles `lead`, `pm`, `monitor`, `ceo` (403 for the others). The maker is its **owner** and its
  first member.
- **Changes a server** (name, picture, banner, people, categories, channels): its owner, the `ceo`, and the members whose
  roles give the permission for that change (section 11c). **Deletes it:** only its owner or the `ceo`. Anyone else → 403
  (a member) or 404 (not a member).
- **Sees a server:** its members, and the `ceo` (all servers). Nobody is added by themself: the `monitor` too is in a
  server only when its owner adds her. Not a member → **404**, like a chat.
- **A channel's people:** every member of its server; a **private** channel: only its owner and the `member_ids`
  picked for it (people of the server). The `ceo` sees every channel. Not one of them → 404 for the channel and its
  messages, like a chat.

**Shapes:**
- `Server`: `{id, name, icon_url?, banner, owner_id, member_ids, created_at, categories: ServerCategory[], channels: Channel[]}`.
  `categories` in their order; `channels` **only the ones this person may see**, in order (those with no category first,
  then category by category).
- `banner`: one of `night`, `rose`, `red`, `orange`, `yellow`, `violet`, `sky`, `mint`, `olive` (the site draws the colours),
  **or any colour as `#rrggbb`** (TSK-1105, 15 December 2026, like Discord). Keep it as sent, lower-case; anything else is
  **422** with `errors.banner`. The site writes the initials dark on a light colour.
- `ServerCategory`: `{id, name}`.
- `Channel`: `{id, server_id, category_id (null: above the categories), name, kind: "text"|"voice", topic?, private,
  member_ids (a private channel's picked people, else []), key: "c-<id>", unread}`.

**A channel is a chat:** its key is `c-<id>`, and **all the chat calls of section 11 work on it unchanged**: `GET/POST
/chats/c-12/messages`, read, mute, reactions, files, GIFs, voice notes, deleting. Delete a message for everyone: its
writer's server's **owner** (or the `ceo`), like a group's manager. Mentions and notifications of a channel work like a
group's. A channel is **not** in `GET /chats` (the list of Home): the site reads channels from `GET /servers`.

| Call | Body | Answer |
|---|---|---|
| `GET /servers` | | the servers this person is in (the `ceo`: all) |
| `POST /servers` | `{name, banner?}` | **201** the `Server`, with one category "القنوات النصية" and its channel `#عام`, like Discord |
| `PATCH /servers/:id` | `{name?, banner?}` | the `Server` |
| `PUT /servers/:id/icon` | multipart `file` (PNG, JPEG, WebP or GIF, at most 512 KB; the site sends a 256 px square) | the `Server` with `icon_url` |
| `DELETE /servers/:id/icon` | | the `Server` without `icon_url` |
| `DELETE /servers/:id` | | 204; its categories, channels and all their messages and files go |
| `POST /servers/:id/members` | `{user_ids}` (active people only) | the `Server` |
| `POST /servers/:id/leave` | | 204; the owner can't leave (422: they delete it instead). They also leave its private channels |
| `POST /servers/:id/categories` | `{name}` | **201** `ServerCategory`, last in order |
| `PATCH /categories/:id` | `{name}` | `ServerCategory` |
| `DELETE /categories/:id` | | 204; **its channels stay**, with `category_id: null` |
| `POST /servers/:id/channels` | `{name, kind, category_id, private?, member_ids?}` | **201** `Channel`, last in its category |
| `PATCH /channels/:id` | `{name?, topic?, category_id?, private?, member_ids?}` | `Channel` |
| `DELETE /channels/:id` | | 204; its messages and files go |

**Checks (422 on the field, Arabic and English like the others):**
- `name` of a server: required, at most 100. A category: required, at most 100. A topic: at most 1024.
- A channel's `name` is **written the channel way** by the server too: lower case, spaces → `-`, only letters (any
  language), digits, `_` and `-`, no `-` at the ends, at most 100 (`channelName` in rules.ts). Nothing left → 422.
- `kind: "voice"` → 422 for now (**voice channels come later**; the site shows them as "coming soon").
- `category_id` must be a category of the same server. `member_ids` of a private channel: only people of the server
  (others are dropped; the owner is never listed, they always see it).

**Live:** with the WebSocket (section 25), please send `servers_changed {server_id}` to a server's members when it, its
categories or its channels change, and the usual `chat_message {chat: "c-12"}` for channel messages. Until then the
site reloads `GET /servers` when the chat page loads and after each change it makes.

**Not built yet:** voice channels, reordering by dragging. Custom emoji: section 11d. Roles, access, bans and the audit
log: section 11c.

## 11c. A server's settings: roles, members, access, requests, bans, audit log (14 December 2026)

Like Discord's server settings. Shapes: `ServerRole`, `ServerPermission`, `ServerMember`, `ServerBan`, `JoinRequest`,
`ServerAuditEntry`, `DiscoverableServer` in `src/features/chat/types.ts`; rules (`PERMISSIONS`, `permissionsOf`,
`serverCan`, `ROLE_COLORS`) in `src/features/chat/rules.ts`; the demo backend in `src/features/chat/mock.ts`.

**Permissions** (`ServerPermission`):

| Key | Allows |
|---|---|
| `manage_server` | name, icon, banner, access and rules (`PATCH /servers/:id` without `everyone`), reading the audit log |
| `manage_roles` | roles, giving and taking them, `everyone` (@everyone's permissions) |
| `manage_channels` | categories and channels (section 11b calls that were "owner only") |
| `manage_emoji` | the server's own emoji (section 11d) |
| `invite_members` | `POST /servers/:id/members`, reading and deciding join requests |
| `kick_members` | `DELETE /servers/:id/members/:userId` |
| `ban_members` | bans and lifting them |
| `manage_messages` | deleting other people's messages for everyone in the server's channels |

- **Changed 14 December 2026 (Yasser): only admins run a server.** A role's `permissions` is now either
  `["administrator"]` (an **admin** role) or `[]` (a **label**, such as "Frontend" or "Backend": a name and a colour
  that group people, no powers). Any other key in an old role is ignored.
- A person's permissions (`my_permissions`) = **all of the keys above** for the server's owner, the `ceo` and anyone
  with an admin role; **none** for everyone else (`permissionsOf`, `isServerAdmin` in rules.ts). `everyone` gives
  nothing: it is always `[]`, and `PATCH /servers/:id` with a non-empty `everyone` → **422** on `everyone`.
  Deleting the server stays the owner's and the CEO's only. Without the permission → **403**.
- **Every member, with no role at all, still** reads and writes in the channels they can see, replies, reacts, edits
  and deletes their own messages, sends files, and leaves. Powers only add to that.
- **Only the owner and the CEO appoint admins** (`canAppointAdmins`): an admin gets **403** "Only the server's owner
  and the CEO make or remove admins." when they create, change or delete an admin role, make a label an admin role,
  give or take an admin role, or kick or ban an admin. Admins manage the labels and everything else.
- **Roles never touch the server's creator**: the owner always has every power, whatever roles they hold, and
  `PUT /servers/:id/members/:ownerId/roles` by anyone but the owner or the CEO → **403**.
- **Order**: `roles` come top first. A member's **highest** role gives their name's colour and their group in the
  member list. `PUT /servers/:id/roles/order` with `{role_ids}` (every role of the server, each once, top first) sets
  it; a list that is not exactly the server's roles → **422** on `role_ids`.
- `Server` (section 11b) gains: `access`, `rules`, `roles` (top first), `everyone`, `member_roles` (`{ "5": [2] }`),
  `my_permissions` (what **this** person may do: the site shows and hides by it), and `requests` (the number of
  waiting join requests, **0** for people without `invite_members`).
- A new server starts with `access: "invite"`, no rules, no roles and `everyone: []`.

**Access** (`access`): `invite` = only people added by someone with `invite_members`; `apply` = shown in Explore,
people ask after reading the rules and are accepted or denied; `open` = shown in Explore, anyone in the company joins at
once. Changing to `invite` drops the waiting requests. `rules`: at most 10, each at most 300 letters, empty ones dropped.

| Call | Body | Answer | Needs |
|---|---|---|---|
| `GET /servers/:id/members` | | `ServerMember[]` `{user_id, joined_at, role_ids}` | a member (or the CEO) |
| `DELETE /servers/:id/members/:userId` | | 204; out of the server, its private channels and its roles | `kick_members`; never the owner or oneself (422); an admin: owner or CEO only (403) |
| `PUT /servers/:id/members/:userId/roles` | `{role_ids}` (unknown ids dropped) | `ServerMember` | `manage_roles`; giving or taking an admin role, or the owner's roles: owner or CEO only |
| `POST /servers/:id/roles` | `{name, color, permissions}` (`[]` or `["administrator"]`) | **201** `ServerRole`, last in order | `manage_roles`; an admin role: owner or CEO only |
| `PATCH /roles/:id` | `{name?, color?, permissions?}` | `ServerRole` | `manage_roles`; an admin role, or making one: owner or CEO only |
| `DELETE /roles/:id` | | 204; taken from every member | `manage_roles`; an admin role: owner or CEO only |
| `PUT /servers/:id/roles/order` | `{role_ids}` top first, every role once | `ServerRole[]` in the new order | `manage_roles` |
| `GET /servers/:id/bans` | | `ServerBan[]` `{user_id, reason?, by, at}` | `ban_members` |
| `POST /servers/:id/bans` | `{user_id, reason?}` (reason at most 512) | 204; out of the server, their request dropped | `ban_members`; never the owner or oneself (422); an admin: owner or CEO only (403) |
| `DELETE /servers/:id/bans/:userId` | | 204 | `ban_members` |
| `GET /servers/:id/requests` | | `JoinRequest[]` `{id, server_id, user_id, at}`, oldest first | `invite_members` |
| `POST /requests/:id/accept` · `/deny` | | 204; accept puts the person in at once. Already decided → 404 | `invite_members` |
| `GET /servers/:id/audit` | | `ServerAuditEntry[]` newest first, at most 200 | `manage_server` |
| `GET /servers/discover` | | `DiscoverableServer[]` `{id, name, icon_url?, banner, access, rules, member_count, requested}` | signed in: the `apply` and `open` servers they aren't in and aren't banned from |
| `POST /servers/:id/join` | | `{joined: true}` (open, or already a member) or `{joined: false}` (a request, one per person) | not banned (403); an `invite` server → 404 |
| `DELETE /servers/:id/join` | | 204; takes back one's own waiting request | signed in |

- `color` of a role: `gray`, `red`, `orange`, `yellow`, `green`, `teal`, `blue`, `violet`, `pink` (the site draws them),
  **or any colour as `#rrggbb`** from the colour wheel (14 December 2026; store it lower-case; `#abc`, other names → 422 on `color`).
- The audit log's filters (kind, who did it, who it was done to, how far back, words) and its CSV download work on the
  site from `GET /servers/:id/audit`'s 200 lines: no new call. If logs grow past 200, `?before=<id>` paging is welcome.
  A role's name: required, at most 100.
- A banned person can't be added (422 on `user_ids`), can't join or ask (403), and doesn't see the server in Explore.
- **The audit log** (`ServerAuditEntry {id, actor_id, action, target?, user_id?, at}`): one line for each change:
  `server_updated`, `icon_changed`, `access_changed` (target = the new access), `category_created|updated|deleted`,
  `channel_created|updated|deleted` (target = "#name"), `role_created|updated|deleted` (target = the role's name), `roles_reordered` (target = the names in the new order, "A › B"),
  `member_roles_changed` (user_id, target = the role names), `member_added`, `member_joined`, `member_left`,
  `member_kicked`, `member_banned` (target = the reason), `member_unbanned`, `request_approved`, `request_denied`. It is
  kept with the server and deleted with it. (It is separate from the company audit log of section 14.)
- **Live:** please send `servers_changed {server_id}` (section 11b) also when roles, members, bans or requests change,
  to the server's members and to the person a request, kick or ban was about.

**Not built yet:** invite links, roles per channel (channel permission overwrites), dragging roles to reorder them,
timeouts, AutoMod. Custom emoji: section 11d.

## 11d. A server's own emoji (14 December 2026)

Like Discord's custom emoji. Shape: `ServerEmoji {id, name, url, by, at}` in `src/features/chat/types.ts`; rules
(`SERVER_EMOJI`, `emojiName`, `splitCustomEmoji`, `customReaction`) in `src/features/chat/rules.ts`.

- `Server` (sections 11b and 11c) gains `emoji: ServerEmoji[]`, the server's emoji in the order they were added, sent
  to every member with the server.
- A new permission, `manage_emoji` (section 11c's list): upload, rename and delete the server's emoji. The owner and
  the `ceo` have it, like every permission. The audit log gains `emoji_created`, `emoji_updated` and `emoji_deleted`
  (target = `":name:"`, or `":old: → :new:"` for a rename).
- **At most 50 per server.** A file is a PNG, JPEG, WebP or GIF, **at most 256 KB**. The site shrinks pictures to fit
  128×128 (WebP) before sending; a GIF is sent as it is, so it stays animated. Please keep GIFs animated when you
  store them.
- **Name:** 2 to 32 characters, only letters (any language, Arabic too), digits and `_`
  (`^[\p{L}\p{N}_]{2,32}$`). It must be unique in the server, ignoring upper/lower case (`LGTM` = `lgtm`). The site
  makes it from the file's name (`party-time.png` → `party_time`, adding `_2` when it is taken).

| Call | Body | Answer | Needs |
|---|---|---|---|
| `POST /servers/:id/emoji` | multipart: `file`, `name` | **201** `ServerEmoji` | `manage_emoji`; 422 `file` (type, size, empty, 50 already), 422 `name` (bad or taken) |
| `PATCH /emoji/:id` | `{name}` | `ServerEmoji` | `manage_emoji`; 422 `name` |
| `DELETE /emoji/:id` | | 204 | `manage_emoji` |

- **In messages:** the text keeps `:name:` as written. The site draws it as the picture when the channel's server has
  an emoji with that name, and leaves it as text otherwise. Nothing changes in the message calls.
- **In reactions** (`POST /messages/:id/reactions`, section 11): `emoji` may also be `":name:"`, accepted only on a
  message in a channel of a server that has that emoji (else **422** `emoji`). Renaming an emoji renames the reactions
  already given with it. Deleting an emoji keeps those reactions; the site shows them as `:name:` text.
- **Live:** `servers_changed {server_id}` (section 11b) when the server's emoji change.

## 11e. Who has seen a message: special members only (14 December 2026)

A special member (section 21.1) sees, under each of their own messages, who of the chat has seen it and who hasn't yet:
two ticks in the accent colour when everyone has seen it, else "seen by 3 of 4"; pressing it lists both groups. It is
built on what the server already keeps: each member's last read message (`POST /chats/:key/read`).

`GET /chats/:key/reads` → `[{ "user_id": 4, "last_id": 16 }, …]`

- One row for **every other member** of the chat, with the id of the last message they read (`0`: never opened it).
  A member has seen message N when `last_id >= N`.
- **A channel** (`c-…`) counts the server's members (its owner included), like its member list; the CEO, who may read
  every channel, is not counted unless they are a member of the server. A project or team chat counts its listed
  members (the CEO and the monitoring officer are members there).
- **403** `FORBIDDEN` when the person is not a special member (the page doesn't ask then); **404** for a chat they
  are not in, like the other chat calls.
- The page asks it with the messages (every few seconds while the chat is open, once a minute while the socket of
  section 25 is up). When the socket is up, a `chat_read` event `{ chat, user_id, last_id }` to the chat's members
  would let it refresh at once (optional: the timer is enough).
- It is never shown to the person who read: nobody is told that a member looked at who read their message.

## 11f. Broadcast channels: the owner and admins post, members react (14 December 2026)

Yasser asked for channels besides servers in the chat's "new" menu, like Telegram's broadcast channels: the **owner**,
and the **admins** the owner picks, post; **anyone who joins reads and reacts only** (no writing, no replies, no files,
no voice notes). They are called "broadcast" (`قناة بث`) so they are not mixed up with a server's text channels
(section 11b, key `c-…`). Shapes: `Conversation` (with `description` and `admin_ids`), `BroadcastInput`,
`BroadcastChange`, `DiscoverableBroadcast` in `src/features/chat/types.ts`; rules (`canUseBroadcasts`,
`canPostInBroadcast`, `canManageBroadcast`, `keepBroadcastAdmins`, `BROADCAST_LIMITS`) in
`src/features/chat/rules.ts`; the demo backend in `src/features/chat/mock.ts` (and `chatPosters` in
`src/mock/chat.ts`) is the reference.

Stored: `broadcasts: {id, name, description?, owner_id, admin_ids, member_ids, created_at}`. `member_ids` has everyone
in it, the owner and the admins too; `admin_ids` never has the owner.

**Who:**
- **Makes, finds and joins:** anyone signed in **except the system admin** (`admin` → 403 on every call below). The
  maker is its **owner** and its first member.
- **Posts** (sends a message, with `reply_to`, files, GIFs and voice notes; edits their own post within the hour):
  the owner, the admins, and the `ceo` (the CEO rule: the CEO may do what any job can). Anyone else → **403**
  `FORBIDDEN` "في قناة البث ينشر صاحبها ومشرفوها فقط. يمكنك التفاعل مع المنشورات." / "Only the channel's owner and admins
  post in a broadcast channel. You can react to the posts." An admin taken off the list stops posting at once, and
  can no longer attach files to their older posts.
- **Reads, reacts, mutes, marks read, deletes for themself, sees what was shared:** every member, as in section 11.
- **Changes it** (name, description, admins) **and deletes it:** the owner and the `ceo` → else 403 (a member) or 404
  (not a member). **Deletes a post for everyone:** its writer within the hour (as everywhere), the owner, the `ceo`.
- **Sees it:** its members (and the `ceo`, for the owner's calls). Not a member → **404** for its messages and every
  chat call, like any chat. Nobody is a member by their job: the `ceo` and the `monitor` join like everyone.

**A broadcast channel is a chat:** its key is `b-<id>`, and **all the chat calls of section 11 work on it** with the
rule above for posting: `GET/POST /chats/b-4/messages`, `POST /chats/b-4/read`, `PUT /chats/b-4/mute`, reactions,
`GET /chats/b-4/shared`, `GET /chats/b-4/reads` (section 11e: every other member). **It is in `GET /chats`** (Home's
list) for its members, as a `Conversation` with `kind: "broadcast"`, `title` = its name, `created_by` = the owner,
`description?`, `admin_ids`, and `unread` counted like the other chats.

| Call | Body | Answer | Needs |
|---|---|---|---|
| `POST /broadcasts` | `{name, description?}` | **201** the `Conversation` (`b-<id>`, the maker its only member) | not `admin` |
| `GET /broadcasts/discover` | | `DiscoverableBroadcast[]` `{id, key, name, description?, owner_id, member_count}`: the ones this person isn't in, the most members first, then the newest | not `admin` |
| `POST /broadcasts/:id/join` | | the `Conversation`. Already a member → the same, nothing changes. **Everything posted before counts as read** (their read mark moves to the newest post) | not `admin`; no such channel → 404 |
| `POST /broadcasts/:id/leave` | | 204; they stop being an admin too, their read mark and mute go | a member (404 otherwise); **the owner → 422** (they delete it instead) |
| `PATCH /broadcasts/:id` | `{name?, description?, admin_ids?, member_ids?}` | the `Conversation` | the owner or the `ceo` (403) |
| `DELETE /broadcasts/:id` | | 204; its messages, their files, read marks and mutes go | the owner or the `ceo` (403) |

**Checks (422 on the field, Arabic and English like the others):**
- `name`: trimmed, required, at most **60** (the same as a group's name).
- `description`: trimmed, at most **300**; empty = none.
- `admin_ids`: the **full list** of admins. Only **members** of the channel (someone who isn't → 422 on `admin_ids`);
  the owner is dropped if sent (they always post); each id once.
- `member_ids` (15 December 2026, Yasser: "make that we can add people to broadcast channels"): the **full list** of
  members besides the owner. New ids are added (the channel shows in their chat list at once, like a joined one),
  missing ones are taken out (like leaving; one who was an admin stops being one). Only **active** people who are not
  the system `admin` (422 on `member_ids`); the owner always stays, sent or not; each id once; at most **500** members
  with the owner (422). `admin_ids` in the same call is checked against the **new** members.

**Live:** with the WebSocket (section 25), the usual `chat_message {chat: "b-4"}` to the channel's members, and
`chat_changed {chat: "b-4"}` (section 25, as for a group) to its members when it is made, renamed, its admins change,
someone joins, leaves, is added or taken out (also to the people added or taken out), or it is deleted. Until then the site reloads `GET /chats` every 10 seconds while the chat page
is open.

**Not built yet:** handing a channel over to another owner (the owner deletes it instead), private channels joined by
an invite link, a channel's picture, comments under a post, and push for every post (the site counts them as unread).

## 11g. Pinned messages (like Discord, 23 December 2026, TSK-1241)

A message can be pinned in its chat, so an important one is found again: a pin button in the chat's header opens the list,
and a line in the chat says who pinned it. It works in **every** kind of chat (`p-`, `t-`, `d-`, `g-`, `c-`, `b-`). Shapes:
`src/features/chat/types.ts`; the rule `canPinMessages` and the limit `CHAT_LIMITS.pins`: `src/features/chat/rules.ts`;
the demo backend (`pins`, `pin`, `unpin` in `src/features/chat/mock.ts`) is the reference.

| Call | Body | Answer | Who |
|---|---|---|---|
| `GET /chats/:key/pins` | | `Message[]`, **the last pinned first**, with `files`, `reactions` and `pinned` like `GET /chats/:key/messages` | the chat's members (404 otherwise) |
| `PUT /messages/:id/pin` | none | the `Message`, with `pinned` | see below |
| `DELETE /messages/:id/pin` | none | the `Message`, without `pinned` | see below |

**New fields:**
- `Message.pinned?: { "by": 4, "at": "2026-12-23T08:00:00Z" }`: who pinned it and when; left out when it isn't pinned.
  On every call that sends messages.
- `Conversation.pins` (`GET /chats`) and `Channel.pins` (`GET /servers`): how many messages are pinned there, **always
  sent, 0 too**. The site shows the pin buttons **only when this number is there**, so nothing breaks before the server
  has the calls.
- `Message.notice?: { "kind": "pin", "message_id": 41 }`: only on the line the server adds (next).

**Who pins and unpins** (403 for the others, 404 for a chat they aren't in):
- A project, team, private or group chat: **any member** (the `viewer` too: it is chat).
- A server's channel: whoever has `manage_messages` there (its owner, its admins, the `ceo`).
- A broadcast channel: whoever posts there (its owner, its admins, the `ceo`).

**Rules:**
- **Pinning adds a line to the chat:** a new row in `messages` with `author_id` = who pinned it, `body: ""`,
  `mentions: []`, `files: []` and `notice`. The site writes the sentence ("Ahmed pinned a message to this chat"). This
  line is **not a message**: leave it out of `unread`, of `last_message` and of `/shared`, send **no push** and no
  notification for it, and refuse to pin it, react to it or answer it (422). Unpinning adds no line.
- Pinning a pinned message again answers it as it is: no second line, `pinned` unchanged. Unpinning one that isn't pinned
  answers it too (no error).
- At most **50** pinned messages in a chat: one more → 422 on `message`. A deleted message can't be pinned (422 on `message`).
- **Deleting a message for everyone unpins it.** One that a person hid for themself is left out of *their* list and count.
- Live: send `chat_message {chat}` (section 25) after pinning **and** unpinning, so the others see it at once.

Stored: three nullable columns on `messages` are enough: `pinned_at`, `pinned_by` and `notice_message_id` (the last one
makes the row a line: `notice_message_id IS NULL` in the `unread` and `last_message` queries), with an index on
`(chat_key, pinned_at)`.

## 11h. Forwarding messages and searching in one chat (like Telegram, 27 December 2026, TSK-1463)

Two calls the chat's new window uses, in **every** kind of chat (`p-`, `t-`, `d-`, `g-`, `c-`, `b-`). Shapes:
`src/features/chat/types.ts`; the rules `canForwardTo` and `CHAT_LIMITS.forward`: `src/features/chat/rules.ts`; the demo
backend (`forward`, `search` in `src/features/chat/mock.ts`) is the reference.

| Call | Body | Answer | Who |
|---|---|---|---|
| `POST /chats/:key/forward` | `{ "message_ids": [41, 42] }` | the new `Message[]` in the chat `:key`, oldest first | whoever may write in `:key` **and** may read each message |
| `GET /chats/:key/search?q=…` | | `Message[]`, **newest first**, at most 100, with `files` like `GET /chats/:key/messages` | the chat's members (404 otherwise) |

**New fields:**
- `Conversation.can?: ("forward" | "search")[]` (`GET /chats`) and `Channel.can` (`GET /servers`): what the server has of
  this section. The site shows each button **only when its word is there**, so nothing breaks before the server has the
  calls, and they can come one at a time.
- `Message.forwarded?: { "author_id": 4 }`: who wrote the message first; left out when it wasn't forwarded. On every call
  that sends messages.

**Rules:**
- Forwarding makes a **new message by the person who forwards** (`author_id` = them, a new `id` and `created_at`), with
  the same `body` and its own copies of the `files` (so deleting the first one leaves the copy whole). Not copied:
  `reply_to`, `mentions` (nobody is called again), `reactions`, `pinned`, `edited_at`.
- A forwarded message that is forwarded again keeps the **first** writer in `forwarded`.
- All or nothing: every message is checked first. At most **100** at a time, none deleted, none that is only a line about
  a pin (422 on `message_ids`); one the person can't read → 404; no right to write in `:key` → 403 (the same rules as
  `POST /chats/:key/messages`: a broadcast channel's admins, a private chat with the `ceo` once the `ceo` wrote there).
- A forwarded message can't be edited, only deleted.
- It counts in `unread`, is `last_message`, sends the push and `chat_message {chat}` (section 25) like any new message.
- Searching looks in `body` and in the files' names, without minding capitals or the Arabic letter forms ("احمد" finds
  "أحمد"), like the site's other searches. Left out: deleted messages, lines about pins, and what the person hid for
  themself. An empty `q` answers `[]`.

Stored: one nullable column, `messages.forwarded_from` (the first writer's id).


## 11i. A nudge in a private chat (29 December 2026, TSK-1507)

"I am talking to you": in a private chat, or from someone's profile, a person sends one emoji (attention, hello, a
question, urgent, a call, important, please, well done, or any other). On the other side the page shakes, a sound plays,
a phone vibrates, and the emoji comes down from the top of the screen with the sender's name and a button that opens the
chat.

**Nothing new is needed.** A nudge is an ordinary message:

```
POST /chats/d-7/messages   { "body": "⚠️\u2063" }
```

- The body is **one emoji, then the character U+2063** (INVISIBLE SEPARATOR, three bytes in UTF-8: `E2 81 A3`). It has no
  width, so any client that doesn't know nudges shows a message with one emoji.
- **Keep the body exactly as it came**, in the message, in `last_message`, on the socket and in the push payload. Go's
  `strings.TrimSpace` leaves U+2063 alone, so today's code is right; a stricter clean-up of messages must leave it too.
- It counts only in a private chat (`d-…`), from someone who may write there (11, 16), and not in a forwarded message. The
  site takes the mark off everything else people type.
- The person who gets it is asked first, on their side: nothing rings or shakes in a muted chat, in "do not disturb"
  (30), or with chat messages turned off (7); then it is an unread message like any other. One older than ten minutes
  doesn't ring either.
- The site waits 10 seconds between two nudges to the same person, on both sides.

**Welcome, when there is time** (the site works without them):

1. The same 10 seconds on the server: a second nudge from one person in one chat within 10 seconds → **429** with
   `message_ar` / `message_en`. The site shows the message and gives the button back.
2. In the push payload of a nudge (22), `vibrate: [200, 80, 200, 80, 400]` for the phone app; the site's own worker does
   this already.

## 12. Dashboard and reports

Shapes: `src/features/reports/types.ts`. **The counting is `src/features/reports/compute.ts`** (pure functions, tested):
the server must give the same numbers. The demo backend is `src/features/reports/mock.ts`.

`GET /reports/overview` → `Overview`: `{today, projects: ProjectRow[], people: PersonRow[], teams: TeamRow[],
bugs: {open, late, closed, critical_open}}`.

- **Who:** `ceo`, `pm`, `monitor`, `lead` (403 for `employee` and `admin`). **Everything is counted over the projects
  this person may see** (section 2): a PM or team leader sees their projects' numbers, the CEO and M&E all.
- `ProjectRow`: the project's fields + `total, done, late, blocked, ratio` (done / total), `planned_ratio` (days gone /
  project length, 0–1; 0 with no `end`), `overdue` (not done and past `end`; never without one), `behind` (active and `ratio + 0.15 < planned_ratio`).
  *(Assumption: "late project" = overdue or more than 15 points behind the plan; to confirm with the client.)*
- `PersonRow`: per assignee in those projects: `open, done, late, blocked, in_review`, `team_id`.
- `TeamRow`: per team with tasks: `members` (active people with the `team_id`), `open, done, late, ratio`.
- `bugs`: open (not `closed`), late (past `due`, not closed), closed, critical and open.

The dashboard also shows the 3 latest announcements (`GET /announcements`). The reports page downloads each table as
CSV in the browser (no server call). Cells that start with `= + - @` are written as text (no spreadsheet formulas).

### 12.1 The reports archive (NEW, 21 December 2026, TSK-1178)

**The live server (checked 21 December 2026):** the routes are there, and a report comes back as `period_from`/`period_to`,
`file_name`, `size_bytes`, `url` and `author_id`. The site reads that shape too (`reports/archive-shape.ts`): the
report's date is `period_to` (else `period_from`, else the day it was added), and with no `url` it uses
`GET /reports/archive/:id/download`. Please always fill `url` with a signed link, like attachments, so the site can read
the file without the sign-in header. On upload the site sends `title`, `report_date`, `period_from` and
`period_to` (both the report's date), `format` (the file's ending: `pdf`, `xlsx`, `xls`, `docx` or `doc`) and `file`.

The task: "a place for the reports: I upload reports as PDF, each with the report's date; a short archive of the
reports". The reports page has a fourth tab, **Reports archive**: a report with its title and the day it is about, listed
newest first. **Since 23 December 2026 a report is a PDF, an Excel or a Word file** (the monitoring officer asked for
the three). A PDF opens in a window of the site (section 8, *PDF files*); an Excel or Word file, which a browser can't
show, is downloaded. Shapes: `ArchivedReport` and `ArchiveInput` in `src/features/reports/types.ts`; rules in
`src/features/reports/rules.ts` (`canAddArchivedReport`, `canRemoveArchivedReport`, `canRestoreArchivedReport`,
`DELETED_REPORT_DAYS`, `daysLeft`, `REPORT_FORMATS`, `reportFormat`, `reportDateProblem`); demo backend in `src/features/reports/mock.ts`.

`ArchivedReport`: `{ id, title, report_date: "YYYY-MM-DD", file: { name, size, url }, uploaded_by: user id, created_at,
deleted_at: time | null, deleted_by: user id | null }`.
`report_date` is the day the report is about, chosen by whoever uploads it (not the upload day). `file.url` opens or
downloads the file, like an attachment's `url` (same storage, same sign-in or signed link, `Content-Disposition` with
`filename*=UTF-8''…`). The site adds **`download=1`** to a link that must download (`Content-Disposition: attachment`),
as the server already understands; without it a PDF opens in the browser (`inline`). The signature must not cover it.

**"Export" on the archive** (Excel, Word, PDF) is made in the browser from the list it already has: no server call.

| Call | Who | What |
|---|---|---|
| `GET /reports/archive` | `ceo`, `pm`, `monitor`, `lead` (else **403**) | Every archived report **not deleted**, **newest `report_date` first**, the same day: the last added first. The whole archive for all four jobs (not per project): a report the monitoring officer adds is seen by her and by the CEO (and the PMs and team leaders). |
| `POST /reports/archive` | the same four jobs (else **403**) | `multipart/form-data`: `title` (text, 1–200 letters after trimming), `report_date` (`YYYY-MM-DD`, a real day, **not after today**), `file` (**PDF, Excel or Word**, by the name's ending: `.pdf`, `.xlsx`, `.xls`, `.docx`, `.doc`; not the kinds with macros; not empty, **≤ 50 MB**). → **201** `ArchivedReport`. **422** with `errors.title`, `errors.report_date` or `errors.file` (the site shows each under its box). |
| `DELETE /reports/archive/:id` | whoever uploaded it, or the `ceo` (else **403**) | **Moves it to the deleted reports** (changed 21 December 2026): sets `deleted_at` = now and `deleted_by` = the person; the file stays. → **204**. **404** when it doesn't exist or is already deleted. |
| `GET /reports/archive/deleted` | the same four jobs (else **403**) | The deleted reports this person may restore: **the ones they uploaded; the CEO: all**. **Last deleted first.** Only those deleted less than 30 days ago. |
| `POST /reports/archive/:id/restore` | whoever uploaded it, or the `ceo` (else **403**) | Puts a deleted report back: `deleted_at` and `deleted_by` back to `null`. → **200** `ArchivedReport`. **404** when it isn't in the deleted reports (never deleted, or already gone for good). |

- A file name sent percent-encoded (`%D8%AA…`) is saved decoded, like attachments (section 8).
- Upload progress: the site sends the file with progress, like attachments; no other step is needed.
- **The 30-day clean-up** (21 December 2026: "a place for deleted reports, for 30 days"): a scheduled job (once a day
  is enough) **deletes for good** every report whose `deleted_at` is 30 days ago or more, **with its file**. Until then
  the file still opens from the deleted reports. The site shows the days left as `deleted_at` + 30 days − now, rounded
  up; nothing else is needed from the server.
- **Audit lines** (22 December 2026, the server already writes them): `report_archived` (with the change `format`),
  `report_archive_deleted` and `report_archive_restored`, with the target `{type: "report_archive", id, label: title}`.

## 13. Performance

Shapes: `src/features/performance/types.ts`. **Counting and scoring: `src/features/performance/metrics.ts`**; who may do
what: `src/features/performance/rules.ts` (both pure and tested). The demo backend is `src/features/performance/mock.ts`.

**Counted for a person over a period** `{from, to}` (query `?from=YYYY-MM-DD&to=YYYY-MM-DD`; 422 on `period` if wrong),
over the projects **the asking person** may see:

- `assigned`: their tasks open at some point in the period (`created_at` ≤ `to`, and not finished before `from`).
- `done`: finished inside the period. *Finished* = the approval's `decided_at`, else the task's last change.
- `late`: finished after its `due`, or still open with `due` before the period's end (or today).
- `completion` = done / assigned; `on_time` = finished on or before `due` / finished with a `due` (null if none);
  `blocked` = blocked now, with the reasons on the person's page.
- **Teams:** the members' numbers added up, `left` = assigned − done, `planned` = the average time-gone of the team's
  projects at the period's end (plan vs actual).

**Criteria** (`GET /performance/criteria`; `PUT /performance/criteria {items}`; `POST /performance/criteria/approve`):
`{items: [{id, name, name_en, kind: "auto"|"manual", metric?: "completion"|"on_time"|"not_late", weight}], approved_by?,
approved_at?, updated_at}`. Only the `ceo` changes or approves (403). Weights are whole numbers adding up to **100**;
every name in both languages; an `auto` one needs its `metric`; **at least one `manual` criterion** (the brief: not on
the number of tasks alone): 422 on `items`. **Any change clears the approval.** *(Assumption: the CEO is "the management".)*

**Scores:** `completion` → completion × 100; `on_time` → on_time × 100 (completion when null); `not_late` →
(1 − late / assigned) × 100. A `manual` criterion: the reviewer's 1–5 stars × 20. **Total** = Σ score × weight / 100, rounded.

**Reviews** (`POST /reviews`, `PATCH /reviews/:id` with `{user_id, period, stars: {criterionId: 1..5}, note}`;
`POST /reviews/:id/finalize`):

- **Who reviews whom** *(assumption)*: the `ceo` anyone; a `pm` the members of their projects; a `lead` the employees
  of their team; never themselves, the CEO or the admin (403). Only a finished period (`to` ≤ today, 422 on `period`).
- The server counts the numbers itself, stores them (`perf`), the criteria as they are (`criteria`), `scores` and
  `total`. Starts as `draft`; only its reviewer changes it (404 for others).
- **Final:** only its reviewer; the criteria must be **approved** (409) and every manual criterion scored (422 on
  `stars`). A final review never changes (409). Notify `review_final` to the person.
- **Who sees:** a draft its reviewer and the `ceo`; a final one also the person, `monitor`, and whoever may review them.

`GET /performance?from&to` → `{people: PersonPerf[], teams: TeamPerf[]}`: `ceo`, `pm`, `monitor`, `lead` (403 others);
people = everyone they may open (the CEO and M&E: everyone but the CEO and admin; a PM: their projects' people; a lead:
their team). `GET /performance/people/:id?from&to` → `{perf, blocked, reviews, can_review}`: themselves, the CEO, M&E,
or who may review them (404 otherwise).

The person's page asks for `GET /performance/people/:id` **twice**: the chosen period, and the same number of days right
before it ("higher / lower than the period before"). Any past `from`/`to` must be answered, also when nothing was assigned
then (`assigned: 0`). If the second call fails, the page only leaves the comparison out.

## 14. Administration and the audit log

Shapes: `src/features/admin/types.ts`; rules: `src/features/admin/rules.ts`; the demo backend: `src/features/admin/mock.ts`,
the sign-in lock in `src/features/auth/mock.ts`, the audit helper in `src/mock/audit.ts`.

### 14.0 The monitor has the system admin's rights (21 December 2026)

Yasser: "make the monitor see and do what the system admin sees and does". So **everything below that says "the admin"
is the monitor's too** (the older, narrower monitor rules in this section are replaced by it), with two limits:

- She **never gives the job `ceo`** (`POST`/`PATCH /admin/users`, also through a custom role): **422** on `role`.
  She may give `admin`.
- She **never changes the CEO's own account** (`PATCH /admin/users/:id` on the CEO, stop or delete it): **403**.

On the server (FOLLOW-UP_Backend):

1. `internal/access/access.go` `CanAdminister`: `u.IsCEO() || u.Role == "admin" || u.Role == "monitor"`. That opens
   every admin call (users, teams, settings, health, import, sessions, unlock, avatars).
2. The two checks that use `u.Role != "admin"` directly, `internal/admin/admin.go` ~1905 and ~2037: use
   `access.CanAdminister(u)`. `CanManageAnnouncement` (access.go ~606) and the birth year in `internal/store/store.go`
   ~140 (`viewer.Role == "admin"`): add the monitor.
3. Keep the two limits above where the monitor's old limits were (admin.go ~536 and ~850): refuse `ceo` as a job she
   gives, and any change to an account whose `role` is `ceo`.
4. Her actions are logged with her as the actor, as the admin's.

The site: her account menu has «إدارة النظام» and «سجل العمليات»; the rules are `hasAdminRights` (shared/lib/access.ts),
`canAdminister`, `rolesToGive`, `canChangeAccount` and `canStopUser` (features/admin/rules.ts).

### 14.0.1 The system admin's rights added to one person's job (27 December 2026)

Two people (Yasser and Ali) need the system admin's work **and** their own. Giving them the job `admin` would take away
their projects, tasks and chats, so the rights are **added** to the account and the job stays. **On the server since
27 December 2026.** The site shows nothing of this on a server that doesn't send the field.

**The field:** a new `users` column `admin_rights` (boolean, default false), the same way as `can_post_announcements`.

- Send it, always as true or false, in `GET /admin/users`, `GET /me`, the sign-in answer, and `me` in `GET /site/live`.
  The switch in the account's window shows only when `GET /admin/users` has the field.
- `PATCH /admin/users/:id` takes `admin_rights` from whoever may change the account (`admin`, `ceo`, `monitor`, and people
  who have the rights themselves); **403** for everyone else.
- Nobody changes their **own** `admin_rights`: **409** `BAD_STATE`, the same guard as their own role.
- Audit: an `admin_rights` line on `user_changed`, `to: "yes"` or `"no"`.
- It has no effect on a `viewer` (they stay view only), and adds nothing to a `ceo`, `monitor` or `admin`.

**What it gives:** everything the job `admin` may do, on top of the person's job. One helper keeps it in one place:

```go
// internal/access/access.go
func HasAdminRights(u *store.User) bool {
	return u.Role == "admin" || u.Role == "monitor" || (u.AdminRights && !u.IsViewer())
}
```

1. `internal/access/access.go`: use it in `CanAdminister` (that opens every `/admin` call: users, teams, settings, health,
   import, sessions, unlock, pictures), `CanSeeProject`, `CanSeeTeam`, `CanPostAnnouncements` and `CanManageAnnouncement`.
2. `internal/advanced/advanced.go`: `HandleGetRoles` and `HandleSaveRoles` (`GET`/`PUT /site/roles`).
3. `internal/store/store.go`: the birth year in `UserJSON` (`canSee`), and `ActiveAdminIDs` (they are told
   `account_locked` too).
4. `internal/announcements/announcements.go` `HandleCreate`: like `can_post_announcements`, a custom role with
   `post_announcement` off doesn't stop them.
5. `ReadOnlyMiddleware` (advanced.go): a custom role's `read_pages` must not answer `READ_ONLY_PAGE` to them on `/admin/…`,
   `/site/roles` and `/announcements`.
6. The monitor's two limits (`u.Role == "monitor"`) stay hers alone: someone with the rights added may give any job and
   change any account, like the system admin.

**What must NOT change:** the checks that **refuse** the `admin` (`u.Role == "admin"` in `CanTakePart`, `CanAddTasks`,
`MadeTask`, task assignees, project members, group chats, broadcast channels, reminders and ratings) stay on the job
alone. Someone with the rights added is still given tasks, chats and is rated as before. "At least one active admin
stays" also counts real `admin` accounts only.

The site: `hasAddedAdminRights`, `hasAdminRights` and `menuOf` in `src/shared/lib/access.ts`; tests:
`tests/unit/added-admin-rights.test.ts`.

**Users** (`GET /admin/users` → `AdminUser[]` with `failed_logins`, `locked_until?`, `last_login_at?`;
`POST /admin/users`; `PATCH /admin/users/:id`): the `admin` (and the CEO) only (403), **except** that the
`monitor` may also `GET /admin/users` and `POST /admin/users` (the client, 24 November 2026: her "Users" page, /users).
She can't give the roles `ceo` or `admin` (422 on `role`, also through a custom role based on them). Her new
account is logged `user_created` with her as the actor. Rule: `canAddUsers` and `rolesToGive` in
`src/features/admin/rules.ts`.

**The monitor removes people** (the client, 7 December 2026: "the monitor can remove users"): she may also send
`PATCH /admin/users/:id` with a body of **only** `{ active: false }` (remove from the platform) or `{ active: true }`
(bring back). Nothing is deleted: it is the same stop as the admin's (sign-in refused, every session ended with reason
`stopped`, logged `user_stopped` / `user_restarted` with her as the actor).

- Any other field in her body (`role`, `title`, `password`, `unlock`, …), even next to `active`: **403**.
- The account is a `ceo` or an `admin` (the roles she can't give, `rolesToGive`): **403**.
- Her own account: **409** `BAD_STATE` (the same rule as the admin's: nobody stops themselves).
- The admin's other guards apply as they are: a `pm` who still runs unfinished projects: **409**.
- Rule: `canStopUser(actor, target)` in `src/features/admin/rules.ts`; the demo backend: `updateUser` in
  `src/features/admin/mock.ts`; tests: `tests/unit/monitor-remove.test.ts`.

- `name` required ≤ 120; `email` valid, stored lower case, **unique** (422 on `email`); `role` one of the six; `title` ≤ 80;
  `team_id` an existing team or null (422); `birth_date` optional, a real past day, age 16–80 (422; section 20).
- **`password`: required on `POST`** (no account is ever made without one: 422 on `password`), optional on `PATCH` (a new
  password for someone who forgot theirs). See 14.5.
- **No account is deleted:** `active: false` stops it (it can't sign in: 403), `true` restarts it. The history stays.
- **Guards (409):** an admin can't change their own role or stop themselves; at least one active admin always stays; a
  `pm` who manages projects that aren't `done` can't lose the role or be stopped (the message names the projects:
  change their PM first).
- `unlock: true` ends a sign-in lock. A changed team notifies the person `team_joined`.

**Sign-in lock** (the brief: "a user who can't sign in for a while"): every wrong password logs `login_failed` (no
password is ever stored). After `lock_after` wrong passwords in a row the account locks for `lock_minutes`: log
`login_locked`, notify every active admin `account_locked`. While locked, sign-in answers **429 `RATE_LIMITED`** (even
with the right password). A good sign-in resets the count and sets `last_login_at`.

**Teams** (`GET /teams`; `POST /admin/teams`, `PATCH /admin/teams/:id` `{name, name_en?, lead_id?, member_ids?, trial?}` → `Team`; `trial`: section 24):
made and changed by the `admin`, the `ceo` and the `monitor` (Yasser for the client, 14 December 2026: "monitor and
ceo should be able to create a new team, edit the old ones"); **403 `FORBIDDEN`** for every other job, on both calls.
Rule: `canManageTeams` in `src/features/admin/rules.ts`; the moves: `teamMoves` in
`src/features/admin/team-members.ts`; tests: `tests/unit/team-manage.test.ts`. The checks, each **422 `VALIDATION`**
on its field:

- `name` required, ≤ 80, unique; `name_en` optional, ≤ 80, unique among teams ignoring case and spaces at the ends.
- `lead_id`: an active user whose job is already `lead`. **Choosing a leader changes the team only, never the person's
  job** (a job is changed on the account: `PATCH /admin/users/:id`, admin and CEO).
- `member_ids`: active users whose job is `lead` or `employee` (the CEO, PMs, monitoring and the admin work across
  teams).

What the server does, in one transaction (the demo: `placePeople` in `src/features/admin/mock.ts`):

- **The leader is always a member:** `lead_id` missing from `member_ids` is added.
- **A person has one team** (`users.team_id`): whoever in `member_ids` is in another team leaves it; active members of
  this team left out of `member_ids` leave it and are in no team (stopped accounts keep their `team_id`). A leader who
  led another team leaves it **with no leader** (`lead_id = null` there).
- **Absent keys keep what is there:** no `lead_id` → the leader stays (only `null` removes it); no `name_en` → it stays;
  no `member_ids` → the people stay (only the leader joins, as before).
- Everyone who joins is told `team_joined`. Team chats (`t-<id>`) read `team_id` each time, so the people move chats
  at once; the leader's page rights (their team's people) follow `team_id` too.
- **Audit:** `team_created` / `team_changed` with the changes `name`, `name_en`, `lead`, `members_added` and
  `members_removed` (names joined by «، »). Every other team that lost its leader or people gets its own
  `team_changed` line, with the same actor.

The site: "New team" on `/teams` and in `/admin?tab=teams`, a pencil on each row of `/teams` and "Edit the team" on
`/teams/:id`, shown only to those three jobs; the window says who moves before it saves.

**Settings** (`GET/PUT /admin/settings`): `{due_soon_days 1–7, lock_after 3–10, lock_minutes 5–120}` (422 on the field).
`due_soon_days` decides when `task_due_soon` starts. **Data health** (`GET /admin/health`): counts of users (active,
stopped, locked), projects, tasks, files and their size, audit lines. Backups: DevOps (BRIEF question 14).

**Audit log** (`GET /audit?action&actor_id&kind&ip&q&from&to`, newest first): `ceo` and `admin` (403 others). Each line
`{id, actor_id?, action, target: {type, id?, label}, changes?: [{field, from?, to?}], at, ip?, user_agent?, session_id?, request_id?}`
(`AuditEntry` in `src/features/admin/types.ts`). **There is no call that changes or removes a line** (the brief: normal
users can't hide it); keep it in its own table, append only: the database user the API runs as may `INSERT` and `SELECT`
on it, never `UPDATE` or `DELETE`, and the new columns are written once with the line, never filled in later.

- **Filters:** `kind` is the part of the platform (`account`, `team`, `settings`, `signin`, `project`, `announcement`,
  `review`, `report`: `ACTION_KIND` in `src/features/admin/audit-words.ts`). `ip` is exact (`192.0.2.14`), or a prefix when it ends
  with `.`, `:` or `*` (`192.0.2.`); without such an ending it matches whole parts only (`192.0.2` matches `192.0.2.14`,
  `192.0.2.1` does not): `ipMatches` in `src/features/admin/audit-detail.ts`. `q` searches the person's name (both
  languages) and email, the action in words, the subject's label, what changed (field, old, new) and the IP, ignoring
  case and Arabic letter forms.
- **New actions:** the site shows an action it has no words for as "other action (its key)", kind "Other" (22 December
  2026), so a new one never breaks the page. **Return every line**: don't hide or delete lines the site may not know.
  Tell the front end about a new action, so it gets its words and its kind. The three report archive actions have the
  kind `report`.
- **Where it came from (written by the server on every line, from the request itself, never from the body):**
  - `ip`: the real client address. Behind Cloudflare that is the **`CF-Connecting-IP`** header; trust it (and
    `X-Forwarded-For`) **only when the request comes from Cloudflare's or our own proxy's addresses**, else use the
    socket's address (anyone can send those headers). IPv6 as written (`2001:db8::1`).
  - `user_agent`: the `User-Agent` header, **cut to 300 characters**. The site reads the browser and system from it
    (`parseUserAgent`); keep the raw text, don't parse it on the server.
  - `session_id`: the id of the sign-in session (the token's session) the action was made in; none for a failed
    sign-in. `request_id`: the request's id as in the server's own logs (so a line can be found there). A good
    sign-in writes no line (it sets `last_login_at`); it starts the session whose id the person's next lines carry.
- **`GET /audit/:id`** → the line plus `{ related_by_actor: AuditEntry[], related_by_target: AuditEntry[] }`, each newest
  first, at most 20, without the line itself: `related_by_actor` = the same `actor_id`'s other lines on the same day
  (the company's time zone, Asia/Baghdad; the demo uses the browser's), empty when the line has no person;
  `related_by_target` = the other lines with the same `target.type` and `target.id` (the same `label` when there is no
  id), and for an account also its failed sign-ins and locks (`login` and `user` targets with the same id). Same
  permissions as the list (403), **404** when there is no such line. The page shows the line from the list at once and
  takes the context from this call (`AuditDrawer`, `src/features/admin/components/audit-drawer.tsx`).
- **Privacy:** IP addresses, devices and sessions are personal data. Only the `admin` and the `ceo` see them (the
  audit calls above); no other call returns them, and they never go into notifications or exports for other jobs.
  **Open question (client, section 26):** how long to keep them. If they must go after a while (for example 12
  months) while the line stays, keep `ip`, `user_agent` and `session_id` in a side table by line id that a scheduled
  job empties, so the line itself is never changed.

Written for:
`user_created`, `user_changed` (with every changed field), `user_stopped`, `user_restarted`, `user_unlocked`,
`team_created`, `team_changed`, `settings_changed`, `login_failed`, `login_locked`, `project_created`,
`project_pm_changed`, `announcement_changed` (section 9.2), `announcement_deleted`, `criteria_changed`,
`criteria_approved`, `review_finalized`, `picture_removed` (someone else's picture, section 19), `rating_deleted` (every removed quick
rating), `rating_changed` (the CEO changing someone else's; section 21), `session_ended`, `sessions_ended`, `users_imported` (14.1, 14.2). (Task, project and bug histories stay where they are, sections 4, 6, 10.)

**The admin's console** (the client: "more pages that help the administrator"): `/admin` has a side menu of its parts:
overview and users, teams, structure (14.4), import (14.2), sessions and security (14.1), the audit log, system health
(14.3) and the settings. Every call below is for the `admin` and the `ceo` only: **403 `FORBIDDEN`** for every other
job, even when the page is opened by its address. Sessions, addresses and devices are personal data (see Privacy above).

### 14.1 Sessions and security

A **session** is one sign-in: the token `POST /auth/login` gives (Sanctum: one `personal_access_tokens` row). The server
keeps, per session: `id` (the token's id or a random id, never the token itself), `user_id`, `ip` and `user_agent` of the
sign-in (as for the audit log: `CF-Connecting-IP` only from Cloudflare's addresses; the User-Agent cut to 300),
`started_at`, `last_seen_at` (updated on each request, at most once a minute), and when it ends `ended_at`, `ended_by`,
`end_reason` (`signed_out`, `admin`, `everywhere`, `stopped`). A session unused for **30 days** has ended by itself (the
token expires: 401). The demo keeps the same records (`sessions` in `src/mock/seed.ts`; `src/features/admin/security.ts`).

- **`GET /admin/sessions`** → `AdminSession[]` (`src/features/admin/types.ts`): `{id, user_id, ip?, user_agent?,
  started_at, last_seen_at, current?}`, only active sessions, the last used first. `current: true` on the session making
  this request.
- **`DELETE /admin/sessions/:id`** → `204`/`{ success: true }`: the token is revoked at once, its next request answers
  **401** (the site then signs out). **409 `BAD_STATE`** for the caller's own current session (signing out is
  `POST /auth/logout`); **404** for a session that does not exist or has ended. Log `session_ended` on the person
  (`target: {type: "user", id: user_id, label: name}`) with `changes`: `session` (its short id), `device` (browser on
  system, e.g. "Chrome 131 on Windows") and `ip`.
- **`DELETE /admin/users/:id/sessions`** ("sign out everywhere") → `{ ended: number }`: every active session of the person
  except the one making the request (so an admin can do it to themselves and stay in). **404** for no such user. Log
  `sessions_ended` with `changes: [{field: "sessions", to: "<count>"}]` when `ended > 0`; nothing when 0.
- **Stopping an account** (`PATCH /admin/users/:id {active: false}`) also ends all its sessions (reason `stopped`; the
  `user_stopped` line is enough, no extra line).
- **`POST /admin/users/:id/unlock`** → the `AdminUser`: `failed_logins` back to 0 and `locked_until` cleared; log
  `user_unlocked` (as the `unlock: true` patch does, which stays). **409** when the account is not locked now; 404 for no
  such user.
- **`GET /admin/security/summary`** → `SecuritySummary`: counted from the `login_failed` lines of the **last 7 days**
  (`days: 7`, `failed_total`); `by_account`: per account (`user_id` when the email is an account's) or, for an unknown
  email, per typed text (`label`, cut to 120), with `count`, `last_at` and the distinct `ips`, the most first;
  `by_ip`: per address with `count`, `last_at` and `accounts` (how many different accounts were tried), the most first;
  `locked`: `{user_id, locked_until, failed}` locked now, the soonest to open first; `never_signed_in`: active accounts
  with no `last_login_at`, `{user_id, created_at?}`, the oldest first; and `lock_after`, `lock_minutes` from the
  settings. The page shows the top 10 of each list. Reference: `securitySummary` in `src/features/admin/security.ts`.
- `GET /admin/users` adds **`created_at`** to each account (the "never signed in, older than 7 days" check counts from
  it).

### 14.2 Importing accounts (CSV)

The page reads the CSV in the browser (`src/features/admin/csv-import.ts`: quotes, commas and new lines inside quotes,
`;` or tab files, the BOM, column names in Arabic or English in any order) and sends the rows as JSON; the server never
gets the file. Columns: `name` (required), `name_en`, `email` (required), `phone`, `job` (the role: a key or its Arabic
or English name; empty = `employee`), `title`, `team` (a team's Arabic or English name; empty = none), `password`
(required: the account's first password, at least `password_min`).

**`POST /admin/users/import`** `{ rows: ImportRow[], dry_run: boolean }` → `ImportResult`
`{ dry_run, rows: [{ line, problems: [{field, problem, other_line?}], user_id? }], created, skipped }`. `line` is the row's
place in `rows` (1 = the first). Every row is checked, and **every** problem of a row is listed:

| `problem` | When |
|---|---|
| `name_missing`, `name_too_long` | no name, or longer than 120 |
| `email_missing`, `email_bad` | no email, or not an email |
| `email_twice` | the same email (any case) on an earlier line of the same import: `other_line` is that line |
| `email_taken` | an account already has it (any case) |
| `role_unknown` | the job is not one of the six (by key, Arabic or English name) |
| `role_not_allowed` | `ceo` or `admin`: never in bulk (made one by one with `POST /admin/users`) |
| `title_too_long` | longer than 80 |
| `team_unknown` | no team by that name |
| `password_missing`, `password_short` | no password (no account is made without one), or shorter than `security.password_min` |

- `dry_run: true` writes nothing (the preview). `dry_run: false` checks again (the data may have changed since the
  preview), creates **only the rows without problems**, in one transaction, and answers with `user_id` on each created
  row; `created` + `skipped` = the rows sent. A created account is like one from `POST /admin/users`: email stored lower
  case, active, `team_joined` sent when it has a team.
- **422 `VALIDATION`** on `rows` when there are none or more than **500** (one request, no partial import).
- **Log:** one `user_created` per account (`changes`: `role`, `team` when set, and `{field: "source", to: "import"}`),
  then one `users_imported` line (`target: {type: "import", label: "<created> / <sent>"}`, `changes`: `created`,
  `skipped`). Nothing is logged for a dry run.

### 14.3 System health (more in `GET /admin/health`)

`GET /admin/health` keeps its fields and adds (all optional: the page says "not sent yet" without them):
`storage: {attachments_bytes, attachments, pictures_bytes, pictures, voice_bytes, voice, audit_bytes}` (files by kind:
attachments of tasks, projects, bugs and messages; profile pictures; chat voice messages; and the audit log's table
size), `storage_quota_bytes` (what the server may store), `backup: {at?, status: "ok"|"failed"|"running"|"unknown",
size_bytes?, note?}` (the last backup as DevOps's job reports it; `note` shown as written) and `server_version`.

The page also shows the front end's version (from `package.json` at build time) and the API address it talks to, and
a **"needs attention"** list, each line linking to its fix (`needsAttention` in `src/features/admin/health.ts`): locked
accounts, storage over **80%** of the quota, a failed backup or one older than **48 hours**, accounts that never signed
in and are older than **7 days**, teams with no active leader, team leaders and employees in no team. The `/admin`
overview shows the same list. The demo invents the quota (5 GB) and a nightly backup, and says so on the page.

### 14.4 Teams and structure

No new call: `/admin/structure` reads `GET /admin/users` and `GET /teams` and fixes with `PATCH /admin/users/:id
{team_id}` (a person in no team) and `PATCH /admin/teams/:id {name, name_en, lead_id}` (a team with no leader, or a
team leader who leads none), with their rules and log lines above. What it lists (`structureOf` in
`src/features/admin/structure.ts`): active team leaders and employees in no team (the CEO, PMs, monitoring and the admin
work across teams), teams whose leader is missing or stopped, a leader with no members, and team leaders who lead no
team.

### 14.5 Passwords (22 November 2026)

The client: "there should be a password when creating one, and everyone should be able to change his password", and
"it shouldn't be able to create a new user without its password". The rule (`src/shared/lib/password.ts`, the same on the
server): at least `security.password_min` characters (the CEO's setting, 6–32, 8 by default), at most 128, not only
spaces. **Keep only a hash** (bcrypt or argon2, Laravel's `Hash::make`), never the password itself; never send it back
in any answer, never write it in the audit log or any other log.

- **`POST /admin/users`**: `password` is **required**: 422 on `password` when missing or too short. The admin's form
  can make a strong random one ("Make one", 12 characters) and shows it so it can be given to the person.
- **`PATCH /admin/users/:id`** with `password`: sets a new password (someone forgot theirs). Log `user_changed` with
  `changes: [{ field: "password" }]` (no `from`/`to`). *(Suggested: end that person's other sessions, 14.1.)*
- **`POST /admin/users/import`**: each row has a `password` (see 14.2): `password_missing` / `password_short`.
- **`PUT /me/password`** `{ current_password, password }` → `{ success: true, data: null }`, for **everyone** signed in:
  422 on `current_password` when it is wrong, 422 on `password` when too short or the same as the current one. Log
  `user_changed` on the person (`changes: [{ field: "password" }]`). Rate-limit it like the sign-in (a wrong current
  password counts as a failed attempt).
- **`PATCH /me`** `{ name, name_en }` → the person (`User`), for **everyone** signed in (the CEO, 15 December 2026,
  TSK-1061: "how can I update my name?"). `name` is needed (trimmed, 1–120, 422 on `name`); `name_en` may be empty
  (kept as none: the site then shows the Arabic name in English too; over 120: 422 on `name_en`). Only these two:
  the job, team, email and active state stay with the admin's `PATCH /admin/users/:id`. Log `user_changed` on the
  person with the fields that changed (`changes: [{ field: "name", from, to }]`). The new name shows everywhere the
  person is shown (it is the same `users` row). Until the server has it, the profile says so (on 404 or 405).
- **`GET /site/live`** also sends `password_min`, so the forms say how long a password must be before sending.

## 15. GitHub

Shapes: `src/features/github/types.ts`; rules: `src/features/github/rules.ts`; the demo backend: `src/features/github/mock.ts`.

**The connection is the server's job:** a GitHub App installed on the company's GitHub organization sends webhooks
(pull requests, pushes) to the backend. **The browser never talks to GitHub and never holds a GitHub key.**

- `GET /projects/:id/github` → `{project_id, enabled, repos}` (can see the project). `PUT /projects/:id/github
  {enabled, repos}`: the project's PM and the `ceo` (403). `repos`: "owner/name" (422 on `repos`), at most 5, no
  duplicates; `enabled: true` needs at least one.
- **Linking:** a pull request (title or branch) or a commit (message) that mentions a task's or bug's **code as a whole
  word** (`TSK-104`, not `TSK-1040`) in one of the project's repositories is linked to it. Other repositories are ignored.
- `GET /tasks/:id/github`, `GET /bugs/:id/github` → `{enabled, repos, items: [{id, kind: "pr"|"commit", repo, ref,
  title, state?: "open"|"merged"|"closed", author, at, url}]}`, newest first; `{enabled: false, repos: [], items: []}`
  when off. **`url` must be an `https://github.com/` address** (the site shows nothing else as a link).
- When a linked pull request is **merged**, notify the task's assignee `github_pr_merged` (data: `note` = "repo #n").
  *(Assumption, BRIEF question 10: one way. The platform shows GitHub; it doesn't move a task by itself.)*

## 16. Monitoring notes and the CEO's inbox

The monitoring and evaluation officer writes **reports** (about a team, a person, a project, or general), **feedback**
on any person (praise or something to improve), and **problems**. She keeps them, and sends any of them to the CEO
whenever she wants. The CEO reads them in her inbox, answers, and marks them done.

```text
MonitorNote {
  id, kind: "report" | "feedback" | "problem", title (≤160), body (≤5000),
  about: { type: "team" | "person" | "project" | "general", id?, label?, label_en? },   // label = a copy of the name
  tone?: "praise" | "improve",              // feedback only
  subject? (≤120),                          // problems: what it is about, in her own words
  people?: [{ id, label, label_en? }],      // problems: the people involved (≤30, anyone active; names copied)
  author_id, created_at,
  sent_at?, ceo_state?: "new" | "seen" | "done", ceo_reply? (≤2000), replied_at?,
  ceo_seen_at?,                             // when the CEO first opened it after it reached her (16 December 2026)
  triage?: "pending" | "forwarded" | "answered",   // requests only: what the monitoring officer did with it
  forward_note? (≤2000), monitor_reply? (≤2000), triaged_by?, triaged_at?,
  returned_at?, returned_by?, returned_reply?, return_note? (≤2000),   // a forwarded request: the CEO's answer sent on (19 December 2026)
  shared_with?: [{ id, label, label_en?, at, seen_at? }],   // reports, feedback, problems sent to people other than the CEO
  comments?: [{ id, author_id, label, label_en?, body, created_at, from_ceo, sent_on_at? }],  // requests: monitoring ↔ CEO only (see below)
  facts?: ReportFacts                       // reports from the report builder: the numbers counted when it was saved
}

ReportFacts {
  about, period: { from, to },              // "YYYY-MM-DD", both included
  assigned, done, left, late, blocked,      // counted exactly like the performance page (section 13)
  completion,                               // done / assigned, 0–1
  on_time: number | null,                   // of the tasks finished in the period that had a due day: share by that day
  planned: number | null,                   // average time gone (plannedRatio at period.to) of the projects involved
  bugs_reported, bugs_closed,               // created_at / closed_at inside the period
  bugs_open,                                // not "closed" now
  rows: [{ type: "person" | "project", id, label, label_en?, assigned, done, late, blocked, completion }],
  counted_at
}
```

| Call | Who | Notes |
|---|---|---|
| `GET /monitoring/notes` | `monitor`, `ceo` | The writer sees hers, and the `monitor` also every request (`kind: "request"`, for the Incoming requests tab); the CEO sees all. Newest first (by `sent_at`, else `created_at`). |
| `POST /monitoring/notes` | `monitor`, `ceo` | Body: `{ kind, title, body, about: { type, id? }, tone?, subject?, people_ids?, send? }`. A problem may be `about: general` with a free `subject` and any `people_ids`. The server copies the name into `about.label`. Feedback must be about a person, not yourself. `send: true` sends it at once to the CEO. `share_ids: number[]` (optional, ≤30, active people; the writer and the CEO are skipped) sends it to those people too (see below). A report from the builder also sends `period: { from, to }`: the server counts the numbers **again** itself (never trusts numbers from the browser) and keeps them in `facts`; `period` on another kind, or with `about: general`, is **422**. |
| `GET /monitoring/report-facts?type=&id=&from=&to=` | `monitor`, `ceo` | The report builder. `type` is `team`, `person` or `project`. A team: its members' tasks in every project, one row per member (members with no task included). A person: their tasks, one row per project they have tasks in. A project: its tasks, one row per person with tasks in it. Bugs: a project's bugs; for a team or a person, the bugs assigned to them. Bad period or unknown `id`: **422** (`period`, `about`). Others: **403**. |
| `POST /monitoring/notes/:id/send` | its writer, `ceo` | Sets `sent_at` = now and `ceo_state` = "new" (sending again brings it back to "new") and clears `ceo_seen_at` (it waits to be opened again; the same on `/forward`). Notifies every active CEO: kind `note_sent`, `data.title`. |
| `POST /monitoring/notes/:id/share` | its writer, `ceo` | Body: `{ user_ids: number[] }` (at least one: **422** `share_ids`). Not for requests (**403**). Adds each new person to `shared_with` (the writer, the CEO and people already there are skipped) and notifies them: kind `note_sent`, `data.title`, `data.queue: "received"`. |
| `GET /monitoring/received` | signed in | The notes whose `shared_with` holds me, newest first (the "Received from monitoring" tab of the Requests page). |
| `POST /monitoring/notes/:id/seen` | a person in `shared_with` | Sets my `seen_at` once (the writer sees who opened it). Not sent to me: **404**. |
| `POST /monitoring/requests/:id/forward` | `monitor`, `ceo` | Body: `{ note? }` (≤2000, for the CEO's eyes). Only a `triage: "pending"` request (else **409 `BAD_STATE`**). Sets `triage: "forwarded"`, `triaged_by`, `triaged_at`, `forward_note`, then sends it to the CEO like `/send` (`sent_at`, `ceo_state: "new"`, `note_sent` to the CEOs). |
| `POST /monitoring/requests/:id/answer` | `monitor`, `ceo` | Body: `{ reply }` (required, ≤2000: **422** `reply`). Only a pending request (**409**). Sets `triage: "answered"`, `monitor_reply`, `triaged_by`, `triaged_at`; it is **not** sent to the CEO. Notifies the writer: kind `note_answered`, `data.title`, `data.note` = the reply, `data.note_kind: "request"`. |
| `POST /monitoring/requests/:id/return` | `monitor`, `ceo` | **New, 19 December 2026.** Body: `{ note? }` (≤2000, her own word to the person who asked: **422** `note`). Sends the CEO's answer to a request she **forwarded** on to the person who asked. Only `triage: "forwarded"` (else **409 `BAD_STATE`**), and only when there is an answer not sent yet: `ceo_reply` set and (`returned_at` empty, or `replied_at` later than `returned_at`), else **409**. Sets `returned_at` = now, `returned_by`, `returned_reply` = the current `ceo_reply`, `return_note`. Notifies the writer: kind `note_answered`, `data.title`, `data.note` = the CEO's answer, `data.note_kind: "request"`. **New, 23 December 2026: `comment_ids?: number[]`**, see "An answer in the comments" below. |
| `POST /monitoring/notes/:id/comments` | `monitor`, `ceo` | Body: `{ body }` (trimmed, 1–2000, 422 on `body`). The monitor's note (15 December 2026): "comments in the requests section, with Dr. Ali". Only on a **request** that has **reached the CEO** (`sent_at` set: forwarded, or sent straight to her); otherwise, and for anyone else, **403**; a note they can't see: 404. Adds `{ id, author_id, label, label_en, body, created_at, from_ceo }` (the name copied) to `comments` and answers the note. Tells the other side with **`note_comment`** `{ title }`: the CEOs, and the monitoring officers with `queue: "monitor"` (not the writer). **Only the monitor and the CEO get `comments`**: leave the field out of the note for everyone else, the person who asked included (like `forward_note`). New notification kind `note_comment` (group "monitoring", may be switched off). |
| `PATCH /monitoring/notes/:id` | the `monitor` who wrote it | Yasser, 15 December 2026: the monitoring officer changes a request she sent the CEO. Only `kind: "request"` written by her (else **403**). Body: `{ subject, title, body }`, each trimmed and required, the same limits as `POST` (**422** on the field). Not once the CEO has answered it (`ceo_reply`) or marked it done: **409 `BAD_STATE`**. Sets `edited_at` (only when something changed) → the note; the CEO's inbox shows it marked edited. |
| `DELETE /monitoring/notes/:id` | the `monitor` who wrote it | Deletes her own request (`kind: "request"`, else **403**) at any time, with its files, comments and the CEO's answer; it leaves the CEO's inbox. → **204**. Others: **403**; unknown: **404**. |
| `GET /ceo/inbox` | `ceo` | Every sent note, newest first. Others: **403**. |
| `POST /ceo/inbox/:id/answer` | `ceo` | Body: `{ state: "seen" | "done", reply?, reopen? }`. Opening a note sends "seen". The first such call after the note reached her (`ceo_seen_at` empty) sets **`ceo_seen_at`** = now; later calls leave it (16 December 2026: the monitoring officer sees when the CEO received a request, `sent_at`, and when she opened it, `ceo_seen_at`). A reply notifies the writer: kind `note_answered`, `data.title`, `data.note` = the reply. "done" stays done when only opened again; `reopen: true` (with "seen") takes a done note back to "seen". Done notes are never deleted: the inbox shows them under "Done" (the CEO's archive), so `GET /ceo/inbox` keeps returning them. |

- A note you may not see answers **404** (like one that doesn't exist). Validation errors are **422** with per-field
  messages (`title`, `body`, `about`, `kind`, `reply`) in Arabic and English, like every other form.
- `note_sent` and `note_answered` are **required** notifications (nobody can turn them off). `note_answered` carries
  `data.note_kind` ("request" opens the Requests page). `note_sent` carries `data.queue`: `"monitor"` (a request waiting
  for the monitoring officer: opens `/monitoring?show=requests`), `"received"` (a note sent to me: opens
  `/requests?tab=received`), or nothing (the CEO's inbox).

**Requests (every job but the CEO, since 21 November 2026):** anyone except the CEO sends a note with
`kind: "request"`, a `subject` (required, anything) and `about: { type: "general" }`. The CEO: **403** for
`kind: "request"` (the one agreed exception to the CEO rule: requests go to the CEO).

**Requests pass through the monitoring officer (the client, 22 November 2026):** a new request is **not** sent to the
CEO. It gets `triage: "pending"` (no `sent_at`) and every active `monitor` is notified (`note_sent`,
`data.queue: "monitor"`). She then either **forwards** it to the CEO (`/forward`, with an optional note) or **answers**
it herself (`/answer`). Once forwarded, the CEO's answer (`/ceo/inbox/:id/answer`) **comes back to her first**
(**changed 19 December 2026**, Yasser: "there should be a button for the monitor to send the request back with the answer
to the person of the request"; before, it went straight to the writer):
- The CEO's reply on a `triage: "forwarded"` request notifies every active `monitor` (not the writer): kind
  `note_answered`, `data.title`, `data.note` = the reply, `data.note_kind: "request"`, **`data.queue: "monitor"`** (the
  site opens `/monitoring?show=requests`), and **`data.note_id`** = the request's id (new, 21 December 2026: the
  notification has a button «أرسل الرد إلى صاحب الطلب» that opens the send window for this request; without `note_id`
  it opens her requests list). If there is no active `monitor`, it goes straight to the writer as before
  (and the server fills `returned_*` itself, with no `return_note`).
- She sends it on with `POST /monitoring/requests/:id/return` (above), with an optional word of her own.
- **An answer in the comments** (**new, 23 December 2026**, Yasser: "she can always send the CEO's answers to the one that
  made the request, even if he only answered in comments"). On the server since 24 December 2026.
  - Each of a request's `comments` carries **`from_ceo`**: true when the CEO wrote it, false otherwise (always there: the
    site offers the CEO's comments only when it is), and **`sent_on_at`**: when she sent it to the person who asked
    (left out until then).
  - `POST /monitoring/requests/:id/return` also takes **`comment_ids`** (optional): the CEO's comments to send, any that
    are on this request with `from_ceo: true` (else **422** `comment_ids`). With them, `ceo_reply` is **not** needed: the
    request only has to be `triage: "forwarded"`. **409** only when there is neither a reply not sent yet nor
    `comment_ids`.
  - It sets `sent_on_at` = now on those comments (one already sent keeps its time), `returned_at` = now, and
    **`returned_reply`** = the `ceo_reply` when there is one, then **every** comment with `sent_on_at`, the oldest first,
    with an empty line between them (`sentAnswer` in `rules.ts`). `data.note` of `note_answered` = this `returned_reply`.
  - The person who asked sees it as any answer (`ceo_reply` = `returned_reply`), never `comments`.
- **What the writer sees:** on a forwarded request, `ceo_reply` and `replied_at` are **left out** until it was sent on;
  after that they are the answer **as it was sent** (`returned_reply`, `returned_at`), even if the CEO changes the answer
  later (she sends the new one again). `return_note` is sent to the writer; `returned_reply` itself only to the
  `monitor` and `ceo`. The writer still sees `ceo_state` (seen / done).
- Requests that go straight to the CEO (no `triage`) are unchanged: the answer reaches the writer at once. Two cases go straight to the CEO (as before: `sent_at` set at once, no `triage`): a request written by the
`monitor` herself, and any request when there is no active `monitor`.

**Reports to anyone (22 November 2026):** the monitoring officer chooses who gets a report, feedback or problem: the
CEO (`send`), and/or any people (`share_ids` on create, or `/share` later). They find it on their Requests page under
"Received from monitoring"; opening it calls `/seen`. Every report and list can be printed or saved as a PDF from the
browser (no server call).

**Private chats with the CEO (22 November 2026):** `POST /chats/direct` with the CEO as the other person answers **403**
for every job **except the `monitor`**: only the monitoring officer speaks directly with the CEO (and writes freely there). In a private chat the CEO started, the other person may send only
after the CEO has written there (403 before).

## 17. The CEO's advanced settings

Shapes: `src/features/advanced/types.ts` (`AdvancedRules`, `SettingsChange`) and `src/shared/lib/site.ts` (`SiteLive`,
`Banner`, `FeatureKey`); defaults, limits and checks: `src/features/advanced/rules.ts` (`DEFAULT_RULES`, `rulesOf`,
`checkRules`, `changedRules`, `diffRules`, `liveFor`); the demo backend: `src/features/advanced/mock.ts`; what the
settings switch in the other demo backends: `src/mock/site.ts`, `src/mock/notify.ts` and `commit()` in `src/mock/db.ts`.

**Who:** the `ceo` only (`GET/PUT /ceo/advanced`, `GET /ceo/advanced/history`): **403** for everyone else.
`GET /site/live` is for everyone signed in.

**Calls**

| Call | Body | Answer |
|---|---|---|
| `GET /ceo/advanced` | | `{ rules: AdvancedRules, updated_at?, updated_by?: {id, name} }`, the defaults merged in |
| `PUT /ceo/advanced` | `{ rules: Partial<AdvancedRules>, how?: "import" \| "reset" }` | the same as GET |
| `GET /ceo/advanced/history` | | `SettingsChange[]` newest first: `{id, at, by: {id, name, name_en?}, how?, changes: [{key, from, to}]}` |
| `GET /site/live` | | `{ features: {[key]: boolean}, banner: Banner \| null, read_only: {on, message, message_en?} }` |

**How a save works (the server must keep all of it):**

1. `rules` holds only what differs from the defaults (the page sends `changedRules`). **Anything missing is its
   default**, so the body is the whole state: `how: "reset"` sends `{}`. Merge one level down (`rulesOf`): a setting
   added later needs no data change.
2. Check the merged rules with the same checks as `checkRules`; any problem → **422** `VALIDATION` with `errors` keyed
   by the setting (`"work.days"`, `"names.task"`, `"banner.text"`…), in the request's language. Nothing is saved.
3. Compare with the rules in force **after merging the defaults on both sides** (`diffRules`, one level down: `work.days`,
   `permissions.change_due`, `banner`). Ticks compare as sets (order doesn't count). **No change → no history line and
   no audit line.** (Project 2 wrote "— → 21" lines on the first save because it compared against missing values.)
4. Store only the differences. The first three security numbers are **the administration's settings**
   (`/admin/settings`, section 14): write them there, not twice. Keep the history (the demo keeps 300) and write one
   audit line `settings_changed` (target `settings`, "الإعدادات المتقدمة") with each change.

**The data, defaults and limits**

| Key | Default | Limits / meaning |
|---|---|---|
| `work.days` | `[0,1,2,3,4]` (Sun–Thu; 0 = Sunday) | whole 0–6, no repeats, at least one |
| `work.from`, `work.to` | `"08:00"`, `"16:00"` | `HH:MM`, from before to (`work.hours`) |
| `work.holidays` | `[]` | ≤ 60, each `{date: YYYY-MM-DD, name ≤ 60, name_en? ≤ 60}`, one per day |
| `due_days.{high,medium,low}` | 3, 7, 14 | working days, whole 1–90 |
| `fix_days.{critical,high,medium,low}` | 1, 3, 7, 14 | working days, whole 1–60; a worse severity never more than a lighter one |
| `tasks.approver` | `"either"` | `"pm"`, `"lead"` or `"either"` (the CEO always may) |
| `tasks.employee_reopen` | `true` | an employee may move their finished task back |
| `tasks.due_reason` | `false` | a reason (`due_note`) is required to change a due date |
| `tasks.wip_limit` | 0 | tasks in progress per person, 0 = none, whole 0–50 |
| `permissions.<action>` | today's rules (below) | jobs from `pm, monitor, lead, employee, admin`; never `ceo` (always allowed) |
| `notify.<kind>` | every job | jobs that get the kind; **required kinds (section 7) must list every job** |
| `features.<key>` | all `true` | `chat`, `group_chats`, `voice_messages`, `bugs`, `reviews`, `announcements`, `requests`, `github`, `welcome` |
| `security.lock_after`, `lock_minutes`, `due_soon_days` | 5, 15, 1 | the administration's settings, same limits (3–10, 5–120, 1–7) |
| `security.password_min` | 8 | 6–32, new and changed passwords only |
| `names.{task,project,bug}` | `TSK`, `PRJ`, `BUG` | 2–5 capital letters A–Z, all different; new records only |
| `banner` | `null` | `{text 1–300, text_en? ≤ 300, roles: Role[] (none = everyone), tone: "info"\|"warning", until?: ISO}` |
| `read_only` | `{on: false, message: ""}` | `message` required when on, ≤ 300; `message_en?` ≤ 300 |
| `roles` | `[]` | the CEO's own jobs, at most 20 (section 17.1) |

The actions and their defaults (today's rules in the features' `rules.ts`): `create_project` pm · `close_project` pm ·
`delete_task` pm, lead (no delete in the platform yet) · `reassign_task`, `change_due`, `approve_done` pm, lead ·
`post_announcement` monitor, admin · `create_group_chat` pm, monitor, lead · `see_scores` pm, monitor, lead ·
`write_reviews` pm, lead · `see_reports` pm, monitor, lead · `export_csv` pm, monitor, lead, admin · `report_bugs` pm,
monitor, lead, employee · `bug_severity` pm, lead.

**What the server must enforce now (version 1, the demo does it):**

- **Features off:** for everyone but the `ceo`, the feature's calls answer **403 `FEATURE_OFF`** ("أوقفت الإدارة هذه
  الميزة الآن."): `chat` → `GET /chats`, sending, `POST /chats/direct`, new groups; `group_chats` → new groups; `voice_messages` → a recording on `POST /messages/:id/attachments` (with `voice`);
  `bugs` → `GET /bugs`, reporting; `reviews` → writing and finalizing reviews; `announcements` → posting; `requests` →
  an employee's request (`POST /monitoring/notes` with `kind: "request"`); `github` → `PUT /projects/:id/github`, and
  `GET /{tasks|bugs}/:id/github` answers `{enabled: false, repos: [], items: []}`. `welcome` is the page's only. The
  menu hides the feature's page (`/site/live`); the data stays and comes back when switched on.
- **Read-only mode:** every change by anyone but the `ceo` answers **423 `READ_ONLY`** with the CEO's message, and
  changes nothing. Still allowed: signing in, reading and marking notifications, notification preferences, marking a
  chat, an announcement or a received monitoring note as read (`POST /monitoring/notes/:id/seen`).
- **Banner:** `/site/live` sends it only to the jobs in `roles` (none = everyone) and only until `until`.
- **Notification table:** a kind is sent to a person only if their job is in `notify.<kind>` (then their own
  preference decides, section 7). Required kinds always go.
- **Code prefixes:** new tasks, projects and bugs get `<prefix>-<number>`. Old codes never change.
- **Security:** the same values as `/admin/settings` (the lock and the due-soon reminder already use them).

**Saved now, enforced later** (kept and shown; the server should enforce them when the matching screens come):
working days and hours, holidays, due days per priority, fix targets per severity (the home page already counts bugs
past their target in working days), who approves a task, an employee reopening a task, the reason for a due date
change, the in-progress limit, the whole «who may do what» table, and the shortest password.

### 17.1 Jobs the CEO makes (custom roles)

The CEO makes new jobs in the advanced settings («الوظائف والأدوار / Jobs and roles»). They travel in the same
calls: `rules.roles` in `GET/PUT /ceo/advanced` (so they are in the history, the settings file and the reset), and
`roles` in `GET /site/live` (everyone signed in gets them: names, colours, what each may do and see; nothing secret).

```text
CustomRole {
  key: "role-…" (2–40 of a–z 0–9 -, unique; what User.custom_role holds),
  name (1–40), name_en (1–40): unique among the roles, and never the name of one of the six jobs,
  description? (≤ 200), color: "todo" | "progress" | "review" | "testing" | "done" | "new",
  base: "pm" | "monitor" | "lead" | "employee" | "viewer"   (never "ceo" or "admin"; can't change after it is made),
  actions: ActionKey[]   (the actions of «who may do what» it may do; only ones its base job does today),
  pages: string[]        (the menu items it sees; only ones its base job sees: NAV keys in src/shared/lib/access.ts)
  read_pages?: string[]  (of `pages`, the ones it may only read: §17.2; 21 December 2026)
}
User { …, role: <the base job>, custom_role?: <the role's key> }
```

- At most **20** roles. Every check is in `checkRoles` (`src/features/advanced/rules.ts`); a problem → **422** keyed
  `roles.<key>.<field>` (`name`, `name_en`, `description`, `color`, `base`, `actions`, `pages`) or `roles` (too many).
- A save that changes an existing role's `base` → **422** on `roles.<key>.base`.
- A save that removes a role still given to an **active** account → **409 `BAD_STATE`** naming the role and how many
  people have it ("move them first"). An import or a reset may remove it: then clear `custom_role` from its people
  (they keep their base job). Stopped accounts with a removed role are cleared too.
- History: one line per role made, changed or removed, key `roles.<key>`, from the role (or null) to the role (or null).
- `GET /site/live` also answers `me: {role, custom_role?}`, the person's job as the server has it now, so a page open
  since before an admin changed it catches up.

**Giving a role** (`POST /admin/users`, `PATCH /admin/users/:id`, the admin and the `ceo`): body `custom_role: <key> |
null`. The role must exist (**422** on `role`); the account's `role` becomes the role's `base` whatever was sent; `null`
clears it. Nobody changes their own (409, like the role). A changed `role` that no longer fits the custom role's base
clears it. Audit: a `custom_role` change line with the role's name.

**What the server must enforce now.** A request from someone with a custom role is checked against the base job's
rules first (everything above, unchanged), **and then against the role**: these actions answer **403 `FORBIDDEN`**
("دورك «…» لا يسمح بهذا العمل.") when the role's tick is off:

| Action | Calls |
|---|---|
| `create_project` | `POST /projects` |
| `reassign_task` | `PATCH /tasks/:id` changing `assignee_id` or `helper_ids` |
| `change_due` | `PATCH /tasks/:id` changing `due` |
| `post_announcement` | `POST /announcements` |
| `create_group_chat` | creating a group chat |
| `write_reviews` | `POST /reviews`, `PATCH /reviews/:id`, `POST /reviews/:id/finalize`; and `can_review: false` in `GET /performance/people/:id` |
| `report_bugs` | `POST /projects/:projectId/bugs` |
| `give_ratings` | `POST /teams/:id/ratings`, `POST /people/:id/ratings`; and `can_rate: false` in the ratings calls (section 21) |

The pages hide the matching buttons. **The CEO is never limited** (the CEO rule), and people without a custom role are
unaffected. The menu hides the pages the role doesn't see (now). **Later:** refusing those pages' calls for the role
(today a direct link still opens what the base job may open), and the other seven actions.

### 17.2 The permissions page: the admin and the monitor edit the roles too (21 December 2026, TSK-1181)

The client asked for a detailed list to edit every permission of a role (see, read only, change; and its actions),
"done by the system admin and Miss Asawer" (the monitor), with no database edits. The page is `/permissions` (from the
account menu of the CEO, the system admin and the monitor). Three things for the server:

1. **Two calls**, for `ceo`, `admin` and `monitor` (others: **403**):
   - `GET /site/roles` → `{ roles: CustomRole[], permissions: <the «who may do what» table>, updated_at?, updated_by?: {id, name} }`
     (the same `roles` and `permissions` as `GET /ceo/advanced`; `permissions` is read only here: a new role starts
     from its base job's column).
   - `PUT /site/roles` with `{ roles: CustomRole[] }` (the whole list): exactly the rules of §17.1 (422 per field,
     409 for a role still given to active people, the base can't change), but **only the roles change**: every other
     setting stays as it is. The same history line (`roles.<key>`), the same `settings_changed` audit line, by the
     person who saved (an admin or the monitor shows as such). Answers like `GET /site/roles`. Tell the open pages
     (`site_live` on the WebSocket) as `PUT /ceo/advanced` does.
2. **`read_pages`** on a role: the pages it may only read (each must be in `pages`, else **422** on
   `roles.<key>.read_pages`; missing = none). A change (`POST`/`PUT`/`PATCH`/`DELETE`) by someone with the role,
   **made from such a page**, answers **403 `READ_ONLY_PAGE`** ("دورك يقرأ هذه الصفحة فقط، فلم يُحفظ التغيير."). The
   site already refuses it before sending, using the page the person is on; for the server the simplest sure way is by
   the call's own path, the same map as the site's `pageOfPath` (`src/shared/lib/access.ts`):
   - `bugs`: `/projects/:id/bugs`, `/bugs/…`; `chat`: `/chats/…`; `announcements`: `/announcements/…`;
     `projects`: `/projects/…` and `/tasks/…` (not the bugs); `reports`: `/reports/…`; `teams`: `/teams/…`;
     `ratings`: the ratings calls; `requests`: `/requests/…`; `performance`: `/reviews/…`.
   - Never for the CEO, and never a person's own bookkeeping (the same list as read-only mode: signing out, reading
     notifications, chats, announcements and notes, notification choices, their picture, banner, phone and profile
     (`/me/profile`), their online status and projects today (`/presence/…`), following a project, their folders,
     priorities and hidden requests (`/project-folders…`, `/projects/:id/folders`, `/me/priority-projects`, `/me/hidden-requests`, `/me/hidden-announcements`):
     `isOwnBookkeepingRoute` in internal/advanced).
3. **`PATCH /admin/users/:id` from the monitor** also takes `{ custom_role: <key> | null }` **alone**: putting a person
   in a role of their own job, or taking them out. A role of another job → **403** (changing jobs stays the admin's).
   Not on the CEO, an admin or herself (as today). Audit as for the admin.

Until these are on the server the page answers 403/404 for the admin and the monitor; the CEO's own «Jobs and roles» in
the advanced settings keeps working (it saves through `PUT /ceo/advanced`).

## 18. Quick search (Ctrl+K)

The top bar has a search (also Ctrl+K / ⌘K, or "/"). It finds pages on its own (from the menu) and asks the server for
the rest. `GET /search?q=` (signed in; `q` 2–80 characters, else **422** on `q`) answers:

```text
{ q, hits: [{ kind: "project" | "task" | "bug" | "announcement" | "person" | "team", id, title, title_en?, code?,
              context?, context_en?,      // the project of a task or bug; a person's job title; a team's leader
              role?, team_id? }] }        // people only: the page decides if the name opens their performance
```

- **Only what the person may see** (the same rules as the lists): the projects they may see; tasks and bugs in those
  projects; announcements; active people; **teams** the person may open (`canSeeTeam`, §21: the CEO, the monitor, the
  department managers and the admin see all; others only their own team; added 29 November 2026). At most **8 of each
  kind**, best matches first.
- Match on: project name (Arabic and English) and code; task title and code; bug title and code; announcement title and
  text; person name (both languages), email and job title; team name (both languages).
- **Codes in text** (29 November 2026): a "TSK-104", "BUG-3" or "PRJ-1" written in a chat message or a task comment opens
  that item by calling this search with the code and taking the hit of the same kind and code. So a search for a whole
  code must return that item when the person may see it. Case and Arabic letter forms (أ إ آ ا, ة ه, ى ي) should not
  matter, like the front end's `matches()` in `src/shared/lib/utils.ts`.
- It is called while typing (after a 160 ms pause): keep it fast (an index on titles and codes, or Postgres full-text).

### 18.1 The first letters of the words (30 December 2026, TSK-1557): on the server since 31 December 2026

The CEO asked for a search like GitHub's: "aha" finds "Ali Hameed Abdulhakeem", and "pro:fu" the project "Follow Up". For
projects, teams, people and chats the site does it by itself, from the lists it already has. **Tasks, bugs and
announcements** are only on the server, which finds a part of the title today, not the first letters of its words.

Please: when `q` has 2 to 6 letters and no space, `GET /search` also answers with the tasks, bugs and announcements whose
title has words beginning with these letters, in their order, one after the other: "ftu" finds "Fix the upload". After
the ones that contain `q`. In Postgres, for example: `title ~* ('\m' || 'f' || '\w*\W+' || 't' || '\w*\W+' || 'u')` (each
letter escaped first), only over what the person may see. Until then these are found by any part of their title or code,
as before, and nothing breaks.

An optional `kind=` ("project", "team", "person", "task", "bug", "announcement") with up to 30 results of that kind would
let "ts:" show more than 8. The site does not send it yet.

### 18.2 A person's own shortcuts (30 December 2026, TSK-1557, TSK-1558): on the server since 1 January 2027, not used by the site yet

Each person may choose their own keys. Today these are kept on the device they were chosen on, in the browser. To have
them on every device: `GET /me/shortcuts` and `PUT /me/shortcuts` (signed in, one's own only), the same body both ways:

```text
{ keys: { [command: string]: string[] } }        // e.g. { "page-chat": ["G C"], "search": ["Ctrl+K"] }: at most 60, 20 letters each
```

The server only keeps it. The site does not call it yet: it will once it is there.

### 18.3 Old requests a person hid (31 December 2026): on the server and used by the site since the same day

On «طلباتي» each person may hide their own old requests and bring them back. Hiding changes nobody else's list, no count
and no status: the request itself stays as it is. It is the same on every device: `GET /me/hidden-requests` and
`PUT /me/hidden-requests` (signed in, one's own only), the same body both ways:

```text
{ hidden: { [note_id: string]: string } }        // the time of the answer it had when it was hidden, "" when it had none: at most 500
```

- The server only keeps it: the site compares that time with the request's answer now, so one that gets a new answer comes
  back by itself.
- `PUT` replaces the whole list. The site asks when the requests are opened (`features/monitoring/hidden.ts`), and sends a
  moment after something was hidden or brought back. What a browser hid before goes up once, together with what is there.

## 19. Profile pictures

Rules and limits: `src/features/profile/rules.ts`; the calls: `src/features/profile/api.ts`; the demo backend (the reference):
`src/features/profile/mock.ts`; the tests: `tests/unit/profile.test.ts`. Every job may set, change and remove **their own**
picture (the client, 21 November 2026: "make it able for every role to change their pics").

`User` gets **`avatar_url?: string`**: the address of the picture, or nothing (the site then draws the person's first
letter on a colour). It is part of `User` everywhere: `/auth/login`, `/me`, `/users`, `/admin/users`.

**Setting it** (`PUT /me/avatar`, `multipart/form-data` with one field **`file`**) → the updated `User`:

- Always the signed-in person: there is no call to set someone else's picture.
- The browser already sends a small square: **256×256, WebP** (JPEG where the browser can't write WebP), usually 10–60 KB.
  The person picks a JPEG, PNG or WebP of up to 5 MB, crops it and the browser makes the small copy.
- **The server checks again** (the browser can be skipped): the **real content** must be PNG, JPEG or WebP (read the first
  bytes, never trust the name or `Content-Type`); **never SVG or HTML** (they can run code in a browser). At most
  **200 KB**; empty → 422. Errors: **422 on `file`**, in the request's language.
- **Decode and draw it again** on the server (any image library): that drops what the file carries besides the picture
  (place, camera, date: EXIF and other metadata) and anything hidden in it. Store it at most 256×256 (or make 256 from a
  larger one), as WebP or JPEG.
- **Where:** in object storage (S3-compatible, or the server's files folder) under a server-made name such as
  `avatars/<user_id>/<random>.webp`, with a row in a files table (owner, size, type, created_at), never inside the users
  table. `avatar_url` is where the site loads it from: a public CDN address, or a long-lived signed link. **A new name for
  each new picture** (so caches never show the old one), served with `Cache-Control: public, max-age=31536000, immutable`
  and `Content-Type` set by the server, `X-Content-Type-Options: nosniff`. The old file is deleted when replaced.
- Read-only mode (section 17) still allows it: a person's own picture is their own bookkeeping, like their notification
  choices. *(Assumption.)*

**Removing my picture** (`DELETE /me/avatar`) → the updated `User` without `avatar_url`; delete the file.

**Removing someone's picture** (`DELETE /users/:id/avatar`): the `admin` and the `ceo` (THE CEO RULE), for a picture that
is not appropriate (the admin's user window has "Remove picture"). Anyone else → **403**, unknown user → 404. Removing
yourself this way is allowed too. Log **`picture_removed`** in the audit log (`target: {type: "user", id, label: name}`)
when it is someone else's. The person can set a new one. *(Not decided with the client: whether the person is told.)*

## 19.1 The first-week welcome (2 December 2026)

The client: "for the new accounts made by the monitor, a welcoming card just like the birthday one, for their first
week". The site shows a new person, once a day for their first 7 days, a welcome card (day 1 a welcome, then one small
step a day, day 7 "you finished your first week"). It needs **nothing new to work today**; one small field makes it exact:

- **Wanted (optional): `created_at` (ISO) on `User`** in `/auth/login`, `/me` (and `/users`), when the account was made.
  With it the week counts from the real day. Without it the site makes a careful guess kept in that browser: the first
  day it sees the person, but only if they have no notification older than two days (so people already here are never
  welcomed). Rules: `welcomeDay`, `welcomeStart` in `src/features/celebrations/rules.ts`.
- Nothing is stored on the server and nothing is sent: it is the person's own card, like their birthday one.

## 20. Birthdays

The client (22 November 2026): "all the accounts should have a birth date, and when that day comes the monitor should be
notified; also notified a week before". The date maths: `src/shared/lib/birthday.ts`; the privacy rule: `canSeeBirthDate`
in `src/shared/lib/access.ts`, applied by `birthdayView`; the demo reminders: `remindBirthdays` in `src/mock/notify.ts`;
the tests: `tests/unit/birthdays.test.ts` and `tests/e2e/birthdays.spec.ts`.

**The field.** `User` gets **`birth_date?: "YYYY-MM-DD"`** (the full date) and **`birthday?: "MM-DD"`** (the day and
month only). The admin and the CEO set it with `POST /admin/users` and `PATCH /admin/users/:id` (`birth_date`; `null`
clears it). Since 28 December 2026 a person also sets their own, in their profile (`PATCH /me/profile`, section 32).

- **Optional, but asked for** *(our choice, to confirm with the client)*: the accounts already on the server have none,
  and a required field would block every change to them until someone knows the date. The admin's form suggests it,
  and the admin's list marks the active accounts without one, with a filter to find them. No date: no reminders.
- **Checks (422 on `birth_date`, in the request's language):** a real day written `YYYY-MM-DD` (not 2026-02-30), not
  after today, and an age **from 16 to 80** on today (the company's time zone). The check: `birthDateProblem`; the
  messages: `BIRTH_DATE_ERRORS`, both in `src/shared/lib/birthday.ts`.
- The audit log's `user_changed` line names the field (`birth_date`) but **writes neither the old nor the new date**.

**Privacy (birthdays are personal).** Only the person themself, the `admin` and the `ceo` see the year (and so the age):

| Call | `birth_date` (with the year) | `birthday` ("MM-DD") |
|---|---|---|
| `/auth/login`, `/me` (yourself) | yes | yes |
| `/admin/users` (admin, ceo) | yes, everyone's | yes |
| `/users` asked by the admin or the ceo | yes, everyone's | yes |
| `/users` asked by anyone else | **only their own** | yes, everyone's who has a date |

`GET /users/:id/profile` (section 32) follows the same table. No other call returns either field, and no notification or export carries a year of birth (the reminders carry only the
day of that year's birthday).

**The reminders.** Two kinds, **not required** (each person may turn them off; the CEO's notification table, section 17,
may stop them for a whole job):

| `kind` | When | Data |
|---|---|---|
| `birthday_soon` | exactly **7 days before** the birthday | `person_id`, `person_name`, `person_name_en`, `due` = the day of the birthday that year |
| `birthday_today` | **on the day** | the same |

- **Who gets them:** every **active** `monitor` (the client) and the `ceo` (the CEO rule; *our choice*: she can untick her
  job for these kinds in the notification table). Never the person whose birthday it is, and only about **active**
  accounts. No `actor_id`.
- **A daily job** each morning (for example 07:00) **in the company's time zone, Asia/Baghdad**: for every active person
  with a birth date, take their next birthday on or after today; 0 days away → `birthday_today`, exactly 7 days away →
  `birthday_soon`. The week before works across the year end: a 3 January birthday is reminded on 27 December.
- **29 February:** in a year without one, the birthday is **28 February** (both reminders count from that day).
- **No duplicates:** at most one notification per receiver, person, kind and `due`, so once a year each. A unique key on
  (`user_id`, `kind`, `data.person_id`, `data.due`) makes running the job twice safe; after a missed morning, run it
  for the missed day (with that day as "today"). The demo makes them when someone opens their notifications
  (`GET /notifications`), with the same rule.
- The site writes the sentence from `kind` and `data`, counted from today: «عيد ميلاد سارة علي بعد أسبوع (29 تشرين
  الثاني)», «اليوم عيد ميلاد سارة علي». A click opens the person's performance page when the reader may open it, else
  the birthdays card on the dashboard.

**Where people see them** (no new call): the "Upcoming birthdays" card on the monitoring officer's and the CEO's
dashboard (the next 30 days, from `GET /users`: day and month only), and «عيد ميلاد سعيد» in the person's own welcome
splash on the day.

## 21. Quick ratings of teams and people, and the team pages

The client (22 November 2026): "add a rating system for teams, and make sure the monitor can rate for whatever reason",
then, on the performance page, "here it should be able to give a rating as a monitor". A **quick rating** is a score
with a reason, given at any time and for any reason, about a **team** or a **person**. It is not the periodic
performance review of section 13 (the pages call them «تقييمات سريعة» and «التقييم الدوري»): reviews keep working as
they are.

Shapes: `src/features/ratings/types.ts`; rules, checks and the numbers: `src/features/ratings/rules.ts` (pure, tested in
`tests/unit/ratings.test.ts`); the demo backend (the reference): `src/features/ratings/mock.ts`.

```text
Rating {
  id, subject_type: "team" | "person", subject_id,        // the team's id or the person's user id
  rater_id, score: 1..5,                                   // stars: 1 ضعيف Poor · 2 مقبول Fair · 3 جيد Good · 4 جيد جداً Very good · 5 ممتاز Excellent
  factors?: [{ type: reason_type, score: 1..5 }],          // 30 November 2026: several factors, each with its stars
  reason_type: "quality" | "deadlines" | "teamwork" | "attitude" | "incident" | "other",
  reason (0–1000, trimmed),                                // in the rater's own words, OPTIONAL since 30 December 2026: "" or left out = none
  project_id?, project_name?, project_name_en?,            // optional; the names are copied when it is written
  period?: { from, to },                                   // optional, "YYYY-MM-DD", from ≤ to
  private: boolean,                                        // only the CEO and the rater see it
  created_at, edited_at?, edited_by?                       // edited_by: set when someone other than the rater changed it (the CEO)
}
RatingInput { score, reason_type, factors?, reason?, project_id?: number | null, period?: { from, to } | null, private?: boolean }
RatingSummary { count, average (1 decimal) | null, recent: {count, average}, before: {count, average},   // last 90 days / older
                by_type: { [reason_type]: n }, by_score: [n1..n5], last?: { score, reason_type, created_at } }
```

One table holds both kinds (`subject_type`, `subject_id`), so a person's and a team's ratings follow the same rules.

**Several factors, as stars** (the client, 30 November 2026: "she can choose multiple factors to rate; the rating as
stars, not numbers; whenever she rates, it shows for the CEO"):

- `factors` (optional, so older clients and ratings keep working): 1–13 items (one per kind in `REASON_TYPES`), each `reason_type` once (422 on
  `factors`), each `score` a whole 1–5 (422 on `factors`). When `factors` is sent, **the server sets** `score` = the
  factors' average rounded to a whole number (4.5 → 5) and `reason_type` = the first factor's type, whatever the body
  said; `score`/`reason_type` are then not checked on their own. Store them (a `rating_factors` table or a JSON column)
  and return `factors` on the `Rating`; leave it out for a rating without factors. PATCH takes them the same way.
- `RatingSummary.by_type` counts a rating under **each** of its factors' kinds (a rating of quality and deadlines counts
  once under each).
- After a rating by a `monitor` (create only), notify every active `ceo` with `rating_given` (section 7), private or not.
- The preference `rating_given` must be accepted by `PUT /notifications/preferences` (until then the site sends it only
  when it is off).

**Who (assumptions, to confirm with the client):**

| | ceo | monitor | pm | lead | employee | admin |
|---|---|---|---|---|---|---|
| Rate a team | any | any | the teams with a member in a project they run | | | |
| Rate a person | anyone | anyone | the people in the projects they run | | | |
| Read a team's ratings | all | all | the teams they may rate | their own team's | their own team's | |
| Read a person's ratings | all | all | the people they may rate | their own | their own | |
| See a team page `/teams/:id` | all | all | all | their own team | their own team | all (members only) |

- **Nobody rates themselves**, and the CEO and the system admin are never rated (403).
- **Private** ratings are read only by the CEO and their writer: not by the team, its leader, the person, other raters
  or PMs. Nobody is told about a private rating.
- **Changing and removing:** the writer may change (`PATCH`) or remove (`DELETE`) a rating for **24 hours** after
  `created_at`; after that it stays as history: **409 `BAD_STATE`** for the writer. The CEO may change or remove any
  rating at any time (the CEO rule). Someone else who may read it: **403**. **Every removal** is written in the audit
  log (`rating_deleted`, target the team (`team`) or the person (`user`), changes: the score, kind, reason and who wrote
  it), and so is the CEO changing someone else's (`rating_changed`, before → after; the rating gets `edited_by`).
- **Custom roles** (section 17.1): the action `give_ratings` («التقييمات السريعة للفرق والأشخاص», default: pm,
  monitor). A role without it gets **403** on both `POST` calls, and `can_rate: false`.
- Read-only mode (section 17) refuses the three changing calls (423) like any other change.

**Calls:**

| Call | Answer, rules |
|---|---|
| `GET /teams/ratings/summary` | `[{ team, member_count, ratings: RatingSummary \| null, can_rate }]`: the teams this person may see (see the table); `ratings` is null when they may not read the team's ratings, and counts only the ratings they may read (private ones only for the CEO and their writer). Declare it before `/teams/:id` (or keep `:id` numeric). |
| `GET /teams/:id` | `{ team, members: User[], can_see_ratings, tasks: {open, late, blocked, done} \| null }`. Members are the active users with this `team_id`, the leader first. `tasks`: the members' tasks now, over the projects this person may see (done = a status of tone `done`; late = not done and `due` before today; blocked = tone `blocked`), only for the jobs that see the reports (ceo, pm, monitor, lead); null for others. A team they may not see: **404**. |
| `GET /teams/:id/ratings` | `{ items: Rating[], can_rate }`, newest first, only the ones they may read. **404** for a team they may not see; **403** when they may see the team but not its ratings (the admin; a PM for a team outside their projects). |
| `POST /teams/:id/ratings` | Body `RatingInput` → the new `Rating`. **403** for who may not rate it; **422** per field (`score`, `reason_type`, `reason`, `period`, `project_id`: a project this person may see). Unless private: notify the team's leader `team_rated`. |
| `GET /people/ratings/summary` | `[{ user_id, ratings: RatingSummary, can_rate }]`: every active person (not the CEO or the admin) whose ratings this person may read. The performance page shows them in its «التقييم» column. |
| `GET /people/:id/ratings` | `{ items, can_rate }` like a team's. Unknown user **404**; not allowed **403**. |
| `POST /people/:id/ratings` | Like a team's. Unless private: notify the person `person_rated` (it opens `/performance/:id#ratings`). |
| `PATCH /ratings/:id` | Body `RatingInput` → the changed `Rating` (`edited_at`). A private rating made visible notifies then. **404** if they may not read it, **403** / **409** as above. |
| `DELETE /ratings/:id` | Removes it (an audit line). **404** / **403** / **409** as above. |

**Notifications** (section 7): `team_rated` and `person_rated` are **not required** (people may turn them off), and the
CEO's table of who gets what lists them like the others.

**Where it shows:** `/teams` (the list: leader, people, average and trend, the last rating, "Rate"; a menu item for the
ceo, pm and monitor), `/teams/:id` (people, the task numbers, the ratings: average, trend, by kind of reason, the list),
the performance page (the team cards and an «التقييم» column per person, each with "Rate"), the person's performance
page (a «تقييمات سريعة» section apart from the periodic reviews), and the monitoring officer's dashboard ("Rate a
team"). Every team name on the dashboard, the performance page, the reports and the admin's teams opens `/teams/:id`.

## 21.0 The ratings page: more factors, compliments, the log and the leaderboard

Yasser, 14 December 2026: "two sections, one for people and one for teams; easy for the monitor and the CEO to rate; a
log; more things to rate about and ways to compliment them; a leaderboard; every rating saved and seen by the CEO and
the monitor; they rate when they want, every week, month or 6 months". The page is `/ratings` (`src/features/ratings/pages/ratings-page.tsx`).

- **New `reason_type` values** (accept them everywhere a kind is accepted, also inside `factors`): `communication`,
  `initiative`, `problem_solving`, `ownership`, `learning`, `helping`, `creativity`. `teamwork` now reads only
  "teamwork" («التعاون»); communication has its own kind.
- **`praise`** (optional) on the body of `POST /teams/:id/ratings`, `POST /people/:id/ratings` and `PATCH /ratings/:id`,
  and on the `Rating`: up to **3** keys, each once, from `great_work`, `lifesaver`, `team_spirit`, `fast`, `precise`,
  `creative`, `mentor`, `beyond` (422 on `praise` otherwise). Leave it out of the `Rating` when empty.
- **The period** is the existing `period {from, to}`; the page offers "this week / this month / last 6 months" as quick
  choices (7 days, one month, six months back to today). Nothing new on the server.
- **`GET /ratings`** (ceo, monitor; anyone else **403**): every rating the caller may read (so private ones only for the
  CEO and their writer), teams and people together, newest first, as `Rating[]`. The page draws the leaderboard from it
  (`leaderboard()` in `rules.ts`: by average stars in the window, then the number of ratings, then compliments). If the
  log grows large, add `?from=YYYY-MM-DD` and paging; tell us and the page will send them.

## 21.1 Special membership (14 December 2026)

A **special member** gets a badge next to their name, a banner of their own on their profile card, the read receipts of
their own chat messages, and two more themes. **Who:** every role above an employee (lead, pm, monitor, ceo, admin)
always; an **employee** when the average of their person ratings (section 21, **not the private ones**) is **4 or
more, from 3 ratings at least** (**4 since 19 December 2026**, was 4.6: Yasser, "anyone who has the rating of 4 and more
takes the membership") (rounded to one decimal, like the average shown on their page). The server works it out
each time, the client never stores it: when a rating is added, changed or deleted, the membership may change.

Every user object the server sends (`POST /auth/login`, `GET /auth/me`, `GET /users`, chat members...) gains:

| Field | Type | Notes |
| --- | --- | --- |
| `special_member` | boolean | always sent, true or false, by the rule above |
| `badge` | string, optional | the badge the member picked: one of 💎 👑 🌟 🔥 🚀 🦁 🦅 ⚡ 🦂 🐙, or a coloured scorpion `scorpion-ruby`, `scorpion-gold`, `scorpion-onyx`, `scorpion-ice`, `scorpion-emerald`, `scorpion-amethyst` (17 December 2026; the site draws these itself) (💎 when not set); **not sent** for a non-member |
| `banner` | string, optional | the member's banner: a design key or the address of their picture (21.1.1); **not sent** for a non-member |

A member who loses it keeps the saved badge and banner on the server, unseen, and gets them back with the membership.

The front end:
- shows the badge next to the person's name in the chat (messages, members list, mentions, the direct chat header);
- shows a button in the top bar (between the search and the bell) that says whether you are one and what it gives, and
  for an employee who is not one yet, how to earn it, with their average and number of ratings so far (the person
  ratings list of section 21, for themselves);
- shows an employee who earned it a celebration card each time they come in (once per browser tab visit);
- offers the two new themes (Onyx & gold, Aurora) only to members. **Themes are client-only**: nothing to store
  on the server.

### 21.1.1 A member's badge and banner, and the person card in the chat

| Call | Who | Body | Answers |
| --- | --- | --- | --- |
| `PATCH /me/special` | a special member (else **403** `FORBIDDEN`) | `{ "badge"?: "👑", "banner"?: "ocean" }`: a badge of the sixteen (the ten emoji and the six `scorpion-…` keys above), a design key of the eight (`royal`, `dusk`, `aurora`, `ocean`, `ember`, `forest`, `rose`, `night`). Anything else: **422** with the field's error | me (the user object, with the new values) |
| `PUT /me/banner` | a special member (else 403) | multipart, one field `file`: the 960×320 WebP or JPEG the browser made (the server checks the real content, like the profile picture, at most **400 KB**; else 422) | me, with `banner` = the picture's address |
| `DELETE /me/banner` | a special member (else 403) | none | me, without `banner` (the first design shows) |

- `banner` is either one of the design keys or the address of the member's picture; the site tells them apart by the
  key list. The picture is kept like a profile picture (section 19): one per person, the old one deleted.
- These change only the person's own look: allowed in read-only mode (like the profile picture).
- In the chat, pressing a person's name or picture (in the messages and the member list) opens their card: banner,
  picture, name and badge, job title, role, "what they shared in this chat" and their performance page when the viewer
  may open it (section 21). Nothing new on the server: it uses the user objects it already has.

## 22. Push notifications (the installed app, while it is closed)

The site installs as an app on phones, tablets and computers (`docs/deploy-cloudflare.md`). **While it is open** (also in
the background), it already plays a sound and shows a system notification for each new notification and each new chat
message from someone else (`src/features/notifications/components/live-alerts.tsx`); that needs nothing new from the
server. **When the app is closed**, only the server can wake the phone: that is **Web Push**, the browser standard
(Android, computers, and iPhone/iPad from iOS 16.4 when the app is added to the home screen). The front end is ready;
it switches on when the build has `NEXT_PUBLIC_PUSH_PUBLIC_KEY` (the VAPID public key below). The demo has no push.

**1. Keys (once).** Make a VAPID key pair (any Web Push library: `web-push generate-vapid-keys`, or
`minishlink/web-push` for Laravel/PHP: `VAPID::createVapidKeys()`). The **public** key goes to the front end's build
as `NEXT_PUBLIC_PUSH_PUBLIC_KEY` (it is public by design); the **private** key stays on the server only, with a
contact (`mailto:` the team's address) as the VAPID subject. **Done 24 November 2026:** the backend sent the public
key; it is in `docs/deploy-cloudflare.md` (environment variables).

**2. Keeping each device's address.** When a person allows notifications (and again on each start of the app), the
site sends:

`POST /me/push-subscriptions`
```json
{ "endpoint": "https://fcm.googleapis.com/fcm/send/…", "keys": { "p256dh": "BNc…", "auth": "tBH…" }, "device": "Android · Chrome" }
```
→ `{ "success": true, "data": null }`. Keep it **per person and per device** (a table `push_subscriptions`: `user_id`,
`endpoint` unique, `p256dh`, `auth`, `device`, the token or session it came with, `created_at`, `last_used_at`). The same
`endpoint` again → update that row (it may now belong to another person who signed in on that phone: move it). 422 on
a missing field; the `endpoint` must be `https://`. The notifications page (the line under «إشعارات النظام») shows
the person whether this worked on their device, or the status and the first field message when it did not, so a
refusal here is seen at once.

`DELETE /me/push-subscriptions` with `{ "endpoint": "…" }` (the person turned system notifications off on that
device) → delete that row if it is theirs; unknown → still `success` (nothing to do). **On `POST /auth/logout`**, delete
the rows made with that token too: a phone that signed out must stop getting someone's messages.

**3. Sending.** In the same place the server makes a notification (section 7) and when a chat message is saved (section
11), for **each person told** (never the author or the actor; only kinds they did not turn off; for a message, every
member but the author, and not while they are reading that chat if the server knows it), send to each of their
subscriptions, in the background (a queue), with the private VAPID key, `TTL` about a day, `urgency: high` for chat:

```json
{ "title": "أحمد كريم", "body": "أحمد كريم أسند إليك TSK-118", "url": "/tasks/118", "tag": "n-512", "lang": "ar", "dir": "rtl" }
```

- `title`: who did it (the person's name in the language they use), or the platform's name for reminders. For a chat
  message: the sender's name, then ` · ` and the chat's name for a project, team or group chat.
- `body`: for a notification, the same sentence the site writes (`notificationText` in
  `src/features/notifications/words.ts`); for a message, its first 100 letters (or «أرسل ملفاً» for a file alone).
- `url`: the page a tap opens (`notificationLink` in the same file; a chat: `/chat/<key>`).
- `tag` **must be the same as the open app uses**, so a notification the open app already showed is replaced, not shown
  twice: `chat-<key>` for a message and for an @mention in that chat, `n-<id>` for any other notification.
- `lang`/`dir`: the person's language (`Accept-Language` of their last request), `ar`/`rtl` by default. Optional
  `icon`: the sender's `avatar_url` (an absolute https address).
- Keep it under 3 KB; never put more in it than the person may see (it travels through Google's or Apple's servers,
  encrypted).

**4. Dead addresses.** The push service answers **404 or 410** when the app was removed or the permission taken back:
**delete that subscription** at once. A 413 (too big) or 400 is a bug to log; 429/5xx: try again later (the queue). Also
delete subscriptions unused for a few months.

The service worker (`public/sw.js`) shows each push (`push` event) and opens `url` on a tap (`notificationclick`),
bringing an open window of the app forward instead of opening a second one.

## 23. Celebrations (24 November 2026)

The client: "the monitor can choose a team and press a button, and it will show them a little animation of doing
something good or big", and birthdays "with an animation that suits the birthday", on the day and a week before.
Shapes: `src/features/celebrations/types.ts`; rules: `src/features/celebrations/rules.ts`; the demo backend:
`src/features/celebrations/mock.ts`; tests: `tests/unit/celebrations.test.ts`, `tests/e2e/celebrations.spec.ts`.

**A team celebration.** `POST /celebrations` `{ team_id, kind: "good" | "big", message? }`, for the `monitor` and the
`ceo` only (403):

- `team_id` an existing team (422 on `team_id`); `kind` one of the two (422 on `kind`); `message` optional, trimmed,
  at most 200 characters (422 on `message`).
- It goes to the team's **active members, not the sender**. A team with nobody in it: 422 on `team_id`.
- Keep `celebrations` (`id`, `team_id`, `kind`, `message`, `by_id`, `created_at`) and `celebration_recipients`
  (`celebration_id`, `user_id`, `seen_at` null). The members are taken **when it is sent** (someone who joins later
  doesn't get it).
- Answer: the celebration (below) with `sent_to` = how many people it went to.

`GET /me/celebrations` → the signed-in person's celebrations **not seen yet**, from the **last 7 days**, oldest first:

```json
{ "id": 3, "team_id": 1, "team_name": "فريق التطوير", "team_name_en": "Development", "kind": "big",
  "message": "أطلقتم النسخة الأولى قبل موعدها!", "by_id": 3, "by_name": "هدى ناصر", "by_name_en": "Huda Nasser",
  "by_role": "monitor", "by_custom_role": null, "created_at": "2026-11-24T09:12:00Z" }
```

`POST /celebrations/:id/seen` → `{ success: true, data: null }`: sets `seen_at`; not one of mine → 404. The site asks
`/me/celebrations` when it opens and every minute while it is shown, and shows each one once, over the page.
*(Suggested, not needed: an audit line `team_celebrated`.)*

**Birthdays need nothing new from the server.** On the person's own birthday the site shows a cake from their own
`birth_date` (`/me`). The monitor's and the CEO's "today" and "in a week" moments come from the `birthday_today` and
`birthday_soon` notifications (section 20), unread ones only, so each person's and the CEO's choices about them apply.
Each is shown once per browser, and each person can turn all celebrations off on their device (the account menu).

## 24. Trial teams: removed, now a mark on normal teams and projects (14 December 2026)

Yasser for the client, 14 December 2026: "remove the trial teams; only the monitor and the CEO, when making a team or a
project, can tick a box, and a sign called trial shows near those teams and projects, with the normal pages". So:

- **Gone:** the `/trials` page and every `/trials…` call (teams, people on trial, their ratings and notes, trial tasks,
  the PDF and "send to the CEO"). **Don't build them**; if the tables `trial_teams`, `trial_members`, `trial_entries`
  and `trial_tasks` exist, they can be dropped (the demo had no trial data). Reports already sent to the CEO are
  ordinary monitoring notes (16) and stay.
- **New:** `trial` (boolean, default `false`) on `Team` (`GET /teams`, `GET /teams/:id`,
  `GET /teams/ratings/summary` carry it). It is sent on `POST /admin/teams` and `PATCH /admin/teams/:id` (14).
  **Only the `monitor` and the `ceo` may send the key** (`true` or `false`): from anyone else, the admin included,
  the call is **403 `FORBIDDEN`**, even with the value it already has. Absent from a `PATCH`: it stays. A change is
  in the audit log (`team_created` / `team_changed`, field `trial`, `"yes"` / `"no"`).
- **The same on `Project`:** `trial` (boolean, default `false`) on every project answer (`GET /projects`,
  `GET /projects/:id`), sent on `POST /projects` and `PATCH /projects/:id` (2), with the same rule: only the
  `monitor` and the `ceo` may send the key, anyone else (the project's own manager and the admin included) gets **403**.
  A `PATCH` body of **only** `{ trial }` from the monitor or the CEO works on **any project they can see**, even one
  they don't manage. A change goes in the project's history: a `details` event with `to: "trial"` (like the other
  detail fields).
- Everyone who sees the team or the project sees the sign «تجريبي / Trial» next to its name (the teams list, the team
  page, the project cards, the board's title). Nothing else changes: a trial team or project is a normal one.
- Rule: `canMarkTrial` in `src/shared/lib/access.ts`; tests: `tests/unit/team-manage.test.ts`,
  `tests/unit/project-trial.test.ts`, `tests/e2e/teams.spec.ts`, `tests/e2e/trial-mark.spec.ts`.

## 25. Live updates: the WebSocket (24 November 2026)

The real-time part (notifications, push, chat, celebrations) moves to a **Go** service with a WebSocket. The site's
side is ready: `src/shared/lib/socket.ts` (tests: `tests/unit/socket.test.ts`). It switches on when the build has
`NEXT_PUBLIC_WS_URL`; without it the screens ask again on timers, as before. Every call above stays as it is: the
socket only says **when** to load, and the site loads with the normal calls, so every "who may see what" rule stays
in one place and a lost message never loses data.

**What moves to Go** (where the line goes is the backend's choice; the site doesn't change if the paths stay):

| Area | Calls | Section |
|---|---|---|
| Notifications and preferences | `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all`, `GET`/`PUT /notifications/preferences` | 7 |
| Push (closed apps) | `POST`/`DELETE /me/push-subscriptions`, and sending Web Push | 22 |
| Chat | `GET /chats`, `GET`/`POST /chats/:key/messages`, `POST /chats/:key/read`, `POST /chats/direct`, `POST /chats/groups`, `PATCH /chats/:key`, `POST /chats/:key/leave` | 11 |
| Celebrations | `POST /celebrations`, `GET /me/celebrations`, `POST /celebrations/:id/seen` | 23 |
| Daily jobs | due soon, overdue, bug late, birthdays, at 07:00 Asia/Baghdad | 7, 10, 20 |
| Live updates | the WebSocket below | 25 |

On the border: `POST /messages/:id/attachments` (chat files and voice, sections 8 and 11) may stay in Laravel, which
must then check chat membership (404) and "only the writer" (403); and the CEO's switches (section 17), which Go must
read: chat answers `403 FEATURE_OFF` when `features.chat` is off and `423 READ_ONLY` in read-only mode, and a kind is
sent only to the jobs in `notify.<kind>`.

**What Go must keep exactly** (or the site breaks):
- **The address:** best is the same domain, with the proxy sending these paths under `/api/v1` to Go. A separate
  domain needs a second setting in the site's build: tell the front end first.
- **The token:** the same `Authorization: Bearer <token>` from Laravel's `POST /auth/login`. With Sanctum the token is
  `<id>|<secret>` and `personal_access_tokens.token` keeps the sha256 of `<secret>`. Refuse stopped accounts and
  expired or cancelled tokens; a `401` signs the person out.
- **The answers:** `{success, data}`, the error shape and codes, and `message`/`errors` in the request's
  `Accept-Language` (section 1); the same shapes (`Notification`, `Conversation`, `Message`, `Celebration`) and rules
  as the sections above. CORS for the site's domains, with `DELETE` bodies allowed (push unsubscribe).
- **The VAPID key pair** (section 22): keep the same one. A new pair means a new site build and every phone signs up again.

**Notifications made by Laravel's actions** (a task assigned, a comment, a bug…) must reach Go, which saves them and
sends the push and the socket event. Either a shared database (Laravel inserts into `notifications`; Go notices new
rows) or events on a queue (Redis or NATS: `{kind, user_ids, actor_id, data}`). The site doesn't depend on which. The
rules of section 7 stay: never the actor, one per person per event, kinds turned off are not sent, required kinds
always go, `data` is a copy taken then.

**Connecting.**
- One address, for example `wss://followapi.newcom0.dev/api/v1/ws`. Each open tab opens **one** socket; one person may have
  several tabs and phones open.
- The site's **first message**: `{"type":"auth","token":"<the API's Bearer token>"}` (never in the address: addresses
  end up in logs). No auth within about 5 seconds → close.
- A bad, expired or cancelled token (logout, a stopped account) → **close with code `4401`**: the site signs the person
  out, like a `401` from the API, and doesn't try again.
- The site sends nothing else. Send WebSocket **ping frames about every 30 s** (the browser answers by itself) and drop
  connections that don't answer.
- Any other close (a server restart, the network): the site tries again after 1 s, 2 s, 4 s … at most 30 s (give or
  take a fifth, so tabs don't all come back at once), and at once when the network or the tab comes back. Once back it
  loads every open screen again.

**Events (server → site).** One small JSON message per event, **with no content**:

| `type` | Fields | When | Send to |
|---|---|---|---|
| `notification` | `id` | a notification is saved (only kinds the person gets: section 7 and the CEO's table, section 17) | its receiver |
| `chat_message` | `chat`, `id` | a message is saved (section 11) | every member of the chat, **the writer too** (their other tabs) |
| `chat_read` | `chat` | `POST /chats/:key/read` | that person (their other devices update the unread count) |
| `chat_changed` | `chat` | a group is made, renamed, its members change, or someone leaves | the old and the new members |
| `celebration` | `id` | `POST /celebrations` (section 23) | the people it went to |
| `site_live` | | the CEO changes a switch, the banner or read-only mode (section 17), or a person's job changes | everyone connected |

Unknown types are ignored, so more can be added later. Today any event reloads the open screens (`useLoad` through
`src/shared/lib/live.ts`): the bell, the chat list, the open chat, the celebrations and `GET /site/live`.

**The timers.** While the socket is open, the screens still ask about once a minute as a safety net; when it is down
they go back to the times of sections 7 and 11 (the open chat every 3 s, the chat list every 10 s).

**The server side.** Behind Cloudflare or nginx: allow the WebSocket upgrade and a long idle time (at least 100 s).
One Go process is enough for this company; with more than one, pass the events between them (for example Redis
pub/sub). Web Push for closed apps (section 22) does not change: the socket is only for open tabs.

**Moving without breaking anything.** Run Go on staging with a copy of the database (never real people's data in
tests), point a staging build of the site at it (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`) and test chats, groups,
mentions, unread counts, the bell, preferences, push on a phone and celebrations with two people at once. Then move the
paths at the proxy one area at a time (chat first, then notifications and push), each easy to move back, and keep
Laravel's routes for a week after.

## 26. Still open with the client

Each assumption is written in its section above. The main ones to confirm: who approves completion (section 4), the
required notifications (7), file sizes and types (8), what a team is (11, 12, 14), "late project" (12),
the review criteria and who reviews whom (13), the sign-in lock and backups (14), how long the audit log keeps IP
addresses and devices (14), GitHub one-way or two-way (15), whether a birth date must be required and whether the CEO gets the birthday
reminders too (20), who gives and reads quick ratings and the 24-hour window to change one (21).

## 27. Lists in pages (19 December 2026)

Yasser's rule: **every list on the site comes in pages** (20 lines a page, 12 for cards, 25 for tables and logs). The
site pages on its own side (`src/shared/ui/use-paged.tsx`), from the whole list the server already sends, and keeps the
page in the address (`?page=2`). **Nothing has to change on the server now.**

When a list gets long (a few hundred lines), sending it whole gets slow. For these, `?limit=&offset=` with the total
(a header `X-Total-Count`, or `{items, total}`) would be welcome, and the site will send them: `GET /audit` (the longest),
`GET /admin/sessions`, `GET /monitoring/notes`, `GET /ratings`, `GET /bugs`, `GET /tasks/:id/history`,
`GET /projects/:id/history`, `GET /servers/:id/audit`. Tell us before changing a list's answer, so both sides switch
together. Chat messages already come in pages (section 11).

**Hiding a notification (19 December 2026, TSK-1148).** Swiping a notification away (or its "hide" button) marks it read
with the existing call and hides it **in this browser only** (`localStorage`). Nothing new on the server. If it should
follow the person to other devices later, a `hidden` flag with `POST /notifications/:id/hide` would do it.

**The task history as a timeline (19 December 2026, TSK-1151):** the site only draws `GET /tasks/:id/history`
differently. Nothing new on the server.

## 28. Tracks (epics) and sub-tasks (19 December 2026)

A project now has three levels of work: **track → task → sub-task**. A *track* (محور, "Track" in English; `epic` in the
API, the word you know from Jira) is one big area of a project's work. A task belongs to one track or none. A
*sub-task* is one small step of a task, ticked when done. The site works with them today on the demo data
(`src/features/tasks/mock.ts` is the reference); against a server without these endpoints it falls back to the old
view (status groups, sub-task counts only), so nothing breaks before you add them.

**Track** `Epic`: `{id, project_id, code ("TRK-n"), title, description, tone (0–5, its circle's colour), owner_id?,
co_owner_id?, start?, due?, created_by, created_at, updated_at}`.
**Sub-task** `Subtask`: `{id, task_id, title, done, assignee_id?, position, created_by, created_at, done_by?, done_at?}`.
**Task**: new optional `epic_id` (on `GET`, `POST /projects/:id/tasks`, and `PATCH /tasks/:id`, where `null` takes the
task out of its track).

| Method | Path | Who | Body → answer |
|---|---|---|---|
| `GET` | `/projects/:id/epics` | anyone who sees the project | → `Epic[]`, in the order they were made |
| `POST` | `/projects/:id/epics` | the project's PM, `ceo`, `monitor`, a `lead` in it (= who manages its tasks) | `{title, description?, tone?, owner_id?, co_owner_id?, start?, due?}` → `Epic` (201) |
| `PATCH` | `/epics/:id` | same | any of those fields; `null` clears `owner_id`, `co_owner_id`, `start`, `due` → `Epic` |
| `DELETE` | `/epics/:id` | same | → 204. Its tasks **stay**, with `epic_id` removed |
| `GET` | `/projects/:id/subtasks` | anyone who sees the project | → every sub-task of the project's tasks, by `task_id` then `position` (one call for the project's view) |
| `GET` | `/tasks/:id/subtasks` | anyone who sees the task | → `Subtask[]` by `position` |
| `POST` | `/tasks/:id/subtasks` | who may edit the task **or is on it** (assignee, participants) | `{title, assignee_id?}` → `Subtask` (201), placed last |
| `PATCH` | `/subtasks/:id` | same | `{title?, done?, assignee_id? (null = none)}` → `Subtask` |
| `DELETE` | `/subtasks/:id` | same | → 204 |

Rules (422 on the field named, like the other forms):
- Track `title` trimmed, not empty, ≤ 80 letters; at most 30 tracks per project. `tone` an integer 0–5 (default: the
  next colour). `owner_id` someone active in the project (its PM or a member), not the admin. `due` not before `start`.
- **`co_owner_id` (31 December 2026, not on the server yet)**: a second person who answers for the track, checked like
  `owner_id` (422 on `co_owner_id`). A track never has a second without a first: when `owner_id` is cleared and a second
  is there, the second becomes the first; the same person twice counts once. `PATCH` with one of the two leaves the other
  as it is. Until the server keeps it, its answer has no `co_owner_id`: the site then says that only one was saved.
- A task's `epic_id` must be a track **of the same project** (422 on `epic_id`).
- Sub-task `title` trimmed, not empty, ≤ 160 letters; at most 30 per task. `assignee_id` someone in the project.
- Ticking (`done: true`) sets `done_by` (the person) and `done_at` (now); unticking clears both.
- **The task's `subtasks_done` / `subtasks_total` are counted from its sub-tasks** after every add, tick, untick and
  delete (the board's "2/5" and the reports use them), and the task's `updated_at` moves.
- 404 for a track or sub-task in a project the person can't see; 403 for someone who may not change it.
- The live updates (§25) should announce a changed track or sub-task like a changed task, so open screens refresh.
- No history lines are needed for tracks or sub-tasks yet (a task changing track is not written in its history).

### 28.1 A closed task's sub-tasks (19 December 2026)

- Moving a task to a status with tone `done` (directly, or by approving its completion with `decideCompletion`) marks
  **every** sub-task of the task done in the same change (`done: true`, `done_by` = the person who finished the task,
  `done_at` = now), and the task's `subtasks_done` equals `subtasks_total` in the response.
- While a task's status has tone `done` or `cancelled`, `POST /tasks/{id}/subtasks`, `PATCH /subtasks/{id}` and
  `DELETE /subtasks/{id}` answer **409** `BAD_STATE` ("the task is closed; reopen it to change its sub-tasks").
  Moving the task back to an open status opens its sub-tasks again (their ticks stay as they were).

## 29. The project's short video (21 December 2026)

Yasser: "a place for short videos in the project… a small planet… upload videos up to 60 seconds… one video for a
project". Each project has at most **one** short video that shows the work. The front end shows it as a small circle
beside the project in its sky (`features/projects/components/project-video.tsx`).

**On the project.** `GET /projects/:id` (and the list, if cheap) carries `video`, or `null` when there is none:

```json
"video": { "url": "https://…/projects/8/video.mp4", "duration": 42.5, "size": 5242880, "name": "demo.mp4", "uploaded_by": 3, "uploaded_at": "2026-12-21T10:00:00Z" }
```

**Set or replace:** `PUT /projects/:id/video`, `multipart/form-data` with `file` (the video) and `duration` (seconds, as
the browser read it). Answers the `video` object above. A new one replaces the old one (delete the old file).
**Remove:** `DELETE /projects/:id/video` → 204.

**Rules (the same in `features/projects/rules.ts`: `canSetProjectVideo`, `videoProblem`, `VIDEO_LIMITS`):**

- Who: whoever manages the project (its leader `pm_id`, or the CEO). Everyone who may see the project may watch it.
  Others get 403 `FORBIDDEN`.
- Type: `video/mp4`, `video/webm` or `video/quicktime` (MOV). Anything else: 422 `VALIDATION`, field `file`.
- Length: at most 60 seconds (half a second of slack for recordings stopped at "1:00"). Please measure it on the server
  too (for example with ffprobe); do not trust `duration` alone. Too long: 422, field `file`.
- Size: at most 95 MB on the site (the server takes 100 MB: Cloudflare refuses a bigger upload as a whole). Empty file:
  422.
- Serve the file with `Accept-Ranges` (so the player can jump in it) and to project members only. The video player can't
  send the token, so `url` is a signed address, as for attachments: `GET /projects/:id/video/stream?expires&uid&signature`.

The demo backend keeps the video in the browser tab only (it is gone after a reload); the real server keeps it.

## 30. Who is online, and my projects today (27 December 2026)

Yasser: "an online offline system like the one in Discord: online, idle, offline, do not disturb… if the site is closed
the member won't appear online… a button that the members can press and choose what projects they are working on today".
The front end is `features/presence` (the calls) and `shared/lib/presence.ts` (what every picture reads).

**What is kept for a person:** the choice they made (`online`, `idle`, `dnd` or `invisible`), when it ends, their open
tabs (each with its own id, whether it is idle, and when it was last heard), when they were last here, and the projects
they said they work on today (with the day it was said for).

**What others see** (`status`):

| Open tabs | Their choice | Others see |
|---|---|---|
| none | any | `offline` |
| at least one | `invisible` | `offline` (never told to anyone else that they are here) |
| at least one | `dnd` | `dnd` |
| at least one | `idle` | `idle` |
| all of them idle | `online` | `idle` |
| at least one not idle | `online` | `online` |

A tab that was not heard for **90 seconds** is closed (the laptop slept, the network is gone).

**The answer of every call here**, `PresenceNow`:

```json
{
  "people": [
    { "user_id": 5, "status": "online", "since": "2026-12-27T07:02:11Z", "projects": [{ "id": 1, "name": "منصة الحجز الإلكتروني", "name_en": "Booking platform" }] }
  ],
  "me": { "choice": "dnd", "until": "2026-12-27T15:00:00Z", "minutes": 480, "project_ids": [1] }
}
```

- `people`: every active account. `since`: since when they are here, or (offline) when they were last here; left out when
  never. `projects`: only the open projects that the **reader** may see.
- `me.until` and `me.minutes`: only when the choice has an end. `me.project_ids`: `null` = not said yet today.

| Call | Body | What it does |
|---|---|---|
| `POST /presence/beat` | `{ "tab": "…", "idle": false }` | This tab is open. Every 25 seconds, and at once when `idle` changes (5 minutes with nothing pressed, typed or moved in any tab). |
| `POST /presence/leave` | `{ "tab": "…" }` | This tab closes. Sent with `fetch(..., { keepalive: true })` while the page goes away: answer 204 quickly. |
| `PUT /presence/me` | `{ "choice": "dnd", "minutes": 480 }` | My status. `minutes`: 15, 60, 480, 1440, or `null` = until I change it. Anything else: 422. When the time is over the choice is `online` again. |
| `PUT /presence/today` | `{ "project_ids": [1, 2] }` | My projects today; `[]` = none of them. 403 for the CEO, the system admin and the view-only employee; 422 for a project that is closed or not theirs. Open is every state but `done`. Theirs: they lead it (`pm_id`) or are in `member_ids`. It is asked again every day (the day of the office, Asia/Baghdad). |

**Rules**

- Signing out closes that session's tabs at once; so does ending a session (§14.1) or switching an account off.
- `dnd`: no push message goes to them (§22); the notification itself is still made, so the bell counts it.
- When someone's `status` or `projects` change, send the socket event `{ "type": "presence" }` (§25) to everyone who is
  connected. Send no names in it: each screen asks again and is told only what it may see. Send at most one a second.
- `presence` calls are not written in the audit log and don't count as a change of the data.
- With the WebSocket open, the server may count the open socket as the tab's beat; the calls stay for when it is closed.

## 31. The overview: the second main circle (27 December 2026)

Yasser: "a second main node for the CEO, the monitor and the system admin… who is online, who is working on what, what this
person did today, what happened to a project and what updates it got". The front end is `features/overview`; who is online
and on what comes from §30, the rest from one call.

`GET /overview?from=2026-12-21` → what happened since the start of that day (Asia/Baghdad):

```json
{
  "happenings": [
    { "on": "task", "at": "2026-12-27T06:00:00Z", "actor_id": 6, "project_id": 1,
      "item": { "id": 6, "code": "TSK-099", "title": "…" }, "event": { "id": 22, "task_id": 6, "actor_id": 6, "kind": "approval_requested", "from": "in_review", "to": "completed", "at": "2026-12-27T06:00:00Z" } }
  ],
  "projects": [{ "id": 1, "name": "…", "name_en": "…", "state": "active", "statuses": [], "phases": [], "done": 2, "total": 10, "late": 2 }],
  "doing": [{ "id": 4, "code": "TSK-104", "title": "…", "project_id": 1, "assignee_id": 4, "helper_ids": [5], "status": "in_progress", "due": "2026-12-28" }]
}
```

- `happenings`: the lines of the tasks' (`on: "task"`), the projects' (`"project"`) and the bugs' (`"bug"`) histories, in
  one list, the newest first. `event` is the same object as in that history, so the front end writes the same sentence.
  Leave out the ones whose task or bug was deleted. The front end asks for seven days and cuts today and yesterday out
  of them itself; at most 1000 lines, please.
- `projects`: all of them. `done`, `total` and `late` count like everywhere else (cancelled tasks don't count).
- `doing`: the tasks of the open projects whose status has the tone `progress`.
- **403** for everyone but the CEO, the monitor, the system admin and whoever has the admin's rights added (§14.0.1).
- A custom role (§17.1) that is based on one of these jobs may have the page hidden: its key is `overview` (also in
  `NavRoles`, internal/advanced, so that `PUT /site/roles` takes it).

## 32. Everyone's profile (28 December 2026)

Yasser: "I want there to be profiles for every member when we click on one, with bio and birthdate and stuff". Every
person's name on the site now opens their profile, for everyone who signs in; their work in numbers (section 13) stays a
page of its own, for who may see it. The front end is `features/profile` (types: `types.ts`; limits: `about.ts`, pure,
tested in `tests/unit/member-profile.test.ts`; the demo backend, the reference: `mock.ts`).

**New for a person** (everything optional; an empty one is not kept): `bio` (300 letters), `city` (60), `skills` (12, each
30 letters), `links` (4 addresses, each 200 letters) and `show_phone` (yes or no, no at first).

| Call | Who | Answer |
|---|---|---|
| `GET /users/:id/profile` | signed in | `Profile`; 404 when there is no such person, or the account was deleted |
| `PATCH /me/profile` | signed in, their own only (the view-only employee too; also in read-only mode) | my `Profile`; 422 per field |

```json
{
  "person": { "id": 5, "name": "سارة علي", "role": "employee", "birthday": "01-04", "…": "as in GET /users" },
  "bio": "…", "city": "كربلاء", "skills": ["React", "CSS"], "links": ["https://example.com/sara"], "show_phone": true,
  "team": { "id": 1, "name": "فريق التطوير", "name_en": "Development team", "leads": false },
  "projects": [{ "id": 1, "name": "منصة الحجز الإلكتروني", "name_en": "Booking platform", "leads": false, "done": false }]
}
```

**What each viewer gets**

- `person` follows the same rules as `GET /users`: colleagues get `birthday` (month and day), and only the person, the
  admin and the CEO get `birth_date` with its year (section 20).
- **The phone changes in `GET /users` too:** `phone` is sent only to the person, the admin (and the monitor, who has the
  admin's rights), the CEO, and to everyone when its owner set `show_phone`. Before, everyone got it.
- `projects`: the projects this person leads or is in, **that the viewer sees too**, the running ones first. A project
  the viewer may not see is left out silently: the profile must not tell that it exists.

**`PATCH /me/profile`** takes any of `bio`, `city`, `skills`, `links`, `show_phone` and `birth_date` (`"YYYY-MM-DD"` or
`null`). Only what is sent changes; an empty text or list takes it away.

- `links`: `http` and `https` only. Refuse every other kind (`javascript:`, `data:`…) with 422: a link like that would run
  in the browser of whoever presses it. `github.com/sara` is accepted and kept as `https://github.com/sara`.
- `birth_date`: the same check as section 20 (a real day, not in the future, 16 to 80 years). **New: a person may now set
  their own**; before, only the admin and the CEO could. The audit log gets a `user_changed` line that says the field
  `birth_date` changed, never the date.
- The email, the phone, the job and the team are not changed here: they stay with the admin.

## 33. Folders of projects (29 December 2026), on the server and used by the site since 31 December 2026

Yasser: "Put folders here and in the dashboard, and I can put projects in them; and when creating a project they can choose
a folder or create a new one", and on 31 December: "I need the folders and the highlights to transfer with my account
everywhere I open it". Nobody else sees them. The site and the phone app ask for them when they open, when somebody comes
back to them and every five minutes (`features/projects/folders.ts`, tested in `tests/unit/project-folders.test.ts`; the
calls: `features/projects/kept-api.ts`; the demo backend: `features/projects/kept-mock.ts`). Folders that were made
before, in one browser only, go up once from each browser: by name, so two of the same name become one.

| Call | Who | Answer |
|---|---|---|
| `GET /project-folders` | signed in | my folders, in the order they were made |
| `POST /project-folders` `{ "name", "project_ids" }` | signed in | the new folder, 201; 422 for `name` |
| `PATCH /project-folders/:id` `{ "name"?, "project_ids"? }` | whose folder it is | the folder; 404 for anyone else's |
| `DELETE /project-folders/:id` | whose folder it is | 204; its projects stay as they are |
| `PUT /projects/:id/folders` `{ "folder_ids": [2, 5] }` (`[]`: in none) | who may see the project | 204 |

```json
{ "id": 2, "name": "العملاء", "project_ids": [4, 7] }
```

- `name`: 1 to 60 letters, trimmed, and no two of a person's folders with the same name (422 on `name`).
- A project may be in several of a person's folders: putting it in one never takes it out of another.
- `project_ids`: only projects this person may see (422 for another). One they can no longer see is left out of the answers.
- A folder changes nothing for the project or for anyone else, so it is allowed in read-only mode and is not in the audit log.
- A change of the name alone sends only `name`: projects in it that the person can't see now stay in it.
- Open with Yasser: whether folders should be the same for everyone. Then a folder has no owner, and whoever may create a
  project may make and change folders.

### 33.1 A person's priority projects (31 December 2026): on the server since the same day

The star on a project («أولوية», "Priority") puts it on top for the person who pressed it, and only for them. It is not the
project's own level (`priority`: high, medium, low), which is the same for everyone. Today it is kept in the browser it was
pressed in. To have it on every device: `GET /me/priority-projects` and `PUT /me/priority-projects` (signed in, one's own
only), the same body both ways:

```text
{ project_ids: number[] }        // e.g. { "project_ids": [4, 7] }; [] for none; at most 500
```

- `PUT` replaces the whole list. A project the person can't see is left out, silently, there and in the answer to `GET`.
- A person's own bookkeeping: allowed in read-only mode and for the `viewer`, not in the audit log, no notification
  (`isOwnBookkeepingRoute`, as `/project-folders`).
- The site uses it (`features/projects/kept-sync.ts`). On a 404 it keeps the stars in the browser.

## 34. Notifications for the Android app (29 December 2026) — not on the server yet

The Android app (`mobile/`) uses the same API and WebSocket as the site. While it is open it shows notifications by itself,
as the open site does. While it is closed nothing reaches it: section 22 is Web Push, which only browsers can receive. An
Android app needs Firebase Cloud Messaging (FCM).

**1. Firebase.** One project of the company, with an Android app of the package name `com.newcom.followup`. Its
`google-services.json` goes into the app; the service account's key stays on the server and never goes into Git.

**2. Each phone's token**, kept beside `push_subscriptions`, per person and per device:

| Call | Who | Answer |
|---|---|---|
| `POST /me/push-devices` `{ "token", "platform": "android", "device", "app_version" }` | signed in | `success`; the same `token` again updates its row, and moves it when another person signed in on that phone; 422 on a missing field |
| `DELETE /me/push-devices` `{ "token" }` | signed in | `success`, also for an unknown one |

`POST /auth/logout` deletes the rows made with that session.

**3. Sending**, in the same place, to the same people and with the same words as section 22 (FCM HTTP v1):

```json
{ "message": {
  "token": "…",
  "notification": { "title": "أحمد كريم", "body": "أحمد كريم أسند إليك TSK-118" },
  "data": { "url": "/tasks/118", "tag": "n-512" },
  "android": { "priority": "HIGH", "ttl": "86400s", "notification": { "tag": "n-512", "channel_id": "notices" } }
} }
```

- `url` and `tag`: the same as in section 22. `channel_id`: `chat` when the tag begins with `chat-`, else `notices`.
- Every value in `data` is text. `UNREGISTERED` (404): delete that token.
