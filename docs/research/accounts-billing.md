Research is read-only and nothing was edited. Paths are under /Users/ujjwalraj/Developer/renfy/app. I did not read sample-set.ts, spawner.ts internals or the remaining sections of landing-page.ts and pricing-page.ts closely.

## 1. Account model

**Storage.** There is one `accounts.json` (mode 0600, atomic tmp-and-rename) holding `{users, invites, resets}`: hosting/accounts.ts:53-58, :129-134. Invite requests live in a separate `invite-requests.json`: hosting/requests.ts:38-77.

**User fields** (hosting/accounts.ts:13-34):
- `id`, `email` (lowercased), `name` (max 80 chars, gateway.ts:~410), `role`, `passwordHash`, `createdAt`.
- `disabled`, `epoch` (sessions), `lastActiveAt`, `timeZone` (IANA).
- `plan`, `planStartedAt`, `handle`, `profileBlocked`.
- There is no email-verified field, no Stripe/customer id, no deletion timestamp and no signup source.

**Roles.** Only `owner` and `member` exist (accounts.ts:11).
- The owner is forced onto the `unlimited` plan (:156).
- The first owner needs a one-time setup code and must sign up with `RENFY_OWNER_EMAIL`. The code is 3x4 characters from an unambiguous alphabet (gateway.ts:205-206) and is compared in constant time, with its own rate limit (gateway.ts:383-391).
- Owner-only API: `/hosting-api/invites`, `/members`, `/invite-requests` (gateway.ts:~580-585, OWNER_ONLY).
- An owner cannot disable or remove their own account.

**Signup modes** (`RENFY_SIGNUPS`, gateway.ts:858): `invite` (default), `open`, `closed`. The join flow is at gateway.ts:368-423.

**Invites** (accounts.ts:36-44, :248-281):
- Fields: `code` (18 random bytes, base64url), `createdBy`, `note` (max 200), `createdAt`, `expiresAt` (14 days), `usedAt`, `usedBy`.
- Single use. If `useInvite` fails after the user is created, the user is rolled back (gateway.ts:~417).
- Link format is `/auth/join?code=…`. No email is sent; the owner copies the link.

**Invite requests** (requests.ts, gateway.ts:424-441):
- Fields: `id`, `email`, `note` (max 280), `createdAt`. Email is max 254 chars with a loose regex.
- Rules: one open request per email, a cap of 500 open requests (extras are silently dropped), and a honeypot field named `website`.
- The response is always the same "request sent" page, so it does not reveal who is a member.
- The owner turns a request into an invite with `POST /invite-requests/:id/invite`, or dismisses it. Closed requests are deleted, so no history is kept.

**Passwords** (passwords.ts):
- scrypt with N=16384, r=8, p=1, a 16-byte salt and a 64-byte key. Stored as `scrypt$N$r$p$salt$hash`, so the parameters can be upgraded.
- Input is NFKC-normalised. Length must be 10 to 200 characters, and there is no other strength rule.
- Login against an unknown email still hashes against a dummy value, so timing does not reveal who has an account (accounts.ts:63, :164-173).

**Password reset.** The owner creates the link; there is no self-service forgot-password:
- Token is 32 random bytes. Only its sha256 is stored. It lasts 24 hours and is single use.
- Creating a new token for the same user invalidates the old ones (accounts.ts:284-302).
- Using a reset bumps `epoch`, which signs the user out everywhere (:196-202).
- The reset page is rate limited at 20 per 15 minutes per IP (gateway.ts:446-460).

**Sessions** (session.ts):
- Cookie `renfy_session` is `base64url(json{u,e,i}).HMAC-SHA256`, with `HttpOnly; SameSite=Lax; Path=/; Max-Age=30d` and `Secure` when the request is https.
- It is stateless. Validation checks the user exists, is not disabled and has a matching `epoch` (gateway.ts:319-326).
- Password change, disable and "sign out everywhere" each bump `epoch`.
- `lastActiveAt` is touched at most once a minute.
- There are no per-device sessions, so the SaaS will want a sessions table.

