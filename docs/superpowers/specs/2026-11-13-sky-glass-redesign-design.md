# Renfy redesign: sky blue, white, one pink

Date: 2026-11-13. Branch: `redesign/sky-glass`, cut from `tracks-catalogue` at `1975396e`.

The approved mockup is [assets/2026-11-13-sky-glass-mockup.html](assets/2026-11-13-sky-glass-mockup.html). Open it in a browser next to this document. Where the two disagree, this document wins; where this document is silent, copy the mockup.

## Why

The owner looked at Renfy (the landing page, the signed-in app, "everything") and said it looks awful. They want it to feel as professional and well designed as fanout.sh: calm, precise, typographic, with a picture language of its own.

Over three rounds of mockups the owner decided the look described below and said "Yes, build this" to the third mockup.

## What the owner decided

These are the owner's own choices. Do not trade them away.

1. **Scope is everything a learner sees**: the landing page and the rest of the public site, and the whole signed-in app.
2. **Three colours**: Sky Blue `#0593C6`, White `#FCFFFF`, Hot Pink `#D83995`.
3. **Pink is one accent, used a little**, "to catch people off guard".
4. **The hero is ribbed glass over a soft colour field**, after a reference image the owner supplied (a health site called Pelmatech): vertical glass ribs, a sky blue field, one soft pink bloom, white type, frosted-glass cards.
5. **Renfy has art of its own**, as fanout does. The owner approved the art in the mockup: a printed cover for every track, flat equipment for the three sets, and the forgetting curve drawn as a print.
6. **No side accent bars.** The owner disliked the coloured bar down the left edge of the current set. Do not mark anything with an edge bar.
7. **The direction is fanout.sh's feel**, not its design. Nothing is copied from fanout or from Pelmatech: no fonts, artwork, layout or wording.

## Goals

- One visual language across the public site and the signed-in web app, in light and dark, at desktop and at 375px wide.
- Every screen and every feature that exists today still exists and still works afterwards.
- The pictures (covers, equipment, diagrams) are drawn in code, so they are sharp at any size and need no image files.

## Not in this project

- New features, new pages, or changes to navigation and routes.
- Rewriting the site's words. Copy changes only where a layout needs it (a heading that must break differently, a label that no longer fits).
- The API, the database, the tutor, billing, deployment.
- The typeface used for lesson reading (Source Sans 3 stays, see Type).
- An animated hero. The glass is still in this pass.
- The look on the unmerged `hosting-site-redesign` branch (ultramarine, chalk white, yellow). This project replaces it. Its deployment files are not touched here.

## What would make this a failure

- It reads as a copy of fanout.sh or of Pelmatech.
- Pink spreads: pink buttons, pink links, pink borders, or more than two small pink signals in a view.
- Any 3D clay picture, Bricolage headline, beige surface or dark landing page survives.
- A side accent bar comes back.
- A feature, a screen, or dark mode is dropped to make the work smaller.
- White text sits on a part of the glass where it cannot be read.
- It turns into the usual product look: identical rounded cards with soft grey shadows and gradient washes.

## The system

### Colour

Light theme. The left column uses the token names that exist today in `packages/tokens`, so most components change by token alone. New tokens are marked.

