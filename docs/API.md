# API Endpoint Documentation — Lost & Found Detective

Base URL: `/api`

## Health
- `GET /api/health` — Returns service status, active AI provider, `ai_configured` boolean, and location scale.

## Authentication
- `POST /api/auth/register` — `{ fullName, email, password }` -> `{ token, user }`
- `POST /api/auth/login` — `{ email, password }` -> `{ token, user }`
- `GET /api/auth/profile` (also `/api/auth/me`) — Bearer token -> `{ user }`
- `PATCH /api/auth/preferences` — `{ in_app, email, min_match_score }`

## Lost & Found Reports
- `POST /api/lost-items` — Multipart form (`item_name`, `category`, `description`, `lost_location`, `possible_locations`, `lost_date`, `lost_time`, `color`, `brand`, `distinctive_features`, `images`, `private_facts`) -> `201` (enqueues async investigation)
- `GET /api/lost-items` — Public redacted listing (`?category=&q=`)
- `GET /api/lost-items/my-reports` — Authenticated user's lost reports
- `GET /api/lost-items/:id` / `PUT /api/lost-items/:id` / `DELETE /api/lost-items/:id`
- `POST /api/found-items` / `GET /api/found-items` / `GET /api/found-items/my-reports` / `GET /api/found-items/:id` / `PUT /api/found-items/:id` / `DELETE /api/found-items/:id` (Public found endpoints redact `distinctive_features`)

## AI Detective & Investigations
- `POST /api/detective/investigate` — Multipart/JSON (`query`, `search_type`, `location`, `date_from`, `date_to`, `image`) -> Returns `mode`, `extracted_query`, `visual_fingerprint`, `agent_trace`, and ranked real SQLite `matches`
- `GET /api/items/:id` — Full item dossier, visual fingerprint, private vault (owner/mod only), duplicates, and `investigation_runs`
- `POST /api/items/:id/reinvestigate` — Manually re-run multi-agent pipeline
- `GET /api/matches/item/:itemId` / `POST /api/matches/:matchId/dismiss` / `POST /api/matches/duplicates/:clusterId/resolve`

## Ownership Verification & Recovery
- `POST /api/claims` — `{ found_item_id, match_id }` -> Generates dynamic non-leading challenge questions
- `GET /api/claims/mine` / `GET /api/claims/:id`
- `POST /api/claims/:id/verify` — Submits answers + optional proof (enforces `MAX_VERIFICATION_ATTEMPTS`)
- `POST /api/claims/:id/decision` — Human confirmation gate (`APPROVE | REJECT | DISPUTE`, Finder/Mod only)
- `POST /api/claims/:id/messages` — PII-filtered masked relay chat
- `POST /api/claims/:id/handover/schedule` — Safe hub scheduling + 6-digit OTP issued to Claimant
- `POST /api/claims/:id/handover/confirm` — Verifies 6-digit OTP -> marks `RECOVERED`
- `PATCH /api/claims/:id/recovery-status` — Authorized status transition + recovery history log

## Notifications & Dashboard
- `GET /api/dashboard/summary` — User's live SQLite report counts and recent activity
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`
- `POST /api/notifications/stream-ticket`, `GET /api/notifications/stream` (SSE)

## Admin / Moderator (`role: moderator | admin`)
- `GET /api/admin/overview` (alias `/queue`), `GET /api/admin/users`, `PATCH /api/admin/users/:id`, `GET /api/admin/reports`, `PATCH /api/admin/reports/:id/moderate`
