# Renfy Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn Renfy into a gym for thinking and learning that other people can use. It covers courses on any subject, an AI course designer, a daily workout, hosted sign-in with one private Renfy process per person, and a redone Settings page.

**Architecture:**
- **Courses:** generalise the D2L-only course code into `CourseDefinition` plus per-course progress. Designed courses are JSON files in the user's data folder; D2L stays file-backed.
- **Designer:** an in-process background job that runs `runSubmitAgent` with a TypeBox plan schema and the web tools.
- **Hosting:** a gateway in `hosting/` (Node built-ins only) handles accounts and spawns `node .next/standalone/server.js` per person, with their own data, keys and HOME. The app gains a `RENFY_HOSTED=1` mode that gates every path and blocks private-network fetches.

**Tech Stack:** Next.js 16, React 19, Tailwind v4, TypeScript (Node 26 type stripping), pi-ai and TypeBox, `node:test` via tsx, Docker and Caddy.

**Spec:** `docs/superpowers/specs/2026-11-09-renfy-platform-design.md`

## Global Constraints

- **Shell setup.** Every command starts with this, from `~/Developer/learnharness`:

  ```bash
  export PATH="$HOME/.local/share/learnharness/node/bin:$PATH"; unset CONDA_PREFIX CONDA_DEFAULT_ENV CONDA_SHLVL
  ```

- **Tests never touch real data.**
  - `npm test` sets `NODE_ENV=test`.
  - Any manual run uses scratch `LH_DATA_DIR`, `LH_AUTH_FILE` and `HOME` under the session scratchpad.
  - Nothing may read or write `~/Learning/learnharness-data`.
- **Dependencies.** No new npm dependencies. The gateway uses Node built-ins only and must run with `node hosting/gateway.ts` (erasable TypeScript only: no enums, namespaces or parameter properties).
- **D2L.** Keep existing behaviour: session titles `D2L <id>: <title>` and `Review of D2L <id>: <title>`, the legacy `D2L <id> · …` form, progress in `<data>/course/d2l-progress.json`, and `/course` (now a redirect).
- **UI copy.**
  - Plain verbs and sentence case.
  - No ALL-CAPS labels, no coloured side accent bars, no big-number widgets.
  - No jargon in labels: say "Tutor model", not "strong slot".
  - Renfy blue tokens already in `app/globals.css`.
- **Commits.** Commit to `learning` after each task, adding only the files you changed. Never commit `AGENTS.md` (next dev rewrites it). Never push. End each commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Gate per task.** Before each commit, run `npm test`, `npm run typecheck` and `npm run lint`. They must show 0 failures and 0 type or lint errors.

## Review Focus

1. **One hosted person reaching another's process or data.** The attack routes are `web_fetch` to `127.0.0.1:<port>`, a custom-provider base URL, an absolute path in a file tool, a forged or replayed cookie, or a disabled member's cookie. Expect a refusal every time. Pinned in Tasks 9, 10 and 12.
2. **The designer invents links or returns a degenerate plan** (no sections, a material referenced but not listed, minutes outside 5–120). Expect the validation message to go back to the model and a retry. After the turn limit, the learner sees "Renfy couldn't build a plan…" with Try again. Pinned in Task 6.
3. **Renfy restarts mid-design.** Expect the design to read as failed with "Renfy restarted while designing this course. Try again.", never "running" forever. Pinned in Task 7.
4. **Idle sweep during a running design or lesson.** Expect the process to stay up while `/api/platform` reports `busy: true`. Pinned in Task 11.
5. **Owner's existing D2L progress and old hand-typed session titles after the generalisation.** Expect them to match the same sections as before. Pinned in Task 1.

---

### Task 1: Generic course model

**Files:**
- Modify: `src/core/course.ts`
- Test: `tests/course.test.ts` (existing D2L tests adapted, new ones added)

