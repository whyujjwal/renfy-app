# The profile as a showpiece

Date: 2026-11-14. Branch `profile/showpiece` (worktree `~/Developer/renfy/wt/profile`), cut from `redesign/sky-glass`.
Mockup the owner approved ("Yes, build this"): `docs/superpowers/specs/assets/2026-11-14-profile-mockup.html`. Its block numbers are used below.

## Why

The owner's words: the profile page and the public profile page should let learners "show off their learning and work" and "give signals to people that they are learning". After a first modest list: "we can do more a lot more". After the mockup: "Yes, build this". Then: "lets add profile pic too and lets auto generate random images or arts for these profile pictures".

The public page (`/u/<handle>`) is the one page of Renfy that people outside it see, so it is also how new learners find Renfy.

## Goals

A visitor can tell, in this order: who this is and whether they are learning right now, how much, how steadily, what, what they actually know, and what they have made.

## Not goals, and things that would make it a failure

- No streak count, weekly goal, score, rank or badge collection. The owner removed retention features on 2026-11-13; the only exception they granted is a plain record of days studied, on the profile only ("Yes, bring it back").
- Nothing private leaves by accident. The public file stays a list of named fields built one at a time; no track, section, chat, idea or user ids are published.
- No client script on the public page.
- It must not look like a dashboard of equal cards. It follows the sky-glass language (`2026-11-13-sky-glass-redesign-design.md`): white page, hairlines, large type, flat-print art, one pink thing per view, no side accent bars.

## Approaches

1. **Extend the public file (chosen).** Keep the existing shape of the feature: pure builders in `@renfy/core/profile`, one service in the API, one public JSON endpoint, server-rendered sections on the web. Add a second version of the public file with the new fields. The privacy rule (named fields only) keeps holding and the public page stays script-free; the knowledge graph and the days grid are laid out on the server and sent as plain numbers.
2. A separate showcase endpoint with the interactive graph canvas on the public page. Rejected: needs client script and the full graph (statements, session ids) in the browser.
3. Leave the page alone and only make a shareable picture. Rejected: it does not answer "what do they know" or "what have they made".

The owner handed over the how; approach 1 is Claude's call.

## Passes

1. **The page** (this document in full): blocks 1 to 10, 12, 17, and the profile picture.
2. **Sharing**: 13 learn alongside, 14 link-preview picture, 15 README badge, 16 finished-track page. Outlined at the end.
3. **The tutor's note** (11). Outlined at the end.

## Pass 1 design

### The profile picture (`@renfy/art`)

`avatarScene(key: string): Scene`, square (96 by 96), in the cover language: one paper from `PAPERS`, at most two inks that read on it, exactly one pink element in `accent`. Several motifs so neighbours differ. Same key, same picture. Drawn with the existing `Art` component inside a circle.

The key is a short random string stored on the profile row (`avatar`, 6 to 16 of a-z 0-9). It is assigned the first time the profile is built, so it never derives from the user id. The learner changes it by choosing among generated options ("Change picture": a grid of eight, with "Show more"). Uploading a photo is not in this pass.

### Stored settings

`public_profiles` gains `avatar text not null default ''`, `links jsonb not null default '[]'` (up to 3 `https://` addresses, each at most 200 characters) and `argument_id text` (the one argument the learner chose to show, or null). One new drizzle migration.

Blocks the learner can switch off (`ProfileBlock`, version 2): `numbers`, `days`, `shelf`, `graph`, `topics`, `takeaways`, `problems`, `papers`, `authored`, `lately`. Stored old names are read as: `tracks` to `shelf`, `map` to `graph`, `calendar` to `days`; `calibration` is dropped. The "Learning now" card goes with `shelf`; the argument goes with `graph`.

`ProfileBody` gains `links`, `avatar`, `argumentId` (nullable). Its `hiddenBlocks` takes the new names.

### The public file, version 2

`PublicProfile` is replaced (the web is its only reader; the phone reads `ProfilePage.view`, which keeps every field it has today).

