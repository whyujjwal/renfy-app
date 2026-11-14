# Profile Showpiece (pass 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the profile (`/profile`) and the public profile (`/u/<handle>`) into a page that shows a learner's learning and work: who and what now, numbers, days studied, shelf, knowledge graph, own words, work, lately, and a generated profile picture.

**Architecture:** One pure builder in `@renfy/core` (`buildShow`) makes version 2 of the public file from data the API loads once; the API serves it on the two existing endpoints; the web draws it with server-safe sections used by both pages. Nothing private is copied: every published field is named.

**Tech Stack:** TypeScript, Hono API with Drizzle (PGlite in tests), Next.js app router with Tailwind 4, `@renfy/art` scenes drawn as SVG. Tests: `tsx --test` in `packages/*`, vitest in `apps/api` and `apps/web`.

**Spec:** `docs/superpowers/specs/2026-11-14-profile-showpiece-design.md`. Mockup: `docs/superpowers/specs/assets/2026-11-14-profile-mockup.html` (open it; the web tasks copy its layout, spacing and copy).

## Global Constraints

- Work only in `~/Developer/renfy/wt/profile` (branch `profile/showpiece`). Do not commit, push, switch branches or stash: the session owner commits.
- Do not start servers. Verify with tests and typecheck only.
- No streak, weekly goal, score, rank or badge. Words that must not appear on either page: "streak", "in a row", "showed up", "weekly goal".
- The public file publishes no ids (user, track, section, chat, idea). A track's cover is published as `coverKey(trackId)` from `@renfy/art`.
- The public page renders with no client script: its sections use no hooks and no `"use client"`.
- No coloured edge bar on any row. One pink thing per view. Reuse tokens and `components/ui` parts (`Glass`, `Frost`, `Art`, `TrackCover`, `Ticks`, `Chip`, `Button`, `LinkButton`, `EmptyState`, `PageLoading`); no new colours outside `globals.css` tokens.
- Light and dark; 375px to desktop; `[overflow-wrap:anywhere]` on user text.
- Plain copy, as in the mockup. No em dashes in copy.
- Keep every existing test passing or replace it with one that states the new behaviour; never delete a test without a successor unless the behaviour is gone (the calibration sentence, the dot map and the strength bars are gone from the web).

## Review Focus

1. A learner with nothing yet (new account, or everything hidden): the file has only the header fields, both pages draw a hero and one friendly line, and no section, zero-filled number row or empty graph appears.
2. A hidden track: its title, cover, sections, ideas, takeaways, problems, papers and lately rows never appear in the file, even when it is the most recently studied track or the only one.
3. Hostile or huge text (a 300-character idea name, a bio of emoji, `<script>` in a track title, a link like `javascript:alert(1)`): text is cut to 200 characters and escaped, bad links are dropped, and nothing overflows at 375px.
4. Graph extremes (0 ideas, 1 idea, 2,000 ideas, ideas whose session was deleted, chains that point at deleted ideas): no crash, at most 400 nodes, every edge index is valid, every coordinate is inside the box.
5. Old stored settings and old clients (`hiddenBlocks` holding "tracks", "map", "calendar", "calibration"; rows with no avatar): read without loss, an avatar is assigned once and then stays the same, and the phone's block list uses the new names.
6. Days at the edge of the learner's day: the grid ends on `builtOn` (the learner's day), never on the server's day, and never draws a day after it.

## Already done (session owner)

- `packages/art`: `avatarScene(key)`, `coverKey(id)`, tests (`test/avatar.test.ts`, `test/covers.test.ts`).
- `packages/core/src/profile.ts`: `ProfileBlock` v2, `PROFILE_BLOCKS`, `ProfileSettings` with `avatar`, `links`, `argumentId`, `parseProfileSettings` (old names mapped), `cleanLink`, `linkLabel`, `newAvatarKey`, `AVATAR_PATTERN`, and the version 2 types `PublicProfile`, `PublicNow`, `PublicNumbers`, `ShelfBook`, `PublicGraph`, plus the `PUBLIC_*` limits and `IDEA_MILESTONES`. The old `publicProfile()` and the version 1 `PublicProfile` are deleted, so `reflect.ts`, `profile-public.test.ts` and the web's `model.ts` do not compile until tasks 2 to 5 land.
- `packages/core/src/contract.ts`: `ProfileBody` (`links`, `avatar`, `argumentId`, new `hiddenBlocks` names) and `ProfilePage` (`show`, `arguments`).

These shapes are fixed. If one is wrong, stop and report rather than changing it: the other worker builds against it.

---

## Data worker: tasks 1 to 3 (owns `packages/db`, `packages/core`, `apps/api`, `apps/mobile`)

### Task 1: Stored settings

