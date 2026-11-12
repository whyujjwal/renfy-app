# Renfy learning domain and data model inventory (read-only)

All paths are relative to `/Users/ujjwalraj/Developer/renfy/app`. The data root, called `<data>`, is `PATHS.data` in `config.ts:72`. It is `RENFY_DATA_DIR`, or `~/Learning/renfy-data/data` (`config.ts:35-58`), or `<repo>/data` under NODE_ENV=test. Every file is JSON written with tabs through `writeFileAtomicSync` (`src/store/atomic-write.ts`). There is no locking, so the last writer wins (`atomic-write.ts:10-12`).

## 1. Persisted entities

**1.1 Track (CourseDefinition)**
- Type is at `src/core/course.ts:81-100`. The parser `parseCourseDefinition` is at `course.ts:528-565`.
- Stored at `<data>/courses/<id>.json` (`src/store/courses.ts:36-38`). `id` matches `^[a-z0-9_-]{1,40}$`.
- Fields:
  - `id`: string
  - `code`: string, matching `^[A-Za-z][A-Za-z0-9]{0,11}$`. It prefixes session titles ("LA 1.1: Vectors") and is unique per learner via `uniqueCourseCode` (`course.ts:791`).
  - `title`: string, max 200
  - `url?`: http(s) string
  - `summary?`: string, max 1000
  - `goal?`: string, max 1000
  - `background?`: string, max 1000
  - `hoursPerWeek?`: number, greater than 0 and at most 80
  - `materials`: CourseMaterial[]
  - `sections`: CourseSection[], at least 1
  - `origin`: "book" | "designed" | "library" | "imported"
  - `createdAt?`: ISO string
  - `archived?`: true
- CourseMaterial (`course.ts:35-44`):
  - `id`: string, max 40, unique within the track
  - `title`: string, max 200
  - `author?`: string
  - `url`: http(s) string, required
  - `kind`: "book"|"course"|"video"|"article"|"docs"|"paper"|"exercises"|"other"
  - `free`: boolean
  - `why`: string, max 400
- CourseSection (`course.ts:47-76`, `parseSection` at `course.ts:488-525`). This is both lesson and problem; a section is a problem when `kind` is "problem".
  - `id`: string matching `^\d+(\.\d+)*$` ("1.3"), unique within the track
  - `chapter`: integer, 0 or more (0 means front matter). This is the unit number.
  - `chapterTitle`: string. It is denormalised onto each section and defaults to "Unit N". There is no unit table.
  - `title`: string, max 200
  - `isIntro`: boolean
  - `framework?`: string, max 40
  - `file?`: string, max 1000. This is a local absolute path to lesson material and is only used by D2L on the owner's Mac.
  - `url?`: string
  - `words`: number (reading words, 0 if unknown)
  - `minutes?`: integer, 1 to 600
  - `objectives?`: string[], at most 8, each at most 300
  - `where?`: string, max 400
  - `materialId?`: FK to a material id in the same track (validated)
  - `practice?`: string, max 600
  - `kind?`: "problem" (absent means lesson)
  - `difficulty?`: "easy"|"medium"|"hard"
- The hierarchy is track -> (chapter derived from sections) -> section. `buildCourseView` (`course.ts:694`) groups consecutive sections by `chapter` into chapters.
- Special case: the "d2l" track (`D2L_COURSE_ID`, `course.ts:24`) has no stored definition. Its sections are read from `~/Learning/d2l/sections.json` (`RENFY_COURSE_FILE` overrides it) in `src/store/course.ts`.
  - Its progress is at `<data>/course/d2l-progress.json`.
  - Its archived flag is at `<data>/course/d2l-meta.json` (`src/server/courses.ts:69-84`).
  - A rebuild should treat it as an ordinary library track. `courses/library/d2l.json` already has 189 sections.
- A course is created in one of four ways:
  - `addLibraryCourse` (`src/server/courses.ts:239`) copies a library template with a new id `<libraryId>-<4 random base36>`, a unique code, origin "library", and `createdAt`.
  - The course designer (see 1.2).
  - `importTrack` from pasted text (`src/core/track-import.ts`; limits `IMPORT_MAX_ITEMS=1000`, 200 KB, id prefix "imp-" plus 6 characters, ticked items start done).
  - The `d2l` book.

