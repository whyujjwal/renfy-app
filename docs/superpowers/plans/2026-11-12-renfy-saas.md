# Renfy SaaS Implementation Plan

> **For agentic workers:** you are one builder of many working at the same time in one repo. Read "Global constraints" and "Shared foundation" first, then only your own task section. Stay inside the files your task owns.

**Goal:** Rebuild Renfy as a multi-tenant SaaS: a Hono API on Postgres, a Next.js learner web app (plus public pages), an Expo phone app with the full learner product, and a Next.js admin analytics app.

**Architecture:** Contract-first. `packages/core/src/contract.ts` defines every endpoint (zod request bodies, TypeScript response types). The API implements it; `packages/client` calls it; the apps render it. All learning rules are the pure functions already in `packages/core` (ported from the old app with their tests). The API is the only code that touches the database or Claude.

**Tech stack:** TypeScript 5.9 strict, pnpm 10 workspaces + Turborepo, Node 22+ (this Mac: Node 26 at `~/.local/share/renfy/node/bin`), Hono 4.13 + @hono/node-server, Drizzle 0.45 on Postgres (PGlite in dev/tests), Better Auth 1.7 (+admin, +expo, +bearer plugins), @anthropic-ai/sdk 1.8, Stripe 23, Next 16.4 + React 19.3 + Tailwind 4.3, Expo SDK 58 + Expo Router + React Native 0.88, TanStack Query 5, Recharts 3, zod 4.

**Spec:** `docs/superpowers/specs/2026-11-12-renfy-saas-design.md`. Research about the old app (read the parts relevant to you): `docs/research/learning-domain.md`, `docs/research/tutor.md`, `docs/research/screens-and-look.md`, `docs/research/accounts-billing.md`. The old app itself is read-only reference at `/Users/ujjwalraj/Developer/renfy/app` (never edit it, never run it, never touch `~/Learning`).

## Global constraints

- Shell setup for every command: `export PATH="$HOME/.local/share/renfy/node/bin:$PATH"; unset CONDA_PREFIX CONDA_DEFAULT_ENV CONDA_SHLVL; cd /Users/ujjwalraj/Developer/renfy/saas`.
- Do not add, remove or upgrade dependencies, and do not run `pnpm install`/`pnpm add` (everything is installed; the lockfile is shared). If something is truly missing, stop and say so in your report.
- Do not commit, stage, stash, or switch branches. The lead commits after each wave.
- Do not spawn subagents.
- Only edit files your task owns. If you must touch a shared file, make the smallest edit and list it in your report.
- Copy rules for anything a person reads: plain words, sentence case, short sentences. Say "track", never "course". No all-caps labels, no emoji, no exclamation marks, no "→" or "•" characters in text, never show learners dollars, tokens or model names. Never: XP, levels, badges, confetti, coloured side accent bars, big-number stat tiles, purple gradients, glassmorphism, a card inside a card. (Admin is internal: dollars and numbers are fine there, but keep it calm and clean.)
- Look: one blue for actions (`#2f5bff` light / `#4268f5` dark), warm off-white page `#fbfbf9` / near-black `#131419`, white cards `#ffffff` / `#1a1c23`, 12px base radius (cards `rounded-2xl` = 16px, hero stage 28px), Bricolage Grotesque for titles, Instrument Sans for interface, Source Sans 3 for lesson prose, JetBrains Mono for small mono labels. Full token table: `docs/research/screens-and-look.md` section 3, implemented in `packages/tokens`.
- Every learner page checked at 390px and 1280px wide, light and dark: no sideways scroll, nothing overlapping, tap targets at least 40px on phones.
- IDs: `crypto.randomUUID()` unless a task says otherwise. Dates on the wire: ISO strings; days: `YYYY-MM-DD` in the learner's time zone.
- Tests: the packages use Node's test runner via `tsx --test`; the API and Next apps use Vitest. Pure logic gets tests first. Run only your own tests while building; the lead runs everything.
- TypeScript must be clean for your package/app: `pnpm --filter <pkg> typecheck`.

## Review focus (failure modes no single task owns; each owner adds the test named)

1. A learner reading or writing another learner's data by guessing an id (track, chat, log entry, design). Every API owner: a test that learner B gets 404 on learner A's id.
2. "Today" at the learner's midnight: a learner in `Asia/Kolkata` or `America/Los_Angeles` finishing a section at 23:30 local must see it on that local day. Owner: API foundation (`learnerToday`), tested with two zones.
3. The tutor stream dropping mid-turn (phone locks, tab closes): the turn must still finish and be saved, and re-opening the chat shows it. Owner: API tutor task.
4. A budget running out in the middle of a lesson: the lesson in progress may finish (30-minute grace, $1 allowance); starting a new lesson is refused with the calm notice, never a crash. Owner: API billing task (admit) + API tutor task (uses it).
5. Empty states everywhere (no tracks, nothing due, no takeaways, no chats, a brand-new admin database): each page shows what to do next instead of blank space or an error. Owner: every UI task.

---

## Shared foundation (already in the repo, written by the lead)

- `packages/core/src/*.ts`: the old app's pure logic, unchanged: `course.ts` (CourseDefinition, CourseProgress, buildCourseView, applyCourseUpdate, applyReviewVerdict, prompts), `study.ts` (localDay, addDays, reviewState, streakSummary, lastSevenDays), `study-time.ts`, `workout.ts`, `today.ts` (buildTodayView), `today-sets.ts` (todaySets), `recall.ts`, `notebook.ts`, `learning-log.ts`, `progress.ts` (buildProgressView), `week-review.ts` (buildWeekReview), `profile.ts` (buildProfile, publicProfile), `course-library.ts`, `review-judge.ts` (judgePrompt, parseVerdict), `track-import.ts`, `course-design.ts` (validatePlan, planToCourse), `budget.ts` (PublicBudget, budgetNotice), `plans.ts` (periodFor, budgetFor), `pricing.ts` (PLAN_FACTS). Their tests are in `packages/core/test`. Read a module before using it; their input shapes are what the old file stores produced (see `docs/research/learning-domain.md`).
- `packages/core/src/contract.ts`: THE contract (endpoints, bodies, response types, TranscriptItem, TutorStreamEvent). Import from `@renfy/core/contract`.
- `packages/db/src/schema.ts`: every table. `packages/db/src/index.ts`: `createDb()`, `migrateDb()`, type `Db`. Migrations in `packages/db/drizzle`.
- `packages/client`: `createApiClient()` (`call`, `streamTurn`, `ApiError`) and `packages/client/src/react.ts` (`ApiProvider`, `useApi`, `useEndpoint`, `useMutate`, `endpointKey`).

