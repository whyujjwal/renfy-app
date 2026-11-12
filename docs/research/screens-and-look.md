# Renfy: screen, flow and visual-language inventory (read-only)

Repo: /Users/ujjwalraj/Developer/renfy/app. All paths below are relative to it. Key design docs:
- `docs/superpowers/specs/2026-11-10-mind-gym-redesign.md` (the look)
- `.superpowers/sdd/2026-11-10-mind-gym/agent-guide.md` (hard rules for building pages)
- `docs/superpowers/specs/` also holds learning-centre, platform, coach and public-profile specs
- `docs/teaching-methodology.md` (tutor theory)

**Stale-doc warning:** the mind-gym spec says the logo is a "one-eyed R". The coach spec and `components/gym/logo-art.ts:1-30` say it was replaced on 2026-11-10 by a flat post-and-ball lowercase "r" (`LOGO`: post rect 19x52, ball r=15, colour `#2f5bff`, "no mascots"). Trust the code.

## 1. Screens (routes)

The app is a server-rendered shell: `app/layout.tsx:36-59` wraps everything in AppShell, which is a sidebar plus a rounded "page panel". Every page is `force-dynamic` and re-reads server state per visit. Frame for every page: `TopBar` (`components/top-bar.tsx`) plus a scrolling `main` with `rf-page mx-auto max-w-[72rem] px-4 pb-12 sm:px-6`.

**`/` Today** (`app/page.tsx`, `components/today-view.tsx`, 694 lines)
- Data: `todayView()` and `welcomeData()` server-side. Client calls are `POST /api/chats`, `PUT /api/courses/:id` (start or tick a section), `/api/log`, and `/api/platform` for the budget meter.
- Sections top to bottom:
  - **Stage** (`WorkoutStage`, :354): date or greeting line ("Good morning, Maya. Tuesday 10 November", computed in the browser, :291), title "Today's workout", one sentence ("About 45 minutes today" or "Done for today. <streak>"). Beside it are the **3-set rack** (cards, book or cube, dumbbell). A set panel for Warm up, Learn/Solve or Practise sits left. A "Log learning" button is pinned top right.
  - Optional recall banner (`RecallEntry` :504, "N takeaways to recall, about 2 minutes").
  - Three columns: **This week** (7 kettlebells, a goal sentence plus bar, a streak line, and a hosted-only tutoring meter), **Your tracks** (rows with object, bar, "Next: …"), and **Pick up where you left off / Recent**.
- Primary action: "Start lesson" / "Solve with the tutor" (:216), or "Continue lesson" if a session is open.
- Secondary actions on the main set: "Open problem" (external link), "Mark as read / done / solved" (opens an inline takeaway field, :77), and "Then, if you have time" (extra problems).
- Empty states:
  - No tracks: `WelcomeFlow` with `skipHello`, or `FirstTrackStage` (:321).
  - No reviews: "Nothing to review today" / "Reviews are off" (:122).
  - Finished everything: "Add a track" (:177).
  - Practice before any lesson: "Practice comes after a lesson".
- Reviews first open the `SureAsk` modal.

**`/welcome`** (`components/welcome/welcome-flow.tsx`, 457 lines). Same flow as first-run, usable any time.
- Data: `welcomeData()` (name, ready-made shelf, `configured`, `workoutMinutes`, `hosted`). Calls `POST /api/courses {libraryId}`, `GET/PUT /api/settings/study`, and `/hosting-api/me` for the account name.

**`/tracks`** (`components/courses-view.tsx`, 265 lines)
- Data: `courseSummaries()` and `libraryToAdd()`. Calls `POST /api/courses {libraryId}` and `PATCH /api/courses/:id {archived}`.
- Sections: stage "Your tracks" (up to 3 objects, "Add a track" plus "Import a list"), a tile grid (object, bar, "n of m", "n reviews due", "Next: …"), "Ready-made tracks" with Add buttons, and a collapsed "Archived (n)" list with "Bring back".
- Empty state: "No tracks yet. Tell Renfy what you want to learn…".