**Interfaces:**
- Produces, in `src/core/course.ts`:
  - `MaterialKind = "book"|"course"|"video"|"article"|"docs"|"paper"|"exercises"|"other"`
  - `CourseMaterial { id; title; author?; url; kind: MaterialKind; free: boolean; why }`
  - `CourseSection`: as now, plus these changes:
    - `framework`, `file` and `url` become optional.
    - New optional fields: `minutes?`, `objectives?: string[]`, `where?`, `materialId?`, `practice?`.
  - `CourseDefinition { id; code; title; url?; summary?; goal?; background?; hoursPerWeek?; materials: CourseMaterial[]; sections: CourseSection[]; origin: "book"|"designed"|"library"; createdAt; archived?: boolean }`
  - `SectionProgress` adds `practiceChatIds?: string[]` and `practices?: string[]` (ISO).
  - `CourseUpdate` adds `practiceChatId?`.
  - `CourseView` adds `id`, `code`, `origin`, `summary?`, `materials`, `archived?`.
  - `d2lCourse(sections: CourseSection[]): CourseDefinition`, with id `"d2l"`, code `"D2L"`, origin `"book"`, url `"https://d2l.ai"`.
  - `courseSessionTitle(c, s)`: `"<code> <id>: <title>"`.
  - `courseReviewTitle(c, s)`: `"Review of <code> <id>: <title>"`.
  - `coursePracticeTitle(c, s)`: `"Practice: <code> <id>: <title>"`.
  - `courseLessonPrompt(c, s)`, `courseReviewPrompt(c, s)` and `coursePracticePrompt(c, s)`:
    - A file-backed section keeps today's D2L text.
    - A URL section tells the tutor to read the URL with `web_fetch` first, follow `where`, and cover `objectives`.
  - `sectionIdFromTitle(title: string, code: string): string | null`. The D2L legacy prompt regex applies only when code is `"D2L"`.
  - `buildCourseView(course: CourseDefinition, progress: CourseProgress, chats: readonly CourseChatRef[], today?: string): CourseView`
    - Minutes are `s.minutes` when set, else `max(1, round(words / 200))`.
    - Practice sessions (kind `"practice"`) are matched by `coursePracticeTitle`.
  - `parseCourseDefinition(raw: unknown): CourseDefinition`. It throws a plain message on:
    - a duplicate section id
    - a section `materialId` with no matching material
    - a non-http(s) URL
    - an id that does not match `^[a-z0-9_-]{1,40}$`
  - `applyCourseUpdate` records `practiceChatId` and the date into `practiceChatIds` and `practices`.
  - The old `lessonTitle`, `reviewTitle`, `lessonPrompt` and `reviewPrompt` become thin D2L wrappers or are removed once callers move. `buildCourseView(sections, …)` callers move to `buildCourseView(d2lCourse(sections), …)`.

- [ ] Step 1: Write the failing tests in `tests/course.test.ts`:
  - `courseSessionTitle` gives `"LA 2.1: Vectors"` for code "LA".
  - `sectionIdFromTitle("LA 2.1: Vectors", "LA") === "2.1"`.
  - `sectionIdFromTitle("D2L 2.1: Data", "LA") === null`.
  - The legacy `"D2L 2.1 · Data Manipulation"` and the hand-typed prompt title still map to `"2.1"` for code "D2L".
  - The URL lesson prompt contains the URL, `web_fetch`, each objective and the `where` text.
  - `parseCourseDefinition` rejects a duplicate id and a missing material.
  - A practice update adds the id and today's date.
  - A view built from `d2lCourse` equals the previous D2L expectations.
- [ ] Step 2: Run `npm test -- --test-name-pattern=course` (or `npx tsx --test tests/course.test.ts`). Expected: the new tests fail.
- [ ] Step 3: Implement the interfaces above. Update callers (`src/server/course.ts`, `src/core/today.ts`, `components/course-actions.ts`, `components/course-view.tsx`, `components/today-view.tsx`) so the app still compiles with D2L only.
- [ ] Step 4: Run tests, typecheck and lint. Expected: all pass.
- [ ] Step 5: Commit "Courses: a general course model with D2L as one course".

### Task 2: Course storage

**Files:**
- Create: `src/store/courses.ts`
- Modify: `src/store/course.ts` (D2L sections reader stays)
- Test: `tests/courses-store.test.ts`

**Interfaces:**
- Every function takes `root = PATHS.data` as its last parameter, for tests.
- `coursesDir(root)` is `<root>/courses`.
- `listStoredCourses(root): CourseDefinition[]` skips unreadable files and logs nothing to the user.
- `readStoredCourse(id, root): CourseDefinition | null`
- `writeStoredCourse(course, root)` writes atomically to `<root>/courses/<id>.json`.
- `deleteStoredCourse(id, root)` removes the definition and its progress.
- `readCourseProgressFor(courseId, root): CourseProgress`:
  - `"d2l"` reads `<root>/course/d2l-progress.json`.
  - Any other id reads `<root>/courses/<id>.progress.json`.
- `writeCourseProgressFor(courseId, progress, root)`
- Bad ids throw `"Not a course id"`.

- [ ] Write the failing tests:
  - write, then list, then read round-trips.
  - Delete removes both files.
  - D2L progress reads the legacy path.
  - A corrupt JSON file is skipped.
  - `"../x"` is rejected.
- [ ] Implement, run the tests, then commit "Courses: store designed courses and per-course progress".

### Task 3: Courses server, library and API

