# Refrigerator Pictures — Super Admin Panel
## Backend Integration Guide (for the web developer)

| | |
|---|---|
| **Audience** | Web developer building the Super Admin Panel front end |
| **Backend** | Node / Express / MongoDB REST API (JSON over HTTPS) |
| **Reflects** | The backend as of **December 2026** |
| **Companion files** | `docs/openapi.yaml` (full OpenAPI spec) · `docs/postman_collection.json` + `docs/postman_environment.json` |
| **Source requirements** | "Refrigerator Admin Panel" requirements document (Modules 1–6) |

Request and response examples were taken from, or checked against, the **real running routes**, then trimmed for length. Read [§2 What's available & good to know](#2-whats-available--good-to-know) and [§3 Conventions](#3-conventions) before you plan your screens — they cover the few behaviours that differ from what you might assume.

---

## Contents

1. [Quick start](#1-quick-start)
2. [What's available & good to know](#2-whats-available--good-to-know) ← **read this first**
3. [Conventions](#3-conventions) — envelope, pagination, errors, enums, gotchas
4. [Module 1 — Admin access](#4-module-1--admin-access-login--session)
5. [Module 2 — Dashboard](#5-module-2--dashboard)
6. [Module 3 — User management](#6-module-3--user-management)
7. [Module 4 — Content moderation](#7-module-4--content-moderation)
8. [Module 5 — Notifications](#8-module-5--notification-management)
9. [Module 6 — Reports & chat monitoring](#9-module-6--reports--private-messaging-monitoring)
10. [Optional: video-pipeline health](#10-optional-video-pipeline-health)
11. [What admin actions do to the mobile app](#11-what-admin-actions-do-to-the-mobile-app)
12. [Screen → endpoint map](#12-screen--endpoint-map)
13. [TypeScript types](#13-typescript-types)
14. [Recommended client setup](#14-recommended-client-setup)
15. [Testing checklist](#15-testing-checklist)

---

## 1. Quick start

### Base URL

| Environment | Base URL |
|---|---|
| Local (`npm run dev`) | `http://localhost:3050` |
| Local Docker | `http://localhost:3001` |
| Staging | `https://api.staging.refrigeratorpics.com` |
| Production | *Ask the backend owner* |

There is **no `/api` prefix and no version segment**. Admin routes live under `/admin/*`. Two password-reset steps reuse the shared `/auth/*` routes (see [§4](#4-module-1--admin-access-login--session)).

### Authentication in one minute

```http
POST /admin/auth/login
Content-Type: application/json

{ "email": "admin@example.com", "password": "AdminPass123" }
```

Take `data.token` from the response and send it on **every** other call:

```http
GET /admin/analytics/stats
Authorization: Bearer <token>
```

* Auth is a **Bearer header only** — no cookies, no CSRF token, no refresh token.
* All `/admin/*` routes (except login and forgot-password) require an admin token. A normal app-user token gets **403**.
* There is **no public "create admin" API**. Admin accounts are created by the backend owner (`npm run seed:admin`). Ask them for a test admin on dev/staging. Never commit credentials.

### CORS — one thing the backend owner must do

The API only accepts browser requests from origins listed in the `CORS_ORIGINS` environment variable (comma-separated). In local development with it empty, any origin is allowed; in **staging and production it is required**. Send the backend owner your admin panel's exact origin(s), e.g. `https://admin.example.com`. If your browser console shows a CORS error against a deployed API, this is why.

### Try it from a terminal

```bash
BASE=http://localhost:3050
TOKEN=$(curl -s -X POST $BASE/admin/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"AdminPass123"}' | jq -r .data.token)

curl -s $BASE/admin/analytics/stats -H "Authorization: Bearer $TOKEN" | jq
```

---

## 2. What's available & good to know

Everything in the requirements document's six modules is available, plus the audit log the document suggested.

| Module | What you can build | Section |
|---|---|---|
| **1 Admin access** | Login · forgot / reset password by emailed link · logout · "who am I" for the top bar · automatic logout after 30 minutes idle · lockout after 5 failed logins · audit log | [§4](#4-module-1--admin-access-login--session) |
| **2 Dashboard** | Cards: total / active / new (today, 7 days, 30 days) / blocked users, total posts, friendships, pending reports · posts by category · user-growth line chart with a date range | [§5](#5-module-2--dashboard) |
| **3 Users** | List with search, status / sign-up-method / joined-date filters and sorting on every column · detail: profile, activity counts, posts by category, magnets, reports against them, friends list, who they blocked / who blocked them, block history · block / unblock with a reason · delete | [§6](#6-module-3--user-management) |
| **4 Content** | Posts list with filters and search · detail with comments, **replies** and reactors · remove / restore a post · remove a comment or a reply | [§7](#7-module-4--content-moderation) |
| **5 Notifications** | Create (send now, schedule or save a draft) · list, filter, search · detail with **delivery stats** (recipients, opened, push result) · **edit and send a saved draft** · cancel a scheduled one · delete a draft | [§8](#8-module-5--notification-management) |
| **6 Reports** | List filtered by status, reason, **date** and **reported user** · detail with the reported message and the conversation around it, **including images and videos** · open → under review · resolve / dismiss with notes, optionally suspending the user · the conversation is kept even if the reported user is later deleted | [§9](#9-module-6--reports--private-messaging-monitoring) |
| **Global** | Audit log: who did what, to what, and when | [§4.6](#46-audit-log--get-adminaudit-logs) |
| **Optional** | Video-processing health | [§10](#10-optional-video-pipeline-health) |

### Good to know

* **Not available:** a "Reported" status filter on posts (the requirements document only suggested it). Use the Reports module instead.
* **Admin names:** an admin account may have no `name` yet — show `name ?? email`, and let them set it ([§4.5](#45-who-am-i--the-top-bar)).
* **Block history and the audit log** list actions taken since they were introduced; earlier ones were never recorded.
* **Older notifications:** one sent before delivery tracking has `delivery.push: null` and `recorded: false` — hide the push line for those ([§8.4](#84-detail--get-adminnotificationsnotificationid)).
* **Older chat reports:** a report filed before conversations were saved with it has `messageContext.source: "live"`; if the sender's account was deleted its messages may be blank, and that content can't be recovered ([§9.3](#93-detail--get-adminreportsreportid)). Newer reports always show the conversation as it was when reported.
* **Editing notifications:** only a **draft** can be edited. To change a scheduled one, cancel it and create a new one.
* **Report reasons:** the `reason` filter accepts only the four reasons the mobile app offers.
* **Two date styles:** most lists take whole local days as `YYYY-MM-DD` plus a `timezone` (users, reports, audit log, dashboard). The **content** list takes full ISO date-times. Don't share one date helper blindly between them ([§3.5](#35-dates-ids-nulls)).

---

## 3. Conventions

### 3.1 Response envelope

**Success**

```json
{
  "success": true,
  "message": "User suspended successfully",
  "data": null,
  "pagination": { }
}
```

* `message` is a human-readable string suitable for a **success toast**.
* `data` is `null` for pure actions (suspend, remove, cancel, …).
* `pagination` is present only on some list endpoints, and **its position is not uniform** — see 3.2.

**Error**

```json
{ "success": false, "message": "User not found" }
```

**Validation error (HTTP 422)** — note the key is `error` (singular) and holds an array:

```json
{
  "success": false,
  "message": "Unprocessable Entity",
  "error": [
    { "path": "body.email", "message": "Please enter a valid Email address" },
    { "path": "body.password", "message": "Password must be at least 8 characters long" }
  ]
}
```

`path` is `body.<field>`, `query.<field>` or `params.<field>` — map it straight onto your form fields.

### 3.2 Pagination

Query: `?page=1&limit=20` (`page` ≥ 1; `limit` 1–100; defaults differ per endpoint — see each section).

Pagination object:

```json
{ "itemsPerPage": 20, "currentPage": 1, "totalItems": 53, "totalPages": 3 }
```

**Where it sits depends on the endpoint** — this is the single most common integration slip:

| Endpoint | List payload | Pagination at |
|---|---|---|
| `GET /admin/users` | `data.users[]` | `data.pagination` |
| `GET /admin/content/posts` | `data.posts[]` | `data.pagination` |
| `GET /admin/reports` | `data.reports[]` | `data.pagination` |
| `GET /admin/notifications` | `data[]` (array) | **top-level** `pagination` (sibling of `data`) |
| `GET /admin/content/posts/:id` | `data.comments[]`, `data.reactions[]` | `data.commentsPagination`, `data.reactionsPagination` |

Pagination is **server-side**. There is no total-count-only call; request `limit=1` and read `totalItems` if you only need a count.

### 3.3 HTTP status codes

| Code | Meaning | Typical `message` |
|---|---|---|
| 200 | OK (also used for "created") | — |
| 400 | Business-rule violation | `User is already suspended` |
| 401 | Missing / invalid / expired / idle session, bad credentials, locked account | see [§4](#4-module-1--admin-access-login--session) |
| 403 | Authenticated but not an admin | `Access denied. Required role: superadmin` |
| 404 | Resource not found, or unknown route | `User not found` |
| 422 | Request failed validation | `Unprocessable Entity` + `error[]` |
| 429 | Rate-limited (shared `/auth/*` routes only) | `Too many attempts. Please try again later.` |
| 500 | Unexpected server error | `Something went wrong…` in production |

### 3.4 Request rules the validators enforce (important for filter bars)

All query strings are validated **strictly**. Verified behaviour:

| You send | Result |
|---|---|
| An **unknown** query parameter (e.g. `?foo=1`, a cache-buster `?_=123`) | **422** `Unrecognized key` |
| An **empty** enum / boolean / date param (`?status=`, `?isDeactivatedByAdmin=`, `?dateFrom=`) | **422** |
| An empty `search=` | 200 (treated as "no search") |
| `page=0`, `limit=101` | **422** |
| An invalid sort field (`sortBy=dob`) | **422** |
| A malformed id in the path (`/admin/users/abc`) | **422** `Invalid user ID` |
| An extra field in a JSON body | **422** `Unrecognized key` |

> **Rule of thumb:** build your query strings by **omitting** any filter that is unset or blank. Never send `key=` for anything except `search`.

Search boxes match **case-insensitively as plain text** — characters like `(`, `[`, `+` are safe to type.

### 3.5 Dates, ids, nulls

* **Dates** are ISO-8601 in **UTC** with a trailing `Z` (`2026-10-15T11:23:43.111Z`). Convert for display and show the timezone (the spec requires it).
* **Dates you send** (`scheduledAt`, `dateFrom`, `dateTo`) should be `new Date(...).toISOString()`. `scheduledAt` **must** end in `Z` — an offset like `+05:00` is rejected (422).
* **Ids** are 24-character hex strings. Documents use `_id`, except the login response which uses `id`.
* Missing values are `null`, not omitted — except some raw documents (users) where an unset field may be absent.

### 3.6 Enumerations

| Name | Values |
|---|---|
| Post category | `family`, `food`, `fun` *(the third category is **Fun** — the requirements doc's "Memories" is a stale label)* |
| Post status (admin) | `visible`, `removed` |
| Report status | `pending`, `under_review`, `resolved`, `dismissed` |
| Report type (`entityType`) | `User`, `Post`, `Chat` |
| Report reason (filter) | `Harassment`, `Spam`, `Inappropriate Content`, `Scam` |
| Notification status | `draft`, `scheduled`, `sent`, `cancelled` |
| Notification audience | `active_users`, `custom` |
| Reaction type | `like`, `heart`, `laugh`, `wow`, `sad`, `angry` |
| Sign-up method (`user.method`) | `email`, `google`, `apple` |
| Message type | `text`, `image`, `video` |

### 3.7 Shapes differ between endpoints — read this

Some endpoints return **raw database documents** and others return **shaped** objects. Be tolerant of extra fields (`__v`, `processing`, …) and always read images from **`location`**:

| Where | `profilePicture` is | Image URL field |
|---|---|---|
| Users list / detail | raw file doc (`filename`, `key`, `location`, …) or `null` | `.location` |
| Content list / detail | shaped (`fileName`, `key`, `location`, `video`, …) or `null` | `.location` |
| Reports | `{ _id, key, location }` or `null` | `.location` |

`location` is a full, publicly readable URL.

---

## 4. Module 1 — Admin access (login & session)

### 4.1 Login

`POST /admin/auth/login` — public.

```json
// request
{ "email": "admin@example.com", "password": "AdminPass123" }
```

```json
// 200
{
  "success": true,
  "message": "Admin logged in successfully",
  "data": {
    "token": "<jwt>",
    "admin": { "id": "6ad0b7bff8e14410da20257e", "name": "Ada Admin", "email": "admin@example.com", "role": "superadmin" }
  }
}
```

* Email is trimmed and lower-cased server-side. Password: minimum 8 characters.
* The token's own lifetime is **7 days by default** (a server setting), **but** the idle timeout (4.4) will usually end the session much sooner.
* `admin.name` is the admin's display name, or **`null`** if they haven't set one (accounts created before names existed) — show `name ?? email` in the top bar, and let them set it with `PATCH /admin/me` ([§4.5](#45-who-am-i--the-top-bar)).
* Every login — and every failed attempt against a real account — is recorded in the audit log ([§4.6](#46-audit-log--get-adminaudit-logs)).

| Case | Status | `message` |
|---|---|---|
| Wrong email or password | 401 | `Invalid email or password` |
| Bad format | 422 | `error[]` with `body.email` / `body.password` |
| Admin account deactivated | 401 | `Your admin account has been deactivated` |
| 5th consecutive failure | 401 | `Too many failed login attempts. Your account is locked for 15 minutes.` |
| Any attempt while locked (even a correct password) | 401 | `Too many failed login attempts. Try again in N minute(s).` |

The counter resets on a successful login. Surface the 401 `message` directly under the form.

### 4.2 Forgot password — emailed link

```
 ① email  ──►  ② admin clicks the link in the email  ──►  ③ new password  ──►  back to login
```

**① Request the email** — `POST /admin/auth/forgot-password` (public)

```json
{ "email": "admin@example.com" }
```
```json
// 200 — always, whether or not that email belongs to an admin
{ "success": true, "message": "If an admin account exists for that email, a password reset email has been sent", "data": null }
```

The reply is **deliberately identical** for an unknown email, so the form can't be used to find out which addresses are admins. Show a neutral confirmation ("If that email is registered, we've sent a link") — never "email not found".

The email contains a button/link to:

```
{ADMIN_PANEL_URL}/reset-password?token=<64 hex characters>
```

`ADMIN_PANEL_URL` is a server setting (ask the backend owner to set it to your panel's address). **Build a `/reset-password` page** that reads `token` from the query string. The link:

* works **once**, and expires after **60 minutes** (server setting);
* is replaced if the admin asks for another email — only the latest link works;
* is stored hashed on the server, so it cannot be recovered from the database.

**② Set the new password** — `POST /admin/auth/reset-password` (public)

```json
{ "token": "<the token from the link>", "password": "NewAdminPass123" }
```
```json
// 200
{ "success": true, "message": "Password reset successfully. Please log in.", "data": null }
```

| Case | Status | `message` |
|---|---|---|
| Link wrong, already used, replaced or expired | 400 | `This reset link is invalid or has expired. Request a new one.` |
| Token not 64 hex characters | 422 | `error[]` → `body.token` |
| Password < 8 or > 128 characters, or extra fields | 422 | `error[]` |

* On success **every existing session of that admin is ended** (all browsers must log in again) and any failed-login lockout is cleared. Send the admin to the login screen.
* A rejected attempt (e.g. weak password → 422) does **not** use up the link; a successful one does.
* On a 400, show the message and a "Request a new link" button (back to ①).

**Alternative: the one-time code.** The same email also contains a 5-digit code, and the original code-based flow still works unchanged — useful if the panel can't host the reset page yet:

1. `POST /auth/verify-otp` `{ "email", "otp", "purpose": "reset", "role": "superadmin" }` → `data.resetToken`
2. `POST /auth/reset-password` `{ "resetToken", "password" }`

(`otp` is valid for 10 minutes, the `resetToken` for 15; wrong/expired → 400 `Invalid or expired OTP` / `Invalid or expired reset token`. Like the link flow, finishing it ends the admin's other sessions.) If `ADMIN_PANEL_URL` isn't configured the email carries **only** the code.

> **Rate limit:** the shared `/auth/verify-otp` and `/auth/reset-password` routes allow **10 requests per 15 minutes** per IP + email, then return **429** `Too many attempts. Please try again later.` The admin-only `POST /admin/auth/forgot-password` and `POST /admin/auth/reset-password` have no per-IP limit of their own — the link is 256 bits of randomness, so guessing it isn't practical.
>
> **Email delivery:** local/dev environments may not have email configured. If nothing arrives, ask the backend owner to check the mail provider.

### 4.3 Logout

`POST /admin/auth/logout` — needs the admin token, no body.

```json
// 200
{ "success": true, "message": "Logged out successfully", "data": null }
```

This **ends the session on the server**: the token you just used stops working immediately. Because admin tokens are stateless, it works by retiring *every* token that admin holds — so logging out in one browser **signs that admin out of all their browsers**. (Another admin's session is unaffected.) Do all of this on logout:

1. Call `POST /admin/auth/logout` (ignore a network/401 error — you are leaving anyway).
2. Delete the token from storage and memory.
3. Clear cached query data.
4. Navigate to the login screen.

After logout, the old token returns `401 Your session has ended. Please log in again.`

### 4.4 Session expiry — inactivity auto-logout

The server expires an admin session after **30 minutes without an authenticated request**. The next request returns:

```json
// 401
{ "success": false, "message": "Your session has expired due to inactivity. Please log in again." }
```

Behaviour to design around:

* **Any** authenticated request counts as activity — including background polling or auto-refresh. A dashboard that polls every minute will **never** go idle. Either avoid polling, or run your own idle timer (recommended, below).
* Recommended: run a **client-side** idle timer (mouse/keyboard/route activity) that warns at ~25 minutes and logs out locally at 30, so the user sees a graceful message instead of a surprise 401.

**Handle 401 globally.** Other 401 messages you may see mid-session:

| `message` | Meaning |
|---|---|
| `Unauthorized - No token provided` | No `Authorization` header |
| `Invalid or expired token. Please re-login.` | Token malformed or past its 7-day life |
| `No such account found - Access denied` | Admin account removed/deactivated |
| `Your session has expired due to inactivity. Please log in again.` | Idle timeout |
| `Your session has ended. Please log in again.` | The admin logged out (or reset their password) elsewhere — all their tokens were retired |
| `Invalid or expired token provided` | A token that isn't a session token (e.g. a password-reset token) was sent as one |

For all of them: clear the token and redirect to login, showing the `message`.

### 4.5 Who am I — the top bar

`GET /admin/me` — needs the admin token.

```json
// 200
{ "success": true, "message": "Operation Successfully",
  "data": { "id": "6ad0b7bff8e14410da20257e", "email": "admin@example.com", "name": "Ada Admin",
            "role": "superadmin", "createdAt": "2026-10-01T09:00:00.000Z", "lastActivityAt": "2026-12-03T10:15:00.000Z" } }
```

Call it once on app load to fill the top bar (so you don't have to persist the login response yourself), and treat a 401 as "logged out". `name` is `null` until the admin sets one — show `name ?? email`.

`PATCH /admin/me` — change **their own** display name.

```json
{ "name": "Grace Hopper" }
```
```json
// 200 — the updated profile, same shape as GET
{ "success": true, "message": "Profile updated", "data": { "id": "…", "email": "…", "name": "Grace Hopper", "role": "superadmin", "…": "…" } }
```
Name: 1–100 characters (trimmed). Anything else (`email`, `role`, empty body) → **422**. The email and password aren't changed here.

### 4.6 Audit log — `GET /admin/audit-logs`

An append-only trail of **what admins did**: one row per state-changing admin action, plus sign-in events. It exists so there is always an answer to *"who did this, and when?"* — e.g. who blocked a user or removed a post. It is **read-only**: there is no endpoint to edit or delete entries.

| Query | Default | Notes |
|---|---|---|
| `page`, `limit` | 1, 20 | `limit` max 100 |
| `adminId` | — | Only this admin's actions |
| `action` | — | An exact action (`user.block`) **or a group** (`user` = every `user.*`) — see the list below |
| `entityType` | — | `user` \| `post` \| `comment` \| `notification` \| `report` \| `admin` |
| `entityId` | — | Everything done to one record — e.g. a user's full moderation history |
| `search` | — | Matches the summary, the target's label or the admin's email |
| `dateFrom`, `dateTo` | — | Inclusive `YYYY-MM-DD` local days, like the users and reports lists |
| `timezone` | server timezone | IANA name — send the admin's, as elsewhere |

Newest first. Omit filters you aren't using — never send them blank ([§3.4](#34-request-rules-the-validators-enforce-important-for-filter-bars)); unknown params → 422.

```json
{
  "success": true,
  "message": "Operation Successfully",
  "data": {
    "logs": [
      {
        "_id": "6b112d810f5dc7d1dd48f4a2",
        "admin": { "_id": "6ad0b7bff8e14410da20257e", "email": "admin@example.com", "name": "Ada Admin" },
        "action": "user.block",
        "entityType": "user",
        "entityId": "6ad0b7bff8e14410da202587",
        "entityLabel": "alice@example.com",
        "summary": "Blocked a user",
        "details": { "reason": "Spam / fake account" },
        "ip": "203.0.113.7",
        "createdAt": "2026-12-03T08:51:13.055Z"
      }
    ],
    "pagination": { "itemsPerPage": 20, "currentPage": 1, "totalItems": 1, "totalPages": 1 }
  }
}
```

| Field | Meaning |
|---|---|
| `admin` | Who did it. If that admin account was later removed you still get their `email` (`_id: null`, `name: null`) — the entry keeps naming them |
| `action` | Dotted name, from the list below |
| `entityType` / `entityId` | What it was done to. `null` for things like a login |
| `entityLabel` | A readable label **captured at the time** (a user's email, a post's caption snippet, a notification's title) — so the row still reads after the thing is deleted |
| `summary` | One line for humans, ready to display |
| `details` | A few facts about the action — a block `reason`, report `adminNotes`, the `mode` of a notification (`draft`/`scheduled`/`sent`), counts from a comment removal. **Never** passwords or tokens. May be `null` |
| `ip` | The address the request came from |

`GET /admin/audit-logs/actions` returns `{ "data": { "actions": [...] } }` — every action name, for a filter dropdown.

**Actions:**

| Group | Actions |
|---|---|
| Session | `admin.login`, `admin.login_failed`, `admin.account_locked`, `admin.logout` |
| Password | `admin.password_reset_requested`, `admin.password_reset` |
| Profile | `admin.update_profile` |
| Users | `user.block`, `user.unblock`, `user.delete` |
| Content | `post.remove`, `post.restore`, `comment.remove` |
| Notifications | `notification.create`, `notification.edit_draft`, `notification.send`, `notification.cancel`, `notification.delete_draft` |
| Reports | `report.resolve`, `report.dismiss` |
| Catch-all | `admin.request` — a state-changing admin request nobody gave a specific name; `summary` holds the route. Treat it as "something changed" |

What is and isn't recorded:

* **Recorded:** a state-changing action that **succeeded**. A rejected request (validation error, 404, …) changed nothing, so it leaves no entry. Reads are not recorded (opening a report, which moves it to *under review*, is not logged as an action).
* **Sign-ins:** successful logins, failed logins against a **real** account, and the lockout. Attempts with an unknown email are not recorded.
* **Where to show it:** a global "Activity" page, and on a user/post/report screen with `entityType` + `entityId` ("history of this record").
* Only actions taken since the audit log was introduced appear in it.


---

## 5. Module 2 — Dashboard

### `GET /admin/analytics/stats`

```json
{
  "success": true,
  "message": "Operation Successfully",
  "data": {
    "totalUsers": 3,
    "newUsersToday": 3,
    "newUsersLast7Days": 3,
    "newUsersLast30Days": 3,
    "blockedUsers": 1,
    "timezone": "Asia/Karachi",
    "activeUsers": 2,
    "totalPosts": 3,
    "postsByCategory": { "fun": 1, "family": 1, "food": 1 },
    "totalFriendships": 1,
    "pendingReports": 2
  }
}
```

| Field | Meaning | Gotcha |
|---|---|---|
| `totalUsers` | Registered, non-deleted users | Includes blocked users |
| `newUsersToday` | Users created since 00:00 **today** in the requested `timezone` | Pass `?timezone=` (see below); without it, the server's timezone |
| `newUsersLast7Days` | Users created in the last 7 **calendar days, counting today as day 1** (today + the 6 days before) | Same timezone rule. Deleted accounts are not counted |
| `newUsersLast30Days` | Same, 30 days (today + 29) | |
| `blockedUsers` | Users an admin has blocked (`isDeactivatedByAdmin`), not deleted | Same set as `GET /admin/users?isDeactivatedByAdmin=true` — the card's click-through list always has this many rows |
| `timezone` | The timezone the day windows above were computed in | Echo of your `?timezone=` (or the server default) |
| `activeUsers` | Distinct users who currently have a live logged-in session | **Not** "active in the last N days" — it's "currently signed in somewhere" |
| `totalPosts` | Non-removed posts | |
| `postsByCategory` | Map of category → count | A category with **zero** posts is **missing** from the map — default each of `family`/`food`/`fun` to `0` |
| `totalFriendships` | Accepted friendships | |
| `pendingReports` | Reports with status exactly `pending` | **Excludes** `under_review` — it drops as soon as an admin opens a report |

**Timezone.** Send the admin's IANA timezone so "today" and the 7/30-day windows match their clock, not the server's:

```http
GET /admin/analytics/stats?timezone=Asia/Karachi
```

In the browser: `Intl.DateTimeFormat().resolvedOptions().timeZone`. An unknown name returns `422`, as does any other query parameter. All counts exclude deleted accounts, so `totalUsers` here equals the sum behind the users list (`showDeleted=false`).

### `GET /admin/analytics/user-growth` — the line chart

New and cumulative users over time, **zero-filled** so a line chart gets a point for every bucket.

| Query | Default | Notes |
|---|---|---|
| `from` | 29 days before `to` | `YYYY-MM-DD`, inclusive, a **real** date (`2026-02-30` → 422) |
| `to` | today | `YYYY-MM-DD`, inclusive. A future date is clamped to today (no empty future points) |
| `interval` | `day` | `day` \| `week` \| `month` |
| `timezone` | server timezone | IANA name — which local day a signup belongs to. **Send the same value you send to `/stats`** |

Omit a parameter you don't need; don't send it blank (the strict-query rules in [§3.4](#34-request-rules-the-validators-enforce-important-for-filter-bars) apply). Unknown parameters → `422`.

```http
GET /admin/analytics/user-growth?from=2026-11-01&to=2026-12-03&interval=week&timezone=Asia/Karachi
```

```json
{
  "success": true,
  "message": "Operation Successfully",
  "data": {
    "from": "2026-11-01",
    "to": "2026-12-03",
    "interval": "week",
    "timezone": "Asia/Karachi",
    "totalNewUsers": 42,
    "points": [
      { "date": "2026-10-26", "newUsers": 3,  "totalUsers": 118 },
      { "date": "2026-11-02", "newUsers": 11, "totalUsers": 129 },
      { "date": "2026-11-09", "newUsers": 0,  "totalUsers": 129 },
      { "date": "2026-11-30", "newUsers": 9,  "totalUsers": 160 }
    ]
  }
}
```

| Field | Meaning |
|---|---|
| `points[].date` | The **first day of the bucket**: the day itself, the **Monday** of the week, or the **1st** of the month. Plot it on the x-axis |
| `points[].newUsers` | Signups inside that bucket **and inside the range** |
| `points[].totalUsers` | Cumulative non-deleted users at the end of the bucket — it starts from everyone who signed up before `from`, so it is a true running total, not a count from zero |
| `totalNewUsers` | Sum of `newUsers` — for a "42 new users in this period" caption |
| `from` / `to` | The range actually used (defaults filled in, `to` clamped) — show these in the date-range picker |

Things to know:

* **First/last bucket can be partial.** A week or month point's `date` can fall *before* `from` (the Monday on or before it). Only days inside the range are counted in it, so don't label it as a full week.
* **The last `totalUsers` equals the dashboard's `totalUsers`** when the range ends today — useful as a sanity check.
* **Maximum range: 731 days.** Longer → `422` ("Range is N days; the maximum is 731"). Use `interval=month` for multi-year charts. `from` after `to` → `422`.
* A range with no signups returns a flat line of zeros, not an empty array.
* Deleted accounts are not counted anywhere in the series; a user who signs up and is later deleted disappears from their original day.
* Requests are not cached; call it again when the date range or interval changes.

### Card click-through targets

The spec wants each card to open its module pre-filtered. Everything below is already supported by the filters:

| Card | Navigate to | Call |
|---|---|---|
| Total users | Users | `GET /admin/users` |
| Blocked users | Users, status = Blocked | `GET /admin/users?isDeactivatedByAdmin=true` |
| Total posts | Content | `GET /admin/content/posts` |
| Posts by category (a bar/slice) | Content, that category | `GET /admin/content/posts?category=fun` |
| Pending reports | Reports, status = Pending | `GET /admin/reports?status=pending` |

---

## 6. Module 3 — User management

Auth required on every route below.

### 6.1 List — `GET /admin/users`

| Query | Type | Default | Notes |
|---|---|---|---|
| `page` | int ≥ 1 | 1 | |
| `limit` | int 1–100 | 20 | |
| `search` | string | — | Matches name, email **or** username |
| `isDeactivatedByAdmin` | `"true"` \| `"false"` | — | `true` = Blocked, `false` = Active |
| `isProfileCompleted` | `"true"` \| `"false"` | — | |
| `showDeleted` | `"true"` \| `"false"` | `false` | Include soft-deleted users |
| `method` | `email` \| `google` \| `apple` | — | Sign-up method filter. Omit for all |
| `joinedFrom` | `YYYY-MM-DD` | — | First day of the joined-date range, **inclusive**. A real date (`2026-02-30` → 422) |
| `joinedTo` | `YYYY-MM-DD` | — | Last day, **inclusive** (the whole day counts). Either end may be omitted for an open-ended range; `joinedFrom` after `joinedTo` → 422 |
| `timezone` | IANA name | server timezone | Which local day a signup belongs to — send the admin's (`Intl.DateTimeFormat().resolvedOptions().timeZone`), same as the dashboard. Only matters with `joinedFrom`/`joinedTo` |
| `sortBy` | `createdAt` \| `name` \| `email` \| `method` \| `friendsCount` \| `postsCount` \| `status` | `createdAt` | One value per sortable column. Text columns sort **case-insensitively**. `status` orders by the badge: Deleted, Blocked, Active |
| `sortOrder` | `asc` \| `desc` | `desc` | |

```json
// 200 — trimmed
{
  "success": true,
  "message": "Operation Successfully",
  "data": {
    "users": [
      {
        "_id": "6ad0b7bff8e14410da20258b",
        "name": "Carol Clark",
        "username": "carol",
        "email": "carol@example.com",
        "profilePicture": null,
        "dob": null,
        "isEmailVerified": true,
        "isProfileCompleted": true,
        "isDeactivatedByAdmin": false,
        "isDeleted": false,
        "createdAt": "2026-10-15T11:23:43.111Z",
        "method": "google",
        "friendsCount": 12,
        "postsCount": 34
      }
    ],
    "pagination": { "itemsPerPage": 2, "currentPage": 1, "totalItems": 3, "totalPages": 2 }
  }
}
```

**Status badge** — derive it from two flags:

| Condition | Badge |
|---|---|
| `isDeleted` | Deleted |
| `isDeactivatedByAdmin` | Blocked |
| otherwise | Active |

**Columns and what they mean**

| Column | Field | Notes |
|---|---|---|
| Name / Email | `name`, `email` | `name` is `null` until the user completes their profile |
| Sign-up method | `method` | `email`, `google` or `apple`. Accounts created before the field existed read as `email` |
| Connections | `friendsCount` | Accepted friends — the same number as on the detail screen |
| Posts | `postsCount` | Live posts (admin-removed and deleted posts are not counted) |
| Joined | `createdAt` | ISO instant (UTC) — format it in the admin's timezone |
| Status | derived from `isDeleted` / `isDeactivatedByAdmin` | see the badge table above |

**Sorting and paging.** Every column header above can sort (`sortBy` = `name`, `email`, `method`, `friendsCount`, `postsCount`, `createdAt`, `status`). Ties are broken by a stable internal key, so paging through a column where many users share a value (e.g. 0 friends) never repeats or skips a row. Send the **same** filters, `sortBy` and `sortOrder` on every page; `pagination.totalItems` follows the filters.

**Filter bar.** Combine freely: `search` + `isDeactivatedByAdmin` (status) + `method` + `joinedFrom`/`joinedTo`. Omit any filter that isn't set — never send it blank ([§3.4](#34-request-rules-the-validators-enforce-important-for-filter-bars)).

```http
GET /admin/users?method=google&joinedFrom=2026-11-01&joinedTo=2026-11-30&timezone=Asia/Karachi&sortBy=friendsCount&sortOrder=desc&page=1&limit=20
```

### 6.2 Detail — `GET /admin/users/:userId`

Works for blocked **and** deleted users (so you can review them). Unknown id → 404 `User not found`.

```json
// 200 — trimmed
{
  "success": true,
  "message": "Operation Successfully",
  "data": {
    "user": {
      "_id": "6ad0b7bff8e14410da202587",
      "name": "Alice Anderson",
      "bio": null,
      "username": "alice",
      "email": "alice@example.com",
      "method": "email",
      "friendsCount": 1,
      "postsCount": 2,
      "dob": "1994-05-12T00:00:00.000Z",
      "favoriteVacationDestinations": ["Lisbon", "Kyoto"],
      "favoriteActivities": ["Hiking"],
      "favoriteRestaurants": ["Nobu"],
      "profilePicture": { "_id": "…", "key": "profiles/alice.jpg", "location": "https://cdn.example.com/profiles/alice.jpg", "mimetype": "image/jpeg" },
      "isEmailVerified": true,
      "isProfileCompleted": true,
      "isDeactivatedByAdmin": false,
      "deactivationReason": null,
      "isDeleted": false,
      "notificationPreferences": { "friendRequests": true, "messages": true, "likesAndComments": true, "magnets": true, "muteAll": false },
      "createdAt": "2026-10-15T11:23:43.099Z",
      "updatedAt": "2026-10-15T11:23:43.281Z"
    },
    "postCounts": { "family": 1, "fun": 1 },
    "magnets": [
      { "_id": "…", "user": "6ad0b7bff8e14410da202587", "category": "family", "earnedAt": "2026-10-15T11:23:43.276Z" }
    ],
    "reports": []
  }
}
```

Mapping to the spec's detail screen:

| Spec section | Source |
|---|---|
| Profile: name, date of birth, favourites | `user.name`, `user.dob`, `user.favoriteVacationDestinations[]`, `user.favoriteActivities[]`, `user.favoriteRestaurants[]` *(arrays of up to 5, not single values)* |
| Account info: email, sign-up method, joined, status | `user.email`, `user.method`, `user.createdAt`, status badge (6.1) |
| Activity: posts by category | `postCounts` (**a category with zero posts is missing — default to 0**) |
| Activity: friendship count | `user.friendsCount` |
| Activity: magnets earned (Family / Food / Fun) | `magnets[].category` — present means earned |
| Reports against the user | `reports[]` — **every** report about this person: filed on them directly, on one of their posts, or on a chat message they sent. Each item has `reporter` (a small `{_id, name, username, profilePicture}` stub), `entityType`, `reason`, `description`, `status`, `adminNotes`, `createdAt`. Ids such as `entityId` / `reportedUserId` are **bare ids here, not populated** — link through to `GET /admin/reports/:_id` for the full report |
| Block reason (if blocked) | `user.deactivationReason` |
| Activity: comments / reactions counts | `activity` (see below) |
| Activity: friends list | `GET /admin/users/:userId/friends` (below) |
| Block history (admin block / unblock trail) | `statusHistory` (latest 10) + `GET /admin/users/:userId/status-history` (below) |
| Who they blocked / who blocked them | `activity.usersBlocked` / `activity.blockedByUsers` + `GET /admin/users/:userId/blocks` (below) |
| Removed content | `GET /admin/content/posts?author=<userId>&status=removed` |

#### In the detail response: `activity` and `statusHistory`

Two extra keys sit beside `user`, `postCounts`, `magnets` and `reports`:

```json
{
  "activity": {
    "commentsMade": 14,
    "reactionsGiven": 52,
    "commentsReceived": 9,
    "reactionsReceived": 31,
    "usersBlocked": 1,
    "blockedByUsers": 3
  },
  "statusHistory": {
    "total": 2,
    "events": [
      {
        "_id": "6b112d810f5dc7d1dd48f4a2",
        "action": "activate",
        "reason": null,
        "admin": { "_id": "6b112d800f5dc7d1dd48f476", "email": "root@example.com" },
        "report": null,
        "createdAt": "2026-12-03T08:51:13.055Z"
      }
    ]
  }
}
```

| Field | Meaning | Gotcha |
|---|---|---|
| `commentsMade` | Live comments **and replies** the user wrote | Deleted comments aren't counted |
| `reactionsGiven` | Reactions the user has left on posts | Includes reactions on posts that have since been removed |
| `commentsReceived` | Comments + replies on the user's **live** posts | Posts removed or deleted don't count |
| `reactionsReceived` | Reactions on the user's live posts (all six types summed) | |
| `usersBlocked` | How many people **this user blocked** with the in-app Block button | Not admin suspensions |
| `blockedByUsers` | How many people **blocked this user** | A high number is a useful moderation signal |
| `statusHistory.events` | The **latest 10** admin block/unblock events, newest first | `total` tells you whether there are more — open the full list below |

Both are always present: a user with no activity gets zeros, and a user who has never been blocked gets `{ "total": 0, "events": [] }`.

#### Friends list — `GET /admin/users/:userId/friends`

The user's **accepted** friends, newest friendship first. Query: `page` (default 1), `limit` (1–100, default 20). Unknown params → 422.

```json
{
  "success": true,
  "message": "Operation Successfully",
  "data": {
    "friends": [
      {
        "_id": "6b112d800f5dc7d1dd48f47a",
        "name": "Friend",
        "username": "friend",
        "email": "friend@example.com",
        "profilePicture": { "_id": "…", "key": "…", "location": "https://…", "mimetype": "image/jpeg" },
        "isDeactivatedByAdmin": false,
        "isDeleted": false,
        "friendsSince": "2026-12-03T08:51:12.942Z"
      }
    ],
    "pagination": { "itemsPerPage": 20, "currentPage": 1, "totalItems": 1, "totalPages": 1 }
  }
}
```

* The total (`pagination.totalItems`) equals `user.friendsCount`.
* A friend an admin has **blocked** is still listed — check `isDeactivatedByAdmin` and show a "Blocked" badge.
* A **deleted** user's friendships were removed when they were deleted, so their list is empty.
* This is the admin's view: in-app user-to-user blocks do **not** hide anyone here.
* Click-through: link each row to `GET /admin/users/:_id`.

#### User-to-user blocks — `GET /admin/users/:userId/blocks`

Who this user blocked, or who blocked them (the in-app Block button — not an admin suspension).

| Query | Default | Notes |
|---|---|---|
| `direction` | `blocked` | `blocked` = people **they** blocked · `blockedBy` = people **who blocked them** |
| `page`, `limit` | 1, 20 | `limit` 1–100 |

```json
{
  "data": {
    "direction": "blocked",
    "users": [
      { "_id": "…", "name": "X", "username": "x", "email": "x@example.com", "profilePicture": null,
        "isDeactivatedByAdmin": false, "isDeleted": false, "blockedAt": "2026-12-01T10:00:00.000Z" }
    ],
    "pagination": { "itemsPerPage": 20, "currentPage": 1, "totalItems": 1, "totalPages": 1 }
  }
}
```

Newest block first. The totals match `activity.usersBlocked` / `activity.blockedByUsers`. Note that blocking someone in the app also ends any friendship between the two.

#### Block history — `GET /admin/users/:userId/status-history`

The full trail of admin **block and unblock** actions on this account, newest first. Query: `page`, `limit` (as above).

```json
{
  "data": {
    "events": [
      { "_id": "…", "action": "deactivate", "reason": "Spam / fake account",
        "admin": { "_id": "…", "email": "root@example.com" },
        "report": null, "createdAt": "2026-12-03T08:51:13.055Z" }
    ],
    "pagination": { "itemsPerPage": 20, "currentPage": 1, "totalItems": 1, "totalPages": 1 }
  }
}
```

| Field | Meaning |
|---|---|
| `action` | `deactivate` = blocked, `activate` = unblocked |
| `reason` | Only set on a block, and only if the admin gave one (`null` otherwise) |
| `admin` | The admin who did it (`{ _id, email }`) — `null` if it can't be attributed. This stub carries the email only; the full audit log (§4.6) also returns the admin's `name` |
| `report` | The report id when the block came from **resolving a report with "suspend user"**; otherwise `null` |

* One row is written per block or unblock, whichever screen caused it. A rejected action ("already suspended" / "already active") writes nothing.
* **History only covers blocks made since it was introduced.** A user who was blocked earlier has no event for it; show `user.isDeactivatedByAdmin` / `user.deactivationReason` for their current state, and the trail from here on.
* All three endpoints return `404 User not found` for an unknown id, work for blocked **and** deleted users, and `422` for a malformed id.

### 6.3 Block / unblock — `PATCH /admin/users/:userId/status`

```json
// block, with an optional reason (max 500 chars)
{ "action": "deactivate", "reason": "Spam / fake account" }

// unblock
{ "action": "activate" }
```
```json
// 200
{ "success": true, "message": "User suspended successfully", "data": null }
```

| Case | Status | `message` |
|---|---|---|
| Already blocked | 400 | `User is already suspended` |
| Already active | 400 | `User is already active` |
| Unknown / deleted user | 404 | `User not found` |
| `action` not `activate`/`deactivate` | 422 | `error[]` |

**What blocking does immediately** (so your confirmation modal can say it):

1. The user is **signed out of every device** at once.
2. They **cannot log back in** — they see "Your account has been suspended. Please contact support."
3. Their profile, posts and refrigerator are **hidden from everyone else** (profile lookups, search, discovery, direct links, friends' feeds).
4. Any **pending friend requests** to/from them are cancelled. Existing friendships stay (so unblocking restores everything).
5. `reason` is stored and shown back as `user.deactivationReason`; it's cleared on unblock.
6. The action is added to the account's **block history** (`statusHistory` / `GET …/status-history`) with the acting admin and the reason.

**Unblocking** restores access and visibility. It does not restore cancelled friend requests and does not log them in.

### 6.4 Delete — `DELETE /admin/users/:userId`

```json
// 200
{ "success": true, "message": "User deleted successfully", "data": null }
```

Unknown or already-deleted → 404 `User not found`.

**Irreversible from the panel.** Confirmation copy should state that this will:

* sign them out everywhere and mark the account deleted;
* dissolve **all** their friendships and friend requests;
* remove their **posts** and **comments** (including other people's replies under those comments, which would otherwise be left unreachable);
* wipe the content of the **messages they sent** and deactivate their chats;
* **keep** any reports filed against them on record — including, for chat reports, the saved copy of the reported message and its conversation ([§9.3](#93-detail--get-adminreportsreportid)), even though the messages themselves are wiped.

After deletion the user disappears from the default list (use `showDeleted=true` to see them) and their posts show up in the Content list as `removed` with `removedByAdmin: false` (see [§7](#7-module-4--content-moderation)).

> The delete is **permanent in intent but implemented as a soft delete** — records remain in the database for the dev team. Don't promise users their data is physically erased.

---

## 7. Module 4 — Content moderation

### 7.1 List — `GET /admin/content/posts`

Lists **every** post from every author — including posts by blocked or deleted users. Moderation sees everything a normal user can't.

| Query | Type | Default | Notes |
|---|---|---|---|
| `page`, `limit` | int | 1, 20 | `limit` max 100 |
| `category` | `family` \| `food` \| `fun` | — | |
| `status` | `visible` \| `removed` | — | |
| `author` | user id | — | Exact author |
| `search` | string | — | Caption text **or** author name/username |
| `dateFrom`, `dateTo` | ISO date or datetime | — | Range on posted date. A date-only value means **00:00 UTC of that day**, so for an inclusive "to" date send the end of day: `dateTo=2026-01-31T23:59:59.999Z` (a bare `2026-01-31` would exclude most of the 31st) |

```json
// 200 — trimmed
{
  "success": true,
  "message": "Operation Successfully",
  "data": {
    "posts": [
      {
        "_id": "6ad0b7bff8e14410da2025cc",
        "author": { "_id": "6ad0b7bff8e14410da202589", "name": "Bob Brown", "username": "bob", "profilePicture": null },
        "category": "food",
        "captionPreview": "Homemade pasta",
        "thumbnail": null,
        "mediaCount": 0,
        "totalReactions": 0,
        "commentCount": 0,
        "status": "visible",
        "removedByAdmin": false,
        "removalReason": null,
        "createdAt": "2026-10-15T11:23:43.289Z"
      }
    ],
    "pagination": { "itemsPerPage": 20, "currentPage": 1, "totalItems": 3, "totalPages": 1 }
  }
}
```

Column mapping: thumbnail → `thumbnail.location` (null for text-only posts) · text preview → `captionPreview` (truncated to 140 chars + `…`) · author → `author.name` · category · posted date → `createdAt` · reactions → `totalReactions` (sum across all types) · comments → `commentCount` · status → `status`.

**About `thumbnail`:** for an image post it is the **image itself** (not a resized copy) — lazy-load it. For a video post it is the client-generated thumbnail.

**Status badge logic:**

| `status` | `removedByAdmin` | Show | Restore button? |
|---|---|---|---|
| `visible` | — | Visible | — |
| `removed` | `true` | Removed (by admin) + `removalReason` | **Yes** |
| `removed` | `false` | Removed (by author / deleted account) | **No** — the backend refuses |

### 7.2 Detail — `GET /admin/content/posts/:postId`

Works for removed posts too.

| Query | Default | |
|---|---|---|
| `commentsPage` / `commentsLimit` | 1 / 20 | `commentsLimit` max 100 |
| `reactionsPage` / `reactionsLimit` | 1 / 20 | `reactionsLimit` max 100 |

```json
// 200 — trimmed
{
  "success": true,
  "message": "Operation Successfully",
  "data": {
    "post": {
      "_id": "6ad0b7bff8e14410da2025b8",
      "author": { "_id": "…", "name": "Alice Anderson", "username": "alice", "profilePicture": { "location": "https://…/alice.jpg" } },
      "category": "family",
      "caption": "Sunday lunch with the whole family",
      "media": [],
      "isPolaroid": false,
      "status": "visible",
      "removedByAdmin": false,
      "removalReason": null,
      "reactionCounts": { "like": 0, "heart": 1, "laugh": 0, "wow": 0, "sad": 0, "angry": 0 },
      "commentCount": 2,
      "createdAt": "2026-10-15T11:23:43.266Z",
      "updatedAt": "2026-10-15T11:23:43.329Z"
    },
    "comments": [
      {
        "_id": "6ad0b7bff8e14410da2025dd",
        "author": { "_id": "…", "name": "Bob Brown", "username": "bob", "profilePicture": null },
        "text": "Looks amazing!",
        "replyCount": 1,
        "likeCount": 0,
        "createdAt": "2026-10-15T11:23:43.303Z"
      }
    ],
    "commentsPagination": { "itemsPerPage": 20, "currentPage": 1, "totalItems": 1, "totalPages": 1 },
    "reactions": [
      { "_id": "…", "user": { "_id": "…", "name": "Bob Brown", "username": "bob", "profilePicture": null }, "type": "heart", "createdAt": "2026-10-15T11:23:43.328Z" }
    ],
    "reactionsPagination": { "itemsPerPage": 20, "currentPage": 1, "totalItems": 1, "totalPages": 1 }
  }
}
```

Notes:

* `comments[]` are **top-level only** and come back **newest first**. Replies are not in this list — each comment's `replyCount` says how many there are; open them with `GET /admin/content/comments/:commentId/replies` ([§7.5](#75-list-replies--get-admincontentcommentscommentidreplies)). `post.commentCount` counts comments **and** replies, so it can exceed `commentsPagination.totalItems`.
* Reaction breakdown for the "all reactions" section: use `post.reactionCounts` for the totals by type and `reactions[]` for who reacted.
* **Rendering `media[]`** — each item is `{ file, thumbnail }`:
  * **Image:** `<img src={file.location}>`.
  * **Video:** look at `file.video.status`:
    * `"ready"` → play the HLS stream `file.video.hlsUrl` (an `.m3u8`). Use **hls.js** in Chrome/Firefox/Edge; Safari plays HLS natively. Use `file.video.posterUrl` as the poster.
    * anything else (`"none"`, `"pending"`, `"processing"`, `"failed"`) → fall back to the original `file.location` in a plain `<video>`. HLS conversion only applies to post videos and can be switched off server-side, so the fallback path is normal.
  * `thumbnail` (a file object, may be `null`) is the client-generated still for videos.

### 7.3 Remove / restore a post — `PATCH /admin/content/posts/:postId/status`

```json
{ "action": "remove", "reason": "Violates community guidelines" }   // reason optional, max 500
{ "action": "restore" }
```
```json
// 200
{ "success": true, "message": "Post removed successfully", "data": null }
```

| Case | Status | `message` |
|---|---|---|
| Remove an already-removed post | 400 | `Post is already removed` |
| Restore a post that isn't removed | 400 | `Post is not removed` |
| Restore a post the **author** deleted | 400 | `This post was deleted by its author, not removed by an admin, and cannot be restored here` |
| Unknown post | 404 | `Post not found` |

**Remove** takes effect immediately: the post — and with it its comments and reactions — disappears from the app for everyone; the author is **notified** ("Your post was removed by an admin. Reason: …", with a generic reason if you send none); the author's post count drops. **A magnet the author earned from that post is never taken away.** A user already viewing the post simply sees it disappear on their next refresh.

**Restore** only works on posts an admin removed (see the badge table in 7.1), makes the post visible again and clears the stored reason.

### 7.4 Remove a comment — `DELETE /admin/content/comments/:commentId`

```json
// 200 — removing a reply
{
  "success": true,
  "message": "Comment removed successfully",
  "data": { "removed": 1, "postCommentCount": 14, "parentReplyCount": 2 }
}
```

| `data` field | Meaning |
|---|---|
| `removed` | How many comment rows went: `1` for a reply, or `1 + its live replies` for a top-level comment |
| `postCommentCount` | The post's new `commentCount` (comments + replies) — update the header with it, no refetch needed |
| `parentReplyCount` | When a **reply** was removed: its parent comment's new `replyCount`. `null` when a top-level comment was removed |

Works on a **reply id** exactly like a top-level comment id — that is how an admin removes a single reply. Only that comment goes — plus, if it is a **top-level** comment, the replies under it (a reply can't exist without its parent; `post.commentCount` drops by the comment plus those replies). Deleting a reply removes just that reply. The post and every other comment stay. There is **no restore** for comments. Unknown / already-removed → 404 `Comment not found`. Use the returned counts to update the screen, or refresh the post detail (`commentCount` changes).

### 7.5 List replies — `GET /admin/content/comments/:commentId/replies`

The replies under one **top-level** comment — the post detail lists top-level comments only. Open it from a comment whose `replyCount > 0`.

| Query | Default | Notes |
|---|---|---|
| `page`, `limit` | 1, 20 | `limit` 1–100. Unknown params → 422 |

```json
{
  "success": true,
  "message": "Operation Successfully",
  "data": {
    "comment": {
      "_id": "6b11316577a4f45f1aaa56f5", "parentComment": null,
      "author": { "_id": "…", "name": "Ann", "username": "ann", "profilePicture": null },
      "text": "top comment", "replyCount": 2, "likeCount": 0,
      "createdAt": "2026-12-03T09:07:49.615Z", "post": "6b11316577a4f45f1aaa56e3"
    },
    "replies": [
      {
        "_id": "…", "parentComment": "6b11316577a4f45f1aaa56f5",
        "author": { "_id": "…", "name": "Ben", "username": "ben", "profilePicture": null },
        "text": "second reply", "replyCount": 0, "likeCount": 1,
        "createdAt": "2026-12-03T09:07:49.700Z"
      }
    ],
    "pagination": { "itemsPerPage": 20, "currentPage": 1, "totalItems": 2, "totalPages": 1 }
  }
}
```

* **Newest first**, like the comments list.
* `comment` is the parent, so the screen has its text/author as context; `comment.post` is the post id (link back to §7.2).
* Each reply has `parentComment` set to the parent's id — a **top-level** comment has `parentComment: null`. `replyCount` on a reply is always `0` (replies are one level deep).
* `pagination.totalItems` equals the parent's `replyCount`, so the badge and the list agree.
* **Admin view:** nothing is hidden because two users blocked each other, and it works on a post an admin removed.
* Errors: unknown or **removed** comment → `404 Comment not found` (removing a comment removes its replies with it); a **reply's** id → `400` ("replies are only one level deep") — only top-level comments have replies.
* Remove a reply with `DELETE /admin/content/comments/:replyId` (§7.4), then update the list and the parent's `replyCount` from the response.

---

## 8. Module 5 — Notification management

### 8.1 Lifecycle

```
 Create ─┬─ "send now"  ───────────────────────────────►  sent
         ├─ "schedule" ──► scheduled ─┬─ time arrives ──►  sent
         │                            └─ admin cancels ─►  cancelled
         └─ "save draft" ► draft ─┬─ admin edits ─────►  draft (same one)
                                  ├─ admin sends now ─►  sent
                                  ├─ admin schedules ─►  scheduled  (then as above)
                                  └─ admin deletes ───►  (gone)
```

* A **scheduled** notification is sent automatically within about **a minute** after its `scheduledAt`.
* Nothing is shown to any user until the moment it actually sends. Who receives it is worked out **at send time**.
* A `cancelled` notification stays in the list for the record; a deleted draft does not.

### 8.2 Create — `POST /admin/notifications`

Fields:

| Field | Type | Rules |
|---|---|---|
| `title` | string | 1–100 chars (trimmed) |
| `description` | string | 1–500 chars (trimmed). This is the message body |
| `targetAudience` | `active_users` \| `custom` | **Required unless saving a draft** |
| `customUsers` | user id[] | Required and non-empty when `targetAudience` is `custom` |
| `scheduledAt` | ISO datetime, **UTC (`Z`)** | Must be in the future. Omit to send now |
| `saveAsDraft` | boolean | `true` saves without sending; `targetAudience` not required |

Show the **character limits** (100 / 500) with live counters, as the spec asks.

Three ways to call it:

```json
// ① Send now
{ "title": "Welcome!", "description": "Thanks for joining", "targetAudience": "active_users" }

// ② Schedule
{ "title": "Weekend challenge", "description": "Post a photo from your weekend!",
  "targetAudience": "active_users", "scheduledAt": "2026-10-16T11:00:00.000Z" }

// ③ Save as draft
{ "title": "Draft idea", "description": "Not ready yet", "saveAsDraft": true }
```
```json
// 200
{ "success": true, "message": "Notification sent successfully",
  "data": { "notificationContentId": "6ad0b7c3f8e14410da2026ce" } }
```
`message` is `"Notification scheduled successfully"` or `"Notification saved as draft"` for ② and ③.

Audience types:

* `active_users` — everyone with a live signed-in session **at the moment of sending**.
* `custom` — exactly the users you list.

| Case | Status | `message` / `error[]` |
|---|---|---|
| Missing audience (not a draft) | 422 | `body.targetAudience: targetAudience is required unless saveAsDraft is true` |
| `custom` with no users | 422 | `body.customUsers: customUsers array is required and must not be empty…` |
| `scheduledAt` in the past | 422 | `body.scheduledAt: scheduledAt must be a date in the future` |
| `scheduledAt` with an offset (`+05:00`) or no `Z` | 422 | `body.scheduledAt: Invalid ISO datetime` |
| Title > 100 / body > 500 | 422 | `body.title: Too big…` |
| Audience resolves to nobody (e.g. `active_users` with no one signed in) | 400 | `No target users found for this notification` |

**Time zones:** let the admin pick a date/time in **their** zone, then convert with `date.toISOString()` before sending. Display `scheduledAt` back in their zone with the zone name.

Users who have switched push notifications off at the OS level still get the **in-app** version.

### 8.3 List — `GET /admin/notifications`

| Query | Default | Notes |
|---|---|---|
| `page`, `limit` | 1, **10** | `limit` max 100 |
| `status` | — | `draft` \| `scheduled` \| `sent` \| `cancelled` |
| `targetAudience` | — | The spec's "type" filter |
| `search` | — | Title or description |
| `sortBy` | `createdAt` | `createdAt` \| `scheduledAt` |
| `sortOrder` | `desc` | |

```json
// 200 — NOTE: data is an array and pagination is a sibling of data
{
  "success": true,
  "message": "Admin notifications retrieved successfully",
  "data": [
    {
      "_id": "6ad0b7bff8e14410da20261b",
      "title": "Draft idea",
      "description": "Not ready yet",
      "targetAudience": null,
      "scheduledAt": null,
      "sentAt": null,
      "status": "draft",
      "createdAt": "2026-10-15T11:23:43.372Z",
      "updatedAt": "2026-10-15T11:23:43.372Z"
    }
  ],
  "pagination": { "itemsPerPage": 10, "currentPage": 1, "totalItems": 2, "totalPages": 1 }
}
```

(Other fields — `metadata`, `isAdmin`, `__v` — can be ignored.)

### 8.4 Detail — `GET /admin/notifications/:notificationId`

Same object as one list item (content, `status`, `scheduledAt`, `sentAt`, `delivery`). Unknown id → 404 `Notification not found`. Show the send time as: `sentAt` if sent, otherwise `scheduledAt` if scheduled.

**Delivery stats.** Every item in the list and the detail carries `delivery`. It is `null` unless the notification has been **sent** (drafts, scheduled and cancelled ones have nothing to report).

```json
"delivery": {
  "recipientCount": 120,
  "readCount": 45,
  "push": { "attempted": 98, "succeeded": 95, "failed": 3 },
  "recorded": true
}
```

| Field | Meaning | Gotcha |
|---|---|---|
| `recipientCount` | Users it was delivered to **in the app** (everyone targeted gets an in-app notification) | Recorded when it was sent; it never changes afterwards |
| `readCount` | How many of them have opened it | **Live** — it moves as people read it. If someone deletes the notification from their inbox it drops out of this count, so `readCount / recipientCount` is a *minimum* read rate |
| `push.attempted` | **Devices** a push was sent to | Devices, not users: one person on two phones counts twice. Users with push switched off in the app's settings, or with no registered device, are *not* attempted — they still got the in-app notification |
| `push.succeeded` / `push.failed` | Devices the push provider accepted / rejected | A failure is usually a stale or uninstalled device. `succeeded` means *accepted for delivery*, not *shown on the phone* |
| `recorded` | Whether `push` and `recipientCount` were stored at send time | `false` for notifications sent before delivery tracking was introduced — then `push` is `null` and `recipientCount` is the number of in-app rows that still exist |

Render it as e.g. **"Sent to 120 users · 45 opened (37%) · push 95/98 delivered"**, and show the push line only when `push` isn't `null`. If `push.failed > 0` a small warning icon with the numbers in a tooltip is enough. `readCount` changes over time, so refetch the detail if the screen stays open.

### 8.5 Cancel a scheduled notification — `PATCH /admin/notifications/:notificationId/status`

```json
{ "action": "cancel" }
```
```json
// 200
{ "success": true, "message": "Scheduled notification cancelled", "data": null }
```
Only works while `status` is `scheduled`; otherwise **400** `Only a scheduled notification can be cancelled (this one is draft)`. Nobody was ever notified, so there is nothing to retract. Show the button **only** for `scheduled` rows.

### 8.6 Delete a draft — `DELETE /admin/notifications/:notificationId`

```json
// 200
{ "success": true, "message": "Draft deleted", "data": null }
```
Only for `draft` rows; otherwise **400** `Only a draft can be deleted this way (this one is sent)`. Show the button **only** for `draft` rows.

### 8.7 Edit a draft — `PATCH /admin/notifications/:notificationId`

Change a **saved draft**. Send only the fields that changed; at least one is required.

| Field | Type | Rules |
|---|---|---|
| `title` | string | 1–100 chars (trimmed) |
| `description` | string | 1–500 chars (trimmed) |
| `targetAudience` | `active_users` \| `custom` \| `null` | `null` clears it (back to "not chosen yet") |
| `customUsers` | user id[] | Only valid when the audience is (or is being set to) `custom`. Replaces the list; duplicates are dropped |

```json
{ "title": "Weekend challenge", "targetAudience": "custom", "customUsers": ["6ad0b7bff8e14410da202587"] }
```
```json
// 200 — the updated draft, same shape as the detail view (§8.4)
{ "success": true, "message": "Draft updated", "data": { "_id": "…", "title": "Weekend challenge", "status": "draft", "…": "…" } }
```

| Case | Status | `message` |
|---|---|---|
| Not a draft (scheduled / sent / cancelled) | 400 | `Only a draft can be edited this way (this one is sent)` |
| `customUsers` while the audience isn't `custom` | 400 | `customUsers only applies when targetAudience is 'custom'` |
| Empty body | 422 | `body: Send at least one field to change` |
| Unknown field (`status`, `scheduledAt`, …) | 422 | `Unrecognized key` — a draft's status and time are changed by **sending** it, not by editing |
| Title > 100 / body > 500 | 422 | as when creating |
| Unknown id | 404 | `Notification not found` |

* Switching the audience to `active_users` (or `null`) drops any stored `customUsers`.
* A draft may stay **incomplete** — no audience yet is fine. It is checked when you send it.
* The edit is refused if the draft has been sent in the meantime (e.g. a second admin sent it), so you can never alter a notification that already went out.
* **Showing a custom audience in the edit form:** the detail response (§8.4) includes `customUsersCount` and `customUsersInfo` — `[{ _id, name, username, profilePicture, isDeleted }]` for the first 100 recipients, in the order they were picked — so you don't need a request per user. `customUsers` itself stays an array of ids.

### 8.8 Send a saved draft — `POST /admin/notifications/:notificationId/send`

Sends a draft now, or schedules it.

```json
// ① Send now — no body at all (or {})
```
```json
// ② Schedule — a future time, UTC with 'Z', exactly as when creating
{ "scheduledAt": "2026-12-20T09:00:00.000Z" }
```
```json
// 200
{ "success": true, "message": "Notification sent successfully",
  "data": { "notificationContentId": "6ad0b7c3f8e14410da2026ce", "status": "sent" } }
```
`message` / `data.status` are `"Notification scheduled successfully"` / `"scheduled"` for ②. A scheduled one then behaves like any scheduled notification (cancel it, or it sends within about a minute of `scheduledAt`).

The draft has to be **ready**, checked before anything is sent:

| Case | Status | `message` |
|---|---|---|
| Not a draft | 400 | `Only a draft can be sent this way (this one is sent)` |
| No audience chosen | 400 | `Choose a target audience before sending this draft` |
| `custom` with an empty list | 400 | `Add at least one recipient before sending this draft` |
| `active_users` but nobody is signed in | 400 | `No target users found for this notification` |
| `scheduledAt` in the past / with an offset | 422 | as when creating |
| Unknown id | 404 | `Notification not found` |

Safe to double-click: if the request is repeated (or two admins send at once) it is delivered **once** — the extra requests get `400 … (this one is sent)` / `This draft was already sent or changed`. Treat that 400 as "already done" and refresh the row. If the in-app delivery itself fails, the draft is put back **as a draft**, nothing is left half-delivered, and the request fails with an error — just try again. A **push** problem (provider down, bad devices) does *not* roll anything back: the users still have it in the app, the notification is `sent`, and the push numbers in `delivery.push` show how many devices were reached.

After a send, refetch the list: the row moves from `draft` to `sent`/`scheduled`.

### 8.9 Button visibility by status

| Status | View | Edit | Send / schedule | Cancel | Delete |
|---|---|---|---|---|---|
| `draft` | ✅ | ✅ | ✅ | — | ✅ |
| `scheduled` | ✅ | — | — | ✅ | — |
| `sent` | ✅ | — | — | — | — |
| `cancelled` | ✅ | — | — | — | — |

---

## 9. Module 6 — Reports & private-messaging monitoring

Admins only ever see conversations that were **reported** — never anyone's private chats in general.

### 9.1 Status flow

```
 pending ──(admin opens it)──► under_review ──┬─ resolve ─► resolved
    └───────────────(or directly)─────────────┴─ dismiss ─► dismissed
```

### 9.2 List — `GET /admin/reports`

| Query | Default | Notes |
|---|---|---|
| `page`, `limit` | 1, 20 | `limit` max 100 |
| `status` | — | `pending` \| `under_review` \| `resolved` \| `dismissed` |
| `reason` | — | **Only** `Harassment`, `Spam`, `Inappropriate Content`, `Scam` — the four reasons the mobile app offers |
| `search` | — | The **reported** user's name or email — works for User, Post **and** Chat reports. It does not match reports about accounts that have since been deleted |
| `reportedUserId` | 24-hex id | — | Only reports **about this one user** — whatever the type (the user, one of their posts, a chat message they sent). This is the "all reports about this person" link |
| `dateFrom` | `YYYY-MM-DD` | — | First day filed, **inclusive**. A real date (`2026-02-30` → 422) |
| `dateTo` | `YYYY-MM-DD` | — | Last day filed, **inclusive** (the whole day counts). Either end may be omitted; `dateFrom` after `dateTo` → 422 |
| `timezone` | IANA name | server timezone | Which local day a report belongs to — send the admin's, same as the dashboard and the users list. Only matters with `dateFrom`/`dateTo` |

All filters combine (status + reason + search + `reportedUserId` + dates), and `pagination.totalItems` follows them. As elsewhere, **omit** a filter that isn't set rather than sending it blank ([§3.4](#34-request-rules-the-validators-enforce-important-for-filter-bars)).

> **Date convention.** Here `dateFrom`/`dateTo` are whole local days (`YYYY-MM-DD` + `timezone`), the same as the users list's `joinedFrom`/`joinedTo`. The **content** list ([§7.1](#71-list--get-admincontentposts)) still takes full ISO instants for its own `dateFrom`/`dateTo` — don't reuse one date helper blindly between the two.

```json
// 200 — one item, trimmed (a Post report)
{
  "_id": "6ad0b7bff8e14410da202616",
  "reporter":       { "_id": "…", "name": "Carol Clark", "email": "carol@example.com", "profilePicture": null },
  "reportedUserId": { "_id": "…", "name": "Alice Anderson", "email": "alice@example.com",
                      "profilePicture": { "_id": "…", "key": "profiles/alice.jpg", "location": "https://…/alice.jpg" },
                      "isDeactivatedByAdmin": false },
  "entityType": "Post",
  "entityId":   { "_id": "…", "caption": "Beach day!", "category": "fun", "…": "the reported Post document" },
  "messageId": null,
  "reason": "Inappropriate Content",
  "description": null,
  "status": "pending",
  "resolvedBy": null,
  "resolvedAt": null,
  "adminNotes": null,
  "reportedUserReportCount": 3,
  "createdAt": "2026-10-15T11:23:43.359Z"
}
```

Columns the spec asks for: **Report id** → `_id` · **reporter** → `reporter.name` · **reported user** → `reportedUserId.name` · **reason** · **date** → `createdAt` · **status**.

Things to know:

* **`withdrawnByReporter`** — the reporter deleted the report from their own app. It stays on record for you (`true` here, plus `withdrawnAt`) and still needs a decision; show a small "withdrawn by reporter" tag. A reporter cannot erase a report, its evidence or your notes.
* **`reportedUserId`** is always the person the report is *about*, whatever the type: the user themself, a post's author, or the *other* participant of a reported chat. Use it for the "reported user" summary and for the block action. It can be `null` only on reports filed before this field existed.
* **`entityId`** is **polymorphic** — a populated `User`, `Post` or `Chat` document depending on `entityType`. Switch on `entityType`.
* `status` filtering is how the dashboard's "Pending reports" card lands here.
* **`reportedUserReportCount`** — how many reports exist about that same user in total (every status and type, not just the ones on this page or matching your filters; deleted reports excluded). Use it for an "**N reports** on this user" badge; clicking it opens `GET /admin/reports?reportedUserId=<reportedUserId._id>`. It is `null` when `reportedUserId` is `null` (legacy reports). It is on the report detail response too.

### 9.3 Detail — `GET /admin/reports/:reportId`

> ⚠️ **Opening a report changes it.** A `pending` report is moved to `under_review` as a side effect of this GET (that is the spec's "Open report" action). It's idempotent — opening again changes nothing. So: **don't call this from row hover, prefetching or link previews**, only when the admin actually opens the report; and **refetch the list** afterwards because the status badge (and the dashboard's pending count) will have changed.

```json
// 200 — Chat report, trimmed
{
  "success": true,
  "message": "Operation Successfully",
  "data": {
    "report": {
      "_id": "6ad0b7bff8e14410da202612",
      "reporter":       { "_id": "6ad0b7bff8e14410da202589", "name": "Bob Brown", "email": "bob@example.com", "profilePicture": null },
      "reportedUserId": { "_id": "6ad0b7bff8e14410da202587", "name": "Alice Anderson", "email": "alice@example.com", "profilePicture": { "location": "https://…" }, "isDeactivatedByAdmin": false },
      "entityType": "Chat",
      "entityId": { "_id": "6ad0b7bff8e14410da202602", "participants": ["6ad0b7bff8e14410da202587", "6ad0b7bff8e14410da202589"], "isActive": true },
      "messageId": "6ad0b7bff8e14410da202608",
      "reason": "Harassment",
      "description": "Keeps sending rude messages",
      "status": "under_review",
      "resolvedBy": null, "resolvedAt": null, "adminNotes": null,
      "createdAt": "2026-10-15T11:23:43.355Z"
    },
    "messageContext": {
      "source": "snapshot",
      "capturedAt": "2026-10-15T11:23:43.359Z",
      "message": { "_id": "6ad0b7bff8e14410da202608", "sender": "6ad0b7bff8e14410da202587", "type": "text", "content": "you are so annoying", "media": [], "isDeletedForEveryone": false, "createdAt": "2026-10-15T11:23:43.345Z" },
      "before": [ { "_id": "…", "sender": "6ad0b7bff8e14410da202589", "type": "text", "content": "hey", "createdAt": "…" } ],
      "after":  [ { "_id": "…", "sender": "6ad0b7bff8e14410da202589", "type": "text", "content": "stop", "createdAt": "…" } ]
    }
  }
}
```

**`messageContext`** is `null` for User and Post reports. For a Chat report it holds the reported `message`, plus up to **10 messages before** (oldest → newest) and **10 after** — enough context without exposing the whole thread. To render the conversation, concatenate `[...before, message, ...after]` and highlight `message`.

**Saved evidence.** When a user files a Chat report the backend copies the reported message and its surrounding conversation onto the report. That copy is what you read, so it is **still there after the reported user's account is deleted, or after they delete the message**:

| Field | Meaning |
|---|---|
| `source` | `"snapshot"` — the copy saved when the report was filed (the normal case). `"live"` — an **older report** with no saved copy, read from the live messages (which are blank if the sender has since been deleted) |
| `capturedAt` | When the copy was taken (the moment of the report). `null` for `"live"` |

* It is a **frozen** copy: messages sent after the report are not in it, and later edits don't change it. If you want to say so in the UI: *"Conversation as it was when reported — {capturedAt}"*.
* Image/video messages keep their file ids in the saved copy; they are **resolved to the actual files when you read the report** (below), so the evidence shows even if the sender's account was deleted — the file records are not removed with the account.
* `isDeletedForEveryone` inside a snapshot reflects the message **as it was when reported** — normally `false`, even if the sender deleted it afterwards.
* The copy is for admins only: it is never returned to the mobile app, and it is not in the list response or duplicated under `report`.

**Labelling who said what:** `sender` is a bare user id. Compare it with `report.reporter._id` (→ "Reporter") and `report.reportedUserId._id` (→ "Reported user").

Rendering rules:

| Message state | Show |
|---|---|
| `type: "text"`, `content` present | the text |
| `isDeletedForEveryone: true` (or `content: null`) | "Message deleted" — can only happen for `source: "live"` (an older report), or a message that was already deleted when it was reported |
| `type: "image"`, `media[i]` is an object | `<img src={media[i].location}>`, with `content` (if any) as the caption |
| `type: "video"`, `media[i]` is an object | a video player — see **Playing a reported video** below |
| `media[i]` is `null` | "Media unavailable" — the file record no longer exists. Keep the slot so the admin can see media *was* sent |

`messageContext.message` can be `null` if the message no longer exists — handle it.

**Media on a reported message.** In `messageContext`, every message's `media` is an array of **file objects** — the same object as `file` inside a post's `media[]` (§7.2), but **without** the `{ file, thumbnail }` wrapper — resolved for the reported message *and* for the messages before and after it:

```json
"message": {
  "_id": "…", "sender": "…", "type": "image", "content": "look at this",
  "media": [
    {
      "_id": "6b11303b…", "fileName": null, "key": "chat-media/img1.jpg",
      "location": "https://cdn.example.com/chat-media/img1.jpg",
      "mimetype": "image/jpeg", "size": 1001, "video": null,
      "createdAt": "…", "updatedAt": "…"
    }
  ],
  "isDeletedForEveryone": false, "createdAt": "…"
}
```

* `media[i].location` is the file URL; `mimetype` tells you image vs video (`type` on the message says the same); `video` is `null` for images.
* A text message has `media: []`. A file that has been removed from storage records appears as **`null`** in its slot (order is preserved).
* `media` is resolved **when you read** the report, not stored on it, so it always reflects the current file record.
* **Playing a reported video:** `media[i].video` is the same playback object as post videos — `status: "ready"` → play `video.hlsUrl` with hls.js (Safari natively); any other status → fall back to `location` in a plain `<video>`; `video.posterUrl` for the thumbnail. The details are in [§7.2](#72-detail--get-admincontentpostspostid) and [§14.5](#145-hls-video).
* Image/video content in a private chat is sensitive — don't cache it beyond the open report or log the URLs.

**Admin notes field:** the `adminNotes` input is part of the resolve/dismiss action (9.4); there is no separate "save note" call. Once settled, show `adminNotes`, `resolvedAt` and `resolvedBy` (`resolvedBy` carries the admin's **email**; it carries the email only — the audit log (§4.6) has the admin's name) read-only.

If the reported user was later deleted, the report still opens, `reportedUserId` still populates, and (for any report with a saved copy — see `messageContext.source`) the saved conversation is intact. Reports stay available even if one participant blocked the other.

### 9.4 Resolve or dismiss — `PATCH /admin/reports/:reportId/status`

```json
{ "action": "resolve", "adminNotes": "Confirmed harassment", "suspendUser": true }
{ "action": "dismiss", "adminNotes": "Not enough evidence" }
```

| Field | Rules |
|---|---|
| `action` | `resolve` \| `dismiss` |
| `adminNotes` | **Required** for **both**, 1–1000 chars after trimming. Whitespace-only is rejected |
| `suspendUser` | boolean, default `false`. Only meaningful with `resolve` |

```json
// 200
{ "success": true, "message": "Report resolved and user suspended", "data": null }
```
Other success messages: `Report resolved successfully`, `Report dismissed successfully`.

| Case | Status | Message |
|---|---|---|
| Missing/blank `adminNotes` | 422 | `body.adminNotes: …` |
| Report already `resolved` / `dismissed` | 400 | `Report is already dismissed and cannot be modified` |
| Unknown report | 404 | `Report not found` |

Works from `pending` or `under_review`. Disable the action buttons once a report is settled.

**`suspendUser: true`** blocks `reportedUserId` using exactly the same flow as User Management's block (signed out everywhere, can't log in, hidden from others, pending friend requests cancelled) and records `Suspended via report <id>: <your note>` as the block reason. It works for **every** report type — for a chat report it blocks the reported *sender*, never the reporter. If that user is already blocked it simply succeeds.

**"Block user" button inside the report screen** (spec): either send `suspendUser: true` when resolving, or call `PATCH /admin/users/:reportedUserId/status` (`action: "deactivate"`) directly — same effect.

**Multiple reports about the same user** (spec: grouped or linked): each report carries `reportedUserReportCount`, and `GET /admin/reports?reportedUserId=<id>` lists all of them — link from the report's "N reports on this user" badge, and from the user detail screen (`reports[]` there is the same set).

---

## 10. Optional: video-pipeline health

Not part of the requirements document, but available if you want an "ops" tile.

### `GET /admin/video-processing`

```json
{
  "success": true,
  "data": {
    "generatedAt": "2026-10-15T11:23:47.626Z",
    "hlsEnabled": true,
    "healthy": true,
    "attention": [],
    "files": { "byStatus": { "none": 0, "pending": 0, "processing": 0, "ready": 0, "failed": 0 }, "legacyRemaining": 0 },
    "queue": null,
    "pipeline": { "oldestPendingAgeSec": null, "pendingOverTenMinutes": 0, "legacyPending": 0 },
    "last7Days": { "ready": 0, "failedByReason": {}, "encodeSeconds": { "count": 0, "avg": null, "p95": null, "max": null }, "realtimeRatio": { "count": 0, "avg": null, "p95": null, "max": null } },
    "legacyRevertedByReason": {}
  }
}
```

A simple use: show a green/red dot from `healthy`, and list the plain-English strings in `attention[]` when it's false. `queue` is `null` when the queue isn't reachable.

---

## 11. What admin actions do to the mobile app

Useful for confirmation-modal copy and for QA.

| Admin action | Effect in the mobile app |
|---|---|
| **Block user** | Signed out on all devices at once; can't log in ("account suspended"); profile/posts disappear for everyone else; pending friend requests cancelled |
| **Unblock user** | Can log in again; profile/posts visible again |
| **Delete user** | Signed out; account gone; friendships dissolved; posts & comments removed; sent messages wiped |
| **Remove post** | Gone from feeds/refrigerators; its comments & reactions go with it; author gets a notification; author keeps any magnet |
| **Restore post** | Visible again |
| **Remove comment** | That comment disappears; post unaffected |
| **Send notification** | Push (if the user allows push) **and** in-app list entry |
| **Cancel scheduled notification** | Never sent; never appears |
| **Resolve + suspend** | Same as Block user |

All of these take effect on the user's **next request** — there is no delay and nothing to refresh on your side except your own lists.

---

## 12. Screen → endpoint map

| Screen | Calls |
|---|---|
| **Login** | `POST /admin/auth/login` |
| **Top bar / app load** | `GET /admin/me` · `PATCH /admin/me` (display name) · `POST /admin/auth/logout` |
| **Activity / audit log** | `GET /admin/audit-logs` · `GET /admin/audit-logs/actions` (also embeddable on a user/post/report screen with `entityType` + `entityId`) |
| **Forgot password** | `POST /admin/auth/forgot-password` → *(email link)* → **Reset password page** `POST /admin/auth/reset-password` — or, alternatively, the code flow: `POST /auth/verify-otp` → `POST /auth/reset-password` |
| **Dashboard** | `GET /admin/analytics/stats?timezone=` · `GET /admin/analytics/user-growth?from=&to=&interval=&timezone=` |
| **Users — list** | `GET /admin/users` |
| **Users — detail** | `GET /admin/users/:id` · `GET /admin/users/:id/friends` · `GET /admin/users/:id/blocks` · `GET /admin/users/:id/status-history` · `PATCH /admin/users/:id/status` · `DELETE /admin/users/:id` · `GET /admin/content/posts?author=:id&status=removed` |
| **Content — list** | `GET /admin/content/posts` |
| **Content — detail** | `GET /admin/content/posts/:id` · `PATCH /admin/content/posts/:id/status` · `GET /admin/content/comments/:commentId/replies` · `DELETE /admin/content/comments/:commentId` (comment or reply) · link to Users detail via `post.author._id` |
| **Notifications — list** | `GET /admin/notifications` |
| **Notifications — create** | `POST /admin/notifications` |
| **Notifications — detail** | `GET /admin/notifications/:id` · `PATCH …/:id` (edit draft) · `POST …/:id/send` (send / schedule draft) · `PATCH …/:id/status` (cancel) · `DELETE …/:id` (delete draft) |
| **Reports — list** | `GET /admin/reports` |
| **Reports — detail** | `GET /admin/reports/:id` · `PATCH /admin/reports/:id/status` · `PATCH /admin/users/:reportedUserId/status` |

---

## 13. TypeScript types

Copy-paste starting point. Optional fields are those that can be absent on raw documents.

```ts
// ---------- shared ----------
export type ObjectId = string;      // 24-char hex
export type ISODate = string;       // "2026-10-15T11:23:43.111Z" (UTC)

export interface Pagination {
  itemsPerPage: number;
  currentPage: number;
  totalItems: number;
  totalPages: number;
}

export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
  pagination?: Pagination;          // only on GET /admin/notifications
}

export interface ApiError {
  success: false;
  message: string;
  error?: { path: string; message: string }[];   // 422 only; note: "error", singular
}

export type Category = 'family' | 'food' | 'fun';
export type SignUpMethod = 'email' | 'google' | 'apple';

export interface FileRef {          // image location lives in `location`
  _id: ObjectId;
  key: string | null;
  location: string | null;
  mimetype?: string | null;
  size?: number | null;
  fileName?: string | null;
  video?: VideoInfo | null;         // only on video files in /admin/content
}

export interface VideoInfo {
  status: 'none' | 'pending' | 'processing' | 'ready' | 'failed';
  failureReason: string | null;
  hlsUrl: string | null;            // .m3u8 — use hls.js
  posterUrl: string | null;
  durationSec: number | null;
  width: number | null;
  height: number | null;
}

export interface UserStub {
  _id: ObjectId;
  name: string | null;
  username: string | null;
  profilePicture: FileRef | null;
}

// ---------- Module 1 ----------
export interface LoginData {
  token: string;
  admin: { id: ObjectId; email: string; name: string | null; role: 'superadmin' };
}

export interface AdminMe {               // GET /admin/me, and PATCH /admin/me's response
  id: ObjectId;
  email: string;
  name: string | null;                   // null until they set one — show name ?? email
  role: 'superadmin';
  createdAt: ISODate;
  lastActivityAt: ISODate | null;
}

export interface ResetPasswordBody {     // POST /admin/auth/reset-password (emailed link)
  token: string;                         // 64 hex chars, from the link's ?token=
  password: string;                      // 8–128
}

export type AuditAction =
  | 'admin.login' | 'admin.login_failed' | 'admin.account_locked' | 'admin.logout'
  | 'admin.password_reset_requested' | 'admin.password_reset' | 'admin.update_profile'
  | 'user.block' | 'user.unblock' | 'user.delete'
  | 'post.remove' | 'post.restore' | 'comment.remove'
  | 'notification.create' | 'notification.edit_draft' | 'notification.send'
  | 'notification.cancel' | 'notification.delete_draft'
  | 'report.resolve' | 'report.dismiss'
  | 'admin.request';                     // an admin action nobody labelled — see summary

export interface AuditLogEntry {
  _id: ObjectId;
  admin: { _id: ObjectId | null; email: string; name: string | null } | null;   // _id null if the admin was removed
  action: AuditAction;
  entityType: 'user' | 'post' | 'comment' | 'notification' | 'report' | 'admin' | null;
  entityId: ObjectId | null;
  entityLabel: string | null;            // readable, captured at the time
  summary: string;                       // one line, ready to display
  details: Record<string, unknown> | null;   // a few facts; never secrets
  ip: string | null;
  createdAt: ISODate;
}
export type AuditLogData = { logs: AuditLogEntry[]; pagination: Pagination };

// ---------- Module 2 ----------
export interface DashboardStats {
  totalUsers: number;
  newUsersToday: number;
  newUsersLast7Days: number;      // today + the 6 days before
  newUsersLast30Days: number;     // today + the 29 days before
  blockedUsers: number;           // isDeactivatedByAdmin, not deleted
  timezone: string;               // IANA zone the day windows were computed in
  activeUsers: number;
  totalPosts: number;
  postsByCategory: Partial<Record<Category, number>>;   // missing key => 0
  totalFriendships: number;
  pendingReports: number;                               // status === 'pending' only
}

export type GrowthInterval = 'day' | 'week' | 'month';

export interface UserGrowthPoint {
  date: string;          // 'YYYY-MM-DD' — first day of the bucket (Monday / the 1st for week / month)
  newUsers: number;      // signups in this bucket, within the range
  totalUsers: number;    // cumulative non-deleted users at the end of the bucket
}

export interface UserGrowth {
  from: string;          // 'YYYY-MM-DD' — range actually used
  to: string;            // clamped to today
  interval: GrowthInterval;
  timezone: string;
  totalNewUsers: number;
  points: UserGrowthPoint[];   // zero-filled, oldest first
}

// ---------- Module 3 ----------
export interface UserListItem {
  _id: ObjectId;
  name: string | null;
  username: string | null;
  email: string;
  profilePicture: FileRef | null;
  dob: ISODate | null;
  isEmailVerified: boolean;
  isProfileCompleted: boolean;
  isDeactivatedByAdmin: boolean;
  isDeleted: boolean;
  createdAt: ISODate;
  method: SignUpMethod;       // accounts predating the field read as 'email'
  friendsCount: number;
  postsCount: number;
}
export type UserSortBy =
  | 'createdAt' | 'name' | 'email' | 'method' | 'friendsCount' | 'postsCount' | 'status';
export type UserListData = { users: UserListItem[]; pagination: Pagination };

export interface UserDetail {
  user: UserListItem & {
    bio: string | null;
    method: SignUpMethod | null;
    friendsCount: number;
    postsCount: number;
    favoriteVacationDestinations: string[];
    favoriteActivities: string[];
    favoriteRestaurants: string[];
    deactivationReason: string | null;
    notificationPreferences: {
      friendRequests: boolean; messages: boolean; likesAndComments: boolean;
      magnets: boolean; muteAll: boolean;
    };
    updatedAt: ISODate;
  };
  postCounts: Partial<Record<Category, number>>;     // missing key => 0
  magnets: { _id: ObjectId; user: ObjectId; category: Category; earnedAt: ISODate }[];
  reports: UserReportItem[];            // all reports about this user (not the populated shape of /admin/reports)
  activity: UserActivity;
  statusHistory: { total: number; events: UserStatusEvent[] };   // latest 10, newest first
}

export interface UserActivity {
  commentsMade: number;        // live comments + replies written
  reactionsGiven: number;
  commentsReceived: number;    // on their live posts
  reactionsReceived: number;   // on their live posts, all types summed
  usersBlocked: number;        // in-app blocks they made
  blockedByUsers: number;      // in-app blocks against them
}

export interface UserStatusEvent {
  _id: ObjectId;
  action: 'deactivate' | 'activate';     // deactivate = blocked, activate = unblocked
  reason: string | null;                 // blocks only
  admin: { _id: ObjectId; email: string } | null;
  report: ObjectId | null;               // set when it came from resolving a report
  createdAt: ISODate;
}

export interface UserRow {               // friends / blocks list rows
  _id: ObjectId;
  name: string | null;
  username: string | null;
  email: string;
  profilePicture: FileRef | null;
  isDeactivatedByAdmin: boolean;
  isDeleted: boolean;
}
export type UserFriend = UserRow & { friendsSince: ISODate };
export type UserBlockRow = UserRow & { blockedAt: ISODate };

export type UserFriendsData = { friends: UserFriend[]; pagination: Pagination };
export type UserBlocksData = {
  direction: 'blocked' | 'blockedBy';
  users: UserBlockRow[];
  pagination: Pagination;
};
export type UserStatusHistoryData = { events: UserStatusEvent[]; pagination: Pagination };

export interface UserReportItem {
  _id: ObjectId;
  reporter: UserStub | null;
  entityType: ReportEntityType;
  entityId: ObjectId;                   // bare id here — open GET /admin/reports/:_id for detail
  reportedUserId: ObjectId | null;
  messageId: ObjectId | null;
  reason: string;
  description: string | null;
  status: ReportStatus;
  adminNotes: string | null;
  createdAt: ISODate;
}

// ---------- Module 4 ----------
export type PostStatus = 'visible' | 'removed';

export interface ContentListItem {
  _id: ObjectId;
  author: UserStub | null;
  category: Category;
  captionPreview: string | null;
  thumbnail: FileRef | null;
  mediaCount: number;
  totalReactions: number;
  commentCount: number;                 // includes replies
  status: PostStatus;
  removedByAdmin: boolean;              // restore allowed only if status==='removed' && this is true
  removalReason: string | null;
  createdAt: ISODate;
}
export type ContentListData = { posts: ContentListItem[]; pagination: Pagination };

export type ReactionType = 'like' | 'heart' | 'laugh' | 'wow' | 'sad' | 'angry';

export interface ContentDetail {
  post: {
    _id: ObjectId;
    author: UserStub | null;
    category: Category;
    caption: string | null;
    media: { file: FileRef | null; thumbnail: FileRef | null }[];
    isPolaroid: boolean;
    status: PostStatus;
    removedByAdmin: boolean;
    removalReason: string | null;
    reactionCounts: Record<ReactionType, number>;
    commentCount: number;
    createdAt: ISODate;
    updatedAt: ISODate;
  };
  comments: AdminComment[];             // top-level only; open replies via /admin/content/comments/:id/replies
  commentsPagination: Pagination;
  reactions: { _id: ObjectId; user: UserStub | null; type: ReactionType; createdAt: ISODate }[];
  reactionsPagination: Pagination;
}

// ---------- Module 5 ----------
export type NotificationStatus = 'draft' | 'scheduled' | 'sent' | 'cancelled';
export type Audience = 'active_users' | 'custom';

export interface AdminNotification {
  _id: ObjectId;
  title: string;
  description: string;
  targetAudience: Audience | null;
  scheduledAt: ISODate | null;
  sentAt: ISODate | null;
  status: NotificationStatus;
  delivery: NotificationDelivery | null; // null unless status === 'sent'
  customUsers?: ObjectId[];              // only when targetAudience === 'custom'
  customUsersCount?: number;             // detail view only
  customUsersInfo?: UserStub[];          // detail view only — first 100, in the order picked
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface NotificationDelivery {
  recipientCount: number;                // users it went to in-app (fixed at send time)
  readCount: number;                     // how many have opened it — live
  push: { attempted: number; succeeded: number; failed: number } | null;   // devices; null if not recorded
  recorded: boolean;                     // false = sent before delivery tracking existed
}

export interface UpdateDraftBody {       // PATCH — send only what changed; at least one field
  title?: string;                        // 1–100
  description?: string;                  // 1–500
  targetAudience?: Audience | null;      // null clears it
  customUsers?: ObjectId[];              // only with (or already) 'custom'
}

export interface SendDraftBody {         // POST …/send — body optional; omit to send now
  scheduledAt?: ISODate;                 // future, UTC with 'Z' => schedules instead
}
export interface SendDraftResult {
  notificationContentId: ObjectId;
  status: 'sent' | 'scheduled';
}

export interface CreateNotificationBody {
  title: string;                         // 1–100
  description: string;                   // 1–500
  targetAudience?: Audience;             // required unless saveAsDraft
  customUsers?: ObjectId[];              // required (non-empty) if 'custom'
  scheduledAt?: ISODate;                 // future, UTC with 'Z'
  saveAsDraft?: boolean;
}

// ---------- Module 6 ----------
export type ReportStatus = 'pending' | 'under_review' | 'resolved' | 'dismissed';
export type ReportEntityType = 'User' | 'Post' | 'Chat';

export interface ReportPerson {
  _id: ObjectId;
  name: string | null;
  email: string;
  profilePicture: { _id: ObjectId; key: string | null; location?: string | null } | null;
  isDeactivatedByAdmin?: boolean;        // reportedUserId only
}

export interface ReportListItem {
  _id: ObjectId;
  withdrawnByReporter?: boolean;         // the reporter deleted it from their app; it stays here for you
  withdrawnAt?: ISODate | null;
  reporter: ReportPerson | null;
  reportedUserId: ReportPerson | null;   // null on legacy reports
  entityType: ReportEntityType;
  entityId: Record<string, unknown> | null;   // populated User | Post | Chat doc — switch on entityType
  messageId: ObjectId | null;            // Chat reports only
  reportedUserReportCount: number | null;   // total reports about reportedUserId; null on legacy reports
  reason: string;
  description: string | null;
  status: ReportStatus;
  resolvedBy: { _id: ObjectId; email: string } | null;
  resolvedAt: ISODate | null;
  adminNotes: string | null;
  createdAt: ISODate;
}
export type ReportListData = { reports: ReportListItem[]; pagination: Pagination };

export interface ChatMessage {
  _id: ObjectId;
  chatId: ObjectId;
  sender: ObjectId;                      // compare with reporter._id / reportedUserId._id
  type: 'text' | 'image' | 'video';
  content: string | null;                // null if deleted
  media: (FileRef | null)[];             // resolved files; null = the file record no longer exists. Text messages: []
  isDeletedForEveryone: boolean;         // for a snapshot: as it was when reported
  deliveryState?: 'normal' | 'blocked';  // 'blocked' = sent while a block existed, never delivered
  createdAt: ISODate;
}

export interface AdminComment {
  _id: ObjectId;
  parentComment: ObjectId | null;       // null = top-level comment; an id = it is a reply
  author: UserStub | null;
  text: string;
  replyCount: number;                   // always 0 on a reply
  likeCount: number;
  createdAt: ISODate;
}
export interface CommentRepliesData {
  comment: AdminComment & { post: ObjectId };   // the parent
  replies: AdminComment[];                       // newest first
  pagination: Pagination;
}
export interface RemoveCommentResult {
  removed: number;                      // 1 for a reply; 1 + live replies for a top-level comment
  postCommentCount: number;             // the post's new commentCount
  parentReplyCount: number | null;      // set when a reply was removed; null otherwise
}

export interface ReportDetailData {
  report: ReportListItem;
  messageContext: null | {
    source: 'snapshot' | 'live';         // 'live' = older report with no saved copy (may be wiped)
    capturedAt: ISODate | null;          // when the copy was saved; null for 'live'
    message: ChatMessage | null;
    before: ChatMessage[];               // oldest -> newest, up to 10
    after: ChatMessage[];                // oldest -> newest, up to 10
  };
}

export interface ResolveReportBody {
  action: 'resolve' | 'dismiss';
  adminNotes: string;                    // required, 1–1000
  suspendUser?: boolean;                 // only with 'resolve'
}
```

---

## 14. Recommended client setup

### 14.1 A single HTTP client

```ts
import axios from 'axios';

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL });

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('adminToken');   // or in-memory; avoid localStorage if you can
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    const status = err.response?.status;
    const message = err.response?.data?.message;
    if (status === 401 && !err.config.url?.includes('/admin/auth/login')) {
      sessionStorage.removeItem('adminToken');
      // show `message` on the login screen ("session expired due to inactivity", …)
      window.location.assign('/login?reason=' + encodeURIComponent(message ?? ''));
    }
    return Promise.reject(err);
  },
);
```

> Exempt the **login** (and forgot/reset) calls from the "401 → redirect" rule — a wrong password is also a 401 and should just show the message inline.

### 14.2 Build query strings without blanks

```ts
export const clean = (params: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  );

api.get('/admin/users', { params: clean({ page, limit, search, isDeactivatedByAdmin }) });
```

This one helper prevents the most common 422s (see 3.4). Keep filter state out of the URL **only if** it can contain keys the API doesn't know.

### 14.3 UX conventions the spec asks for

| Spec | How |
|---|---|
| Success & error toasts after every action | success → `response.data.message`; error → `error.response.data.message` |
| Field-level form errors | map 422 `error[].path` (strip the `body.` prefix) onto fields |
| Confirmation modal naming the item | use the `name` / `title` you already hold; use the effect lists in §6.3, §6.4, §7.3 for the body copy |
| Loading / empty / error state per list & detail | every list returns `[]` + `totalItems: 0` when empty |
| Dates with timezone | `new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZoneName: 'short' }).format(new Date(iso))` |
| Status badges | Users §6.1 · Posts §7.1 · Reports §9.1 · Notifications §8.1 |
| Desktop-first, usable on tablet | no API impact |

### 14.4 Idle-timeout helper (recommended)

```ts
const IDLE_MS = 30 * 60 * 1000, WARN_MS = 25 * 60 * 1000;
let warnTimer: number, logoutTimer: number;

export function resetIdleTimers(onWarn: () => void, onLogout: () => void) {
  clearTimeout(warnTimer); clearTimeout(logoutTimer);
  warnTimer = window.setTimeout(onWarn, WARN_MS);
  logoutTimer = window.setTimeout(onLogout, IDLE_MS);
}
// call on mousemove / keydown / route change (throttled)
```

Reminder: **background polling resets the server's idle clock** (4.4). If you poll, the server will never log the admin out — your client timer must do it.

### 14.5 HLS video

```ts
import Hls from 'hls.js';

function attach(video: HTMLVideoElement, f: FileRef) {
  const v = f.video;
  if (v?.status === 'ready' && v.hlsUrl) {
    if (video.canPlayType('application/vnd.apple.mpegurl')) video.src = v.hlsUrl;      // Safari
    else if (Hls.isSupported()) { const h = new Hls(); h.loadSource(v.hlsUrl); h.attachMedia(video); }
    if (v.posterUrl) video.poster = v.posterUrl;
  } else {
    video.src = f.location!;                                                           // original file
  }
}
```

---

## 15. Testing checklist

**Auth & session**
- [ ] Wrong password shows the inline message; 5th failure shows the lock message; a correct password during the lock is still refused
- [ ] Forgot-password: email → code → new password → can log in with the new password
- [ ] Bad / expired code shows an error and offers "resend"; 429 shows "try again later"
- [ ] Log out calls `POST /admin/auth/logout`, clears the token and cache
- [ ] A 401 `Your session has ended…` (logged out/reset elsewhere) sends you to login with that message
- [ ] `/reset-password?token=…` page works: weak password shows the 422 message, an expired/used link shows the 400 with a "request a new link" button
- [ ] Forgot-password shows the same neutral message for any email
- [ ] Top bar shows `name ?? email` from `GET /admin/me`
- [ ] Audit log page filters by action group, admin, date range; a record's screen can show its own history via `entityType` + `entityId`
- [ ] After 30 min idle (temporarily lower `ADMIN_INACTIVITY_TIMEOUT_MINUTES` on dev to test) the next call redirects to login with the idle message
- [ ] A normal app-user token gets 403 on admin pages

**Lists** (users, posts, reports, notifications)
- [ ] Pagination works, including the **notifications** list where `pagination` is top-level
- [ ] Every filter combination works, and clearing a filter **removes** the param (no `status=`)
- [ ] Searching `(`, `[`, `+` doesn't break anything
- [ ] Empty results show the empty state

**Users**
- [ ] Block with a reason → status becomes Blocked, `deactivationReason` shows; blocking again shows the 400 message
- [ ] Unblock → Active
- [ ] Blocked user can't log in on the mobile app; their posts vanish from the app
- [ ] Delete → disappears from the default list; appears with `showDeleted=true` as Deleted

**Content**
- [ ] Remove with and without a reason; list shows Removed + reason; author receives the notification
- [ ] Restore works on an admin-removed post and is refused (button hidden) on an author-deleted one
- [ ] Remove comment updates `commentCount`
- [ ] Image posts render; video posts play (HLS when `ready`, original file otherwise)

**Notifications**
- [ ] Send now / schedule / save draft all create the right status
- [ ] Past `scheduledAt` and offset-style dates are rejected with a readable message
- [ ] Cancel only appears on `scheduled`; Delete only on `draft`
- [ ] A scheduled notification sends within ~1 minute of its time and flips to `sent`

**Reports**
- [ ] Opening a pending report flips it to Under Review and the list/dashboard counts update
- [ ] Chat report shows the conversation with the reported message highlighted and both sides labelled
- [ ] Resolve/dismiss refuse empty notes; settled reports can't be modified again
- [ ] "Resolve + suspend" actually blocks the **reported** user (not the reporter) for User, Post and Chat reports

---

*Questions about anything in this guide, or a response that doesn't match it, should go to the backend owner with the request, the response body and the time — and the `message` string, which is intentionally specific.*