**`/tracks/[id]`** (`components/course-view.tsx`, 821 lines)
- Data: `courseView()` or `courseViewById()`. Calls `PUT /api/courses/:id` (tick, takeaway), `PATCH` (rename, archive), `DELETE`.
- Sections:
  - Stage: authors, title, a progress line, the **next section** (heading, context, objectives, buttons "Start lesson", "Continue lesson", "Open material", "Mark as read"), and a takeaway field after a tick.
  - `BookStrip` (chapter progress strip).
  - Aside: Due for review (`ReviewList`), About, Materials.
  - Chapters or Units accordion (`<details>`): rows with a done box, per-row Start, Open or Review, difficulty chip, external link, and italic takeaway with Edit.
  - "This track" options: Rename, Archive, Delete, and "Change the plan" for designed tracks.
- Problem tracks swap the wording to "Solve", "Mark as solved", "Open problem" and "Units".
- Empty states: D2L with no readable contents shows `course-unavailable` (:477). A finished track shows "You've read the whole book / solved every problem".

**`/tracks/new`** (`components/course-designer.tsx`, 564 lines). Query params `?revise=<id>` and `?design=<id>`.
- Data: `POST /api/courses/designs`, polling `GET /api/courses/designs/:id` every 1.5s, `POST …/accept`, `DELETE`.
- Four phases (`DesignerPhase`, :25):
  - form (goal, why, what you already know, hours a week 2/4/6/10, links, preferred material)
  - working (a live activity list)
  - review (title, "What you will use", "The plan", feedback textarea, Revise, "Start" button, Start over)
  - failed ("Try again")
- The page address stores the design id so a reload resumes it.

**`/tracks/import`** (`components/track-import.tsx`)
- A textarea with a markdown, checkbox, `Title - URL` or difficulty-word parser (`src/core/track-import.ts`) runs in the browser, so the preview needs no server.
- Controls: kind radio ("Problems to solve" or "Things to study"), a name, a live preview ("3 units, 42 items"), and "Create track". Calls `POST /api/courses/import`; the text limit is 200 KB.

**`/chat/[id]`** (the lesson, `components/chat.tsx`, 2494 lines; `app/chat/[id]/page.tsx`)
- Data: `getChat()` with native messages. Live calls are `POST /api/chat`, `GET /api/chats/:id/stream`, `/api/chats/:id/lesson?facts=1`, `/api/jobs?chatId`, `/api/activity`, `/api/models`, `/api/courses/:id/reviews`, and `/api/progress`.
- Content, top to bottom:
  - Top bar with a renameable title, phase chip (probe, plan, teach), Plan button, and Find.
  - **Lesson bar** (`components/lesson-bar.tsx`, below).
  - Transcript: teaching prose, tool cards, plan DAG, demo iframe, visual SVG, image cards, and thinking blocks.
  - Bottom dock, which is either the composer or a question dock or practice dock.
  - Stats row (context, cost, model).

**`/chat/new`** (`components/new-session.tsx`). A draft with no session until the first send. `?mode=practice`.

**`/recall`** (`components/recall-view.tsx`, 344 lines)
- Data: `GET/POST /api/recall`.
- Sections: stage "Recall" (the cards picture), a thin progress line, and one card.
- The card asks "What did you take away from <source>?". "Show my takeaway" (Space) reveals the saved line, then "Not yet" (1 or left arrow) or "Had it" (2 or right arrow).
- Summary: "That is the set", "Counted as two minutes of study today". Empty states: "No takeaways yet." and "Nothing to recall right now."
- Rules (`src/core/recall.ts`): max 10 cards, steps 1/3/7/14/30/60 days, no AI.

**`/notebook`** (`components/notebook-view.tsx`)
- Data: `notebookView()`, `profileSettings().sharedTakeaways`, `PUT /api/profile`, `GET /api/export/notebook` (Markdown download).
- Sections: stage with the notebook picture and "Download as Markdown", search box, track chips, then month-grouped takeaways (sticky month label). Each has a "Share on my profile" toggle.
- Empty state: "Nothing here yet… Go to today's workout".

