# Renfy SaaS: design

Status: written 2026-11-12 by Claude at the owner's request ("rewrite the whole codebase completely ... web app and not desktop app ... a web app server, a mobile app and an admin app ... build it like a SaaS ... use any stack which would be best"). The owner skipped the design questions and handed every technical choice to Claude; each choice below is Claude's call unless marked as the owner's.

## Why

Renfy today (`~/Developer/renfy/app`, branch `learning`) is a single-person desktop app (Next.js inside Electron, files on disk) with a bolted-on "hosted" mode that starts one whole Renfy process per member behind a gateway. The owner wants to sell it: many people, paying monthly, learning on the web and on their phones, with an internal admin app to see how people use it and improve it. The per-person-process design does not scale to that, and the desktop shell is no longer wanted.

## Goals

- One multi-tenant service: every learner is a row in Postgres, not a process.
- Four deliverables in one repo:
  1. **API server**: the only place that talks to the database and to Claude.
  2. **Web app**: the learner product plus the public marketing pages (landing with "Try one set", pricing, public profiles, sign-in/up).
  3. **Mobile app** (iOS and Android): the full learner product, not a companion. Owner: "they can practice and learn directly from their phones".
  4. **Admin app**: internal analytics and operations for the owner's team. Owner: "admin app would be for analytics and stuff so we can improve the app".
- Keep what makes Renfy Renfy: the daily three sets (warm up, learn, practise), a patient tutor that asks and waits and never spoils answers, spaced reviews at 1, 3, 7, 14, 30 and 60 days, takeaways in your own words, recall drills, the notebook, progress and week in review, ready-made tracks plus tracks designed for a goal, public profiles that cannot be faked, and the existing look (one blue, warm off-white or near-black, white cards, 12px corners, Bricolage Grotesque titles).
- SaaS basics: sign-up and sign-in, plans and a 7-day trial, Stripe billing (off until keys are set), per-person AI budgets and metering, product analytics.

## Non-goals (v1)

- No desktop app, no Electron, no local files or folders.
- No knowledge-graph page, no ChatGPT/subscription bridges, no Claude Code integration, no custom AI providers, no dictation, no "background agents" screen. Claude is the only AI provider.
- No organisations or teams: every account is one learner. The admin app is internal only.
- No migration of anyone's existing files (the owner's own data stays in the old app).

## Anti-goals (would be a failure even if it works)

- Showing learners dollars, tokens or model names. They see "Tutoring this month" as a percentage.
- Invented social proof: fake testimonials, user counts, ratings, scarcity.
- The tutor giving away answers, lecturing, or marking a section done without the learner showing understanding.
- XP, levels, badges, confetti, streak guilt, all-caps labels, emoji, exclamation marks, "course" instead of "track".
- Any secret (API keys, the owner's Anthropic key, a member's own key) reaching a browser or phone.

## Stack (Claude's calls)

| Piece | Choice | Why |
|---|---|---|
| Language | TypeScript everywhere, strict | One language for server, web, phone and shared logic; the existing logic ports directly. |
| Repo | pnpm workspaces + Turborepo | Shared packages, cached builds, one `pnpm dev`. |
| API | Hono on Node (`@hono/node-server`) | Small, fast, typed routes; Hono RPC gives the web and phone apps end-to-end types with no code generation; streams SSE for the tutor. |
| Database | Postgres via Drizzle ORM; PGlite (embedded Postgres) when `DATABASE_URL` is unset | Real relational data with migrations; PGlite runs locally and in tests with no Docker. |
| Auth | Better Auth (email + password; Google when its keys are set), Expo plugin for the phone | Self-hosted, works for web cookies and phone tokens, has roles. |
| Billing | Stripe Checkout + Customer Portal + webhooks | Standard; everything is off until `STRIPE_SECRET_KEY` is set. |
| AI | Anthropic TypeScript SDK on the server only | Streaming, tool use, prompt caching, usage numbers per call. |
| Web and admin | Next.js 16 (App Router), React 19, Tailwind 4, TanStack Query | Matches the current app, so the look and components port. |
| Phone | Expo SDK 58 + Expo Router + NativeWind, TanStack Query | One codebase for iOS and Android, file-based routes like the web, Tailwind classes shared with web tokens. |
| Validation | Zod 4 schemas in a shared package | The same request and response shapes on every side. |
| Tests | Vitest everywhere; API tests run against PGlite in memory | Fast, no services needed. |