**Files:**
- Create: `src/server/courses.ts`, `src/core/course-library.ts`, `courses/library/d2l.json`, `scripts/make-d2l-library.mjs`, `app/api/courses/route.ts`, `app/api/courses/[id]/route.ts`
- Modify: `src/server/course.ts` (delegates to courses), `src/server/index.ts` exports, `app/api/course/route.ts` (D2L alias), `next.config.ts` (trace `courses/library/*.json` into standalone)
- Test: `tests/courses-server.test.ts`

**Interfaces:**
- `CourseSummary { id; code; title; origin; done; total; nextTitle: string|null; minutesLeft; dueReviews: number; lastActive: string|null; archived: boolean }`
- `availableCourses(opts?: {includeArchived?: boolean}): CourseDefinition[]`. D2L first (only if `sections.json` is readable), then stored courses, newest first.
- `courseSummaries(): CourseSummary[]`
- `courseViewById(id): CourseView | null`
- `updateCourseById(id, body): CourseUpdateOutcome`. Same validation as today's `updateCourse`, plus `practiceChatId`.
- `editCourse(id, {title?, archived?}): CourseDefinition | null`. D2L can be archived but not renamed.
- `removeCourse(id): boolean`. D2L cannot be removed: 400.
- `listLibrary(): LibraryEntry[]`, where `LibraryEntry { id; title; summary; sections: number; hours: number }`.
- `addLibraryCourse(libraryId): CourseDefinition`. Copies the library file as a new stored course: id `<libraryId>-<4 random>`, origin `"library"`, code kept and made unique.
- The library file `courses/library/d2l.json` comes from `~/Learning/d2l/sections.json` via `scripts/make-d2l-library.mjs`. It has URLs and word counts only, no `file`.
- Routes:
  - `GET /api/courses` returns `{courses: CourseSummary[], library: LibraryEntry[]}`.
  - `POST /api/courses {libraryId}` returns 201 with the course.
  - `GET /api/courses/[id]` returns the view.
  - `PUT /api/courses/[id]` updates progress, like `/api/course` does today.
  - `PATCH /api/courses/[id] {title?, archived?}`
  - `DELETE /api/courses/[id]`
  - `/api/course` keeps working for D2L.

- [ ] Failing tests, using a temp root through injected stores:
  - The list includes stored courses.
  - A library add creates a unique code when "D2L" already exists (giving "D2L2").
  - Updating an unknown section returns 404.
  - Removing d2l is refused.
- [ ] Implement, test, then commit "Courses: list, library, and course API".

### Task 4: Courses UI

**Files:**
- Create: `app/courses/page.tsx`, `app/courses/[id]/page.tsx`, `components/courses-view.tsx`
- Modify: `components/course-view.tsx` (generic), `components/course-actions.ts` (`startCourseLesson(courseId, course, section)`, `startCourseReview(...)`, new `startCoursePractice(...)`), `app/course/page.tsx` (redirect to `/courses/d2l`), `components/sidebar.tsx` ("Courses" nav row, testid `open-courses`, active on `/courses*`)
- Test: `tests/render-courses.test.tsx`; update `tests/render-sidebar.test.tsx`

**Behaviour:**
- **Courses page:**
  - Your courses as rows: title, progress bar, next section, and an Open action.
  - An "Add a course" primary button linking to `/courses/new`.
  - A "Ready-made courses" list (the library) with Add.
  - Archived courses appear under a closed `<details>`.
- **Course page:** today's D2L layout, generalised. A designed course also shows:
  - a "Materials" panel: title, author, kind, why, and a link that opens in a new tab
  - a course menu: Change the plan (→ `/courses/new?revise=<id>`), Rename, Archive, Delete (with confirm). The D2L course has no Rename or Delete.

- [ ] Failing render tests:
  - The courses page lists two courses and the library entry.
  - The course page for a designed course shows the materials panel and Change the plan.
  - The D2L course page has no Delete.
  - The sidebar has `open-courses`.
- [ ] Implement, test, screenshot (scratch server), then commit "Courses: pages for every course".

### Task 5: Study settings and the daily workout

**Files:**
- Create: `src/core/workout.ts`, `tests/workout.test.ts`
- Modify: `src/core/settings.ts` (`study` section: type, factory, sanitizer), `src/server/settings-body.ts` (`study` parser in `SETTINGS_SECTIONS`), `src/core/today.ts`, `src/server/today.ts`, `components/today-view.tsx`
- Test: `tests/settings-pure.test.ts` (study cases), `tests/workout.test.ts`