**`/progress`** (`components/progress-view.tsx`, 350 lines)
- Data: `progressView()`. Calls `DELETE /api/log/:id`, and Log edit.
- Sections: stage (streak sentence, "Log learning", stopwatch), This week (kettlebells, sentence, bar, link to "This week in review"), Tracks (pace and finish estimate rows), "The last 26 weeks" calendar (4 blue shades), and "The last 30 days" timeline with a "Takeaways only" switch and Edit/Delete on log entries.
- Empty state: "Nothing here yet" at :234.

**`/week`** (`components/week-review-view.tsx`; `?of=YYYY-MM-DD`)
- Data: `GET/PUT /api/week`.
- Sections: prev/next week nav, "The seven days", "What you finished" (by track), "What you wrote down", "What is slipping", a reflection textarea ("What worked, and what will you change next week?", Save), and "Copy as text".

**`/profile`** (`components/profile-view.tsx`; `profileView()`)
- Private view of the public page. Sections:
  - Header (name, bio, "Training here since …", "Showed up D of the last 21 days").
  - "What I know, and how well it has stuck" (topic bars with a confidence marker and labels Just started / Building / Solid / Fading, plus the calibration sentence).
  - "In the gym right now".
  - "My map" (dots).
  - "In my own words".
  - "Showing up" (26-week calendar).
- Desktop shows "Publishing your profile needs hosted Renfy". The public `/@name` is plain HTML served by the gateway (`hosting/profile-page.ts`, rate-limited, `noindex`).

**`/graph`** (`components/home.tsx` plus `graph-view.tsx`, 1700 lines). The knowledge graph canvas (Canvas 2D), with a draft composer for new teach or practice sessions, an import queue, and a "chains" list view when rendering is off.

**`/settings/[[...section]]`** (`components/settings/settings-page.tsx`). Left nav on desktop, a menu on a phone. Sections (`settings-nav.ts:12-26`):

| Section | Contents |
| --- | --- |
| Account (hosted) | name, password, sign out |
| AI | connect a key, subscriptions, Claude Code, Models (strong/cheap/vision), web search key, custom endpoint, thinking and caching, dictation |
| Study | your name, workout length 15/30/45/60, focus track, weekly hours 2/3/5/7/10/15, reviews on/off |
| Profile | display name, bio, address, public switch, per-block switches, per-track switches |
| Tutor | tools, graph tools, quiz mechanics, file access, search, memory length, editable prompts |
| Appearance | light/dark/system, background hex, reading font and size, heading weight, bold and italic colours |
| Knowledge graph | extraction on/off, rendering on/off, extraction threshold |
| Your data | backup download, notebook download |
| Keyboard | rebind |
| About | version, update, source, licence |
| People (hosted owner) | invites, members, plans |

**Other overlays**
- Quick search (`components/quick-search.tsx`, Mod+J; `GET /api/quick-search`).
- Log learning dialog (`components/log-dialog.tsx`: what, kind Read/Watched/Practised/Built/Other, minutes chips 10/20/30/45/60/90, track, takeaway).
- `SureAsk` (Not sure / Fairly sure / Very sure / Skip).
- `SetCompleteDialog`.
- Setup dialog for model connection.

**Hosted-only gateway pages** (`hosting/`): landing, pricing, `/auth/sign-in`, `/auth/join`, `/auth/request-invite`, `/auth/reset`, and `/@name`.

## 2. Flows

**First run.** Today with no tracks shows the welcome panel (`welcome-flow.tsx`):
1. Hello: name (optional).
2. Pick your first track from the shelf. Colours rotate, and there is "Plan a track for me" or "Import a list".
3. Workout length (15/30/45/60 buttons).
4. The finish button reads "Start my first lesson", or "Connect an AI" if no model is configured. `finishWelcome()` adds the track, saves study settings, then starts the first lesson.

