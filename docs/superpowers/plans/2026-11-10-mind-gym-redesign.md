# Renfy Mind Gym Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redraw every Renfy page as a "mind gym" with 3D equipment, a new logo, a lesson that closes its own loop, a notebook and a quick search.

**Architecture:** One equipment module (`components/gym/`) builds every 3D object with three.js; a dev script renders them to images in `public/gym/`, and the Today rack renders the same builders live. The look is carried by tokens in `app/globals.css`, so upstream screens restyle without structural edits; Renfy's own pages are rewritten on top of small shared pieces.

**Tech Stack:** Next 16 (app router), React 19, Tailwind 4, three.js 0.187, `tsx --test` for tests, headless Chrome for image rendering and visual checks.

**Spec:** `docs/superpowers/specs/2026-11-10-mind-gym-redesign.md`

## Global Constraints

- Work only in the worktree `~/Developer/learnharness-redesign` (branch `renfy-redesign`). Never edit `~/Developer/learnharness` or `~/Learning/learnharness-data`.
- Node: `export PATH="$HOME/.local/share/learnharness/node/bin:$PATH"` before any `node`, `npm` or `npx`.
- Tests: `NODE_ENV=test npx tsx --test tests/<file>` for one file; `npm test` for all (baseline: 3961 tests, 0 fail).
- A dev server for checking runs only as `scripts/dev-scratch.sh` (disposable HOME and data, `127.0.0.1:3111`).
- Copy: plain words, sentence case, no all-caps labels, no middle-dot chains longer than two items, no emoji. Learner-facing word is "track".
- No coloured side accent bars, big-number widgets, XP, badges or confetti.
- `three` is imported only inside `components/gym/` and only via dynamic `import()` from client effects (never at module top level of a file a server component imports).
- Keep every existing `data-testid` unless a task says otherwise.
- Every page must look right in light and dark, at 1440, 1024 and 390 px wide.

## Review Focus

- WebGL missing or context lost: Today still shows the three sets as images and every button works.
- A learner with no tracks, or with every track finished: Today and Tracks show an invitation, never an empty rack.
- Reduced motion: nothing floats, the logo's eye stays still.
- A narrow phone: the sidebar is a drawer over the page, the rack scales down, nothing scrolls sideways.
- A long track title or section title: it wraps or truncates, never pushes buttons off the stage.

---

### Task 1: Equipment kit and images (lead)

**Files:** Create `components/gym/palette.ts`, `components/gym/equipment.ts`, `components/gym/stage.ts`, `components/gym/equipment-img.tsx`, `scripts/render-equipment.mjs`, `scripts/gym-render.html`, `public/gym/*.webp`, `tests/gym-equipment.test.tsx`. Modify `package.json` (three, @types/three).

**Produces:**
- `type EquipmentKind = "book" | "bookClosed" | "cards" | "dumbbell" | "kettlebell" | "cube" | "pencil" | "molecule" | "notebook" | "stopwatch" | "logo"`
- `type GymColor = "cobalt" | "coral" | "sun" | "mint" | "violet"`; `GYM_HEX: Record<GymColor, string>`; `GYM_TEXT: Record<GymColor, string>` (text-safe).
- `equipmentSrc(kind: EquipmentKind, opts?: { color?: GymColor; ghost?: boolean }): string` returning `/gym/<name>.webp`.
- `<Equipment kind color? ghost? size className? />` rendering a decorative `<img>` (`alt=""`, explicit width and height).
- `trackEquipment(track: { id: string; unit?: "section" | "problem" }): { kind: EquipmentKind; color: GymColor }` (stable by id; `d2l` is cobalt; problem tracks are the cube).
- `buildEquipment(THREE, kind, opts)` and `lightRig(THREE, scene, renderer)` for the live rack.

- [ ] Tests: `equipmentSrc` names, `trackEquipment` is stable and maps problem tracks to the cube, `<Equipment>` renders an img with size and empty alt, every image named by `equipmentSrc` exists in `public/gym`.
- [ ] Implement, render the images, commit.

### Task 2: Tokens, type, shell and logo (lead)

**Files:** Modify `app/globals.css`, `app/layout.tsx`, `components/sidebar.tsx`, `components/top-bar.tsx`, `components/ui/button.tsx`, `components/lh-mark.tsx`, `app/icon.*`, `electron/dev-icon.png`, `components/settings/appearance.tsx` (derived palette keeps working). Create `components/gym/renfy-logo.tsx`, `scripts/dev-scratch.sh`.