---

## Wave 1

### Task T: tokens and content packages

**Owns:** `packages/tokens/**`, `packages/content/**`.

- `packages/tokens/src/index.ts`: export `colors.light` / `colors.dark` (every token in screens-and-look.md section 3: shell, background, card, foreground, mutedForeground, border, secondary, accent, primary, primaryEdge, brandSoft, destructive, success, warning, input, stageLine, plus `stage` gradient stops), `trackColors` (cobalt, coral, mint, violet, sun: fill light/dark, text light/dark), `trackColor(id: string)` (hash into the five, `d2l` pinned to cobalt, same hash as the old `components/gym/palette.ts`), `radii` (8, 10, 12, 16, 20, 28), `fonts` (display, ui, prose, mono family names), `typeScale` (xs 11, sm 12.5, base 14, lg 16, xl 20, 2xl 25, 3xl 32), and `equipment` names (cards, book, cube, dumbbell, kettlebell-<colour|ghost>, book-closed-<colour>, notebook, pencil, stopwatch).
- `packages/tokens/src/tokens.css`: CSS custom properties for both modes: `:root` (light) and `.dark` plus `@media (prefers-color-scheme: dark) { :root:not(.light) { ... } }` for system mode. Names: `--rf-<token>` (e.g. `--rf-primary`), and `--rf-track-<colour>`, `--rf-track-<colour>-text`.
- `packages/tokens/assets/`: copy (do not move) from the old app: `public/gym/*.webp` -> `assets/gym/`, the fonts the old `app/layout.tsx` loads (find them under the old app's `public/fonts` or `app/fonts`; if a font is only from `next/font/google`, note it in the report instead) -> `assets/fonts/`, and the marketing pictures `hosting/site/*.webp` + `hosting/site/*.woff2` -> `assets/site/`.
- `packages/content/src/index.ts`: copy the 11 files from the old `courses/library/*.json` into `packages/content/library/`; export `LIBRARY: CourseDefinition[]` (each parsed with core's `parseCourseDefinition`, throwing at import time if one is invalid), `libraryEntries(): LibraryEntry[]` (core `libraryEntryOf`), and `libraryTrack(id): CourseDefinition | undefined`.
- Tests (`packages/content/test/content.test.ts`): 11 tracks, 567 sections in total, ids unique, every section id unique within its track, `libraryTrack("python")?.code === "PY"`.
- Done when: `pnpm --filter @renfy/content test` passes and both packages typecheck.

### Task A0: API foundation

**Owns:** everything under `apps/api/` that no wave-2 task owns: `src/server.ts`, `src/app.ts`, `src/env.ts`, `src/auth.ts`, `src/http.ts`, `src/lib/**`, `src/services/learner.ts`, `src/services/budget.ts`, `src/services/metering.ts`, `src/routes/index.ts`, `src/routes/me.ts`, stub files for every other route module, `test/helpers.ts`, `test/foundation.test.ts`, `vitest.config.ts`, `tsconfig.json`, `.env.example`.

**Produces (exact names other tasks import):**

- `src/env.ts`: `env` object read once from `process.env`: `PORT` (4000), `DATABASE_URL?`, `PGLITE_DIR?`, `BETTER_AUTH_SECRET` (dev default with a console warning), `BETTER_AUTH_URL` (`http://localhost:4000`), `WEB_ORIGIN` (`http://localhost:3000`), `ADMIN_ORIGIN` (`http://localhost:3001`), `ADMIN_EMAILS` (string[]), `SIGNUPS` (`open`|`invite`|`closed`, default `open`), `PRICING` (boolean, default true), `ANTHROPIC_API_KEY?`, `TUTOR_MODEL` (`claude-sonnet-5-5`), `HELPER_MODEL` (`claude-haiku-5-5`), `TUTOR_EFFORT` (`medium`), `STRIPE_SECRET_KEY?`, `STRIPE_WEBHOOK_SECRET?`, `STRIPE_PRICES` (JSON map like `{"steady:month":"price_..."}`, optional), `ENCRYPTION_KEY?` (32 bytes base64; dev default with warning), `RESEND_API_KEY?`, `EMAIL_FROM`, `GOOGLE_CLIENT_ID?`, `GOOGLE_CLIENT_SECRET?`, `PLAN_BUDGETS` (`trial=3,steady=10,daily=20`), `TRIAL_DAYS` (7), `FINISH_ALLOWANCE_USD` (1), `SESSION_GRACE_MINUTES` (30), `SOURCE_URL?`. Export `type Env` and `loadEnv(overrides?: Partial<Env>): Env` for tests.
- `src/app.ts`: `createApp(deps: AppDeps): Hono` where `interface AppDeps { db: Db; env: Env; anthropic?: AnthropicLike; stripe?: StripeLike; now?: () => Date }` (AnthropicLike/StripeLike are minimal interfaces in `src/lib/deps.ts` so tests can fake them). Mounts Better Auth at `/api/auth/*`, `/api/v1` routes via `src/routes/index.ts`, `GET /healthz`. CORS for `WEB_ORIGIN` and `ADMIN_ORIGIN` with credentials. Every response gets `x-content-type-options: nosniff`, `referrer-policy: same-origin`, `x-frame-options: DENY`.
- `src/server.ts`: create db (`createDb()`), `migrateDb`, `createApp`, serve on `PORT`, start the job runner if `src/services/jobs.ts` exports `startJobRunner(deps)` (import it; Task A4 implements it, A0 creates a no-op stub).
- `src/auth.ts`: `createAuth(deps): BetterAuthInstance` with: drizzle adapter on the schema tables (`user`, `session`, `account`, `verification`), email+password (min length 10, reset by email via `src/lib/email.ts` `sendEmail({to, subject, text})` which logs to the console when `RESEND_API_KEY` is unset), Google when its env is set, plugins `admin({ defaultRole: "learner", adminRoles: ["admin"] })`, `bearer()`, `expo()`; `user.additionalFields.timeZone` (string, default "UTC", input true); `trustedOrigins: [WEB_ORIGIN, ADMIN_ORIGIN, "renfy://"]`; `databaseHooks.user.create.after`: insert `learner_settings`, `public_profiles`, `subscriptions` (plan trial, status trialing, startedAt now) rows; if the email is in `ADMIN_EMAILS` set role admin; `track(db, {userId, name: "signed_up"})`. When `SIGNUPS` is `closed` refuse sign-up; when `invite`, refuse unless the email has an `invite_requests` row with status `invited`.
- `src/http.ts`: `type AppEnv = { Variables: { user: SessionUser; platform: Platform; deps: AppDeps } }`; middleware `requireLearner` (401 `{error:"Sign in to continue"}`; banned -> 403) and `requireAdmin` (403); `platformOf(c)`; `jsonError(c, status, error, extra?)`; `validate(schema)` wrapping `@hono/zod-validator` so a bad body returns 400 `{ error: "<first issue message>" }`; a global `onError` returning 500 `{ error: "Something went wrong" }` and logging.
- `src/lib/time.ts`: `learnerToday(timeZone: string, now: Date): string` (YYYY-MM-DD in that zone via `Intl.DateTimeFormat`), `dayInZone(at: Date | string, timeZone: string): string`, `isValidTimeZone(tz)`. IMPORTANT: core's `localDay` uses the host zone; the API runs with `process.env.TZ = "UTC"` and converts every timestamp to the learner's day with `dayInZone` before handing timestamps to core. Where core takes `Date`/ISO and calls `localDay` internally, pass `today` from `learnerToday` and document any remaining off-by-zone edge in your report.
- `src/lib/events.ts`: `track(db: Db, e: { userId?: string | null; name: EventName; props?: Record<string, unknown>; platform?: Platform | "server" }): Promise<void>` (never throws; logs failures). `EventName` is the union from the spec's analytics list.
- `src/lib/rate-limit.ts`: `rateLimit(db, key: string, limit: number, windowSec: number): Promise<boolean>` (true = allowed) on the `rate_limits` table.
- `src/services/learner.ts`: THE loader every learning route uses: `loadLearner(db: Db, userId: string, now: Date): Promise<LearnerState>` where `LearnerState = { user: {id, name, email, timeZone}; today: string; settings: StudySettingsDto; tracks: Array<{ row: Track; definition: CourseDefinition; progress: CourseProgress; view: CourseView }>; chats: ChatSummaryRow[]; log: LogEntry[]; recall: RecallState; reflections: Map<string, string>; profile: PublicProfileRow }`. It rebuilds core's `CourseProgress` per track from `section_progress` + `section_reviews` + chats (lesson chats -> `chatIds`, workout chats -> `practiceChatIds`/`practices`, reviews -> `reviews`/`reviewChatIds`/`reviewResults` with `{sure, verdict, note, early}`), then calls core `buildCourseView`. Also export `saveSectionUpdate(db, userId, trackId, sectionKey, update: CourseUpdate, now)` applying core `applyCourseUpdate` semantics to the rows (done:false deletes reviews; takeaway trimmed to 500, empty clears) and `courseViewFor(db, userId, trackId, now): Promise<CourseView | null>`. Tests: progress round-trip (tick, takeaway, untick clears reviews), the view's `next` section, and the two-zone "today" test.
- `src/services/budget.ts`: `entitlement(db, env, userId, now): Promise<{ plan; budgetUsd: number | null; spentUsd: number; period: {start, end} | null; state: BudgetState; publicBudget: PublicBudget }>` and `admit(db, env, userId, work: "turn" | "design" | "judge", opts: { chatId?: string }, now): Promise<{ ok: true } | { ok: false; status: 402; code: "budget_used" | "budget_unavailable"; notice: BudgetNotice }>`. A0 writes a working first version from core `plans.ts`/`budget.ts` (periods from `subscriptions.startedAt` or Stripe period fields, spent = sum of `ai_usage.usd` in the period where `own_key = false`); Task A5 completes the grace/allowance rules and tests.
- `src/services/metering.ts`: `MODEL_PRICES` (USD per million tokens: `claude-sonnet-5-5` input 2, output 10, cache read 0.20, cache write 2.50; `claude-haiku-5-5` input 0.10, output 0.50, cache read 0.01, cache write 0.125; web search $10 per 1000), `costOf(model, usage): { usd: number; estimated: boolean }` (unknown model -> $0.10 estimated), `recordUsage(db, { userId, chatId?, work, model, usage, ownKey }): Promise<number>` returning usd, where `usage` is the Anthropic `usage` object (`input_tokens`, `output_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`, `server_tool_use?.web_search_requests`).
- `src/routes/index.ts`: mounts, under `/api/v1`: `public.ts` (A5), `me.ts` (A0), `onboarding.ts` (A1), `tracks.ts` (A1), `today.ts` (A1), `designs.ts` (A4), `chats.ts` (A3), `recall.ts`, `notebook.ts`, `progress.ts`, `week.ts`, `log.ts`, `profile.ts` (A2), `billing.ts` (A5), `admin.ts` (A6). A0 creates every one of these files as a Hono router where each contract endpoint it will hold returns `501 { error: "Not built yet" }`, so other tasks only replace the bodies in their own files.
- `src/routes/me.ts` (A0 implements): `me`, `updateSettings` (also updates `user.name`/`user.timeZone`; theme stored in learner_settings), `deleteAccount` (deletes the user; cascade does the rest; `track` first), `exportData` (JSON of the learner's rows, without secrets or usage rows).
- `test/helpers.ts`: `makeTestApp(overrides?)` -> `{ app, db, deps, signUp(email?, name?) -> Promise<{ headers: Record<string,string>; userId: string }>, request(path, init & {headers}) }` on an in-memory PGlite with migrations applied, fake `now` controllable via `setNow(date)`.
- Done when: `pnpm --filter @renfy/api test` and `typecheck` pass; `pnpm --filter @renfy/api dev` serves `/healthz`; sign-up then `GET /api/v1/me` works (test); every other contract endpoint answers 501.

### Task W0: web app shell

**Owns:** `apps/web/**` except the page bodies wave-2 tasks own (listed per task).

- `next.config.ts`: `transpilePackages: ["@renfy/core", "@renfy/client", "@renfy/tokens"]`, `compress: false` (SSE), `distDir: process.env.NEXT_DIST_DIR ?? ".next"`, rewrites `/api/:path*` -> `${process.env.API_URL ?? "http://localhost:4000"}/api/:path*` and `/@:handle` -> `/u/:handle`.
- Tailwind 4 via `@tailwindcss/postcss`; `app/globals.css` imports `@renfy/tokens/tokens.css` and maps tokens to Tailwind theme colours (`bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-primary`, `text-primary`, `bg-secondary`, `bg-accent`, `text-destructive`, `text-success`), fonts via `next/font/local` from `@renfy/tokens/assets/fonts` (or `next/font/google` where only that exists), the type ladder, and `.rf-stage` (hero with the stage gradient and 28px radius).
- `app/providers.tsx`: QueryClient, `ApiProvider` with `createApiClient({ baseUrl: "", platform: "web" })`, theme (class `light`/`dark` on `<html>` from the learner's setting, default system).
- `lib/auth-client.ts`: Better Auth React client (`createAuthClient` from `better-auth/react`, baseURL `""`, plugins `adminClient()`), `useSession`.
- Route groups: `app/(public)/` (landing `/`, `/pricing`, `/u/[handle]`, `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`), `app/(app)/` behind an auth gate (redirect to `/sign-in?next=` when signed out; redirect to `/welcome` when `me.onboarded` is false): `/today`, `/welcome`, `/tracks`, `/tracks/[id]`, `/tracks/new`, `/tracks/import`, `/chat/[id]`, `/recall`, `/notebook`, `/progress`, `/week`, `/profile`, `/settings/[[...section]]`. Signed-in visitors to `/` go to `/today`.
- App shell (`components/shell/*`): left sidebar 17rem on desktop, drawer under `md`: logo (the post-and-ball "r": blue rect post + circle, see `docs/research/screens-and-look.md`; draw it as inline SVG), nav Today, Tracks, Progress, Notebook, Recall, Profile, then Settings at the bottom, the learner's name and sign-out; page panel with `TopBar` (breadcrumb title + optional right actions) and a scrolling `main` with `mx-auto max-w-[72rem] px-4 pb-12 sm:px-6`.
- UI primitives in `components/ui/`: `Button` (variants default with the 2px `primary-edge` lip that flattens on press, secondary, ghost, destructive, link; sizes sm, md, lg, xl), `Card`, `Stage` (hero: title, sentence, action slot, equipment slot), `Row`, `ProgressBar` (h-1.5/h-2), `Equipment` (`kind`, `size`, `float?` -> `<img src="/gym/<kind>.webp">`; copy `packages/tokens/assets/gym` into `apps/web/public/gym` with a `predev`/`prebuild` script or a one-time copy), `Input`, `Textarea`, `Dialog` (accessible, Escape closes), `Chip`, `Spinner`, `EmptyState`, `Markdown` (react-markdown + remark-gfm + remark-math + rehype-katex, prose font, code blocks, links open in a new tab), `BudgetNotice` (the calm tutoring-paused card: title, body, "A good use of today: go back over your takeaways. Recalling them is practice too, and needs no tutor.", links to /recall /notebook /progress /tracks, then the ask), `TutoringMeter` ("Tutoring this month", bar, "N% used. Comes back <date>." or trial end; never dollars).
- Auth pages (sign-in, sign-up with name + email + password + time zone captured from `Intl.DateTimeFormat().resolvedOptions().timeZone`, forgot, reset) in the Renfy look; errors shown inline in plain words.
- Every `(app)` page file exists as a stub rendering `<Stage title="…">` and "This page is being built." so the shell is navigable.
- `vitest.config.ts` (jsdom) and one render test for `Button` and `BudgetNotice` copy.
- Done when: `pnpm --filter @renfy/web typecheck`, `test`, and `build` pass; with the API running, sign-up -> lands on `/welcome` stub; sidebar works at 390px and 1280px.

### Task M0: phone app shell

**Owns:** `apps/mobile/**` except screen bodies wave-2 tasks own.

- `app.json`: name "Renfy", slug "renfy", scheme "renfy", `userInterfaceStyle: "automatic"`, `web.bundler: "metro"`, `experiments.typedRoutes: true`, plugins `expo-router`, `expo-secure-store`, `expo-font`; icons can be the defaults for now.
- `metro.config.js` for the monorepo (Expo's default config already supports workspaces; add `watchFolders` for `packages/*` only if needed), `babel.config.js` with `babel-preset-expo`, `tsconfig.json` extending `expo/tsconfig.base` with `allowImportingTsExtensions` and paths for the workspace packages if needed.
- `lib/auth.ts`: Better Auth client (`createAuthClient` from `better-auth/react` with `expoClient({ scheme: "renfy", storagePrefix: "renfy", storage: SecureStore })`, baseURL `process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000"`).
- `lib/api.ts`: `createApiClient({ baseUrl: API_URL, platform: Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web", fetch: expoFetch from "expo/fetch", headers: () => ({ cookie: authClient.getCookie() }) })` — on web (Expo web) use `credentials: "include"` and no cookie header.
- `lib/theme.ts`: `useTheme()` -> tokens for the current scheme (light/dark from `useColorScheme()`, overridable by the learner's setting), plus `fonts` loaded with `expo-font` from `@renfy/tokens/assets/fonts` (fall back to system fonts if a font file is missing).
- Primitives in `components/ui/` mirroring the web set (Text with variants display/title/body/muted/mono, Button with the lip, Card, Stage, Row, ProgressBar, Equipment via `expo-image` from `@renfy/tokens/assets/gym` (require map), Input, Sheet/Modal, EmptyState, Markdown via `react-native-markdown-display` styled with tokens, BudgetNotice, TutoringMeter). Equipment images must be static `require()`s in a map.
- Navigation (Expo Router): `app/_layout.tsx` (QueryClient, ApiProvider, theme, auth gate: signed out -> `(auth)/sign-in`; not onboarded -> `welcome`), `app/(auth)/sign-in.tsx`, `sign-up.tsx`, `app/(tabs)/_layout.tsx` with tabs Today, Tracks, Notebook, Progress, Profile (lucide icons), and stack screens `app/welcome.tsx`, `app/chat/[id].tsx`, `app/track/[id].tsx`, `app/tracks/add.tsx`, `app/recall.tsx`, `app/week.tsx`, `app/settings.tsx`. Every screen exists as a stub with its title and "This screen is being built."
- Done when: `pnpm --filter @renfy/mobile typecheck` passes and `cd apps/mobile && npx expo export --platform web --output-dir /tmp/renfy-m0-web` succeeds; sign-in screen renders in Expo web (screenshot it, see "Looking at your work").

### Task D0: admin app shell

**Owns:** `apps/admin/**` except page bodies Task A7 owns.

- Same Next/Tailwind/token setup as W0 (port 3001, same rewrites for `/api`, `distDir` env), Better Auth client, `/sign-in` page, an admin gate (signed out -> `/sign-in`; signed in but `role !== "admin"` -> a plain "This area is for the Renfy team." page with sign-out).
- Layout: left nav Overview, Retention, Learning, AI costs, Learners, Invite requests; top bar with a range picker (7, 30, 90, 365 days) stored in the URL `?days=`.
- `components/charts.tsx`: `LineChart`, `BarChart`, `StackedBar`, `Donut`, `Stat` (a compact label + value row, not a big tile), all Recharts with token colours and both themes; `DataTable` (sortable columns, empty state).
- Stub pages for each nav item.
- Done when: typecheck, test, build pass.

---

## Wave 2 (starts when the wave-1 task it depends on is done)

Each API task: implement its routes exactly per the contract, write Vitest tests with `test/helpers.ts` (happy path, validation 400, other learner 404, signed-out 401), keep services pure where possible.

### Task A1: tracks, onboarding, today (API)

**Owns:** `apps/api/src/routes/{tracks,onboarding,today}.ts`, `apps/api/src/services/tracks.ts`, tests `apps/api/test/tracks.test.ts`, `today.test.ts`.

- `library` (from `@renfy/content` `libraryEntries()`), `tracks` ({active, archived} CourseSummary via core `summarizeCourse`), `addTrack` (deep copy of the library definition, id `<libraryId>-<4 base36>`, unique code via core `uniqueCourseCode`, origin library; `track_added` event), `importTrack` (core `parseTrackList` + `importToCourse`, ticked items start done with `doneAt` null; `track_added` with `{origin:"imported"}`), `track` (CourseView), `patchTrack` (rename/archive), `deleteTrack`, `updateSection` (via `saveSectionUpdate`; events `section_finished` on done, `takeaway_written` on a non-empty takeaway; if the section is the last of the day's sets, `day_completed`), `onboard` (sets name/timeZone/workoutMinutes, adds the library track, sets `onboardedAt`, `onboarding_completed`).
- `today`: `buildTodayView` + `todaySets` from core with `loadLearner`, plus `recallDue` (core `dueCount` over `buildRecallCards`).

### Task A2: recall, notebook, progress, week, log, profile (API)

**Owns:** `apps/api/src/routes/{recall,notebook,progress,week,log,profile}.ts`, `apps/api/src/services/reflect.ts`, tests `apps/api/test/reflect.test.ts`, `profile.test.ts`.

- Build every view with the core builders from `loadLearner` state. Recall answers write `recall_cards` with core `answerCard`; `recallFinish` writes the 2-minute log entry (core rule) and `recall_completed`. Notebook supports `q` and `track`; `notebookMarkdown` returns `text/markdown`. Week supports `?of=`; reflection saved/cleared. Log CRUD with core `parseLogInput`. Profile: `ProfilePage` with core `buildProfile`/`publicProfile`; handle rules (3-30, reserved: api, auth, admin, app, today, tracks, chat, recall, notebook, progress, week, profile, settings, welcome, pricing, sign-in, sign-up, u, www, help, support, about, legal, billing) and uniqueness ("That address isn't available"); `profile_published` event when isPublic turns on. Also `publicProfile` in `public.ts`? No: A5 owns `public.ts`; A2 exports `publicProfileFor(db, handle, now): Promise<PublicProfile | null>` from `services/reflect.ts` for A5 to call (null for unknown, private, blocked, banned).

### Task A3: the tutor (API)

**Owns:** `apps/api/src/routes/chats.ts`, `apps/api/src/services/tutor/**`, tests `apps/api/test/tutor*.test.ts`. Read `docs/research/tutor.md` fully first, and the old prompts in `/Users/ujjwalraj/Developer/renfy/app/src/agent/prompts/**` and `src/agent/system-prompt.md`.

- Prompts: copy the old markdown prompt files into `services/tutor/prompts/` keeping prober, teacher, practice and shared fragments; drop fragments about local files (`30-learner-files`), background jobs (`40-jobs`), demos (`50-demos`), images (`55-images`), the knowledge graph, and `send_to_user`. Where a prompt names a removed tool, reword it to the tools that exist. Add one short fragment telling the tutor it can use `web_search`/`web_fetch` to read the track's material. Compose `systemPrompt(agent)` deterministically (no dates or ids in it) so it caches.
- Agents and tools (Anthropic client tools with JSON Schemas, `strict: true`, `eager_input_streaming: true`): prober: `probe` (MC, graded), `recall` (free text, ungraded by code), `ask_user_question`, `probe_done`; teacher: `quiz` (MC, graded; `stage` predict|check; `nodeId` must be a plan node), `explain` (free text; same `stage`/`nodeId`), `ask_user_question`, `plan_init` (mermaid `graph TD` with slug ids; parse nodes `id[Title]`); practitioner: `problem` (statement, mode, modelSolution; one open problem at a time), `conclude` (outcome, verdict, rung, missClass, retest). Plus server tools `web_search_20260209` and `web_fetch_20260209` for prober and teacher. A question/problem tool ends the turn (stop after the tool_use; do not call the model again until the learner answers). `probe_done` switches `chats.agent` to teacher and immediately runs the teacher's first turn in the same request (planning).
- Turn runner (`services/tutor/runner.ts`): `runTurn(deps, { userId, chatId, input, emit })`: load chat + messages, refuse if `chats.running` (409 "The tutor is still answering"), call `admit` (A0/A5 budget) with work `turn` and `chatId` (402 + notice on refusal, before any model call), append the learner's input as the user message (answers become `tool_result` blocks with server-side grading for MC: compare to the stored tool input's `correctAnswer`; record `meta.grade`), set running, stream `client.beta.messages.stream({ model: env.TUTOR_MODEL, max_tokens: 16000, system: [{type:"text", text, cache_control:{type:"ephemeral"}}], tools, messages, output_config: { effort: env.TUTOR_EFFORT }, betas: ["server-side-fallback-2026-07-01", "compact-2026-01-12"], fallbacks: "default", context_management: { edits: [{ type: "compact_20260112" }] } })` (if the installed SDK's types reject `fallbacks`/`context_management`, pass them via the documented beta request body; if the API rejects them in tests, drop them and say so), forward text deltas as `{type:"text"}`, emit `status` searching on web_search use, persist the assistant `content` exactly as returned (including compaction and thinking blocks), loop for client tools that are not questions (plan_init, probe_done, conclude) by returning their `tool_result` and continuing, stop on question tools, `end_turn`, `refusal` (emit a calm error), or `max_tokens`. Meter every call with `recordUsage` (work turn; ownKey when the learner is on Own key and their key is used: then construct the Anthropic client with their decrypted key from A5's `ownKeyFor(db, env, userId)`). Always clear `running` in `finally`. The turn must complete and persist even if the HTTP client disconnects (do not tie the model call's abort signal to the request).
- Transcript (`services/tutor/transcript.ts`): `toTranscript(messages): { items: TranscriptItem[]; pending: string | null }` — never include `correctAnswer`/`explanation`/`modelSolution` of an unanswered question or open problem.
- Simulated tutor (`services/tutor/simulated.ts`): used when no Anthropic key is available (no `ANTHROPIC_API_KEY` and the learner has no own key). It must exercise the real flow without a model: prober asks one `probe` MC question, then `probe_done`; teacher writes a short plan (`plan_init` with 3 nodes), teaches a paragraph that clearly says "This is a sample lesson because no AI key is set up", poses one `quiz`; practitioner poses one `problem` and `conclude`s after any thinking. Streams text in small deltas with short delays. No metering.
- Opening prompts from core (`courseLessonPrompt`, `courseReviewPrompt`, `coursePracticePrompt`), with a line telling the tutor to read the material with `web_fetch`.
- Routes: `chats` (recent 20 by updatedAt), `startChat` (purpose lesson/workout/free/review; review creates a `section_reviews` row with `sure` and `early` per core rules; agent = prober for lesson/free, practitioner for review/workout; title per core `courseSessionTitle`/`courseReviewTitle`/`coursePracticeTitle`; events `lesson_started`/`set_started`), `chat` (ChatView incl. section info for the lesson bar), `turn` (SSE via Hono `streamSSE`; headers `cache-control: no-cache`, `x-accel-buffering: no`), `finishReview` (one-shot helper-model call with core `judgePrompt`/`parseVerdict`, 45 s timeout, verdict saved once to `section_reviews`, `review_answered` event with {verdict, sure}; returns next due via core `reviewState`), `deleteChat`.
- Tests with a fake Anthropic client (scripted streams): grading of MC answers, transcript hides answers until answered, probe_done handoff runs the teacher, running-flag 409, budget refusal 402 before any model call, usage recorded, simulated mode end-to-end, other learner 404.

### Task A4: track designs and the job runner (API)

**Owns:** `apps/api/src/routes/designs.ts`, `apps/api/src/services/designs.ts`, `apps/api/src/services/jobs.ts`, tests `apps/api/test/designs.test.ts`.

- `startJobRunner(deps)`: polls `jobs` every 2 s (queued and `runAt <= now`), claims with `UPDATE ... WHERE status='queued'` + `lockedAt`, runs handlers by kind, retries once, max 2 concurrent; `stopJobRunner()` for tests; `runJobsOnce(deps)` for tests.
- Design job: strong model with `web_search_20260209` + `web_fetch_20260209` server tools and one client tool `submit_course_plan` whose schema is core `course-design.ts`'s plan schema; at most 24 model calls; core `validatePlan` (reject material URLs not seen in tool results, max 80 sections); activity lines appended as it works ("Searching for …", "Reading …"); `admit` with work `design` before starting; meter every call (work design). Simulated mode without a key: after ~3 s produce a small valid 2-unit plan from the goal text with one material whose URL is `https://example.org/<slug>` (accepted in simulated mode only).
- Routes per contract; `acceptDesign` creates the track with core `planToCourse` (origin designed, unique code) and emits `track_added {origin:"designed"}`; revise starts a new job with the feedback and the previous plan.

### Task A5: billing, budgets, own key, public endpoints (API)

**Owns:** `apps/api/src/routes/{billing,public}.ts`, `apps/api/src/services/{budget,metering,stripe,own-key}.ts` (take over the A0 versions), tests `apps/api/test/billing.test.ts`, `budget.test.ts`, `public.test.ts`.

- Budget rules exactly as `docs/research/accounts-billing.md` section 2 and the spec: states ok / used / stopped / unavailable; in `used`, only a `turn` in a chat whose learner spoke within `SESSION_GRACE_MINUTES` is admitted; `stopped` at budget + `FINISH_ALLOWANCE_USD` refuses everything; trial ends after `TRIAL_DAYS` with no refill; own_key and unlimited have no budget; learner copy from core `budgetNotice`, but replace "ask <owner> to move you up to Daily" with an upgrade line ("To keep going now, move up to Daily in Settings.") — change core's wording only via a new optional parameter, keep its existing tests passing. Emit `budget_paused` the first time a period becomes used.
- Stripe (`services/stripe.ts`, only when `STRIPE_SECRET_KEY` is set): `checkout` creates a Checkout Session (mode subscription, price from `STRIPE_PRICES["<plan>:<interval>"]`, customer reused/created, `client_reference_id` = userId, success/cancel URLs on `WEB_ORIGIN/settings/billing`); `portal` creates a Customer Portal session; webhook route `POST /api/v1/billing/webhook` (raw body, signature checked) handles `checkout.session.completed`, `customer.subscription.updated|deleted`, `invoice.payment_failed` -> updates `subscriptions` (plan from price metadata `plan`, interval, status, period fields, cancelAtPeriodEnd) and emits `checkout_completed` / `plan_changed`. Without Stripe: `checkout` returns 409 `{ error: "Payments are not switched on yet." }`.
- Own key: AES-256-GCM with `ENCRYPTION_KEY`; `saveOwnKey` validates the key with one tiny `messages.create` on the helper model (skip in tests via the fake client), stores last4; `ownKeyFor(db, env, userId): Promise<string | null>` exported for A3/A4.
- `public.ts`: `config` (signups, pricing, stripeEnabled, googleSignIn, sourceUrl, plans = core `PLAN_FACTS`), `publicProfile` (calls A2's `publicProfileFor`; 404 `{error:"No profile here"}`; `cache-control: public, max-age=300`; rate limit 60/min per IP), `requestInvite` (honeypot, one open request per email, 5 per IP per hour, max 500 open; always `{ok:true}`).

### Task A6: admin analytics (API)

**Owns:** `apps/api/src/routes/admin.ts`, `apps/api/src/services/analytics.ts`, tests `apps/api/test/admin.test.ts`.

- Every contract admin endpoint with `?days=` (default 30, clamp 7..365). Active learner = any event or any chat message or section progress update that day. Activation = finished a first section (`section_finished`) within 7 days of `signed_up`. Retention cohorts by sign-up week, weeks 0..8. Costs from `ai_usage` (exclude ownKey rows from cost totals but show them in byWork). Revenue: sum of active subscriptions' plan prices from core `PLAN_FACTS` (monthly or yearly/12) when Stripe is on, else null. Learners list: search by email/name, filter by plan, cursor pagination (createdAt desc, 50 per page). Patch: plan (writes `subscriptions`, `plan_changed`), role, banned (Better Auth admin semantics: also revoke sessions), profileBlocked.
- Tests seed users/events with explicit timestamps and check each series.

### Task W1: Today, welcome, set complete (web)

**Owns:** `apps/web/app/(app)/today/**`, `apps/web/app/(app)/welcome/**`, `apps/web/components/today/**`, `apps/web/components/welcome/**`, `apps/web/components/set-complete/**`, `apps/web/components/log-dialog.tsx`.

- Port the old `components/today-view.tsx`, `welcome/welcome-flow.tsx`, `set-complete.tsx`, `log-dialog.tsx` behaviour and copy (read them) onto `useEndpoint("today")` etc. No three.js: the rack is three pre-rendered equipment pictures (cards, book or cube, dumbbell) on simple pedestals with hover lift; selection state as before. Start lesson / Solve with the tutor / Start review (opens the "How sure are you?" choice: Not sure, Fairly sure, Very sure, Skip) / Practise call `startChat` then route to `/chat/<id>`. Mark as read/done/solved with the inline takeaway field. Recall banner. This week (7 kettlebells), Your tracks, Recent. TutoringMeter for budgeted plans. Empty states per the old app.
- Welcome: name, pick the first ready-made track (from `library`), workout length, "Start my first lesson" -> `onboard` then `startChat` lesson -> `/chat/<id>`.

### Task W2: the lesson (web)

**Owns:** `apps/web/app/(app)/chat/**`, `apps/web/components/chat/**`.

- Transcript from `chat`, live updates from `api.streamTurn` (optimistic learner item, then stream; append `text` deltas into the tutor item with `itemId`; insert `item` events; `done` sets pending; `error` shows the message or `BudgetNotice`). Question cards: MC (single/multi), free text, confidence (Not sure / Fairly sure / Very sure) and "I don't know" for graded questions; predict questions open, check questions collapsed behind "Check your understanding"; after answering, show correct/incorrect plainly and the explanation. Plan: a vertical list of the plan nodes with the current one highlighted (no mermaid rendering library). Problem dock for practice: "Your thinking" textarea (Enter sends, Shift+Enter newline), "Next problem" after a conclusion. Composer for free text when nothing is pending. Lesson bar: track / section, "Set n of 3" when it came from Today, "Finish section" (takeaway field, then `updateSection` done + takeaway, then the set-complete dialog from W1's component), for reviews "Finish review" (`finishReview`, shows Got it / Shaky / Lost and why). Reload resumes (if `running`, show "The tutor is still answering" and poll `chat` every 2 s until not running). Markdown with math. Works at 390px (composer pinned to the bottom, safe areas).

### Task W3: tracks (web)

**Owns:** `apps/web/app/(app)/tracks/**`, `apps/web/components/tracks/**`.

- Port `courses-view.tsx` (list, ready-made shelf with Add, archived), `course-view.tsx` (stage with next section and its buttons, chapter accordion with rows, due for review, about, materials, rename/archive/delete with confirmation, problem-track wording), `course-designer.tsx` (form -> working with live activity via polling `design` every 1.5 s -> review with plan, feedback/revise, Start -> `acceptDesign` -> track; design id in the URL so reload resumes), `track-import.tsx` (paste, kind, name, live preview using core `parseTrackList` in the browser, create).

### Task W4: notebook, recall, progress, week (web)

**Owns:** `apps/web/app/(app)/{notebook,recall,progress,week}/**`, `apps/web/components/{notebook,recall,progress,week}/**`.

- Port `notebook-view.tsx` (search, track chips, month groups, share toggle via `updateProfile.sharedTakeaways`, download Markdown), `recall-view.tsx` (one card at a time, Show my takeaway (Space), Not yet (1/left), Had it (2/right), requeue not-yet once, summary, empty states), `progress-view.tsx` (week, tracks pace, 26-week calendar with 4 blue shades, 30-day timeline with "Takeaways only", log edit/delete, Log learning button using W1's `LogDialog`), `week-review-view.tsx` (prev/next, seven days, finished, wrote down, slipping, reflection save, copy as text).

### Task W5: profile, settings, billing, public profile (web)

**Owns:** `apps/web/app/(app)/{profile,settings}/**`, `apps/web/app/(public)/u/**`, `apps/web/components/{profile,settings}/**`.

- Profile page (private view of the public page from `profile`, with "Edit profile"); settings sections: Account (name, email shown, password change via Better Auth, sign out, delete account with typed confirmation), Study (workout length, weekly hours, focus track, reviews on/off), Profile (address `renfy.app/@name` preview, display name, bio, public switch, block switches, per-track switches), Appearance (light/dark/system), Plan and billing (current plan, TutoringMeter, plan cards from `billing.plans` with monthly/yearly toggle, Upgrade -> `checkout` -> `window.location = url`, Manage billing -> `portal`, Own key paste/remove with last4, "Payments are not switched on yet." when stripeEnabled is false), Your data (export JSON, notebook Markdown). Public page `/u/[handle]` server-rendered from `publicProfile` (fetch the API server-side with `API_URL`), `noindex`, "No profile here" for 404, same sections as the old `hosting/profile-page.ts`.

### Task W6: landing and pricing (web)

**Owns:** `apps/web/app/(public)/page.tsx`, `apps/web/app/(public)/pricing/**`, `apps/web/components/marketing/**`, `apps/web/public/site/**`.

- Port `/Users/ujjwalraj/Developer/renfy/app/hosting/landing-page.ts`, `sample-set.ts` and `pricing-page.ts` (read them fully) to React server components with the same words, sections and look, using Tailwind. The "Try one set" sample stays HTML/CSS-only (radio inputs, `:target`, `details`) so it works without JavaScript. The primary call to action follows `config.signups`: open -> "Start the free trial" (`/sign-up`), invite -> "Ask for an invite" (form posting to `requestInvite`, a small client component), closed -> "Sign in". Pricing page shows `config.plans`; plan buttons go to `/sign-up?plan=<id>` (signed-in visitors: `/settings/billing`). Use the screenshots from `@renfy/tokens/assets/site` (copy into `public/site`). No invented testimonials, counts or ratings.

### Task M1: learning on the phone (mobile)

**Owns:** `apps/mobile/app/(tabs)/index.tsx` (Today), `apps/mobile/app/welcome.tsx`, `apps/mobile/app/chat/**`, `apps/mobile/components/{today,chat,set-complete}/**`.

- Today, welcome and the lesson with the same behaviour as W1/W2 adapted to touch: the rack as three tappable cards, the lesson transcript as a FlatList, question cards with large tap targets, the composer/thinking dock above the keyboard (`KeyboardAvoidingView`), streaming via `api.streamTurn` (expo/fetch), pull to refresh on Today, haptic tick on finishing a section (`expo-haptics`), set complete as a modal screen.

### Task M2: everything else on the phone (mobile)

**Owns:** `apps/mobile/app/(tabs)/{tracks,notebook,progress,profile}.tsx`, `apps/mobile/app/{track,tracks,recall,week,settings}/**` and `apps/mobile/app/{recall,week,settings}.tsx`, `apps/mobile/components/{tracks,notebook,recall,progress,week,profile,settings}/**`.

- Tracks list + add from library + track detail (rows, tick, takeaway, start lesson/review), Notebook (search, filter), Recall drill (swipe or buttons), Progress (week, tracks, a compact 26-week calendar), Week in review, Profile (private view, edit sheet), Settings (study, appearance, plan and billing: upgrade opens Checkout in the browser via `expo-web-browser`, own key, sign out, delete account). Track design and import are web-only in v1: show "Plan a track for your goal on renfy.app" with a link.

### Task A7: admin pages

**Owns:** `apps/admin/app/(admin)/**` page bodies, `apps/admin/components/pages/**`.

- Overview (stat rows, sign-ups, daily active, sets completed, AI cost lines, plan mix donut, platform split, activation rate), Retention (cohort table with shaded cells), Learning (sections finished, reviews answered, pass-rate line, recall drills, top tracks table, funnel bars), AI costs (by day, by plan, by work, top learners), Learners (search, plan filter, table with pagination; detail page with budget, tracks, event timeline, and controls: change plan, make admin, ban/unban, block profile, each with a confirmation), Invite requests (list, mark invited, dismiss). Empty database shows calm empty states.

---

## Looking at your work (UI tasks)

- Your ports (avoid clashes): W0 3110/4110, W1 3111/4111, W2 3112/4112, W3 3113/4113, W4 3114/4114, W5 3115/4115, W6 3116/4116, D0 3120/4120, A7 3121/4121, M0 8180/4180, M1 8181/4181, M2 8182/4182.
- Start your own API: `cd apps/api && PORT=<api port> PGLITE_DIR=/tmp/renfy-<task>/db WEB_ORIGIN=http://localhost:<web port> ADMIN_ORIGIN=http://localhost:<web port> npx tsx src/server.ts > /tmp/renfy-<task>/api.log 2>&1 &`
- Start your web/admin app: `cd apps/web && API_URL=http://localhost:<api port> NEXT_DIST_DIR=.next-<task> npx next dev --port <web port> > /tmp/renfy-<task>/web.log 2>&1 &`
- Phone: `cd apps/mobile && EXPO_PUBLIC_API_URL=http://localhost:<api port> npx expo export --platform web --output-dir /tmp/renfy-<task>/mweb` then serve that folder (`npx serve -l <port>` is not installed: use `python3 -m http.server <port> -d /tmp/renfy-<task>/mweb`) and look at it in a 390px-wide browser.
- Screenshots: `node /Users/ujjwalraj/Developer/renfy/saas/scripts/shot.mjs <out.png> <url> [--w 390|1280] [--dark] [--full] [--cookie "<name>=<value>"]` and look at every picture with the Read tool.
- Sign up a throwaway learner through the UI or `curl` the API (`POST /api/auth/sign-up/email {name,email,password}`).
- Stop your servers when done (kill only the PIDs you started; check with `lsof -nP -iTCP:<port> -sTCP:LISTEN`).

## Your final report

Return: what you built (plain words), files created/changed, test and typecheck results (numbers), screenshots you looked at (paths) for UI tasks, anything you could not finish or verify, and any shared file you touched.