**Today to lesson to next set.**
1. Pick a set on the rack; the default is the first not-done set.
2. "Start lesson" runs `startCourseLesson` (`course-actions.ts:57`): create a chat, stash the opening prompt, attach the session to the section, then navigate to `/chat/:id`.
3. The tutor probes the learner's level (quiz and ask docks, "Your thinking" field).
4. A plan DAG appears. The learner replies naturally, then teaching starts. Each step is followed by a graded check (quiz or explain, with a confidence slider). Practice sessions use `problem` and `conclude`.
5. The **lesson bar** (`lesson-bar.tsx:174`) shows a book icon, track / section, "Set n of 3", and "Finish section".
6. Finish opens an inline takeaway input (Save or Skip), `PUT` ticks the section, then `SetCompleteDialog` opens: a 3D piece, title, sentence, takeaway, week row, streak, "Next set: Practise" or "Back to today", and "Keep going here".
7. The next set starts practice directly, or navigates home. Today's rack then plays a tick animation (sessionStorage flag, `just-finished.ts`).

**Practice.**
- Start practice: a `kind: "practice"` chat with the dumbbell.
- The practice dock replaces the composer; the learner types "Your thinking" (Enter sends), and the agent responds.
- "Next problem" appears in the pause. "Finish practice" in the bar opens Set complete.

**Reviews.**
1. Today's warm-up, a track page row, or the "Due for review" list shows "Start review".
2. `SureAsk` records how sure the learner is.
3. A practice-kind session starts.
4. "Finish review" calls `POST /api/courses/:id/reviews`; a helper model judges Got it / Shaky / Lost (`review-judge.ts`).
5. The verdict shows in the bar and moves the section's step on the 1/3/7/14/30/60 ladder.

**Recall.** Reached from the Today banner or the sidebar. It needs no AI.

**Add, design, import a track.**
- Ready-made: "Add" on Tracks creates the track and navigates to it.
- Designed: form, then a background job researches (web search if a key is set), then plan review with feedback loop, then Accept creates the track.
- Imported: paste a list, choose a kind, preview, create.

**Notebook and takeaways.**
- A takeaway is written when finishing a section on Today, the lesson bar, or the track page (500 characters max), or on a log entry.
- It appears in the Notebook, the Progress timeline, the week review, the recall deck, and the Profile if shared.

**Progress and week.** Progress is a read-only dashboard plus the Log dialog. `/week` adds a persisted reflection and a plain-text copy.

**Public profile.** Settings, Profile: set a display name and address, flip the public switch (hosted only), and choose per-block and per-track visibility. The page is published as `public.json`.

## 3. Visual language

**Tokens** (`app/globals.css:49-152`). The root default is **dark**; `html.light` overrides it. Radius base is 12px.

| Token | Light | Dark |
| --- | --- | --- |
| `--renfy-shell` (window behind sidebar) | `#eeede8` | `#0b0c0f` |
| `--background` (page panel) | `#fbfbf9` | `#131419` |
| `--card` | `#ffffff` | `#1a1c23` |
| `--foreground` | `#15161b` | `#f1f1f4` |
| `--muted-foreground` | `#5b5e6a` | `#a4a8b6` |
| `--border` | `#e7e5de` | `#272a33` |
| `--secondary` / `--muted` | `#f1f0eb` | `#1f2129` |
| `--accent` (hover) | `#eceae3` | `#262933` |
| `--primary` | `#2f5bff` | `#4268f5` |
| `--primary-edge` (2px lip) | `#1f43c9` | `#2a47b8` |
| `--brand-soft` | `#e8edff` | `rgb(77 116 255 / .18)` |
| `--destructive` | `#d13a45` | `#f2707a` |
| `--success` | `#0f7d5c` | `#3fd19d` |
| `--warning` | `#a15c07` | `#f2b24c` |
| `--input` | `#d9d7cf` | `#353945` |
| `--stage` | `radial-gradient(120% 150% at 88% 0%, #dfe7ff 0%, #eef2ff 36%, #fbfbf9 72%)` | `radial-gradient(120% 150% at 88% 0%, #263466 0%, #1b2140 36%, #15171d 72%)` |
| `--stage-line` | `#e0e4f3` | `#2a3050` |