## Repo layout

```
saas/
  apps/
    api/        Hono server: routes, auth, tutor, billing, analytics, jobs
    web/        Next.js learner app + public pages
    admin/      Next.js internal analytics and operations
    mobile/     Expo app (Expo Router)
  packages/
    core/       pure domain logic + zod DTO schemas (no I/O)
    db/         Drizzle schema, migrations, client factory (postgres-js or PGlite)
    client/     typed API client (hono/client) + TanStack Query hooks for web and phone
    tokens/     design tokens: colours (light/dark), radii, fonts, track colours
    content/    the eleven ready-made tracks (copied from the current app) + loader
  docs/superpowers/{specs,plans}/
```

Rules: only `apps/api` imports `packages/db` and the Anthropic SDK. Apps never import each other except the API's exported `AppType` (type only). `packages/core` has no runtime dependencies besides zod.

## Accounts and access

- Roles: `learner` (default) and `admin`. The first account created with `ADMIN_EMAILS` (comma-separated env) becomes admin; admins can promote others in the admin app.
- Sign-up is controlled by `SIGNUPS=open|invite|closed` (default `open` for a SaaS). `invite` keeps the current "request an invite" flow with a list in the admin app.
- Password reset by emailed link; when no email provider is configured (`RESEND_API_KEY` unset) the link is written to the server log, as the current hosted mode does.
- Public profile handles: 3 to 30 letters, numbers or hyphens, unique, not a reserved route name; profiles private until the learner switches them on.

## Plans, budgets and billing

Prices are the owner's (from the current `hosting/pricing.ts`): 7-day free trial (about 4 half-hour sessions); Steady $19 a month or $180 a year (about 15 sessions); Daily $39 a month or $360 a year (about 30 sessions); Own key $7 a month or $60 a year (bring your own Anthropic key, no Renfy limit). Budgets in AI dollars per period carry over from the current hosted mode: trial $3 over 7 days, Steady $10 a month, Daily $20 a month, Own key none.

- Every Claude call is metered into an `ai_usage` ledger (model, input/output/cache tokens, dollars, kind of work).
- When a period's budget is used: a lesson already in progress may finish (activity in the last 30 minutes), up to a $1 finish allowance; new lessons, practice and track design are refused with the calm "tutoring paused" notice (when it comes back, what still works: recall, notebook, progress, tracks). Reviews and recall need no AI and always work.
- Stripe: Checkout for each paid plan and interval, the Customer Portal for changes and cancelling, webhooks keep `subscriptions` in sync. With no Stripe keys, plan buttons start the trial and the admin app can set plans by hand.
- Own key: the member's Anthropic key is stored encrypted (AES-256-GCM with `ENCRYPTION_KEY`), used only server-side, never shown back in full.

## Analytics (for the admin app)

- `events` table written by the server at meaningful moments (never from the client alone): `signed_up`, `onboarding_completed`, `track_added`, `set_started`, `lesson_started`, `section_finished`, `practice_solved`, `review_answered` (passed or not), `recall_completed`, `takeaway_written`, `day_completed`, `profile_published`, `plan_changed`, `checkout_completed`, `budget_paused`. Each has `user_id`, `name`, `props` (jsonb), `created_at`, plus `platform` (`web`, `ios`, `android`) from a request header.
- The admin app shows: sign-ups per day, daily and weekly active learners, activation (finished a first section within 7 days), retention cohorts by sign-up week, set and section completion, review pass rates, recall usage, AI cost per learner and per plan, plan mix and revenue (from Stripe when on), platform split, and a learner list with a detail page (plan, usage, activity timeline, disable, change plan).

## Security

- The API sets strict headers (CSP for HTML it serves, `nosniff`, `frame-ancestors 'none'`), rate-limits auth and public endpoints, and checks every row read or written belongs to the signed-in learner.
- CORS allows only the configured web and admin origins; the phone app uses bearer tokens from Better Auth's Expo plugin.
- Public profile pages are server-rendered by the web app from a sanitised API response, `noindex`, no third-party requests.

## Left to the builder

Exact component breakdown, file names inside each app, wording of empty states (within the copy rules above), chart library details in admin (Recharts), and test file layout.