**1.2 CourseDesign record**
- Stored at `<data>/course-designs/<id>.json` (`src/store/course-designs.ts:12-83`).
- Fields:
  - `id` matching `^[a-z0-9_-]{1,40}$`
  - `status`: "running"|"ready"|"error"|"cancelled"|"accepted"
  - `input`: DesignInput {goal (3-300), why?, background?, hoursPerWeek?, haveMaterials?, preferences?} (`src/core/course-design.ts:19-30`)
  - `reviseCourseId?`
  - `feedback?`
  - `activity`: {at, text}[] (last 40)
  - `plan?`: CourseDefinition
  - `error?`
  - `createdAt`
  - `updatedAt`
  - `courseId?` (set on accept)
- Running designs are tracked in `globalThis.__renfyDesigns`.
- `MAX_PLAN_SECTIONS` is 80.

**1.3 Section progress (CourseProgress)**
- Type is at `course.ts:102-127` and the lenient parser at `course.ts:568-590`.
- Stored at `<data>/courses/<courseId>.progress.json` as `{version:1, sections:{[sectionId]:SectionProgress}}`. One file per track, keyed by section id.
- SectionProgress fields:
  - `done?`: true
  - `doneAt?`: ISO. A missing `doneAt` with `done` set means "imported as already done": it has no review schedule, strength 0, and `imported=true`.
  - `chatIds?`: string[] (teach sessions started for this section)
  - `reviews?`: ISO[] (start time of each spaced review)
  - `reviewChatIds?`: string[] (the practice chats of those reviews, same order)
  - `reviewResults?`: ReviewResult[] (same order as `reviews`)
  - `practiceChatIds?`: string[] (cool-down workouts)
  - `practices?`: ISO[] (start time of each workout)
  - `takeaway?`: string, max 500 (`TAKEAWAY_MAX`)
  - `takeawayAt?`: ISO
- ReviewResult (`src/core/study.ts:86`) is `null | {sure?: 1|2|3, verdict?: "got"|"shaky"|"lost", note?: string (max 200), early?: true}`.
  - `null` means the review predates results.
  - `sure` means Not sure, Fairly sure, Very sure, chosen before the review starts.
  - `verdict` is set later by the judge.
- The `reviews`, `reviewChatIds` and `reviewResults` arrays are parallel, so a Postgres design should use one `section_review` row per review.
- `applyCourseUpdate` (`course.ts:607-660`) rules:
  - `done:true` sets `done` and keeps the existing `doneAt` if already done.
  - `done:false` deletes `done`, `doneAt`, `reviews`, `reviewChatIds` and `reviewResults`. The takeaway, `chatIds` and `practice*` are kept.
  - A `reviewChatId` is only accepted when the section is done and the chat id is new. It appends `reviews=now`, and `reviewResults={sure?, early:true if today < dueOn}`. An undated section is never early.
  - A takeaway is trimmed to 500 characters. An empty one deletes `takeaway` and `takeawayAt`.
  - A `practiceChatId` that is new appends both `practiceChatIds` and `practices=now`.
- `applyReviewVerdict` (`course.ts:667`) only fills a result that has no verdict yet; it is immutable once set. A null verdict changes nothing.
- A session belongs to a section by an explicit id in the progress file (`chatIds`, `practiceChatIds`) or by title regex: `^<code> <id>(:| ·)` for teach chats, `Practice: <code> <id>:` for workouts, and `Review of <code> <id>:` for reviews (`course.ts:403-414`, `study-activity.ts:86-94`). D2L also matches a legacy "Dive into Deep Learning ... Section N" prompt title. A rebuild should store the section FK on the chat and drop the title matching.