**CSRF.** Mutating requests with a mismatched `Origin`, or `Sec-Fetch-Site: cross-site` and no Origin, get a 403 (gateway.ts:798-806).

**Rate limits** (a sliding window held in memory, gateway.ts:56-72, :119-135):

| Action | Limit |
|---|---|
| Sign-in | 10 failures per (IP, email) per 15 minutes; 50 per IP |
| Sign-in, one email from anywhere | After 40 failures, add 1s delay; the right password still works |
| Join | 20 per IP per 15 minutes (every attempt counts) |
| Setup code | 10 per 15 minutes |
| Reset | 20 per IP per 15 minutes |
| Invite request | 5 per IP per hour |
| Address change | 10 per user per hour |
| Password change | 10 per user per 15 minutes |
| Profile pages | 60 per IP per minute |

- These are per process and in memory. In the SaaS they need Redis or Postgres.
- The client IP is the last `x-forwarded-for` entry, and only when `RENFY_TRUST_PROXY=1` (gateway.ts:292-297).

**Open-redirect guard.** `safeNext` accepts only same-site paths (gateway.ts:~193-200).

**Handles** (accounts.ts:67-82):
- Regex `^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$`, so 3-30 characters, lowercased and trimmed, with a letter or digit at each end (hyphens only inside).
- Unique, with a reserved list: api, auth, hosting-api, healthz, settings, admin, renfy, tracks, profile, progress, notebook, graph, welcome, chat(s), course(s), new, import, me, about, help, support, www, _next, static.
- A reserved or taken handle gives the same "isn't available" message.
- The old handle is freed immediately on change. The owner can set `profileBlocked`; the handle is kept while blocked.
- There is no `pricing` or `site` entry in the reserved list. Add any new top-level routes (for example `pricing`, `billing`, `login`, `signup`, `legal`).