**Track and equipment colours.** Bars and dots use `--gym-*`; text in a track colour uses `--gym-*-text`.

| Colour | Light | Dark | Light text | Dark text |
| --- | --- | --- | --- | --- |
| cobalt | `#2f5bff` | `#4d74ff` | `#2449e0` | `#93abff` |
| coral | `#ff6b4a` | `#ff6b4a` | `#c8401f` | `#ff9179` |
| mint | `#2cc69a` | `#2cc69a` | `#0f7d5c` | `#56d8b0` |
| violet | `#7b61ff` | `#8e78ff` | `#5b43d6` | `#b3a4ff` |
| sun | `#ffc53d` | `#ffc53d` | `#8a6400` | `#ffd166` |

A track's colour is `trackColor(id)`: a hash of the id into those five, with D2L pinned to cobalt (`gym/palette.ts`). Shelf cards cycle the five in order.

**Fonts** (`app/layout.tsx:14-17`).
- UI: Instrument Sans (`--font-ui`).
- Display: Bricolage Grotesque (`--font-display`, 700 to 800, letter-spacing -0.03em).
- Lesson reading: Source Sans 3 (`--font-prose`, 16px, 1.6 line height; the plan-diagram metrics are fitted to it, so do not swap it).
- Mono: JetBrains Mono.
- Optional CMU Serif bold (`renfy-cmu`, a local TTF) is used for session titles when the Appearance toggle is on.
- Some comments in `globals.css` still describe older font choices; the layout is the truth.
- Type ladder (`globals.css:182-196`): xs 11, sm 12.5, base 14, lg 16, xl 20, 2xl 25, 3xl 32. Page titles are `text-[40px] sm:text-[46px]`; section titles are `text-[19px] font-bold`.

**Radii:** 8, 10, 12, 16, 20 and 28px. Hero stages use 28. The page panel is 18px with a hairline border (0 on phones, full-bleed). Cards are `rounded-2xl`.

**Buttons** (`components/ui/button.tsx`). The primary button has a `box-shadow: 0 2px 0 var(--primary-edge)` lip that flattens on press. Variants: default, secondary (bordered card), ghost, outline, destructive, link. Sizes: `xl` is h-12 `rounded-2xl` and is for the stage's single main action. On mobile (`max-md:`) sizes grow to h-10. There is no drop shadow on cards (`--renfy-shadow` exists but the guide forbids shadows on cards).

**Equipment** (3D clay, one matte material, one light rig). They are built from primitives in `components/gym/equipment.ts` (three.js, browser-only). They are pre-rendered to transparent WebP in `public/gym/` by `scripts/render-equipment.mjs`.

| Object | Meaning | Where used |
| --- | --- | --- |
| cards | warm-up, reviews | rack, Recall stage, "Due for review", `pieceFor` |
| book (open) | a lesson | rack, lesson bar, continue rows |
| cube | a problem or problem track | rack, track tiles, lesson bar |
| dumbbell | practice | rack, practice rows, welcome |
| kettlebell (5 colours plus ghost) | a day studied | week rows (Today, Progress, set complete), welcome step 3 (scales with minutes) |
| bookClosed (5 colours) | a reading track | track tiles, shelf cards, recall and quick-search icons |
| notebook | takeaways | Notebook stage |
| pencil | logging | (in the palette) |
| molecule | knowledge graph | (in the palette) |
| stopwatch | time and pace | Progress stage |

- Live 3D appears in exactly two places, each with an image fallback when WebGL is missing or motion is reduced: the Today rack (`workout-rack.tsx` + `rack-scene.ts`, pedestals, hover lift, selection) and the Set-complete piece (`set-scene.ts`, a tick plus a clay burst). Everywhere else uses the WebP.
- `rf-float` is a 3.6s bob, used on at most one picture per page.