**1.4 Chat session (ChatRecord)**
- Type is at `src/core/contracts/chat.ts:30-63` and the store at `src/store/chats.ts`. Stored at `<data>/chats/<id>.json`, one file per chat, with the whole message list inside. The id is `chat_<ms base36>_<8 hex>`.
- Fields:
  - `id`, `title`, `createdAt`, `updatedAt`
  - `kind?`: "teach"|"practice" (absent means teach)
  - `messages`: RenfyMessage[] (the agent's native transcript; `role` user|assistant|toolResult, each with a numeric `timestamp` in ms, `src/core/native-messages.ts`)
  - `imageSnapshots?`: Record<sha256, {mimeType, data (base64), width, height}>
  - `tree?`: PlanTree {nodes:{id,title,summary?}[], edges:{from,to}[], version} (`src/core/contracts/plan.ts`)
  - `turns?`: TurnUsage[] (per-turn token and cost log)
  - `extractions?`: ExtractionRunUsage[]
  - `settings?`: {model:{provider,id}, thinkingLevel}
  - `version` (= `CURRENT_CHAT_VERSION` 1)
- Derived, not stored (`chats.ts:96-126`): `messageCount`, `phase` (`phaseAt3Lh`), `pendingQuestion`, `pendingProblem`.
- `updatedAt` is only bumped by `saveMessages`. Rename, settings and tree changes do not bump it.
- Practice chats come in three flavours, all distinguished only by title. A "review" is "Review of <code> <id>: <title>". A "workout" is "Practice: ...". A lesson is a teach chat.

**1.5 Learning log entry**
- Type is at `src/core/learning-log.ts:29-41`. Stored in a single file `<data>/log/entries.json` as `{version:1, entries:[...]}` (`src/store/learning-log.ts`).
- Fields:
  - `id`: "l-" + 12 hex characters
  - `at`: ISO
  - `day`: "YYYY-MM-DD", the server-local day at creation
  - `kind`: read|watch|practice|build|other
  - `what`: string, max 200
  - `minutes?`: integer, 1 to 600 (`LOG_MINUTES_MAX`)
  - `trackId?`: FK to a track, validated at write time only
  - `takeaway?`: string, max 500
- Recall drills also write one: kind "practice", `what` "Recalled N takeaways", `minutes=2` (`src/server/recall.ts:50-62`).
- Entries whose validation fails are preserved on disk and hidden. A corrupt file is renamed to `entries.corrupt-<stamp>.json`.

**1.6 Recall card state**
- Type is at `src/core/recall.ts:24-36`. Stored at `<data>/recall/cards.json` as `{version:1, cards:[{key, step, due, lastAt}]}` (`src/store/recall.ts`).
- Fields:
  - `key`: `<trackId>:<sectionId>`
  - `step`: integer 0 to 5, an index into RECALL_STEPS
  - `due`: "YYYY-MM-DD"
  - `lastAt`: ISO
- Only answered cards are stored. Unanswered cards are derived from section takeaways. Log-entry takeaways are never cards.
- `pruneRecall` drops cards whose takeaway is gone.

**1.7 Week reflection**
- Stored at `<data>/reflections/<YYYY-MM-DD of Monday>.json` as `{version:1, week, text, updatedAt}` (`src/store/reflections.ts`). `text` is max 2000 characters (`REFLECTION_MAX`). An empty text deletes the file.

**1.8 Profile settings and public profile**
- `ProfileSettings` is at `src/core/profile.ts:224-236`. Stored at `<data>/profile/settings.json`.
- Fields:
  - `name` (max 60)
  - `bio` (max 140)
  - `public`: boolean
  - `hide`: ProfileBlock[] drawn from topics|calibration|tracks|map|takeaways|calendar
  - `hiddenTracks`: trackId[]
  - `sharedTakeaways`: `${trackId}:${sectionId}`[] (lists capped at 500 entries, items at 200 characters)
- The derived `PublicProfile` is published to `<data>/profile/public.json` (`profile.ts:273-287`).
  - It is only written when hosted, `public` is on, and a name is set. Otherwise the file is removed.
  - It is rebuilt by `republishProfile()`, which is called after every progress, log or course mutation (`src/server/profile.ts:107`).
  - Caps: `PUBLIC_TOPICS_MAX=12`, `PUBLIC_TAKEAWAYS_MAX=10`, `PUBLIC_TRACKS_MAX=50`, `PUBLIC_TEXT_MAX=200`.

**1.9 User settings (one global record)**
- Stored at `<data>/settings.json` (`src/store/settings.ts`). The type is `UserSettings` (`src/core/settings.ts:507-523`) and the sanitizer is `sanitizeUserSettings`. Unknown top-level keys are preserved.
- The learning-relevant part is `study` (`StudySettings`, `settings.ts:493-502`):
  - `workoutMinutes` in {15,30,45,60}, default 30
  - `focusCourseId?`
  - `reviews: boolean`, default true
  - `weeklyHours` in {2,3,5,7,10,15}, default 5
  - `learnerName?` (max `LEARNER_NAME_MAX`, whitespace collapsed)
- Other sections are `general`, `dictation`, `claudeCode`, `agent` (including `fileAccess` {restricted, folders[]}), `models` (strong/cheap/vision slots), `customProvider`, `appearance`, `graph`, `compaction` (default threshold 150000). These are per-user config.
- The factory defaults are `FACTORY_SETTINGS` (`settings.ts:550-565`).

**1.10 Knowledge graph**
- Types are in `src/core/contracts/graph.ts` and the append-only JSONL store is `src/store/graph.ts`. The directory is `<data>/graph/`, and `graph/format.json` holds `{version:1}`.
- `nodes.jsonl` holds GraphNode lines:
  - `id` "n_..."
  - `name`
  - `statement`
  - `aliases`: string[]
  - `createdAt`
  - `provenance`: {chatId, messageId}[]
  - Several lines can share an id. The first line defines the node; later lines are link-appends that union aliases and provenance.
- `chains.jsonl` holds GraphChain lines:
  - `id` "arg_..."
  - `premises`: node id[] (at least 1)
  - `conclusion`: node id
  - `provenance`
  - `createdAt`
  - Readers merge lines by (premises, conclusion).
  - **Edges are not stored.** They are derived: premise -> implication node (id = chain id) -> conclusion (`src/core/graph.ts`, `GraphEdge{from,to}`).
- `sessions.jsonl` holds SessionCheckpoint {chatId, foldedAt}.
- `coverage.jsonl` holds CoverageEntry {chatId, fp (sha256 of the message's view), tokens, foldedAt}.
- `sources.json` is a map of NotesSource {id "src_"+hash(filePath), filePath, importedAt, contentFp?, extractions?: ExtractionRunUsage[]}.
- `source-organization.json` holds source folder/tag organisation (`src/core/source-organization.ts`).
- `positions.json` is {positions:{[nodeId]:{x,y}}, updatedAt}, rebuildable layout data.
- `render-settings.json` holds graph render settings (`src/core/render-settings.ts`).
- Clusters (`src/core/clusters.ts`, `session-clusters.ts`) are derived.
- Graph provenance points at chat ids and message ids. It is not linked to tracks or sections.

**1.11 Other persisted records**
- Background job: `<data>/jobs/<id>.json` (`src/store/jobs.ts`, type `JobRecord` in `contracts/jobs.ts`). Fields are id `job_...`, `kind` research|demo|visual|pdf, `chatId`, `toolCallId` (the dedup key), `input?`, `delivery?` {kind result|abort, status pending|delivered}, `status` running|done|error, `activity`, `createdAt`, `updatedAt`, `result?`, `error?`, `usage?`.
- Prompt overrides: `<data>/prompts/**` (`src/store/prompt-overrides.ts`).
- Secrets: `auth.json` (0600) and `chatgpt-/github-copilot-/xai-credentials.json` beside the data directory (`config.ts:198`). These are BYOK keys; do not copy them into Postgres tables.
- Hosted spend ledger and entitlement file, via `hosting/ledger.ts` and `plans.ts`. Plans are trial|steady|daily|own_key|unlimited, with default dollar budgets 3/10/20.
- Debug recordings at `<data>/debug/`.

## 2. Library track JSON

- There are 11 files in `courses/library/`. The columns are id, code, sections, whether any section is `kind=problem`, and the material count.

| File | id | code | sections | problem sections | materials |
|---|---|---|---|---|---|
| algos | algos | ALGO | 33 | 33 | 1 |
| calculus | calculus | CALC | 11 | 0 | 1 |
| d2l | d2l | D2L | 189 | 0 | 1 |
| econ | econ | ECON | 124 | 0 | 1 |
| git | git | GIT | 22 | 0 | 1 |
| js | js | JS | 22 | 0 | 1 |
| linalg | linalg | LINALG | 17 | 0 | 1 |
| ml | ml | ML | 85 | 0 | 1 |
| python | python | PY | 24 | 0 | 1 |
| sql | sql | SQL | 22 | 0 | 1 |
| stats | stats | STATS | 18 | 0 | 1 |

- That totals 567 sections.
- The loader is `src/server/courses.ts:11-61`. The files are statically imported into the bundle and parsed with `parseCourseDefinition`.
- Top-level keys: `id`, `code`, `title`, `url`, `summary`, `origin:"library"`, `materials[]`, `sections[]`. There is no `createdAt`.
- `LibraryEntry` (`src/core/course-library.ts`) gives hours = max(1, round(sum(section minutes, else words/200) / 60)).

Trimmed example (algos.json):
```json
{"id":"algos","code":"ALGO","title":"Classic algorithm problems","url":"https://leetcode.com/problemset/","origin":"library",
 "summary":"For anyone preparing for coding interviews...",
 "materials":[{"id":"leetcode","title":"LeetCode problem set","url":"https://leetcode.com/problemset/","kind":"exercises","free":true,"why":"A public library of..."}],
 "sections":[{"id":"1.1","chapter":1,"chapterTitle":"Arrays and hash maps","title":"Contains Duplicate","isIntro":false,
   "url":"https://leetcode.com/problems/contains-duplicate/","words":0,"minutes":15,"materialId":"leetcode","kind":"problem","difficulty":"easy"}]}
```
A lesson section (python.json) looks like `{"id":"1.1","chapter":1,"chapterTitle":"Whetting Your Appetite","title":"Why Python...","isIntro":false,"framework":"Python","url":"https://docs.python.org/3/tutorial/appetite.html","words":736,"where":"The whole chapter","materialId":"tutorial"}`. Lesson sections use `words` and `where`; problem sections use `minutes`, `kind` and `difficulty`.

## 3. Key algorithms and constants

**Dates.** A "day" is a server-local YYYY-MM-DD string produced by `localDay` (`src/core/study.ts:11`), which uses `Date.getFullYear` and similar. Weeks start on Monday (`weekStartOf`, `week-review.ts:99`).

**Spaced review ladder** (`study.ts:81-129`)
- `REVIEW_INTERVAL_DAYS = [1,3,7,14,30,60]` and `REVIEW_STEPS = 6`.
- `reviewState(doneAt, reviews, results, today)` returns null if `doneAt` is missing. It starts at step 0 and walks the reviews in order:
  - A `null` result adds 1.
  - `early:true` adds nothing (and it does not count toward "latest").
  - verdict "got" adds 1.
  - verdict "lost" subtracts 1.
  - "shaky" and a result with no verdict change nothing.
  - The step is clamped to 0 to 6 after each review.
- At step 6, `dueOn = null` and `due = false`.
- Otherwise `from` is the local day of the latest non-early review, or `doneAt` if there is none. `dueOn = from + 1 day` if the latest verdict was "lost", else `from + REVIEW_INTERVAL_DAYS[step]`. `due = dueOn <= today`.
- Note the bug-like quirk: `latest` is set even for an early review with no verdict. The `return` inside `forEach` skips only the `latest` assignment for early results, so early reviews do not move the baseline.
- Reviews are run as a practice chat. `sure` is chosen before the review starts. The verdict comes from an LLM judge when the learner closes the review.
- Review judge rules (`src/core/review-judge.ts`, `src/server/review-judge.ts`):
  - Keeps the last 60 turns, each cut to 2000 characters, with a 45 second timeout.
  - Reply format is `VERDICT: got|shaky|lost` then `WHY: <up to 200 characters>`.
  - If the model is unavailable or the reply is unparsable, the review closes with no verdict.

**Daily workout / Today's three sets** (`src/core/workout.ts`, `today-sets.ts`)
- Constants: `REVIEW_MINUTES = 5`, `PRACTICE_MINUTES = 10`, `MAX_PROBLEMS = 3`.
- **Warm up** (flashcards):
  - It is only built if `study.reviews` is true.
  - It takes due sections from all non-archived, available tracks, sorted by `review.dueOn` ascending (most overdue first).
  - The cap is `max(1, floor(workoutMinutes / 3 / 5))`. With the 15/30/45/60 options that is 1/2/3/4 reviews.
  - `minutes = items * 5`, and `more` is the number left over.
  - `done` is true if any section has `lastReviewOn === today`.
  - When the set is "rest", the line says "reviews are off" if the setting is off, "nothing due today" if nothing is due, or "done today".
- **Main set** ("Learn", or "Solve" for a problem):
  - Course order is the focus course first (`study.focusCourseId`), then the rest by most recent activity (latest of session `updatedAt`, practice `updatedAt`, `doneAt`).
  - For each course, the section is the open lesson (not done, with at least one teach session, newest session first), else `course.next` (the first section not done). It takes the first course that has one.
  - `minutes = section.minutes`.
  - `done = a section of that course was ticked done today OR a session of that section was updated today`.
  - For a problem section, `more` holds up to `MAX_PROBLEMS-1 = 2` later, not-done problem sections in order. They are added only while `s.minutes <= workoutMinutes - warmup.minutes - 10 - next.minutes`, and the loop stops at the first one that does not fit.
- **Cool-down** ("Practise"):
  - The target is the section with the latest of (newest teach session `updatedAt`, `doneAt`) across all active courses.
  - It is a fixed 10 minutes, and `done = any practice session updated today`.
  - It is null if nothing has been studied yet, in which case the line reads "after your first lesson".
- `Workout.minutes = warmup.minutes + main.minutes + cooldown.minutes`.
- Set states:
  - A set with something to do is "todo". The first todo becomes "now", and later ones become "next".
  - Finished sets are "done"; empty ones are "rest".
  - `allDone` is true when nothing is "now" and at least one set is "done".
  - With no courses, `sets` is empty.
  - `defaultSet` returns the current set, else the main set if it is not "rest", else the first.
- Minutes text is "about N minute(s)".

**Streak and study days** (`study.ts:35-50`)
- A study day is any local day with at least one learner action. Actions come from `collectStudyActivity` (`src/server/study-activity.ts`):
  - Each user or toolResult message timestamp in chats updated within the last 365 days.
  - Each section `doneAt`.
  - Each review start and practice start.
  - Each log entry `at`.
- `current` counts consecutive days ending today, or ending yesterday if today is empty.
- `longest` is the longest run.
- `lastSevenDays` counts the days studied in the last 7 days, today included.
- On Today, `counts.studyDays` is the total number of days with activity.

**Time estimate** (`src/core/study-time.ts`)
- Per chat per local day: the first learner or tool message gives 2 minutes (`FIRST_MESSAGE_MINUTES`).
- Each later message adds the gap in minutes, capped at 10 (`GAP_CAP_MINUTES`).
- A day counts only if it contains a user or toolResult message. The result is rounded.
- Log entry minutes are added on top. Ticks and other actions add no minutes.
- `weekMinutes` sums the 7 days ending today.

**Weekly goal and Today's week numbers**
- `goalMinutes = weeklyHours * 60`, with a default of 5 hours (`src/core/today.ts:115`).
- On Progress, `week.days = streak.lastSevenDays`.

**Week in review** (`src/core/week-review.ts`)
- The week is Monday to Sunday and is never later than the current week.
- `minutes` is the sum of session minutes and log minutes that fall in the week.
- `studyDays` is the number of days studied.
- `goalMinutes = round(weeklyHours * 60)` and `goalPct = round(minutes / goalMinutes * 100)`.
- `empty = studyDays === 0 && minutes === 0 && no groups`.
- "Slipping" is only shown for this week and last week (`QUIET_DAYS = 7`).
  - A track with `dueReviews > 0` gives a "reviews" entry.
  - A track that is unfinished and has had no activity for 7 or more days gives a "quiet" entry. Activity is the latest of session/tick/log.

**Progress page** (`src/core/progress.ts`)
- Calendar shade (`studyLevel`):
  - 0 if the day was not studied.
  - 4 for 90 or more minutes.
  - 3 for 45 to 89.
  - 2 for 20 to 44.
  - Otherwise 1, including any study with no time.
- The calendar is 26 Monday-first weeks, and the timeline covers 30 days.
- Per-track pace and finish estimate:
  - Window: the last 28 days (`since = today - 27`).
  - Each day counts at most `PACE_DAY_CAP = 5` finished sections.
  - `pacePerWeek = sum / 4`.
  - `weeksToFinish = ceil(remaining / pacePerWeek)`, and it is null if it exceeds 104 weeks.
  - Wording: "About N weeks to go at this pace".
  - The pace line is "about N sections a week lately" when the pace is at least 1 per week. Below that it says "N in the last 4 weeks".
  - The nudge "No study in N weeks" shows when the track is unfinished and quiet for 14 or more days.
- Track "minutes left" is the sum of `minutes` for sections that are not done.
  - Section `minutes = section.minutes ?? max(1, round(words/200))` (`course.ts:294`).

**Strength and "Fading"** (`src/core/profile.ts`)
- A topic is a chapter of a track (id `${trackId}:${chapter}`).
- Section strength (`profile.ts:60`):
  - 0 if the section is not done or is imported.
  - Otherwise `7 * review.step / (10 * 6) + (worked ? 0.3 : 0)`, which means up to 0.7 from the ladder step and 0.3 for having worked on it.
  - `worked` is true if any teach or practice session is attached.
- Topic strength is the average over all sections in the chapter. A topic is only built if at least one section is done and some strength is above 0.
- A section is overdue if `today > dueOn + 7 days` (`OVERDUE_AFTER_DAYS = 7`).
- Topic label:
  - "just-started" if `finished < sections / 4` and `finished < 3`.
  - Else "fading" if `overdue >= finished / 3`.
  - Else "solid" if `strength >= 0.6`.
  - Else "building".
- `fadesOn` is the `ceil(finished/3)`-th smallest value of `(dueOn + 8 days)` over finished sections (so `dueOn + 7 + 1`). `labelOn` flips the label to "fading" on or after that date, unless it is "just-started".
- `marker` is the average of each section's latest `sure` value, with 1->0.33, 2->0.66, 3->1. It needs at least 3 answered sections, otherwise null. Rounded to 2 decimals.
- Calibration (`profile.ts:75`): it only counts results with `sure === 3` and a verdict. It needs at least `CALIBRATION_MIN = 10` such results. `n = round(10 * got / count)`. The prefix is "Well calibrated" if n is 8 or more, "Fairly well calibrated" if 5 or more, otherwise "Often surer than the results".
- Profile extras:
  - `hoursPerWeek = minutes over the last 28 days / 4 / 60`.
  - The calendar shows 182 days, and level is 2 if the progress level is 3 or more, else 1.
  - "Showed up N of the last 21 days."

**Recall drill** (`src/core/recall.ts`)
- `RECALL_STEPS = [1,3,7,14,30,60]`, `RECALL_DRILL_MAX = 10`, `RECALL_DRILL_MINUTES = 2`.
- Each section takeaway is a card with key `trackId:sectionId`. The text is the takeaway as it reads now.
- Unanswered card: `due = localDay(takeawayAt ?? doneAt) + 1 day`, or today if no time is known. Answered cards use the stored `due`.
- `overdue = days(today - due)`.
- Drill selection is `dueCards`: cards with `overdue >= 0`, sorted by `overdue` descending then `key` ascending, first 10.
- Answer "had": `step = min(step+1, 5)`. Answer "not-yet": `step = 0`. New `due = today + RECALL_STEPS[step]`, and `lastAt = now`.
- In the drill, a "not-yet" card is requeued once at the end of the queue, and only the first answer is recorded. `dueCount` is uncapped and is the number Today shows.
- A finished drill is credited as a 2-minute log entry (see 1.5).

## 4. Pure logic vs filesystem or Next

**Pure, portable as-is** (no `node:`, no env, no fs):
- Core: `course.ts`, `study.ts`, `study-time.ts`, `workout.ts`, `today.ts`, `today-sets.ts`, `recall.ts`, `notebook.ts`, `learning-log.ts`, `progress.ts`, `week-review.ts`, `profile.ts`, `course-library.ts`, `review-judge.ts`, `track-import.ts`, `course-design.ts` (uses `typebox`), `clusters.ts`, `session-clusters.ts`, `phases.ts`, `native-messages.ts`, `plan-tree.ts`, `contracts/*`, `source-organization.ts`, `render-settings.ts`, `events.ts`.
- A grep of `src/core` for `node:`, `process.env`, `next`, `react`, `config` and imports from store, server or agent found these files:
  - `graph.ts` imports `node:crypto` for `randomBytes`; this is harmless. Its `GraphDeps` port is injected.
  - `settings.ts` only has a type import of `ModelRole` from `config.ts`.
  - `settings-resolution.ts`, `coverage.ts` and `auth-env.ts` also matched; `auth-env.ts` is env-specific.
- Caveats on the "pure" modules:
  - `localDay`, `addDays` and `weekStartOf` use the host's local timezone. They are deterministic only given a fixed server TZ.
  - `buildTodayView` and the date labels use `toLocaleDateString("en-GB")`.
  - The view builders take the whole `CourseView[]` and recompute every section view. That is O(all sections) per request.

**Tied to filesystem, process or Next:**
- `src/store/*` (all fs).
- `src/server/*`: the composition files `courses.ts`, `study-activity.ts`, `today.ts`, `progress.ts`, `week.ts`, `recall.ts`, `learning-log.ts`, `profile.ts`, `review-judge.ts`, `course-designs.ts`, `stores.ts`. They call the stores directly, for example `readCourseProgressFor` and `readLogEntries`.
- `app/api/**/route.ts`: each is a thin wrapper over a server function. Two things to carry over:
  - The set of routes for the learning domain:
    - `/api/courses` (list, add library)
    - `/api/courses/[id]` (GET view, PUT progress update, PATCH rename or archive, DELETE)
    - `/api/courses/[id]/reviews` (POST finish review)
    - `/api/courses/import`
    - `/api/courses/designs[...]` (including accept)
    - `/api/progress`
    - `/api/week` (GET, PUT reflection)
    - `/api/log` and `/api/log/[id]`
    - `/api/recall` (GET, POST answer or finish)
    - `/api/profile`
    - `/api/settings` and `/api/settings/[section]`
    - `/api/chats...`
    - `/api/graph...`
    - `/api/activity`
    - `/api/events`
  - Input validation lives in `src/server/courses.ts` (`updateCourseById`, `editCourse`, `importTrack`), not in the routes.

## 5. Multi-user-hostile elements a Postgres rebuild must replace

1. **Global data root.** `PATHS`, `LEDGER_FILES`, `SETTINGS_FILE`, `SOURCES_FILE` and `AUTH_FILE` are module-level constants (`config.ts`). Every store reads them, and there is no user parameter. Only course, recall, log, profile and reflection stores accept a `root` argument, and this exists for tests.
2. **Absolute and home-directory paths.**
   - D2L is read from `~/Learning/d2l/sections.json`, and sections carry `file` paths (absolute).
   - The data root is `~/Learning/renfy-data`.
   - Graph `NotesSource.filePath` is a local path, and sources are deterministic hashes of that path.
   - `agent.fileAccess.folders` is a list of local folders.
   - The agent's file tools (`src/agent/tools/read.ts`, `ls`, `find`, `grep`, `pdf-read`) read the learner's filesystem.
3. **Process-global singletons on `globalThis`.**
   - The event bus (`src/core/events.ts`, SSE at `/api/events`) is in-process.
   - The chat stamp cache `__renfyChatStamps` (`study-activity.ts:39`) is keyed only by chat id.
   - Running designs: `__renfyDesigns`. Turn liveness: `src/server/turn-liveness.ts`. Live Claude Code processes, subscriptions bridge, jobs runner and `bg-llm-semaphore` also keep process state.
4. **No locking and read-modify-write everywhere.** `applyCourseUpdate`, log updates, recall answers, `appendLine` on JSONL ledgers and `saveMessages` all read, mutate and rewrite. They rely on single-threaded sync fs; two requests or processes lose writes. Graph ledgers append without any lock.
5. **Whole-file shapes that need normalising.**
   - Progress is one file per track holding every section's parallel arrays.
   - All log entries are one file. All sources are one map file.
   - A chat's messages, usage and image snapshots are one JSON blob, rewritten on every turn.
   - A graph node can span several JSONL lines that readers merge.
6. **Title-based and string-key linking.**
   - Sessions are linked to sections by title regex.
   - Notebook and recall use composite string ids (`trackId:sectionId`, `log:<id>`).
   - A log entry's `trackId` and graph provenance `chatId` are never enforced; a deleted track just drops the link.
   - Deleting a track or chat requires cascade choreography done in the route (`src/core/graph-deletion.ts`), not in the store.
7. **Single-learner settings.** `study.*` and `learnerName`, profile settings, and model slots are one global record. `readSettings` is called in `profile.ts` for `learnerName`.
8. **Hosted mode today is process-per-user.** `hosting/` has `gateway.ts`, `spawner.ts`, `accounts.ts`, `session.ts` and `plans.ts`. The gateway spawns one Renfy process per account with `RENFY_ENTITLEMENT_FILE`, the spend ledger is a file (`hosting/ledger.ts`, `src/server/budget.ts`), and the public profile is a file the gateway serves. This is the only existing multi-user layer and it is replaced wholesale by a shared-DB model.
9. **Time zone.** All "days" use the server's local time. A multi-user app needs a per-user time zone stored on the user and passed into `localDay`, `streakSummary` and the week and review functions. These functions all take `today` or `now` as arguments, so they port cleanly once a per-user "today" is supplied.
10. **Derived values that should not be stored.** Review step and `dueOn`, strength, topic label, streak, week minutes, recall `overdue` and graph edges are all computed from the stored facts. Store only the facts: section progress, review events, recall `step` and `due`, takeaways, log entries.
11. **Library content.** The 11 library tracks are bundle-static JSON. A rebuild should either seed them into track and section tables per tenant, or reference a shared template and copy on "add". This mirrors `addLibraryCourse` (a deep copy with a new id and unique code).