**Interfaces:**
- `UserSettings.study?: { workoutMinutes?: 15|30|45|60; focusCourseId?: string; reviews?: boolean }`
- The factory is `{workoutMinutes: 30, reviews: true}`. `resolveSettings(...).study` is always complete.
- `buildWorkout({courses: CourseView[]; focusCourseId?: string; workoutMinutes: number; reviewsOn: boolean; today: string; chats: CourseChatRef[]}): Workout`:
  - `Workout { warmup: {items: WorkoutReview[]; minutes: number; done: boolean}; main: WorkoutStep | null; cooldown: WorkoutStep | null; minutes: number }`
  - Warm-up takes due reviews, most overdue first, at 5 minutes each, capped at ⅓ of the workout length. It is empty when reviews are off.
  - Main is the focus course's next section. With no focus course, use the course with the most recent session; failing that, the first course.
  - Cool-down is a practice step on the most recently done or taught section, if there is one.
  - A step's `done` is true when the matching session was active today.
- `TodayView` gains `workout`, `courses: CourseSummary[]` and `study`.
- **Today page:** greeting, then the workout as three plain numbered steps (a genuine sequence) with Start buttons and a ✓ when done today, then Your courses, then This week (existing dots), then the book strip for the focus course.

- [ ] Failing tests:
  - With 4 due reviews and 30 minutes, the warm-up holds 2 (10 min ≤ 10).
  - With reviews off, the warm-up is empty.
  - The focus course wins over the most recent course.
  - Cool-down picks the last taught section.
  - Sanitizer drops `workoutMinutes: 20` and keeps 45.
- [ ] Implement, test, screenshot, then commit "Today: a daily workout across all courses".

### Task 6: Course designer agent

**Files:**
- Create: `src/core/course-design.ts`, `src/agent/subagents/course-designer.ts`, `tests/course-designer.test.ts`

**Interfaces:**
- `DesignInput { goal: string; why?: string; background?: string; hoursPerWeek?: number; haveMaterials?: string; preferences?: string }`. `goal` is 3–300 characters, and other text fields are at most 1000.
- `parseDesignInput(raw): DesignInput | {error: string}`
- The TypeBox `PLAN_SCHEMA` defines `PlanSubmission { title (3–80); code (2–8, letters and digits); summary (≤400); materials (1–8): {id, title, author?, url, kind, free, why (≤240)}; units (1–12): {title, sections (1–12): {title, minutes (int 5–120), objectives (1–5 strings), materialId, where (≤160), practice?}} }`
- `normalizeUrl(url): string`: lowercase the host, drop the hash, drop a trailing slash.
- `validatePlan(plan: PlanSubmission, seen: ReadonlySet<string>): string | null`. Returns a model-facing message naming every problem: an unknown `materialId`, a URL not in `seen` (normalised), or more than 80 sections in total.
- `planToCourse(plan, input, {id, existingCodes, now}): CourseDefinition`:
  - Section ids are `"<unit>.<n>"`, with `chapter = unit` (1-based) and `chapterTitle = unit title`.
  - Each section's `url` is its material's URL.
  - A code that clashes gets a digit appended.
  - origin is `"designed"`.
- `designerSystemPrompt({searchAvailable: boolean}): string`. Key rules:
  - Prefer free, high-quality, well-known sources: open textbooks, university courses, official docs.
  - At most 8 materials.
  - Order prerequisites first.
  - Fit the hours per week.
  - Each section is 5–120 minutes with 1–5 concrete objectives and a `where` that points at chapters, pages or timestamps.
  - Verify every URL. Without search, say so and rely on `web_fetch` of known URLs.
- `designerUserPrompt(input, previous?: {course: CourseDefinition; feedback: string}): string`
- `runCourseDesigner(opts: {input: DesignInput; previous?: {course: CourseDefinition; feedback: string}; engine: PiEngine; search: () => SearchProvider | null; signal?: AbortSignal; onActivity?: (text: string) => void; onUsage?: (u: unknown) => void}): Promise<{plan: PlanSubmission; seen: string[]}>`:
  - Uses `runSubmitAgent`, with `toolName "submit_course_plan"`, `maxTurns 24`, `validate` as `validatePlan` over the seen-set, and `extraTools` set to only `web_search` and `web_fetch` from `createWebTools(search)`.
  - Those two tools are wrapped to add hit URLs and successfully fetched URLs to the seen-set.
  - Previous-plan URLs count as seen.

- [ ] Failing tests, with `createFauxCore` from `@earendil-works/pi-ai` as in `tests/web-search.test.ts`, stubbing global `fetch` for `web_fetch`:
  - fetch, then submit, returns the plan.
  - A submission with an unseen URL gets the validation text back. The model then fetches and resubmits, and the result is OK.
  - With no search, the system prompt contains "no search engine".
  - `planToCourse` numbering gives `["1.1","1.2","2.1"]`, and the code clash "LA" becomes "LA2".
  - `parseDesignInput` rejects an empty goal.