**Layout rules.**
- Every page opens with one `.rf-stage.rf-lanes` hero: a title, one sentence, the main `xl` button, and a piece of equipment bottom-right (smaller or below on phones). Inside it is a blue "running track" arc drawn with `::before` and box-shadow rings.
- Below the stage there are no boxes around sections. A section is a `font-display` title plus content, separated by `space-y-9` and grids with gaps of 9 to 10.
- Cards are only for a single actionable thing. Rows are `flex items-center gap-3 rounded-2xl px-2 py-1.5 hover:bg-accent` with an equipment picture or a `size-8 rounded-lg bg-secondary` icon tile.
- Progress bars are `h-1.5` or `h-2`, `rounded-full bg-secondary`, with a coloured fill.
- The sidebar is 17rem wide (`w-68`), sits on the shell colour, and is a fixed drawer under `md`. Its nav is Today, Tracks, Progress, Notebook, Recall, Profile, Knowledge graph, then a Sessions list (filter Teaching / All / Practice, fuzzy search, new lesson and new practice buttons), then Settings. The sidebar width is 17rem (`w-68`) and the top bar is `h-15` (60px).
- Keyboard focus rings are suppressed app-wide, but `.rf-page` restores a 2px `--ring` outline on links and buttons (`globals.css:89-104`).
- Motion is limited to hover, press and `rf-float`. The welcome has a one-off rise-in and step slide. Everything respects `prefers-reduced-motion`.

**Wording rules** (agent-guide, "Words" and "Never").
- Plain words, sentence case, short sentences. Say "track", never "course" (the code still says course).
- No all-caps labels, no emoji, no exclamation marks, no "→" or "•" characters (use icons), and no more than two things joined by a middle dot.
- Quantities are said in words: "6 days in a row", "about 45 minutes". No big-number widgets.
- Buttons say what happens ("Start lesson", "Save"). Empty states say what to do next.
- Never: coloured side accent bars, XP, levels, badges, confetti, purple gradients, glassmorphism, or a card inside a card.
- Contrast is at least 4.5:1, tap targets at least 40px on a phone, and pages are checked at 1440, 1024 and 390 wide.

## 4. Biggest and most complex components

- `components/chat.tsx` (2494). It owns the whole lesson runtime:
  - a session hook with a streaming transcript
  - reattach and recovery logic (409 handling, reattach after navigating away mid-turn)
  - the DockOverlay that morphs the composer into a question or practice dock
  - phase derivation, plan and mermaid overlays, find-in-session, dictation, steering, abort, compaction, and the model gate
  - Its logic is split across `session-core.ts`, `session.ts`, `question-dock.tsx` (930), `plan-block.tsx` (993, a dagre-laid-out SVG DAG), `md-blocks.tsx`, `artifacts/*`, and `activity-dock.tsx`.
- `components/graph-view.tsx` (1700), plus `graph-canvas.ts`, `chain-table.tsx` (912), `home.tsx`, and `extraction-coverage.tsx`. A hand-rolled Canvas 2D renderer with force layout, cluster hulls, pan and zoom, and an import pipeline.
- `components/sidebar.tsx` (1098): the shell, session list, search and filters, rename, delete, hosted sign-out, and the 4px/rem drawer logic.
- `components/today-view.tsx` (694), `course-view.tsx` (821), and `lesson-bar.tsx` (485): the learning-loop UI, with state machines for ticks, takeaways, start flows and the finish panel.
- `settings/keys-section.tsx` (1038) and `agent-section.tsx` (1027): provider keys, model slots, prompt overrides.
- `dictation.tsx` (750, Deepgram streaming).

## 5. Desktop/Electron-only features (candidates to drop or simplify)