**Files:** Modify `packages/db/src/schema.ts` (`publicProfiles`), create the next drizzle migration (`packages/db/drizzle/0003_*.sql` and its `meta` entries, generated the way the earlier ones were), modify `apps/api/src/services/learner.ts` only if a row type needs it, modify `apps/mobile/components/profile/logic.ts` and its test, `packages/core/test/profile.test.ts`.

**Produces:** columns `avatar text not null default ''`, `links jsonb not null default '[]'`, `argument_id text`; the phone's `BLOCKS` list in the new names with these labels: numbers "The numbers", days "Days studied", shelf "The shelf", graph "Knowledge graph", topics "Areas and topics", takeaways "In my own words", problems "Problems solved", papers "Papers read", authored "Tracks I wrote", lately "Lately".

- [ ] Tests first (`packages/core/test/profile.test.ts`): `parseProfileSettings({ hide: ["tracks", "map", "calendar", "calibration", "topics", "nope"] }).hide` deep-equals `["shelf", "graph", "days", "topics"]`; `avatar` kept only when it matches `AVATAR_PATTERN`; `links` cleaned, de-duplicated, at most 3; `cleanLink` table: `"github.com/maya"` and `"http://github.com/maya"` give `"https://github.com/maya"`, and `"javascript:alert(1)"`, `"https://a@b.com"`, `"https://x"`, `"https://e.com/<b>"`, a 201-character address give `null`; `newAvatarKey(() => 0)` is `"aaaaaaaaaa"` and matches the pattern.
- [ ] Add the columns and the migration; run `pnpm --filter @renfy/db test`.
- [ ] Update the phone list and its test; run `pnpm --filter mobile test` and its typecheck (use the package's real name from its `package.json`).

### Task 2: `buildShow`

**Files:** Create `packages/core/src/profile-show.ts`, `packages/core/test/profile-show.test.ts`. Delete `packages/core/test/profile-public.test.ts` once its still-true cases (named fields only, nothing private rides along, hidden things left out, bounds on text) are restated for version 2. Remove `calibrationInputs` and `TrackCalibration` from `profile.ts` if nothing else uses them.

**Produces:**

```ts
/** `cover` is already a publishable key: the API makes it with `coverKey(trackId)` from `@renfy/art`. */
export interface ShowTrack { view: CourseView; cover: string; area?: TrackArea; level?: TrackLevel; slug?: string; lastActiveOn: string | null }
export interface ShowChat { id: string; trackId: string | null; sectionKey: string | null }
export interface ShowAuthored { title: string; description: string; cover: string; sections: number; hours: number; learners: number; approvedOn: string | null }
export interface ShowInput {
	today: string;
	firstDay: string | null;
	settings: ProfileSettings;
	/** Every track; the builder keeps the live, visible ones. `view` timestamps are on the learner's wall clock. */
	tracks: readonly ShowTrack[];
	/** Every session the learner has. */
	chats: readonly ShowChat[];
	/** The last 365 days: minutes per day per session. */
	sessions: readonly ProgressSession[];
	/** Other learner actions per day. */
	activity: ReadonlyMap<string, number>;
	graph: GraphState;
	/** The learner's own arrangement of the graph; may be empty. */
	positions: Readonly<Record<string, Position>>;
	authored: readonly ShowAuthored[];
	/** What the app calls sessions outside any track. */
	offTrackName: string;
}
export function buildShow(input: ShowInput): PublicProfile;
```

Every rule is in the spec section "The public file, version 2"; implement them all. Decisions the spec leaves to this task:

- Text is clipped to `PUBLIC_TEXT_MAX` code points. Numbers are whole. `hoursPerWeek` keeps two decimals.
- `numbers` is left out when every count is zero. `shelf`, `graph`, `areas`, `topics`, `takeaways`, `problems`, `papers`, `authored`, `lately`, `days`, `now` are left out when empty.
- Graph: ideas whose every provenance chat is in a hidden track are dropped; ideas with no known chat are kept and get no label. Edges are `deriveView(...).logicalEdges` between kept ideas, de-duplicated and undirected. Use the learner's saved positions when every kept idea has one, else `layoutGraph` with sessions as clusters and the saved ones as `anchors`. Scale to fit `PUBLIC_GRAPH_W` by `PUBLIC_GRAPH_H` with a 40-unit margin, keeping the aspect ratio. `c` numbers the chapter groups in label order; `-1` for no group. A label sits 18 units above its group's topmost idea, centred on the group, and is kept inside the box.
- `lately`: at most 3 "Finished" rows per day, big rows always kept, then the newest `PUBLIC_LATELY_MAX`. `sub` is the track title for section rows; for a finished track, "N sections"; for a published track, "Added to the community catalogue"; for an ideas milestone, "The Nth was <idea name>".
- A paper is a finished section whose `materialId` names a material of kind `paper`.

- [ ] Tests first, in `profile-show.test.ts`, one per rule; they must include every line of **Review Focus** 1, 2, 4 and 6 with fixtures (an empty learner; a learner whose only and most recent track is hidden; graphs of 0, 1 and 2,000 ideas and a chain pointing at a missing idea; a `today` whose grid must end on it), plus: the exact key set of a full file (`Object.keys(...).sort()` deep-equals the spec's list); JSON of a full file contains none of the fixture's track ids, section ids, chat ids, node ids; each block switched off removes exactly its keys (`shelf` also removes `now`; `graph` also removes `argument`; `topics` also removes `areas`).
- [ ] Implement; run `pnpm --filter @renfy/core test` and `pnpm --filter @renfy/core typecheck`.

### Task 3: API

**Files:** Modify `apps/api/src/services/reflect.ts` (the profile section) or move that section to a new `apps/api/src/services/profile.ts` if it keeps `reflect.ts` readable; modify `apps/api/test/profile.test.ts`, `apps/api/scripts/seed-demo/run.ts` and `apps/api/test/seed-demo.test.ts` as needed.

**Consumes:** `buildShow`, `loadGraph`, `loadPositions` (`services/graph/store.ts`), `coverKey` from `@renfy/art` (add `"@renfy/art": "workspace:*"` to `apps/api/package.json` and run `pnpm install --offline`; `@renfy/core` must not depend on it), `sharedTracks` and `tracks.sharedId` for `authored`. Cover keys: `coverKey(track id)` for the learner's tracks and `coverKey(<the id the community pages draw that shared track's cover from>)` for authored ones.

**Produces:** `GET /api/v1/profile` returns `ProfilePage` with `show` and `arguments`; `PATCH /api/v1/profile` accepts `links`, `avatar`, `argumentId`; `GET /api/v1/public/profiles/:handle` returns version 2.

- An empty stored `avatar` is replaced by `newAvatarKey()` and saved the first time the profile is built for the signed-in learner or for a visitor; after that it does not change unless the learner sends one.
- `links` go through `cleanLink`; ones it rejects are dropped silently. `argumentId` must be one of the learner's chains, else it is stored as null.
- `arguments`: the learner's chains, newest first, at most 100, `conclusion` being the conclusion idea's statement clipped to 200.
- `authored`: the learner's shared tracks with status `approved`, the latest version of each lineage; `learners` counts other learners' tracks whose `sharedId` is any version in that lineage.
- The public endpoint's privacy conditions (private, nameless, blocked, banned give 404) are unchanged.

- [ ] Tests first in `apps/api/test/profile.test.ts`: a new learner's `show` has only header fields and an assigned avatar that is the same on a second call; a seeded learner's public file has `version: 2`, `shelf`, `numbers`, `days`; hiding the track removes `shelf` and `now` from the public file; `PATCH { links: ["github.com/x", "javascript:alert(1)"] }` stores `["https://github.com/x"]`; `PATCH { avatar: "abc123xyz0" }` shows on the public file; `PATCH { argumentId: "arg_notmine" }` stores null; `PATCH { hiddenBlocks: ["tracks"] }` is a 400 and `["shelf"]` is accepted.
- [ ] Implement; run `pnpm --filter api test` and typecheck for `api`, `@renfy/core`, `@renfy/db` and the phone (real package names from their `package.json`).

---

## Web worker: tasks 4 and 5 (owns `apps/web` only)

### Task 4: The sections, the public page and the dev page

**Files:** Under `apps/web/components/profile/`: rewrite `model.ts` and `sections.tsx`, `public-shell.tsx`; create what the sections need (suggested: `hero.tsx`, `days.tsx`, `shelf.tsx`, `graph.tsx`, `work.tsx`, `sample.ts`). Modify `apps/web/app/(public)/u/[handle]/page.tsx`. Create `apps/web/app/dev/profile/page.tsx` (guard it exactly as `app/dev/art/page.tsx` is guarded). Add `Avatar` to `apps/web/components/ui/art.tsx` and export it from `components/ui/index.ts`. Tests: rewrite the `ProfileSections` and model cases in `apps/web/test/w5-profile-settings.test.tsx`; create `apps/web/test/profile-page.test.tsx`.

**Consumes:** `PublicProfile`, `ShelfBook`, `PublicGraph`, `linkLabel` from `@renfy/core/profile`; `avatarScene`, `coverFor` from `@renfy/art`.

**Produces:**

```tsx
export function Avatar({ avatar, size, className, title }: { avatar: string; size: number; className?: string; title?: string });   // a circle; "" draws a plain paper disc
export function ProfileHero({ data, handle, today, nav }: { data: PublicProfile; handle: string | null; today: string; nav?: ReactNode });
export function ProfileSections({ data, today }: { data: PublicProfile; today: string });   // everything under the hero, in mockup order
export function isEmptyProfile(p: PublicProfile): boolean;   // true when ProfileSections would draw nothing
export const SAMPLE_PROFILE: PublicProfile; export const EMPTY_SAMPLE: PublicProfile;   // sample.ts, the mockup's Maya
```

- Layout, order, copy and spacing come from the mockup; translate its CSS to Tailwind with the app's tokens (check `globals.css` and the existing `Stage`, `Glass`, `Frost` for the glass hero; the mockup's hex values correspond to tokens that already have dark values).
- The days grid ends on `data.builtOn`. Desktop shows 53 weeks, under 640px the last 26. Today's cell is the one pink outline. Level classes use sky tints that exist in both themes.
- The graph is one inline `<svg viewBox="0 0 {w} {h}">`: edges, then dots (radius by `d`), a `<title>` per dot with its name, a visible name beside the most linked idea of each group, the labels, and the newest idea in pink with a ring. Text has a halo of the panel colour so it reads over lines.
- Shelf: "On the desk" (not finished) and "Finished"; a book with a `slug` links to `/learn/<slug>`.
- Sections with nothing to show render nothing; with an empty file the public page shows the hero and "Nothing to show yet." in muted text.
- Public page metadata: title is the person's name; `robots` noindex and `referrer` no-referrer stay.

- [ ] Tests first (`profile-page.test.tsx`, rendering with `renderToStaticMarkup`): the full sample renders headings "Days studied", "The shelf", "What I know", "In my own words", "Work", "Lately" in that order; the markup has no `<script`; `EMPTY_SAMPLE` renders none of those headings; a profile with `<script>alert(1)</script>` as a track title renders it escaped; switching a block off in the data (deleting its key) removes its heading; the body never matches `/streak|in a row|showed up|weekly goal/i`; the graph draws one `<circle` per node at least and every `<line` has finite coordinates; a book with a slug has `href="/learn/<slug>"`.
- [ ] Implement; run `pnpm --filter web test` (real package name) and its typecheck.

### Task 5: The in-app page and Settings

**Files:** Rewrite `apps/web/components/profile/profile-view.tsx`; create `owner-bar.tsx` and `avatar-picker.tsx` beside it; modify `apps/web/components/settings/profile-section.tsx`; tests `apps/web/test/x1-profile.test.tsx` and the settings cases in `w5-profile-settings.test.tsx`.

**Consumes:** task 4's sections; `ProfilePage` (`show`, `arguments`, `settings`, `url`), `ProfileBody`, `PROFILE_BLOCKS`, `newAvatarKey`, `cleanLink`.

- Owner bar (mockup block 17): "Your page, as others see it", a Public or Private chip, the address with a Copy button when live, "Edit name and bio" to `/settings/profile`. While private: "Nobody else can see this. Turn on your public page in Settings to share it."
- "What the page shows": one switch per block in `PROFILE_BLOCKS`, with the labels from task 1's list, saved at once with `updateProfile` (`hiddenBlocks`). A block that is on but empty still shows its switch.
- "Change picture": a dialog with eight generated pictures (keys from `newAvatarKey`), "Show more" for eight others, choosing one saves `avatar` and closes.
- Below, `ProfileHero` and `ProfileSections` from `page.data.show`, in the app shell's width.
- Settings > Profile: keeps name, address, bio and the public switch; adds three link fields (invalid ones flagged with "Use a full web address, like github.com/you"), the picture picker, an argument picker (a select of `arguments` by conclusion, with "None"), the new block list, and keeps the per-track switches.
- Loading and error states as today (`PageLoading`, `EmptyState`).

- [ ] Tests first: `x1-profile.test.tsx` renders the page from a `ProfilePage` whose `show` is `SAMPLE_PROFILE` and checks the owner bar text, the Copy button, a switch for each of the ten blocks, that turning "Days studied" off calls `updateProfile` with `hiddenBlocks` including `"days"`, and that the old headings "What I've covered" and "My map" are gone; the picker test opens it, sees eight pictures, picks one and checks the `avatar` sent matches `/^[a-z0-9]{6,16}$/`; the settings test saves a link and picks an argument.
- [ ] Implement; run the web tests and typecheck.

---

## Session owner: task 6

- [ ] Review both workers' diffs against the spec and the Review Focus list.
- [ ] Run every package's tests and typecheck (`pnpm test`, `pnpm typecheck` at the root).
- [ ] Look at `/dev/profile`, `/profile` and `/u/<handle>` in the browser, light and dark, desktop and 375px, and fix what does not match the mockup.