- [ ] Implement, test, then commit "Course designer: research and a checked course plan".

### Task 7: Designer jobs and API

**Files:**
- Create: `src/store/course-designs.ts`, `src/server/course-designs.ts`, `app/api/courses/designs/route.ts`, `app/api/courses/designs/[id]/route.ts`, `app/api/courses/designs/[id]/accept/route.ts`, `tests/course-designs.test.ts`
- Modify: `config.ts` (`ModelRole` adds `"courseDesigner"`), `src/core/settings.ts` (`ROLE_SLOT.courseDesigner = "strong"`, `BACKGROUND_MODEL_ROLES`, sanitizer), `src/server/index.ts`

**Interfaces:**
- `DesignRecord { id; status: "running"|"ready"|"error"|"cancelled"|"accepted"; input: DesignInput; reviseCourseId?; feedback?; activity: {at: string; text: string}[] (last 40); plan?: CourseDefinition; error?: string; createdAt; updatedAt; courseId? }`
- Stored at `<data>/course-designs/<id>.json`.
- `startDesign(body, deps = defaultDeps): {ok: true; design: DesignRecord} | {ok: false; status: 400|409|412; error: string}`:
  - 412 when no model or key. Messages: "Choose a tutor model in Settings → AI first." and "Add your <Provider> key in Settings → AI first."
  - 409 when 2 designs are already running.
  - `deps` holds `{run: typeof runCourseDesigner; engine(): PiEngine|undefined|{error}; search(); now(); newId()}`.
- `designById(id): DesignRecord | null`. A `"running"` record with no live run in the `globalThis.__renfyDesigns` registry is rewritten as error "Renfy restarted while designing this course. Try again."
- `cancelDesign(id)`
- `acceptDesign(id): CourseDefinition`:
  - A new course is written as is.
  - A revision replaces the definition but keeps progress for section ids that still exist.
- `runningDesignCount(): number`
- Routes:
  - `POST /api/courses/designs` takes `{input, reviseCourseId?, feedback?}` and returns 202 with the record.
  - `GET /api/courses/designs/[id]`
  - `DELETE` cancels.
  - `POST …/accept` returns 201 with the course.

- [ ] Failing tests, with an injected `run`:
  - A running design moves to ready with a plan.
  - Accept writes the course.
  - Revise keeps progress for "1.1" and drops a removed "3.4".
  - No engine gives 412 with the message.
  - Restart recovery produces an error record.
  - A third concurrent design gets 409.
- [ ] Implement, test, then commit "Course designer: background designs you can review and accept".

### Task 8: Designer UI

**Files:**
- Create: `app/courses/new/page.tsx`, `components/course-designer.tsx`, `tests/render-course-designer.test.tsx`

**Behaviour:**
- **Form:**
  - "What do you want to learn?" (required)
  - "Why? What do you want to be able to do?"
  - "What do you already know?"
  - Hours a week (2, 4, 6, 10)
  - "Links or books you already have (optional)"
  - Primary button: "Design my course"
- **While running:** poll every 1.5 s and show the latest activity lines in plain words, plus Cancel.
- **On ready:** summary, materials (with why), units and sections with minutes, and the total in weeks at the chosen hours. Buttons: "Start this course", "Change something" (a feedback box that runs a revision), "Start over".
- **On error:** the message, plus Try again.
- **`?revise=<id>`:** opens with the current course shown and a feedback box.

- [ ] Failing render tests: form fields present, a ready plan renders its materials and "Start this course", and the error state shows Try again.
- [ ] Implement, test, screenshot with a faked ready record, then commit "Course designer: add a course from the app".

### Task 9: Hosted mode inside the app

**Files:**
- Create: `src/server/platform.ts`, `app/api/platform/route.ts`, `src/agent/tools/net-guard.ts`, `tests/net-guard.test.ts`, `tests/platform.test.ts`
- Modify:
  - `proxy.ts`: matcher covers all but `_next/static|_next/image|favicon.ico|icon.svg`; `requiresCapability(pathname, env)` returns true for `/api/*`, or for any path when `RENFY_HOSTED === "1"`.
  - `src/agent/tools/web.ts` and `src/agent/tools/pdf-read.ts`: when hosted, use `guardedFetch`.
  - `src/server/chat-handler.ts`: when hosted, the file policy is forced to `{restricted: true, folders: [os.homedir()]}`.
  - Hosted-only refusals (403 `{error: "Not available on the hosted Renfy."}`) on `app/api/claude-code`, `app/api/subscriptions*` and `app/api/custom-provider`, and on the settings writes of the `claudeCode` section and of Ollama search.