```ts
export interface PublicProfile {
	version: 2;
	builtOn: string;                    // the learner's day
	name: string; bio: string;
	avatar: string;                     // art key
	links: string[];
	since: string | null;               // "2026-01"
	hoursPerWeek: number | null;        // last four weeks
	now?: { title: string; cover: string; at: string; done: number; total: number; lastStudiedOn: string | null;
	        also?: { title: string; done: number; total: number } };
	numbers?: { ideas: number; sessions: number; hours: number; problems: number; papers: number; finished: number };
	days?: { day: string; level: 1 | 2 | 3 | 4 }[];   // studied days in the last 371
	shelf?: ShelfBook[];
	graph?: PublicGraph;
	areas?: { name: string; ideas: number }[];        // at most 5, most ideas first
	topics?: string[];                                // at most 8 chapter titles
	argument?: { premises: string[]; conclusion: string };
	takeaways?: { text: string; section: string; track: string; on: string | null }[];   // at most 10
	problems?: { items: { title: string; track: string; on: string | null; again: boolean }[]; solved: number; again: number };
	papers?: { items: { title: string; by?: string; on: string | null }[]; total: number };
	authored?: { title: string; description: string; cover: string; sections: number; hours: number; learners: number }[];
	lately?: { day: string; title: string; sub: string; big: boolean }[];                 // at most 8, newest first
}
export interface ShelfBook { title: string; cover: string; area?: string; level?: string; slug?: string;
	done: number; total: number; unit: "section" | "problem"; lastActiveOn: string | null; finishedOn: string | null; hours: number }
export interface PublicGraph {
	w: number; h: number;                               // the box the points sit in
	nodes: { x: number; y: number; d: number; n: string; c: number }[];   // d = links (0 to 3+), n = idea name, c = cluster
	edges: [number, number][];                          // indexes into nodes
	labels: { text: string; x: number; y: number }[];   // chapter titles, one per group
	ideas: number; arguments: number;
	newest: number | null;                              // index of the newest idea
}
```

Rules, all enforced in `@renfy/core/profile` and tested there:

- **Hidden tracks.** Everything that names content leaves out hidden tracks: `now`, `shelf`, `graph`, `areas`, `topics`, `argument`, `takeaways`, `problems`, `papers`, `lately`, and the `ideas`, `problems`, `papers`, `finished` numbers. An idea belongs to a hidden track when every session it came from is in a hidden track. Effort totals (`sessions`, `hours`, `days`, `hoursPerWeek`) count everything: they say how much, not what.
- **Live tracks only**: available and not archived, as today.
- `now`: the visible track studied most recently. `at` is the label of its next unfinished section (the last section when finished). `also` is the next most recent one studied in the last 30 days. `lastStudiedOn` is a day, never a time.
- `numbers.sessions`: all the learner's sessions. `hours`: study time in the last 365 days (the window `studyContext` already loads), rounded; the page labels it "hours this year". `problems`: finished sections of kind `problem`, not counting imported ticks never worked on. `papers`: finished sections whose material is of kind `paper`. `finished`: visible tracks with every section done.
- `days`: level from `studyLevel` in `progress.ts`, over the last 371 days (53 weeks).
- `shelf`: visible live tracks, in-progress first by latest activity, then finished by finish day, newest first; at most 12. `cover` is the same key the Tracks page uses for that track's cover. `slug` only for curated tracks with a public page. `area` and `level` are the display labels.
- `graph`: ideas only (junction points are not drawn), at most 400, newest kept. Positions from `layoutGraph` with sessions as clusters, scaled into a 1000 by 640 box and rounded to whole numbers. `n` is the idea's short name only; statements are never published here. `labels` are chapter titles of the track sections the sessions belonged to, placed above their ideas; sessions outside a track get no label.
- `areas`: ideas grouped by the track's area label, or by the track's title when it has no area; ideas from sessions outside any track are counted under the app's name for those sessions.
- `topics`: chapter titles with at least one finished section, most finished first.
- `argument`: only when the learner picked one and all its ideas are visible. This is the only place idea statements are published, and only by choice.
- `takeaways`: as today (only ones the learner shared), now with the track title.
- `problems.items`, `papers.items`: the five most recent. `again` is true when a later review was answered from memory (existing data; no new feature).
- `authored`: the learner's community tracks that are approved (latest version of each), with how many other learners added it.
- `lately`: the last 30 days. Finished sections ("Finished X"), solved problems ("Solved X"), papers ("Read X"), and big rows: a track finished, a track added to the community catalogue, and the graph passing 50, 100, 200, 300, 500 or 1000 ideas.
- A block switched off leaves its keys out entirely. Empty blocks leave their keys out too.

`ProfilePage` (the signed-in endpoint) keeps `view`, `settings`, `preview`, `url` and gains `show: PublicProfile` (what visitors see, or would see, built whether or not the page is public) and `arguments: { id: string; conclusion: string }[]` (at most 100, for the picker). `settings` gains `avatar`, `links`, `argumentId`.

### The public page (`/u/<handle>`)