| Token | Value | Use |
|---|---|---|
| `shell` | `#F2F9FC` | App chrome: the sidebar, quiet fills, the page behind panels |
| `background` | `#FCFFFF` | The page. Everything a person reads sits on this |
| `card` | `#FCFFFF` | Panels. Separated from the page by a hairline, not by colour or shadow |
| `foreground` | `#062C40` | Text. A deep navy from the same blue family; there is no black |
| `mutedForeground` | `#547080` | Secondary text (5.2:1 on white) |
| `border` | `#DBE9F0` | Hairlines (decorative; not for the edge of a control) |
| `input` | `#7C97A6` | The edge of inputs, checkboxes and other controls (3.1:1 on white, as controls need 3:1) |
| `secondary` | `#F2F9FC` | Subtle fill inside panels (a row, an input at rest) |
| `accent` | `#E6F3F9` | Hover and pressed fill |
| `primary` | `#0477A2` | Buttons and links that carry text. See the note below |
| `primaryForeground` (new) | `#FFFFFF` | Text on `primary` |
| `primaryEdge` | `#036A91` | Hover and pressed state of `primary` |
| `brand` (new) | `#0593C6` | The owner's sky blue, exact. Large surfaces, progress, ticks, pictures, icons in the active nav item |
| `brandSoft` | `#D9F0F9` | Pale sky: equipment tiles, cover paper |
| `now` (new) | `#D83995` | The owner's pink, exact. Fills and dots |
| `nowDeep` (new) | `#B32478` | Pink as small text (6:1 on white) |
| `nowSoft` (new) | `#FCE6F2` | Background of the "Now" tag |
| `destructive` | `#C42B2B` | A true red, clearly apart from the pink (today's `#D13A45` leans toward it) |
| `success`, `warning` | keep today's values | They pass on the new surfaces |

Notes, all Claude's calls:

- **Navy text.** The owner's three colours contain no dark. `#062C40` is 14.5:1 on white.
- **Buttons are a deeper blue than the brand blue.** White text on `#0593C6` is 3.5:1, which is too low for 14px text. `#0477A2` gives 5.0:1 with white text, and 4.7:1 as link text on the sidebar's `shell`. (An earlier draft said `#0477A2`; it fails on `shell` at 4.48:1.) Use `brand` wherever there is no small text on it; use `primary` wherever there is.
- **The five track colours** (`track-cobalt`, `track-coral`, `track-mint`, `track-violet`, `track-sun` and their `-text` pairs) stop being used. A track is told apart by its cover, and every progress bar is `brand`. Remove the tokens and `trackColor()` once nothing reads them. The admin app's charts use these as series colours today; they move to the ink set under Art (sky, navy, light sky, deep sky).
- **The stage gradient tokens** (`stage`, `stageLine`) go. The stage is glass (below).

Dark theme. Starting values, Claude's call; tune them against real screens and keep every text pairing at 4.5:1 or better.

| Token | Value |
|---|---|
| `shell` | `#041722` |
| `background` | `#062433` |
| `card` | `#0A2D3F` |
| `foreground` | `#EAF6FB` |
| `mutedForeground` | `#8FB3C4` |
| `border` | `#134258` |
| `input` | `#5A8299` (3.5:1 on `card`) |
| `secondary` | `#0A2D3F` |
| `accent` | `#0F3950` |
| `primary` | `#2AAEE0` |
| `primaryForeground` | `#041722` |
| `primaryEdge` | `#55C2EA` |
| `brand` | `#2AAEE0` |
| `brandSoft` | `rgb(5 147 198 / 0.18)` |
| `now` | `#F26BB5` |
| `nowDeep` | `#F79CCB` |
| `nowSoft` | `rgb(216 57 149 / 0.2)` |

The public site follows the visitor's system theme the same way the app does.

**Learner themes keep working.** In Settings, under Appearance, a learner can pick one of ten preset themes (Catppuccin, Rosé Pine, Gruvbox, Ivory, Pastel, Onedark and others), import a theme file, override a few colours, and change the reading font, its size and the heading weight (`packages/core/src/appearance.ts`, `theme-presets.ts`, `apps/web/components/settings/appearance-extras.tsx`). A chosen theme overwrites the existing token names, so the names in the table above must not change. Claude's calls for a themed learner:

- The learner's theme wins. `brand` follows the theme's `primary` and `brandSoft` follows the theme's `brandSoft`. The brand blue, the pink rule and the glass belong to the two Renfy themes, not to a learner's own colours.
- The stage becomes a flat band in the theme's colours: no glass, no bloom.
- `now` stays pink only where it stays readable on the theme's background; otherwise it follows the theme's `primary`.
- Track covers and equipment are pictures and stay as drawn.
- Review: Renfy light and dark get the full pass (every screen, desktop and 375px). Each of the ten presets is checked on Today, a session and Settings at desktop for unreadable text, not for beauty.
- **Heading weight.** The saved default is 700 today (`headingWeight: 700` in `appearance.ts`, which only writes an override when it differs from 700). Headings move to 500, so the default in `packages/core` becomes 500, the override is written when it differs from 500, and 600, 700 and 800 stay as choices. Appearance settings were restored on a branch that has not been released, so no learner has a saved value to migrate. If that turns out to be wrong, saved 700s keep bold headings, which is harmless.

### The pink rule

**Pink marks what to look at, and there is very little of it.** In a picture it marks the point of the picture. Counting for a screen:

- The glass bloom is atmosphere and does not count.
- Beyond the bloom, a view has at most two small pink signals. Today has two: the "Now" tag and today's empty box in the week row.
- In a list, only the most urgent row carries pink (a pink dot, or the "Now" tag). Other rows that are also due say "Due" in navy on a pale sky chip. A heading that shows a count of due items shows the count in `nowDeep` text, only when the list itself shows no pink.
- This applies to Cards ("Due now"), a track page's "Due for review", and the "N reviews due" on Tracks.

Where pink goes:

- the bloom in the glass (landing hero, the stage on each app page)
- the "Now" tag on the set the learner is on
- today's empty box in the week row
- "due today" on a review
- one element in each track cover
- the review moments on the forgetting curve

Where it never goes: buttons, links, focus rings, card borders, headings, error states, charts in general, hover states.

Pink is never the only signal: the "Now" tag has the word in it, and a due row says "Due".

### Type

- **Instrument Sans** for all interface and display text. It already ships in `packages/tokens/assets/site/instrument.woff2` (variable, 400 to 700).
  - Display (56px and up): weight 500, letter-spacing -0.047em, line-height 1.01 to 1.05.
  - Section headings (32 to 40px): weight 500, -0.04em.
  - Small headings (15 to 22px): weight 500 or 600, -0.01em to -0.025em.
  - Body 14px in the app, 15 to 18px on the public site, weight 400.
- **JetBrains Mono** (already shipped as `mono.woff2`) only for numbers that are data: set numbers, minutes, counts, dates, "13 of 189". 11 to 13px. Never for headings or decoration.
- **Source Sans 3** stays for lesson prose (`--font-prose`). Claude's call: changing the reading face is a separate decision and was not shown to the owner.
- **Bricolage goes.** Remove the font file and every use. `--font-display` points at Instrument Sans. The base rule that makes `h1` to `h3` weight 700 becomes 500.
- The app's type ladder (11, 12.5, 14, 16, 20, 25, 32) stays. The public site adds 40 and 74.
- Sentence case everywhere. No all-caps labels.

### Shape

- Radius: controls 9px; rows inside a panel 10px; panels and cards 14 to 16px; glass panels 22px; pills only for hero buttons, tabs and tags. The 28px stage radius goes, and so do the one-off bracket radii in the shell and dialogs.
- Buttons are flat. The 2px "lip" under today's buttons goes.
- Panels on white have a hairline and no shadow. Shadow is only for things that float over the glass.
- Structure comes from hairlines, tables and type size, not from boxes inside boxes.

### Rep ticks

A row of thin upright bars (3px wide, 14px tall, 3px apart), filled from the left. This is Renfy's own mark: it counts reps. Use it wherever something is counted against a total. It only ever shows what the app already knows; this project adds no time tracking and no API change.

- **Today's stage** ("0 of 38 min"): the planned minutes of the sets already done today out of the planned minutes for the day. It is not time spent. Today's data already carries each set's planned minutes and whether it is done.
- **A session's header**: the sets of the day ("Set 2 of 3"), one group of ticks per set.
- **A paper or track**: sections done out of sections.
- **The landing page's day table**: the planned length of each set, as in the mockup. Filled ticks are `brand`; empty ticks are `border` (on glass: white, and white at 30%).

### Ribbed glass

One component. A soft colour field seen through vertical glass ribs.

- **The field** is a stack of blurred shapes on sky blue: lighter sky highlights, deeper blue shadows, and one pink bloom with a small peach core. The mockup's `--scene` values are the reference.
- **The ribs**: the box is cut into equal vertical strips (about 24px wide at desktop; 52 across the landing hero). Each strip shows the field squeezed to half width and centred on the strip, so neighbouring strips repeat a little of each other, which is what makes it read as glass. Over every strip sits a light-to-dark sheen. The mockup does this with plain elements and CSS gradients; no image, canvas or filter is needed. The mockup builds the strips with a script; in the product they are rendered as markup on the server, with no client script.
- **Text on glass** is white, at full strength (no 75% greys), and must meet 4.5:1 for text under 24px and 3:1 for larger text, measured on the pixels actually behind it. Pure white on the owner's sky blue is only 3.5:1, and on the field's light highlight 1.6:1, so: the field is deep blue wherever small text sits directly on it (the top strip under the navigation, the lower left under the paragraph), and the bloom and highlights sit clear of text.
- **Frosted panels** on the glass: a navy tint `rgb(3 46 77 / 0.5)` under a 22px background blur, a white hairline at 30%, radius 22px, white text. The tint is what keeps text readable wherever the panel overlaps the bloom or a highlight (worst case about 4.8:1). The mockup's original panels were white at 16%, which looked lighter but put 3:1 text on the field; the saved mockup now uses the tint. Rows inside a panel are white at 10%.
- **The "Now" tag on glass** is `nowDeep` `#B32478` with white text (6.1:1). On white pages it is `nowDeep` text on `nowSoft`. The exact pink `#D83995` is for fills and dots only: white text on it is 4.2:1.
- **Check it by measuring.** The build includes a script that screenshots each glass screen in both themes at desktop and 375px, samples the pixels behind every text element, and fails if one falls below its ratio.
- **Buttons on glass** are white pills with navy text.
- In dark theme the glass is the same, slightly deeper.
- With `prefers-contrast: more`, drop the field and ribs and use flat `primary`.

Where it is used:

| Place | Form |
|---|---|
| Landing hero | Full width, about 670px tall at desktop |
| Closing call to action on public pages ("Your first set is waiting.") | A shorter band |
| Top of `/learn`, `/learn/<slug>`, legal pages, public profile | A short band behind the page title |
| Sign in, sign up, password pages | Behind or beside the form |
| The stage at the top of each signed-in page | A band about 148px tall, radius 18px, holding the page title, its one sentence, and the page's main number or action in a frosted pill |
| Set complete | The one place the glass fills the screen |

The stage today is "one hero per page: title, sentence, one main action, a piece of equipment". It keeps that job. The equipment slot goes; the bloom takes its place.

### Art

Three kinds of picture, drawn one way: **flat print**. Solid shapes, no outlines, no gradients, no text inside the picture. A fine paper grain is laid over each picture (the mockup's `--grain`, multiplied at about 22%; about 6% on white panels).

Inks: navy `#062C40`, sky `#0593C6`, deep sky `#04618A`, light sky `#8FD3EE`, pale sky `#BFE6F5` and `#D9F0F9`, white `#FCFFFF`, and pink `#D83995` for exactly one element.

**1. Track covers.** Every track is a paperback, in the spirit of 1960s science paperbacks: coloured paper and one simple picture of the idea at the heart of the subject.

- Drawn on a 288 by 200 canvas. Shown landscape on shelves and cropped to a small portrait thumbnail beside a track's name.
- Paper is one of: `#D9F0F9`, `#BFE6F5`, `#0593C6`, `#04618A`, `#062C40`. Vary it along a shelf so neighbours differ.
- Shapes: circles, pills, rectangles, straight lines and simple curves.
- Exactly one pink element, and it is the point of the picture.

The 22 tracks in the library each get a designed cover. Eight are drawn in the mockup; copy those. The other fourteen are the builder's to draw from the idea given here.

| Track | Idea | Pink element | In mockup |
|---|---|---|---|
| `ostep` Operating systems | Time slices on a scheduler: four rows of pills | The running slice | yes |
| `distsys` Distributed systems | Five machines in a ring, all joined | The leader | yes |
| `dbsys` Database systems | A B-tree: one block, then three, then a row of leaves | The key that was found | |
| `interp` Compilers and interpreters | A line of tokens with a syntax tree rising from it | The root of the tree | |
| `networks` Computer networks | A packet wrapped in layers: nested rounded boxes | The payload at the centre | |
| `sre` Site reliability | A long bar of uptime with thin gaps | The slice of error budget left | |
| `analysis` Real analysis | A sequence bouncing in toward its limit, inside a band | The last point | yes |
| `algebra` Abstract algebra | A hexagon and its rotations laid over each other | One marked corner | |
| `fcla` Proof-based linear algebra | A grid sheared by a matrix, with the unit square | Where (1, 1) lands | yes |
| `probability` Probability | Dots stacked into a bell shape | The top dot of the middle column | |
| `dlpapers` Deep learning | Three layers of dots, every dot joined to the next layer | The output | yes |
| `rl` Reinforcement learning | A grid world with a path through it | The goal | |
| `inference` LLM inference | Rising bars under a smooth curve | The end of the curve | yes |
| `d2l` Dive into Deep Learning | Contour rings with a path stepping downhill | The minimum | |
| `sicp` Programming and computation | Squares nested and turned inside each other | The innermost square | yes |
| `algorithms` Algorithm design | A bar split in halves, then quarters, then eighths | One piece at the bottom | |
| `lf` Proofs about programs | A proof tree: premises over lines over a conclusion | The conclusion | |
| `crypto` Cryptography | Six wires crossing from top to bottom | One wire | yes |
| `ctfp` Category theory | Four dots in a square with arrows round it | The diagonal arrow | |
| `algos` Classic algorithm problems | A binary tree | The path to one leaf | |
| `js` JavaScript | A ring of waiting squares: the event loop | The one being run | |
| `econ` Economics | Two curves crossing | The crossing point | |

Tracks outside the library (a learner's own track, a track the tutor builds, a community track) get a **generated cover**: the track's id picks one of about eight plain motifs (rings, steps, a grid, a wave, a stack, a fan, dots, a weave), a paper colour and where the pink element sits. The same id always gives the same cover. It follows the same rules, so a generated cover and a designed one sit together on a shelf.

The covers must have one source that both the web app and, later, the phone app can draw from.

**2. Equipment.** The gym equipment that stands for the three sets, redrawn flat: flash cards for Warm up, an open book for Learn, a dumbbell for Practise. Navy and sky shapes with white details, on a pale sky tile (48px in rows, 64px and larger where it stands alone). A set that is not yet the learner's turn shows its equipment in grey at half strength.

The app has nineteen clay pictures today. They become:

| Today | After |
|---|---|
| `cards`, `book`, `dumbbell` | Flat versions, as in the mockup |
| `cube`, `notebook`, `pencil`, `stopwatch`, `molecule` | Flat versions in the same style, the builder's to draw |
| `kettlebell-cobalt`, `-coral`, `-mint`, `-violet`, `-sun` | One flat kettlebell |
| `kettlebell-ghost` | The flat kettlebell in its grey "not yet" state |
| `book-closed-cobalt`, `-coral`, `-mint`, `-violet`, `-sun` | The track's cover. Wherever a closed book stood for a track, the cover thumbnail stands for it now |

Equipment still floats gently where it floats today (`.rf-float`), and still stops for people who ask for reduced motion.

**3. Diagrams.** The forgetting curve on the landing page is the model: a navy line, sky halftone dots under it, a dashed grey line for "without reviews", pink dots at each review, mono labels. Any explanatory diagram elsewhere follows it.

**What goes:** every clay `.webp` (books, dumbbell, kettlebells, stopwatch, cards, cube). The app screenshots used on the landing page show the old look, so they are captured again from the redesigned app at the end, in light and dark.

## The public site

Sections and their order stay as they are today. Each is restyled.

**Landing page**

1. **Hero** on ribbed glass. White logo and navigation at the top; "Sign in" and a white "Start free" pill at the right. Lower left: a frosted tag ("A gym for thinking and learning", with a pink dot), the headline at 74px, the paragraph, a white "Try one set" pill, and "See how a day works" as an underlined link. The line under the buttons that today says whether Renfy is free, on trial, or invite only keeps its logic. Right: two frosted panels, "Today" (three sets: one done, one with ticks and the pink "Now" tag, one to come) and a review card ("due today", a question, "Show answer"). These two panels replace today's five floating cards.
2. **Try one set**: the working sample set, on white, in one hairline panel. Its three steps (Learn, Recall, Done) are tabs with ticks. It works without any script today and a test holds it to that; keep it so.
3. **How a day works**: one hairline table, a row per set: equipment, set number and name, what happens, ticks for its length, minutes. A last row gives the total. The Today screenshot stays below it, captured again.
4. **What makes it stick**: the forgetting curve print, in place of the stopwatch picture and the current chart.
5. **The feature rows**, each with a fresh screenshot in a hairline frame.
6. **Tracks**: a shelf of covers, four across, with tabs for each area, and the "Or have one built" card as the last tile.
7. **The row of subjects** that scrolls sideways: kept, in mono on a hairline, stopped for reduced motion.
8. **The example profile**: a hairline panel. Its notes become white and pale sky cards; the cork board and yellow sticky notes go.
9. **Pricing teaser** (only when pricing is switched on), **Plain answers** (a ruled list that opens and closes), **Ask for a place** (when sign-ups are by invite).
10. **Closing call to action** on a shorter glass band, then the footer.

At 375px the hero stacks: tag, headline (about 44px), paragraph and buttons first, then only the "Today" panel. Ribs stay about 24px wide. Tables become stacked rows; the shelf goes to two across, then one.

**Other public pages** (`/learn`, `/learn/<slug>`, `/pricing` while it redirects, `/terms`, `/privacy`, `/u/<handle>`, sign in, sign up, password reset, not-found and error screens) use the same parts: a short glass band for the title, white below, hairline panels, covers wherever a track appears.

**When pricing is switched on** (`PRICING=on` on the API; it is off while Renfy is free), the pricing page, the pricing section and navigation link on the landing page, the billing section in Settings, and the trial wording on the main buttons all appear. Claude's call: they are restyled with the same parts and no new design, and the public site and Settings get one extra review pass with the switch on. Nothing is left in the old look for the day it is turned back on.

Link previews, the site icon and the browser theme colour move to sky blue.

## The signed-in app

The layout of every screen stays. The parts change.

- **Shell.** Sidebar on `shell` with a hairline at its edge. The active item is a white row with a hairline and a sky icon. The main area is white and runs to the edges: the rounded page panel goes. Top bar 52px with a hairline under it. Every item in the navigation today stays (the mockup shows only some of them).
- **Stage.** The glass band described above, on every page that has a stage today.
- **Today.** Under the stage, one hairline panel with a row per set: equipment tile, name, what it holds, minutes. The set the learner is on carries the pink "Now" tag and shows its items with a blue "Start" button on the first; later sets have grey equipment. No edge bar. Below: the week (seven boxes, studied days filled sky, today outlined in dashed pink), "Your tracks" (cover thumbnail, name, count, a thin sky bar, the next section), and "Recent".
- **Tracks.** Shelves of covers by area, the learner's own tracks with generated covers.
- **A session** (lesson, review, practice). A white reading column. The header shows the track's cover thumbnail, the section, and ticks for the set. The learner's own messages sit in a `secondary` row. The composer is a hairline box with a blue send button.
- **Everything else** (Progress, Week, Notebook, Cards, Recall, Knowledge graph, Background agents, Profile, Settings, Welcome, set complete, dialogs, the search box, loading and empty screens) takes the tokens, the stage, flat equipment on empty screens, and sky for every chart. Where a chart or the graph needs a second tone it uses navy and light sky, never a new hue. Pink is only for what is due now.
- **Dark theme** for all of it.

## Order of work

Each phase leaves the product working and is reviewed in the browser, light and dark, at desktop and 375px, before the next begins.

1. **Foundation.** Tokens for both themes, fonts, the base parts (button, card, chip, input, dialog, row, progress, empty state), rep ticks, ribbed glass, the art source with the three set pieces, the eight mockup covers and the generated cover.
2. **Public site.** Landing page, then the other public pages, sign-in screens, link previews and icon.
3. **App.** Shell and stage, Today, Tracks, a session, then the remaining screens.
4. **Finish.** The other fourteen covers, fresh landing-page screenshots, removal of the clay images, Bricolage and unused tokens. Then the admin app (tokens, chart colours and a look over each screen) and the phone app (tokens, flat equipment and covers in place of its clay images, and a flat stage). Claude's calls for the phone app:

- **Stage.** The phone's stage and the panel that holds Today's workout (`apps/mobile/components/ui/Stage.tsx`, `components/today/StageFrame.tsx`) are drawn from the stage gradient tokens that go. They become a flat sky band with a soft field and pink bloom drawn with `react-native-svg` (already a dependency), with no ribs and no blur. Today's rows, tags and ticks match the web.
- **Fonts.** The phone shows system fonts today because the tokens package ships no `.ttf`. Add Instrument Sans and JetBrains Mono as `.ttf` (both under the SIL Open Font License) to the tokens package and load them with `expo-font`, which is already installed.
- **Tests.** `apps/mobile/test/palette.test.ts`, `screens-logic.test.ts` and `today-words.test.ts` pin today's colours and picture names; update them with the change.

The phone app and the admin app share `@renfy/tokens`, so their colours move in phase 1. Claude's call: they are checked for breakage then, and finished properly in phase 4.

## Constraints

- **Branch.** Work on `redesign/sky-glass` in `~/Developer/renfy/wt/redesign`. Nothing is pushed or merged without the owner saying so. Other sessions are working on `tracks-catalogue` and `tracks/*`; when `tracks-catalogue` moves, merge it in rather than working around it.
- **Tests.** The existing suites (api, web, core, mobile) stay green. Tests that pin a class name, a colour or an image file are updated in the same change that makes them out of date, and a change in behaviour gets a test first.
- **Reading.** Text contrast at least 4.5:1 (3:1 for 24px and larger). Visible keyboard focus: a `primary` ring on white, a white ring on glass.
- **Weight.** No image files for art. The glass must not make a page slow to scroll on a phone; if it does, use fewer ribs before anything else.
- **Token names stay.** Learner themes and the phone app read the existing names. Add names; do not rename or remove the semantic ones.
- **Review.** Every screen is looked at in the browser before it is called done. The owner's bar: everything is designed, every state, in both themes and both widths.

## Where things live today

Paths are from the repository root. This is a map, not a list of every file to touch.

- **Tokens.** `packages/tokens/src/tokens.css` holds the light values once and the dark values twice (under `.dark` and again under the system-theme media query). `packages/tokens/src/index.ts` repeats all of them for the phone app, along with `trackColor()`, `fonts`, `radii`, `typeScale` and the `equipment` list. Nothing generates one from the other: change every copy together.
- **Web theme and base rules.** `apps/web/app/globals.css` maps tokens into Tailwind (`@theme inline`) and holds the `h1` to `h3` rule, `.rf-stage`, `.rf-float` and `.rf-prose`. Fonts are set up in `apps/web/app/fonts.ts`. The admin app has its own copies in `apps/admin/app/globals.css` and `apps/admin/app/layout.tsx`.
- **Base parts.** `apps/web/components/ui/` (button, card, chip, dialog, empty-state, equipment, input, progress-bar, row, stage, page-loading and others). The admin app has its own button in `apps/admin/components/ui/index.tsx`.
- **Shell.** `apps/web/components/shell/` (`app-shell.tsx`, `sidebar.tsx`, `top-bar.tsx`, `logo.tsx`, `dead-end.tsx`). Theme switching is in `apps/web/lib/theme.ts`.
- **Stage.** `components/ui/stage.tsx` plus the `.rf-stage` class, on about seventeen pages; the class is also used directly in Today, Welcome, a track's page, set complete and the loading skeleton.
- **Equipment.** `components/ui/equipment.tsx` draws `/gym/<kind>.webp`. The files are in `packages/tokens/assets/gym`, copied by hand into `apps/web/public/gym`; the site's pictures are in `packages/tokens/assets/site` and `apps/web/public/site`. About 29 web files use `Equipment`. The phone app reads the same files through `apps/mobile/components/ui/Equipment.tsx`.
- **A track's colour and picture.** Worked out from the track's id, never stored: `trackColor()` in `packages/tokens/src/index.ts`; `apps/web/components/tracks/track-utils.ts`; `components/progress/gear.tsx`; `components/today/lines.ts`; `components/welcome/welcome-panel.tsx`; `components/chat/lesson-bar.tsx`; `components/marketing/learn-data.ts` and `data.ts`; on the phone `components/tracks/logic.ts` and `components/today/words.ts`; admin chart colours in `apps/admin/components/charts.tsx`. No database change is needed.
- **Public site.** `apps/web/components/marketing/`: `chrome.tsx` (frame, top bar, footer, screenshots), `landing.tsx`, `sample-set.tsx`, `learn.tsx`, `pricing.tsx`, `legal.tsx`, `data.ts`, and `marketing.css` (45 KB, scoped under `.mk`, with its own palette, about 113 hard-coded colours, and its dark block written twice). Sign-in screens: `components/auth/`. Public profile: `components/profile/public-shell.tsx`.
- **Colours written outside the tokens.** `apps/web/lib/og.tsx` (link previews), `app/icon.svg`, `app/layout.tsx` (browser theme colour), `app/global-error.tsx`, `components/shell/logo.tsx`, the curve in `components/marketing/landing.tsx`, `components/settings/appearance-extras.tsx`, and about seventeen literals in the phone app.
- **Learner themes.** `packages/core/src/appearance.ts`, `packages/core/src/theme-presets.ts`, `apps/web/components/workspace/appearance-style.tsx`, and the appearance section in settings.
- **Landing-page screenshots.** `apps/web/public/site/app-{today,tracks,progress,notebook,finish}-{light,dark}.webp`. `scripts/shot.mjs` takes screenshots as PNG; turning them into `.webp` is a manual step.
- **Tests that pin the look.** `apps/web/test/ui.test.tsx` (the button lip); `today.test.tsx`, `tracks.test.tsx`, `set-complete.test.tsx` and `w7-findable.test.tsx` (which picture and colour a track or set gets); `w6-marketing.test.tsx` (the headline's words, the sample set's structure and its having no script); `apps/mobile/test/palette.test.ts`, `screens-logic.test.ts` and `today-words.test.ts` (exact colour values and picture names).
- **Documents that will be out of date.** `docs/research/screens-and-look.md`.

## Left to the builder

- Component names and where the art source lives, as long as web and phone can share it.
- The drawings for the fourteen remaining covers and the generated motifs, within the rules.
- Exact dark values and the field's shapes, within the contrast rule.
- How each screen reflows at 375px.

## Claude's calls, for the owner to check

1. Navy `#062C40` for text, since the three colours have no dark.
2. Buttons in `#0477A2`, a little deeper than the brand blue, so white text on them can be read.
3. The dark theme's colours.
4. Lesson reading stays in Source Sans 3; everything else is Instrument Sans.
5. Ideas for the fourteen covers not in the mockup, and generated covers for tracks outside the library.
6. The five track colours stop being used; covers tell tracks apart.
7. The landing page's app screenshots are captured again at the end.
8. No animation in the glass for now.
9. The phone and admin apps are finished last.
10. The unmerged `hosting-site-redesign` look is dropped in favour of this one.
11. When a learner has picked their own theme, the stage is flat in that theme's colours, with no glass.
12. Frosted panels are tinted navy, so they are a little deeper than the mockup the owner approved. Checked against the contrast rule, the lighter panels failed it. The saved mockup shows the tinted version.
13. Controls get their own edge colour (`input`), darker than hairlines, so they can be seen.
14. Buttons lose their raised lip, and the main area loses its rounded panel.
15. The landing page's five floating cards become two frosted panels; the cork board and yellow notes on the example profile go.
16. The phone app gets Instrument Sans bundled; it shows system fonts today.
17. A learner's chosen theme overrides Renfy's colours and turns the glass off; only Renfy light and dark get the full review, the ten presets get a readability check.
18. Heading weight default in `packages/core` becomes 500, with no migration, because appearance settings are not released yet.
19. The paid mode is restyled with the same parts and reviewed once with the switch on.
20. Pink: the bloom does not count, at most two small signals per view, and in a list only the most urgent row is pink. Today keeps its "Now" tag and its dashed box, as in the mockup.
21. Rep ticks count planned minutes of finished sets (Today) and sets of the day (a session). No time tracking is added.
22. The phone's stage is a flat band with a drawn field, not native glass.