**Interfaces:**
- `platformMode(env = process.env): "personal"|"hosted"`
- `platformInfo(): {mode; sourceUrl: string; features: {subscriptions: boolean; claudeCode: boolean; customProvider: boolean; fileAccess: boolean; localSearch: boolean}; busy: boolean}`
  - `busy` is true when there are running jobs, running designs or live turns.
  - `sourceUrl` is `RENFY_SOURCE_URL`, defaulting to `"https://github.com/amosblomqvist/learnharness"`.
- `isBlockedAddress(ip: string): boolean` covers:
  - loopback
  - private ranges (10/8, 172.16/12, 192.168/16)
  - link-local (169.254/16, fe80::/10)
  - CGNAT (100.64/10)
  - 0.0.0.0/8
  - unique-local fc00::/7
  - multicast
  - IPv4-mapped IPv6 versions of all of the above
- `guardedFetch(url, init?, deps = {lookup: dns.promises.lookup, fetch}): Promise<Response>`:
  - http(s) only.
  - Resolves every address, refusing if any is blocked.
  - `redirect: "manual"`, at most 5 hops, each re-checked.
  - The error text is "Blocked: <host> is a private network address."

- [ ] Failing tests:
  - Each blocked range is blocked, and `93.184.216.34` and `2606:4700::1` are allowed.
  - A redirect to `http://127.0.0.1/` is blocked.
  - `requiresCapability("/", {RENFY_HOSTED: "1"})` is true.
  - `requiresCapability("/", {})` is false.
  - `/api/x` is always true.
  - With hosted on, the file policy refuses `/etc/hosts`.
- [ ] Implement, test, then commit "Hosted mode: gate every page and keep fetches off private networks".

### Task 10: Gateway accounts and sessions

**Files:**
- Create: `hosting/passwords.ts`, `hosting/accounts.ts`, `hosting/session.ts`, `tests/hosting-accounts.test.ts`, `tests/hosting-session.test.ts`

**Interfaces:**
- `hashPassword(pw): Promise<string>` produces `"scrypt$16384$8$1$<salt b64>$<hash b64>"`. `verifyPasswordHash(pw, stored): Promise<boolean>` uses `timingSafeEqual`. `passwordProblem(pw): string|null` requires at least 10 characters.
- `openAccounts(file: string)` returns:
  - users: `createUser({email, name, password, role}): Promise<User>`, `authenticate(email, pw): Promise<User|null>` (null when disabled), `byId`, `byEmail`, `list()`, `setName`, `setPassword`, `bumpEpoch`, `setDisabled`, `remove`, `touch`
  - invites: `createInvite({createdBy, note?, days = 14}): Invite`, `invites()`, `revokeInvite(code)`, `inviteUsable(code, now)`, `useInvite(code, userId)`
  - resets: `createReset(userId, hours = 24): string`, which stores only a sha256 of the token, and `consumeReset(token, now): string|null`
- `User { id; email (lowercased); name; role: "owner"|"member"; passwordHash; createdAt; disabled?: boolean; epoch: number; lastActiveAt? }`
- `signSession({userId, epoch}, secret, now = Date.now()): string` and `readSession(value, secret, now): {userId; epoch; issuedAt} | null`. HMAC-SHA256, base64url, 30-day lifetime.
- `sessionCookie(value, {secure}): string` sets HttpOnly, SameSite=Lax, Path=/ and Max-Age=2592000. `clearSessionCookie({secure})`.

- [ ] Failing tests:
  - hash and verify round-trip, and a wrong password fails.
  - Duplicate email (case-insensitive) is refused.
  - A disabled user can't authenticate.
  - An invite is single-use and expires.
  - A reset token works once and the file has no plain token.
  - A tampered cookie gives null, an expired cookie gives null, and a bumped epoch invalidates the session.
- [ ] Implement, test, then commit "Hosting: accounts, invites and signed sessions".

### Task 11: Gateway spawner and proxy

**Files:**
- Create: `hosting/spawner.ts`, `hosting/proxy.ts`, `tests/hosting-spawner.test.ts`, `tests/hosting-proxy.test.ts`, `tests/fixtures/stub-app/server.js`

**Interfaces:**
- `createSpawner({appDir, usersDir, nodePath = process.execPath, sharedEnv, idleMs, startTimeoutMs = 60000, fetchImpl = fetch})` returns `{ensure(userId): Promise<Child>; stop(userId): Promise<void>; stopAll(); sweep(now = Date.now()): Promise<string[]>; status(userId): "stopped"|"starting"|"running"}`, where `Child { port; secret; lastUsed }`.
- Each person's folder is `<usersDir>/<id>/{data,home,logs}` plus `auth.json`.
- The child env, built from scratch rather than inherited, is:

  ```
  NODE_ENV=production
  PORT
  HOSTNAME=127.0.0.1
  LH_DATA_DIR
  LH_AUTH_FILE
  HOME
  LH_DESKTOP_API_SECRET=<64 hex>
  RENFY_HOSTED=1
  RENFY_SOURCE_URL
  PATH
  ```

  plus `sharedEnv` (the shared keys).