**Produces:** the token table in the spec; `--font-display`, utility class `font-display`; shared classes `.rf-stage`, `.rf-lanes`; `<RenfyLogo size />` (eye follows the pointer); sidebar with Today, Tracks, Progress, Notebook, Knowledge graph, a New session menu, and a drawer below 768px; Button `size="xl"` and the pressable primary.

- [ ] Update pinned tests (sidebar, settings-pure palette values, font menu) to the new values; add a test that the sidebar has the five destinations and both new-session test ids.
- [ ] Implement, check every existing page still renders in both modes, commit.

### Task 3: Today with the rack (lead)

**Files:** Rewrite `components/today-view.tsx`. Create `components/gym/workout-rack.tsx`, `components/gym/rack-scene.ts`, `src/core/today-sets.ts`. Modify `tests/render-today.test.tsx`, add `tests/today-sets.test.ts`.

**Produces:**
- `todaySets(view: TodayView): { sets: TodaySet[]; current: number | null; allDone: boolean }` where `TodaySet = { key: "warmup" | "main" | "cooldown"; equipment: EquipmentKind; title: string; line: string; state: "done" | "now" | "next" | "rest" }`.
- `<WorkoutRack sets selected onSelect />`: image fallback first, live scene after mount; labels are real buttons.

- [ ] Tests for `todaySets`: reviews due makes warm-up current; nothing due skips to the main set; a problem track uses the cube; all done; no tracks.
- [ ] Render tests: fallback images present, selecting a set swaps the detail copy, takeaway flow unchanged, no-track invitation.
- [ ] Implement, screenshot light and dark at three widths, commit.

### Task 4: Tracks shelf and track page (agent A)

**Files:** `components/courses-view.tsx`, `components/course-view.tsx`, `components/book-strip.tsx`, their render tests.

Shelf of tiles with `<Equipment {...trackEquipment(track)} />`; track page opens with an `.rf-stage` holding the object, progress and the next section's button. Behaviour, test ids and API calls unchanged.

### Task 5: Progress and Notebook (agent B)

**Files:** `components/progress-view.tsx`; create `app/notebook/page.tsx`, `components/notebook-view.tsx`, `src/core/notebook.ts`, `src/server/notebook.ts`, `tests/notebook.test.ts`, `tests/render-notebook.test.tsx`.

`notebookView(): NotebookView` gathers takeaways from every track's sections and from log entries: `{ items: { id; text; at: string | null; trackId: string | null; trackTitle: string | null; source: string; href: string | null }[] }`, newest first, undated last. The page filters by text and by track.

### Task 6: Add a track, Import, Log dialog, New session, Graph empty state (agent C)

**Files:** `components/course-designer.tsx`, `components/track-import.tsx`, `components/log-dialog.tsx`, `components/new-session.tsx`, `components/minimal-home.tsx`, `components/home.tsx` (empty state only), their render tests.

### Task 7: Lesson header, Finish section and the workout bar (agent D)

**Files:** `components/chat.tsx` (header region only), create `components/lesson-bar.tsx`, `src/core/lesson-link.ts`, `app/api/chats/[id]/lesson/route.ts`, tests.

`GET /api/chats/<id>/lesson` returns `{ track: { id; title } ; section: { id; label; done: boolean }; workout: { index: number; total: number; next: { label: string; href: string | null; action: "practice" | "lesson" | "review" | null } | null } } | { track: null }`. Finish section calls the existing `PUT /api/courses/<id>` with the optional takeaway.

### Task 8: Quick search (agent E)

**Files:** create `components/quick-search.tsx`, `src/core/quick-search.ts`, `app/api/quick-search/route.ts`, tests; register the `quick-search` action in `src/core/keyboard.ts` (Mod+K) and mount in `AppShell`.

### Task 9: Settings restyle (agent F)

**Files:** `components/settings/settings-page.tsx`, `components/settings/controls.tsx`, section files only where spacing or copy needs it.

### Task 10: Whole-app check and hand-over (lead)

- [ ] `npm test`, `npm run typecheck`, `npm run lint`.
- [ ] Screenshot every page in both modes at 1440 and 390; fix what is off.
- [ ] `npm run hosting:build` still succeeds.
- [ ] Fast-forward `learning`, run `npm install` in the main checkout for `three`, update `~/Learning/CLAUDE.md`.