- **Local file paths in a session.** The paperclip Files/Folder picker and the file drop zone (`attach-files-button.tsx`, `file-path-drop-zone.tsx`, `path-input.tsx`, `file-path-chip.tsx`) rely on `window.renfy.getPathForFile`. In a browser they only show "Local file paths can only be attached in the desktop app" (`file-path-drop-zone.tsx:9`). The tutor's read-only file tools (Tutor settings, "Which folders can the tutor read?") are personal-mode only (`platformFeatures()` gives `fileAccess` to personal only). For the SaaS, replace these with real uploads (PDF, image, Markdown), as the graph "Extract files…" import already does (25 MiB limit, PDF text only). Mobile needs an image and document picker.
- **Electron chrome.** `renfy-drag`, `renfy-wco-gutter`, `renfy-lights-gutter` (traffic-light spacing), `UpdateBanner` (auto-updater), the `electron/` folder (including `desktop-api.cjs` and `window.renfy.onOpenSettings`). Drop them all.
- **Machine-bound AI connections** (personal mode only): ChatGPT / Copilot / Grok subscription sign-ins (`subscription-connections.tsx`, `chatgpt-connection.tsx`), the Claude Code CLI bridge, and the custom OpenAI-compatible endpoint. A SaaS should use plan-managed models. The hosted code already has `budget`, a locked model pair, plans (trial, steady, daily, own_key) and the `TutoringMeter`.
- **Local data folder, backup and per-device storage.** Settings, Your data, and docs/getting-started describe a folder on the machine. Keyboard rebinds live in localStorage (`renfy:keymap`). Both need a server-side equivalent.
- **Keyboard-heavy UX.** Shortcuts (Mod+J quick search, Mod+B sidebar, Mod+N, Mod+K model picker, Shift+Tab thinking level, Mod+D dictate, Mod+G graph, Mod+F find, F2 rename, `?` cheat sheet), custom Tab traversal, a layered Esc chain, the question dock's arrow/space/Enter row walk, and Recall's 1/2/Space keys. The whole Settings, Keyboard section and the keymap registry (`src/core/keyboard.ts`) would be dropped on phones. Keep the web shortcuts if desired.
- **Knowledge graph** (`/graph`, extraction pipeline, "Pick nodes" practice context, chains table, source folders, notes import). It is the most desktop-flavoured and heaviest surface (pan, zoom, drag, multi-pane). The spec's own Profile deliberately does not use graph data. It is a strong candidate to defer or cut on mobile, and to keep as an advanced web-only view.
- **Heavy tutor extras.** Demo artifacts (a sandboxed iframe) and annotated image visuals depend on the Electron browser service (demo checks run there, with a system Chrome fallback). Prompt-override editors, per-model thinking and cache controls, session find, the context/cost stats row, and background-agent dock are power-user surfaces. Simplify or hide on mobile.
- **Dictation** uses the browser mic streamed to Deepgram with a user-supplied key. On Expo this needs a native speech path.
- **Live 3D rack and set-complete scene** (three.js). On Expo use the pre-rendered WebPs (all of them are in `public/gym/`) plus light Reanimated motion; the code already supports a no-WebGL fallback.
- **Hosted-gateway specifics** (accounts, invites, scrypt passwords, per-person process) do not carry over if you build proper SaaS auth, but the plan and budget model and the public profile semantics (`docs/superpowers/specs/2026-11-10-public-profile-design.md`) are the spec for those features.

**Portable, mostly pure logic** (reuse as a shared package): `src/core/` (14.5k lines, about 70 files). That includes `today.ts`, `today-sets.ts`, `study.ts` (reviews), `recall.ts`, `progress.ts`, `profile.ts`, `week-review.ts`, `notebook.ts`, `track-import.ts`, `welcome.ts`, `set-complete.ts`, `lesson-link.ts`, `phases.ts`, `question-core.ts`, and `budget.ts`. Components such as `TodayBody`, `CoursesBody`, `NotebookBody`, `ProgressBody`, `WeekReviewBody`, `RecallBody`, `WelcomePanel` and `SetCompleteView` are written as "pure props in, markup out", so they translate cleanly to React Native screens.