Full width (the mockup's 1280 board, with 56px gutters that shrink to 18px on phones), server-rendered, no script. Sections in the mockup's order: hero with nav and the "Learning now" glass card; numbers row; Days studied; The shelf (On the desk, Finished); What I know (graph, By area, Covered most thoroughly, One argument); In my own words; Work (Problems solved, Papers read, a track they wrote); Lately; footer. Any section with nothing to show is left out, and the page still reads well with only a hero.

- The graph is an inline SVG: lines, dots sized by links, names as `<title>` on each dot and as visible labels on the most linked idea of each group, chapter labels above groups, the newest idea in pink.
- Days studied: 53 columns on desktop, the last 26 on phones, today outlined in pink, month labels, "Studied on N days in the last year, about N hours a week lately."
- Shelf books link to `/learn/<slug>` when there is one.
- Metadata stays `noindex` and `no-referrer` (opt-in listing is later work). Title becomes the person's name.
- Light and dark, 375px to desktop.

### The in-app page (`/profile`) (block 17)

The same sections, drawn from `ProfilePage.show`, inside the app shell. Above them, an owner bar: "Your page, as others see it", Public or Private chip, the address with Copy, "Edit name and bio" (to Settings). Under it, "What the page shows": one switch per block, saved at once. "Change picture" on the avatar opens the picker. While private, the bar says nobody else can see it and how to turn it on. Empty state as today when there is nothing to draw.

Settings > Profile keeps name, address, bio and the public switch, and gains links (three fields), the picture picker, the argument picker, and the new block list.

A dev-only page `/dev/profile` renders the public page from a full sample file (and an empty one), beside the existing `/dev/art`, for looking at the design without data.

### The phone

Not redesigned in this pass. It must keep compiling and passing its tests.

## Left to the builder

File layout inside `components/profile`, the exact motifs of the avatar art, tailwind details, test names. Follow the repo's test-first habit: vitest for api and web, `tsx --test` for core.

## Later passes, in outline

**Pass 2, sharing.** `opengraph-image` for `/u/<handle>` (name, three numbers, 26 weeks of days on glass). `/u/<handle>/badge.svg` (current track, numbers, 20 weeks of days). `/u/<handle>/finished/<slug>` for each finished curated track, with an Add to LinkedIn link. "Learn what X is learning" card linking to the track's public page and to sign-up. A switch to let search engines list the page.

**Pass 3, the tutor's note.** A short reference the tutor writes from the learner's sessions, including what is still weak; off until the learner turns it on; rewritten on request, on the cheap model, counted against the learner's budget like other background work.

## Calls Claude made (the owner has not ruled on these)

- Full-width public page instead of the narrow column.
- The old "What I've covered" bars, the "how sure I felt" tick, the dot map and the calibration sentence leave the web page: they are built on spaced-review results, which the product no longer collects. The phone still shows what it shows.
- Hidden tracks are left out of everything that names content, but still count toward sessions, hours and days.
- The one argument is shown only if the learner picks it; nothing else publishes idea statements.
- Hours are for the last 365 days and labelled so.
- No photo upload yet; the picture is generated art the learner chooses from.
- The work happens in its own worktree because another session is committing to `redesign/sky-glass`.

## Changes after the first build (2026-11-14)

What the owner said on seeing it, and what real data showed.

- **The header background is the learner's choice.** The owner, on seeing the ribbed glass behind the name: "can we use something else in the background in this or nothing at all", then, on seeing four options side by side: "let the user choose in their profile setting". `public_profiles.backdrop` is `plain` (nothing at all: the page itself, the default), `paper` (pale sky), `sky` (flat blue) or `glass` (the landing page's ribbed glass). Settings > Profile has "Your header" with the four as small pictures; it saves at once. The public file carries `backdrop` only when it is not `plain`.
- **The sparse page is the page.** Nearly every real profile will be sparse for months, so: figures that are still zero are left out of the number row; the days grid starts at sixteen weeks and grows to a year; a graph of sixty ideas or fewer draws larger dots and names up to twelve of its ideas; front matter is not a topic and its ideas are labelled with the track; ideas from sessions outside a track are "Other topics" on a public page; a learner's own note is shown whole up to 500 characters.
- **Pass 2 (sharing) is built**: the link-preview picture, `/u/<handle>/badge.svg` with "Get the badge" in the owner bar, `/u/<handle>/finished/<slug>` with "See the record" on finished books, and the "Learn what <name> is learning" card on the public page. The search-engine switch is not built.
- **Pass 3 (the tutor's note) is built.** The learner presses "Write my note" in Settings > Profile; it is one call on the cheap helper model, made from facts (visible tracks, finished chapters, graph ideas, problems solved), never from conversations. The learner sees it in Settings first and it goes on the page only when "Show it on my page" is on. Hiding or un-hiding a track switches it off again. Five rewrites a day. With no AI available the server says so and the day's count is not used. The demo seed gives the demo learner a note, so the block can be looked at without an AI key. Not yet checked against a real model: the wording rules (90 words, no praise) rely on the model; only the cleaning is enforced in code.