- Readiness: poll `GET /api/platform` with the header `x-learnharness-desktop` until it returns 200.
- `sweep` stops children idle longer than `idleMs` whose `/api/platform` returns `busy: false`.
- `proxyRequest(req, res, {port, secret}, {stripCookieNames: string[]}): void`:
  - Streams both directions.
  - Drops hop-by-hop headers and any incoming `x-learnharness-desktop`.
  - Sets the secret and `x-forwarded-host/proto/for`.
  - A client abort ends the upstream request.
  - A failure to reach the upstream gives a 502 page.

- [ ] Failing tests, with a stub upstream and the stub app:
  - The secret header is injected and the client copy dropped.
  - `renfy_session` is stripped from the cookie.
  - SSE chunks arrive before the stream ends.
  - The POST body arrives intact.
  - `ensure` passes `LH_DATA_DIR`, `HOME` and `RENFY_HOSTED`.
  - A second `ensure` reuses the port.
  - `sweep` keeps a busy child and stops an idle one.
  - A crashed child restarts on the next `ensure`.
- [ ] Implement, test, then commit "Hosting: one private Renfy process per person".

### Task 12: Gateway server, pages and hosting API

**Files:**
- Create: `hosting/pages.ts`, `hosting/gateway.ts`, `tests/hosting-gateway.test.ts`

**Interfaces:**
- `createGateway(config: GatewayConfig): {server: http.Server; close(): Promise<void>}`.
- `GatewayConfig` holds `{dataDir; ownerEmail; publicUrl; secret?; signups: "invite"|"open"|"closed"; appDir; idleMinutes; sharedEnv; sourceUrl}`.
- `main()` reads these env vars:

  ```
  RENFY_DATA          (default ./hosting-data)
  RENFY_OWNER_EMAIL   (required)
  RENFY_PUBLIC_URL
  RENFY_SECRET        (else <data>/secret, generated once with mode 0600)
  RENFY_SIGNUPS
  RENFY_APP_DIR       (default <repo>/.next/standalone)
  RENFY_IDLE_MINUTES  (default 30)
  RENFY_SHARED_KEYS   (comma-separated env names to pass through)
  RENFY_SOURCE_URL
  PORT                (default 8080)
  HOST                (default 0.0.0.0)
  ```

- Auth pages:
  - `GET/POST /auth/sign-in`
  - `GET/POST /auth/join` (`?code=`)
  - `POST /auth/sign-out`
  - `GET/POST /auth/reset` (`?token=`)
  - `GET /healthz`
- `/hosting-api/*` (JSON):
  - `GET/PATCH me`
  - `POST password` (current and new; bumps the epoch, then re-issues the cookie)
  - `POST sign-out-everywhere`
  - Owner only:
    - invites: `GET/POST invites`, `DELETE invites/:code`
    - members: `GET members`, `PATCH members/:id {disabled}`
    - resets: `POST members/:id/reset` (gives back a link)
    - removal: `DELETE members/:id` (stops the process and deletes the folder)
- Everything else is proxied to the signed-in person's process. Unauthenticated callers get:
  - pages: 302 to `/auth/sign-in?next=<path>`
  - `/api`: 401 JSON
- While a process is starting, page requests get the waking page, which refreshes every 1.5 s, and API requests wait up to 30 s.
- On every mutating request, the Origin must match the public origin, else 403.
- Sign-in is limited to 10 failures per 15 minutes per IP+email, then 429 with "Too many tries. Wait 15 minutes."
- Pages use the inline Renfy look: the mark, Inter with system fallbacks, light and dark.

- [ ] Failing tests over real HTTP, with the stub app as the per-person server:
  - The owner joins without a code, and a stranger without a code is refused.
  - An owner-created invite lets a member join, and the code then reads as used.
  - The owner's request and the member's request reach different stub processes (the stub echoes `LH_DATA_DIR`).
  - A forged cookie redirects to sign-in.
  - A disabled member is signed out.
  - A bad Origin on POST gives 403.
  - The 11th wrong password gives 429.
  - The reset link sets a new password once.
  - Removing a member deletes their folder.
- [ ] Implement, test, then commit "Hosting: the front door with sign-in, invites and members".

### Task 13: Deploy kit

**Files:**
- Create: `hosting/Dockerfile`, `hosting/docker-compose.yml`, `hosting/Caddyfile`, `hosting/.env.example`, `hosting/README.md`
- Modify: `package.json` scripts: `"hosting:build": "next build && node scripts/build-server.mjs"` and `"hosting:start": "node hosting/gateway.ts"`