**Not in the model:** email verification, 2FA or SSO, self-service reset, an audit log, account deletion by the user (only owner removal, which does `rmSync` of the user's folder, gateway.ts:~640), and organisations or teams.

## 2. Plans and budgets

**Plan ids** (hosting/plans.ts:5): `trial`, `steady`, `daily`, `own_key`, `unlimited`. `unlimited` is for the owner only.

**Public prices** (hosting/pricing.ts:33-59). Gated by `RENFY_PRICING=on`, and no payments exist yet (README:172):

| Plan | Monthly | Yearly | Sessions (estimate) |
|---|---|---|---|
| Free trial | $0 | none | about 4 half-hour sessions over 7 days |
| Steady | $19 | $180 | about 15 a month |
| Daily | $39 | $360 | about 30 a month |
| Own key | $7 | $60 | no limit (you pay your AI provider) |

**AI budgets** (plans.ts:14, README:107-113): trial $3 over 7 days, steady $10 a month, daily $20 a month. `own_key` and `unlimited` have no budget (`budgetFor` returns null, plans.ts:54). Budgets are env-configurable through `RENFY_PLAN_BUDGETS`.
- The implied AI margin is about $9 on Steady and about $19 on Daily before Stripe fees.
- The "sessions" counts in pricing.ts are marketing copy and are not tied to the budget numbers in code. Re-derive them.

**Trial** (plans.ts:69-75):
- Length is `RENFY_TRIAL_DAYS` (default 7), counted from `planStartedAt`.
- It does not refill. After the end, `budgetUsd` is 0 and `ended` is true, so there is "nothing more until the owner moves the person to a plan".
- A trial has no card, and conversion is manual.

**Periods** (plans.ts:45-82):
- Paid plans refill on the anniversary of `planStartedAt`, using UTC calendar-month addition, clamped to the last day of a short month.
- The change rule (`anchorAfterChange`, :85-87): Steady and Daily keep the date, so spend carries over. Any other change starts a new period now.
- In SaaS this should map to the Stripe subscription's `current_period_start` and `current_period_end`, rather than a self-computed anchor.

**Finish allowance and states** (src/server/budget.ts:68-85):
- State `ok` while spent is below the budget.
- State `used` at or above the budget. This is a soft stop.
- State `stopped` at budget plus `RENFY_FINISH_ALLOWANCE_USD` (default $1). This is a hard stop.
- State `unavailable` means the entitlement file is unreadable. It fails closed.
- The session grace window is `RENFY_SESSION_GRACE_MINUTES` (30). A chat counts as in progress only if the learner has spoken in it and `updatedAt` is within that window (budget.ts:152-162).

**What is refused** (`admit`, budget.ts:137-143):
- In `used`, only `turn`, `job`, `review` and `compaction` that belong to an open session are allowed.
- New chats (via `newChatRefusal`, :146), new course designs and new extractions are refused with a 402.
- In `stopped`, everything is refused, including mid-turn through `guardBefore` (:239-247).
- Reading lessons and progress is never gated. The call sites are chat-handler.ts:104, 134, 225; course-designs.ts:130; review-judge.ts:59.
- Also refused: a model outside the lock (403, `MODEL_LOCK_ERROR`), and a model Pi cannot price on the shared key.

**What learners see** (src/core/budget.ts and budget.ts:103-121):
- `PublicBudget` carries state, plan, `percentUsed` (whole percent), `comesBack` (a date such as "12 December"), `trialEnds`, `ownerName`, models and a `notice` object. It has no dollar fields.
- Notice titles: "You've used this month's tutoring", "You've used your trial tutoring", "Your free trial has ended", "Tutoring is not available right now" (core/budget.ts:29-43).
- The notice tells the learner to ask the owner to move them to Daily. In SaaS, change this copy to an upgrade or billing call to action.
- Dollars appear only in the owner's People view (`planView`, gateway.ts:~536-548).

## 3. Usage metering and model lock

**Per-call recording** (src/server/budget.ts:249-260):
- `guardAfter` runs after each model call through `setEngineGuard`, installed by `installBudgetGuard` (:263, chat-handler.ts:100).
- It prices the call with `callCost` (src/server/pricing.ts:20-39) using Pi's `calculateCost`: input, output, cacheRead, cacheWrite and cacheWrite1h tokens against the model's catalog rates. Pricing is key-independent.
- `callCost` returns null for an unknown model, for subscription or Claude Code models, for a custom provider, or when the cache-write split is ambiguous.
- A null price becomes a flat `RENFY_UNPRICED_CALL_USD` ($0.10) charge with `estimated: true` and a console warning (`chargeFor`, :209).
- Calls with zero tokens are skipped.
- The ledger line (hosting/ledger.ts:10-20) is `{id: uuid, at, kind: "model", model, usd, estimated?, tokens:{input,output,cacheRead,cacheWrite}}`. It is append-only JSONL at `<user>/usage.jsonl`.
- Dedup is by `id`, torn lines are skipped, and dollars are frozen at write time (ledger.ts:27-50).
- `Work` kinds (turn, job, compaction, extraction, design, review) are only used for admission. They are not stored on the ledger line, because `kind` is always "model". Add a work type, chat id and course id to metering rows.

**Where else cost lives.** Chat records hold `turns: TurnUsage[]` (id, messageId, at, model, `steps: CallUsage[]`) plus extraction usage. `src/server/pricing.ts` has read-time `turnCost`, `sessionCost` and `jobCost`. These are estimates for display, separate from the ledger.

**Model lock** (budget.ts:164-200, README:119):
- `RENFY_ALLOWED_MODELS` is two `provider:id` values, tutor first then helper. The default is anthropic claude-sonnet-5-5 and claude-haiku-5-5.
- It is enforced server-side. `lockSettings` forces the strong, cheap and vision slots to the two models and drops role overrides. It also removes a per-chat model, filters the catalog (`lockCatalog`), refuses settings writes with a 403 (`lockWriteRefusal`), and runs `guardBefore`.
- `own_key` people get no shared AI keys in their process, and search keys are kept (a list in spawner.ts).
- Search-provider spend (Tavily, Brave, Exa, Firecrawl) is not metered.

**Architecture that does not carry over:**
- One process per user reads `entitlement.json` (by mtime) and writes its own `usage.jsonl` (spawner.ts:75, :112; budget.ts:37-66).
- The gateway sums the ledger from disk for the owner's view.
- In SaaS, replace both with a `usage_events` table and a central `getEntitlement(user)` function. Keep the pure functions `periodFor`, `budgetFor`, `admit` and `callCost` as shared logic.
- `plans.ts` and `ledger.ts` are deliberately import-free (plans.ts:1-4) and can be reused as-is.

## 4. Events and activity today

**Event bus** (src/core/events.ts:26-55). This is an in-process, ephemeral SSE notify-then-fetch bus. Nothing is persisted. Types: `turn-started`, `turn-settled`, `jobs-changed`, `activity-changed`, `chats-changed`, `sources-changed`, `subscriptions-changed`, `record-changed`, `compaction-changed`. It is for UI refresh only, with chatId and no user id. It is not suitable as an analytics feed. It could be a hook point for emitting a persisted `turn-settled` row.

**Persisted data that exists** (per user, on disk, inside each person's Renfy):
- `usage.jsonl` for spend (above).
- Chats with message timestamps and `turns` usage. `src/server/study-activity.ts` derives learner actions per local day and estimated minutes from them.
- Course progress: ticks (done), sessions per section, `reviews[]` with `reviewResults[]` of `{sure 1-3, verdict got|shaky|lost, note, early}` (src/core/course.ts:108-112, src/core/study.ts:83-86).
- Review scheduling: a ladder of [1,3,7,14,30,60] days (study.ts:80-90), where a "got" moves up, a "lost" moves down and returns in 1 day.
- The learning log (`LogEntry` with kind, what, minutes, trackId, takeaway; src/core/learning-log.ts:29-41).
- Review judge output: an LLM returns `VERDICT: got|shaky|lost` plus `WHY` (src/core/review-judge.ts).
- Public profile JSON, which carries topic strength labels (solid/fading/building/just-started), track done and total, and calendar days.

**Gateway-level data:** `lastActiveAt` (one timestamp, overwritten), `createdAt`, `plan`, `planStartedAt`, `status` (running or stopped) and the spend sum. Invites record `usedAt` and `usedBy`. There is no request logging, only `console.error`.

**Missing for product analytics (all of it has to be built):**
- Signup event and source. Only `createdAt` and an invite `usedBy` exist, and an invite request is deleted on close.
- Activation, with no definition today. Candidates are the first chat turn, first section ticked and first review done. The data is in per-user files and would need to be written as events.
- Retention and session history. Only the latest `lastActiveAt` exists. You need a login, session or daily-active table. Per-day learner activity can be recomputed from chat timestamps but sits in each user's folder.
- Lesson or section completion events with timestamps. Ticks exist in course progress, but there is no append-only history.
- Review pass rates. `reviewResults` are a per-section array without timestamps in the structure shown. Export them as `review_completed {verdict, sure, early, step}` events.
- Plan-change history (`setPlan` overwrites `plan` and `planStartedAt`), trial conversion, churn and cancellation. Stripe webhooks will be the source for these.
- Budget-exhaustion events (when `used` or `stopped` was first hit and which refusals occurred). They are computed on the fly and never recorded.
- Cost per work type, per model and per course (the ledger lacks the work type).
- Invite funnel (request to invite to join), which is deleted on close.
- Failed-login and abuse counters (in-memory only).

## 5. Public pages to keep, and their security rules

**Routing order** (gateway.ts:790-820): `/healthz`, then `/@…`, then `/site/*`, then `/pricing` (only if enabled), then the CSRF check, then `/auth/*`, then the session check. `/` with no session shows the landing page, or redirects to `/auth/join` if no owner exists. Everything else goes to the signed-in app proxy.

**Pages and rules:**
- **Landing `/`** (landing-page.ts, gateway.ts:744-768): sections are hero, "Try one set" (a scripted client-click sample with no AI, no saving and no script needed), "How a day works", band, tracks, features, optional price teaser (`#prices`), and the "Ask for a place" request form (`#request`) when signups are `invite`.
  - CSP (landing-page.ts:17): `default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`. There is no script.
  - Headers: `cache-control: no-cache`, `vary: Cookie`, `x-frame-options: DENY`, `nosniff`, `referrer-policy: same-origin`.
  - It is indexable, with a title and description.
  - The call to action changes by signup mode (`primaryCta`, landing-page.ts:400-406): open gives "Start the free trial", closed gives "Sign in", invite gives "Ask for an invite". An optional "Source code" footer link is shown for AGPL compliance (`safeSourceUrl`, :351). Keep the AGPL link.
- **Pricing `/pricing`** (pricing-page.ts, `PLAN_FACTS`, `PRICING_QUESTIONS` in pricing.ts:85-91): same headers and CSP as the landing page. The plan buttons currently lead to the request-invite, join or sign-in page. In SaaS they should go to Stripe Checkout. The FAQ copy promises cancel-any-time, a downloadable backup, Claude models and AGPL source, so keep those promises true.
- **Profile `/@name`** (profile-page.ts, gateway.ts:705-742): the strictest public surface.
  - CSP: `default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`.
  - Headers: `x-robots-tag: noindex`, `referrer-policy: no-referrer`, DENY framing, `nosniff`, cache `public, max-age=300`.
  - It never reads or sets cookies, and its HTML contains no scripts.
  - Unknown, disabled, blocked and corrupt profiles all return the same "No profile here" page with a 404. Non-GET or HEAD returns 405. Rate limit is 60 per IP per minute, with a 429 page and `retry-after: 60`.
  - Data comes from `profile/public.json`, which the member's own app writes. It is read with `O_NOFOLLOW`, symlink and realpath checks, a re-stat to catch swaps, and a hard cap of 200 KB (profile-page.ts:156-200).
  - Every field is revalidated as untrusted. Caps: 12 topics, 50 tracks, 10 takeaways, 400 days, and text lengths. Labels are one of 4 values. The handle is never used as a path, and the owner's account id picks the folder.
  - In SaaS the profile should be a DB-backed read model (a published snapshot) that keeps the same output rules. The file-hardening code is no longer needed, but the field validation in `checkPublicProfile` (profile-page.ts:87) still is.
- **Auth pages `/auth/sign-in`, `/auth/join`, `/auth/request-invite`, `/auth/reset`** (pages.ts):
  - Headers (gateway.ts:75-82): `cache-control: no-store`, DENY framing, `nosniff`, `referrer-policy: same-origin`.
  - CSP is the same as the landing page plus `script-src 'sha256-<TZ_SCRIPT_HASH>'`, a hash of one inline script that posts the browser time zone in a hidden field. Keep the time-zone capture, because it drives "today" for streaks.
  - Sign-out is a POST that clears the cookie. `/healthz` returns `{ok:true}`.
- **Static `/site/<name>`** (gateway.ts:84-107, :775-785): a fixed in-memory allowlist of fonts and images (self-hosted woff2, webp app screenshots in light and dark, and illustrations). The path is never built from the request. Cache is `public, max-age=86400`. Nothing is loaded from third parties, which keeps the CSP at `'none'` defaults. Stripe.js will need a CSP carve-out (`script-src`, `frame-src` and `connect-src` for js.stripe.com), unless you use redirect-only Checkout and Customer Portal and keep the pages script-free.

**Other pieces worth carrying:**
- The `/api` and `/hosting-api` JSON 401 versus redirect behaviour for signed-out users (gateway.ts:810-816).
- The `x-forwarded-*` trust switch.
- The 64 KB body cap (`MAX_BODY`).
- Proxy WebSocket upgrades are not supported (the gateway returns 501).
- The README's data-ownership promises: users can download a full backup, and `export.ts` excludes secrets, entitlement and usage files from exports.

**Main architectural gaps for the rebuild:** per-process-per-user hosting and JSON files go away. In-memory rate limits move to a shared store. Manual plan assignment becomes Stripe-driven. Self-service password reset and email verification (an email provider) need to be added. An append-only events table is needed (section 4 gaps), including `work` type and `user_id` on usage rows.