**Content:**
- **Dockerfile.** Multi-stage, on node:26-slim:
  - Build stage: `npm ci`, then `npm run hosting:build`.
  - Runtime stage: `.next/standalone`, `hosting/`, `courses/library`, a non-root user, `/data` as a volume, `EXPOSE 8080`, and `CMD ["node","hosting/gateway.ts"]`.
- **Caddyfile.** `{$RENFY_DOMAIN} { reverse_proxy renfy:8080 { flush_interval -1 } }`
- **README.** A plain-language guide:
  - what you need (a small server with 4 GB of memory, a domain)
  - point DNS
  - copy `.env.example`
  - `docker compose up -d`
  - sign up with the owner email
  - invite people
  - shared keys with a spend limit
  - backups (`/data`)
  - the AGPL note: publish your fork and set `RENFY_SOURCE_URL`

- [ ] Verify in the background: `docker build -f hosting/Dockerfile -t renfy-hosted .` succeeds, then `docker run` with a scratch volume answers 200 on `/healthz` and serves the sign-in page.
- [ ] Commit "Hosting: Docker, Caddy and a deploy guide".

### Task 14: Settings page redo

**Files:**
- Create:
  - `app/settings/[[...section]]/page.tsx` (replaces `app/settings/page.tsx`)
  - `components/settings/settings-page.tsx`
  - `components/settings/profile-section.tsx`
  - `components/settings/account-section.tsx`
  - `components/settings/people-section.tsx`
  - `components/settings/ai-section.tsx`
  - `components/settings/study-section.tsx`
  - `components/settings/tutor-section.tsx`
  - `components/settings/about-section.tsx`
- Modify:
  - Settings internals: `keys-section.tsx` and `agent-section.tsx` export their groups so the new sections compose them instead of copying them; `appearance-section.tsx` (GraphSection split out); `controls.tsx` (visual refresh).
  - Navigation: `components/sidebar.tsx` (Settings goes to `/settings`, and Sign out appears when hosted); remove `settings-dialog.tsx` and its opener, and point `openSettings(section)` callers at `/settings/<section>`.
- Test: update `tests/render-settings.test.tsx`; add `tests/render-settings-page.test.tsx`

**Behaviour:**
- **Navigation:** a left nav on desktop and a section menu on mobile. Sections:
  - Profile (personal) or Account (hosted)
  - AI
  - Study
  - Tutor
  - Appearance
  - Knowledge graph
  - Keyboard
  - About
  - People (hosted owner)
- **AI section:**
  - "Connect your AI": key rows with a plain "Where do I get a key?" link per provider.
  - Subscriptions and Claude Code appear in personal mode only.
  - "Models": Tutor model (strong), Helper model (cheap), Images model (vision), each with a one-line description.
  - "Web search for the course designer"
  - "More options", closed by default: custom endpoint (personal), per-task models, cache retention.
- **Study section:** workout length (15/30/45/60), focus course (a select over your courses), "Bring back finished sections for review" toggle.
- **Tutor section:** what it may use (tool toggles), file access (personal only), how it teaches (prompts, under More options), memory (compaction).
- **About section:** the version, updates (desktop only), where your data lives (personal), "Source code" (`sourceUrl`), the licence.

- [ ] Failing render tests:
  - Hosted mode hides Subscriptions, Claude Code, Custom endpoint and File access, and shows Account.
  - Personal mode shows Profile and hides People.
  - Study saves through `PUT /api/settings/study`.
  - The nav has 8 entries for a hosted member and 9 for a hosted owner.
- [ ] Implement, test, take screenshots in light and dark, then commit "Settings: a clear settings page".

### Task 15: End-to-end verification and docs

- [ ] Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run hosting:build` (background). All must pass.
- [ ] Run hosted locally with a scratch `RENFY_DATA`: `RENFY_OWNER_EMAIL=owner@renfy.test`, `PORT=8080`, `HOST=127.0.0.1`, `node hosting/gateway.ts`. Then, in the in-app browser:
  - Owner sign-up and member invite and join.
  - Each person sees only their own courses.
  - Add the D2L library course.
  - The designer explains a missing key.
  - The Today workout.
  - Settings in both roles.
  - Record test credentials in `hosting/.env.example` comments only.
- [ ] Desktop: the owner's dev app still shows D2L progress unchanged (read-only check).
- [ ] Screenshots go to `~/Learning/redesign-preview/platform/`.
- [ ] Update `~/Learning/CLAUDE.md` and `~/Learning/d2l/START HERE.md`.
- [ ] Final commit.
