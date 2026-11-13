# Sky glass redesign, phases 2 and 3: the screens. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign every screen a learner sees, the public site (phase 2) and the signed-in web app (phase 3), using the parts phase 1 built.

**Architecture:** Two independent tracks run at the same time in two worktrees cut from `redesign/sky-glass` once phase 1 has landed: track A (`redesign/public`, `~/Developer/renfy/wt/sky-public`) owns `apps/web/components/marketing/`, `components/auth/`, `components/profile/public-*`, `lib/og.tsx`, `app/icon.svg`, `app/global-error.tsx` and `app/(public)/`; track B (`redesign/app`, `~/Developer/renfy/wt/sky-app`) owns everything else in `apps/web`. Within a track, tasks run one at a time. Both tracks merge back into `redesign/sky-glass` at the end. Layouts change; behaviour, routes, data and test IDs do not.

**Tech Stack:** Next.js app router, Tailwind v4, Vitest + Testing Library; the phase 1 parts: `Glass`, `Frost`, `Ticks`, `Art`, `TrackCover`, `Equipment` (flat, with `dim`), `Chip tone="now"`, tokens `brand`, `primary-foreground`, `now`, `now-deep`, `now-soft`.

**Spec:** `docs/superpowers/specs/2026-11-13-sky-glass-redesign-design.md`, sections "The public site", "The signed-in app", "The system" and "Art". Approved mockup: `docs/superpowers/specs/assets/2026-11-13-sky-glass-mockup.html` (landing page, Today). Where the plan is silent on how a screen looks, the spec and the mockup decide.

## Global Constraints

- Everything in phase 1's Global Constraints still holds (exact colours, contrast floors, pink never on buttons, links, focus rings, borders, headings or errors, no side accent bars, no image files for art, no client script for glass, reduced motion and high contrast respected, never push or merge).
- Behaviour does not change: every route, link, button action, form, query, test ID (`data-testid`) and accessible name that exists today still exists and does the same thing. Existing tests change only where they pin a look (a class name, a picture name), never where they pin behaviour.
- Pink rule: the glass bloom does not count; at most two small pink signals per view beyond it; in a list only the most urgent row is pink, other due rows say "Due" in navy on a pale sky chip.
- Glass text: white at full strength on deep parts of the field or inside `Frost`; buttons on glass are white pills with navy text.
- Type: Instrument Sans everywhere (via `font-display`/`font-ui`), weight 500 for headings; JetBrains Mono (`font-mono`) only for numbers that are data, 11 to 13px. Sentence case, no all-caps labels.
- Shape: hairlines (`border-border`) for structure, no shadows on white, radii per the spec (controls 9px, rows 10px, panels 14 to 16px, glass panels 22px).
- Every screen is looked at by the controller in the browser (`sky-web` on 3040 with the seeded test learner), in light and dark, at desktop and 375px, before its task is complete.
- Commit messages end with `Co-Authored-By: <your model name> <noreply@anthropic.com>`. Run the full web suite and `pnpm typecheck` before each commit.

## Review Focus

1. **Signed-out, invite-only and pricing-on visitors** see the right landing-page buttons and note line (the `noteEnd`/`cta` logic in `landing.tsx`). Track A keeps `w6-marketing.test.tsx` green and adds a pricing-on render test.
2. **A learner with nothing yet** (no tracks, no reviews) gets the first-track Today, empty states with flat equipment, and no broken glass. Track B adds a Today test for the empty view.
3. **A learner on their own theme** (for example Catppuccin Mocha) sees flat stages, readable buttons and no sky glass. Checked in the browser in B1.
4. **Keyboard users** can still pick a set on Today, open every row, and see focus on glass (white ring) and on white (primary ring). B2 keeps the rack's button semantics.
5. **Phone width** (375px): the hero stacks, tables become rows, shelves go to two then one across, the stage stays readable. Checked in the browser for every task.

---

## Track A: public site (worktree `wt/sky-public`, branch `redesign/public`)

### Task A1: Site frame and landing hero

**Files:** `components/marketing/chrome.tsx`, `components/marketing/landing.tsx` (hero only), `components/marketing/marketing.css`; tests `test/w6-marketing.test.tsx`, new `test/landing-hero.test.tsx`.

- `marketing.css` takes its colours from the `--rf-*` tokens. Delete the local palette (`--wash`, `--deep`, `--amber`, `--pillbg`, `--cork*`, `--sheet`, `--grid`, `--sticky*`, the `--t-*` tints) and both duplicated dark blocks as their uses go; keep the `.mk` scope. Fonts are `--nf-ui` and `--nf-mono`.
- Top bar: on the landing page it sits on the glass (white logo `Logo color="#fff"`, white links, white "Start free" pill); on every other public page it is white with a hairline under it and the sky logo.
- Hero: `<Glass field="hero">` about 670px tall at desktop. Lower left: a frosted tag (`Frost`, small pill, pink dot) "A gym for thinking and learning", `h1` "Three sets a day." / "What you learn stays." at 74px weight 500 tracking -0.047em (no `<em>` accent on the second line), the lede, a white "Try one set" pill to `#try`, and the existing second button (sign in or the sign-up `cta`) as an underlined white link, then the existing note line. Right: two `Frost` panels, "Today" (three set rows: one done, one with glass `Ticks` 7 of 10 and a "Now" tag in `nowDeep`, one with minutes) and a review card ("due today", the determinant question, a white "Show answer" pill that is decorative, `aria-hidden` like today's cards). The five floating `.pc` cards go.
- 375px: tag, headline (about 44px), lede and buttons first, then only the Today panel.

- [ ] Write `test/landing-hero.test.tsx`: the hero renders inside `.rf-glass`; the h1 text is exactly "Three sets a day. What you learn stays."; the two hero buttons keep their hrefs for open sign-ups, invite-only and pricing-on configs (copy the config shapes from `w6-marketing.test.tsx`); the decorative panels are `aria-hidden`. Run it and see it fail.
- [ ] Implement. Run the web suite and typecheck. Commit "Put the landing page on ribbed glass".

### Task A2: The rest of the landing page

**Files:** `components/marketing/landing.tsx`, `sample-set.tsx`, `data.ts`, `marketing.css`, `pricing-teaser.tsx`; tests `w6-marketing.test.tsx`, `w7-findable.test.tsx`, new `test/landing-sections.test.tsx`.

Sections, in today's order (spec "The public site", items 2 to 10):
- **Try one set** (`#try`): one hairline panel; Learn, Recall, Done as tabs with ticks. The structure tests pin stays (`#try-learn`, `#try-recall`, `#try-done`, `details.ts-peek`, radios `answer` and `rate`, `.ts-btn` to `/sign-up`, no script).
- **How a day works** (`#day`): one hairline table, a row per set: `Equipment` tile (cards, book, dumbbell at 48px), "Set n" in mono and the name, what happens, `Ticks` for its length (12 ticks, filled 2, 6, 4), minutes in mono; a total row. Keep the Today screenshot below it.
- **What makes it stick** (`#stick`): the forgetting-curve print from the mockup (`.lp-curve` SVG), drawn inline with tokens for navy and sky, pink review dots, mono labels. The stopwatch picture and the old chart go.
- **Feature rows**: hairline frames around the existing screenshots (re-shot in phase 4).
- **Tracks** (`#tracks`): a shelf of `TrackCover variant="shelf"` cards, four across, tabs per area, the "Or have one built" card last. Links keep class `tk` (a test selects `a.tk`); `data.ts` keeps `book` (a test compares it with `trackColor`).
- **Subjects marquee**: mono text on a hairline, stopped for reduced motion.
- **Example profile**: a hairline panel with white and pale sky note cards; no cork, no yellow notes.
- **Pricing teaser** (only with pricing on), **Plain answers** (ruled `<details>` list), **Ask for a place** (invite only).
- **Closing call to action**: `<Glass field="band">`, white headline, white pill. Then the footer on white with hairline.

- [ ] Write `test/landing-sections.test.tsx`: `#day` has three set rows each with an equipment picture and a `role="img"` ticks label; `#stick` has an SVG with an accessible description; every track card in `#tracks` contains an SVG cover; the closing section is inside `.rf-glass`. See it fail.
- [ ] Implement. Web suite and typecheck. Commit "Redesign the rest of the landing page".

### Task A3: The other public pages, sign-in screens, previews and icon

**Files:** `components/marketing/learn.tsx`, `learn-data.ts`, `pricing.tsx`, `legal.tsx`, `components/auth/*`, `components/profile/public-shell.tsx` and `sections.tsx`, `app/(public)/u/[handle]/*`, `components/shell/dead-end.tsx`, `lib/og.tsx`, `app/icon.svg`, `app/global-error.tsx`, `marketing.css`; tests `w7-findable.test.tsx`, `w4-pages.test.tsx`, `w8-confirm-email.test.tsx`.

- `/learn` and `/learn/<slug>`: a short `Glass field="band"` behind the title; shelves of `TrackCover` cards (classes `lp-shelf`, `lp-card`, `lp-more` stay for tests); a track page shows its cover large beside the facts, the plan as a hairline table with mono numbers.
- `/pricing`, `/terms`, `/privacy`, public profile `/u/<handle>`, not-found and error screens: glass band title, white body, hairline panels. Pricing on: plans as hairline columns, the chosen plan marked with a sky hairline and a "Most picked" chip in `brand` tone (never pink).
- Sign in, sign up, forgot and reset password: the form on a white card beside (desktop) or under (375px) a `Glass field="band"` panel with the wordmark in white.
- `lib/og.tsx` link previews: sky field, white title, navy text on white strip; `app/icon.svg`: white mark on `#0593c6`; `global-error.tsx` inline colours to the new light and dark values.

- [ ] Add to `w7-findable.test.tsx` (or a new `test/public-pages.test.tsx`): `/learn` cards each contain a cover SVG; the sign-in page renders inside a layout that contains `.rf-glass`; `lib/og.tsx` output contains `#0593c6` and not `#2f5bff`. See them fail.
- [ ] Implement. Web suite and typecheck. Commit "Redesign the public pages and sign-in".

### Task A4: Measure the text on glass

**Files:** create `scripts/glass-contrast.mjs` (repo root), `docs/superpowers/specs/assets/` unchanged.

- A Node script using `puppeteer-core` (already a root devDependency) and the local Chrome (`CHROME_PATH`, defaulting to `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`). Arguments: a base URL and a list of paths. For each path, in light and dark (`page.emulateMediaFeatures([{ name: "prefers-color-scheme", value }])`) and at 1280 and 375 wide: screenshot, then for every element inside `.rf-glass` that has its own text, sample the screenshot's pixels behind the text box (the 10% darkest and lightest of the box), compute the contrast with the element's computed colour, and fail (exit 1, list the element, path, mode and width) when it falls below 4.5:1, or 3:1 for text 24px and larger.
- [ ] Run it against `sky-web` for `/`, `/learn`, `/sign-in` and record the output in the task report. Fix any failure in the CSS of the page concerned. Commit "Measure text contrast on glass".

---

## Track B: signed-in app (worktree `wt/sky-app`, branch `redesign/app`)

### Task B1: Shell and stage

**Files:** `components/shell/app-shell.tsx`, `sidebar.tsx`, `top-bar.tsx`, `logo.tsx`; `components/ui/stage.tsx`, `page-loading.tsx`, `button.tsx`; every caller of `Stage` that passes `equipment` (`background-view`, `cards-view`, `graph-page`, `notebook-view`, `profile-view`, `progress-view`, `recall-view`, `settings-page`, `today-page`, `community`, `designer`, `import`, `tracks-page`, `week-view`); `app/globals.css` (remove `.rf-stage` once unused); tests `ui.test.tsx`, new `test/stage.test.tsx`.

- Shell: sidebar on `bg-shell` with a hairline at its edge; active item a `bg-card` row with a hairline and a `text-brand` icon; main area `bg-background` running to the edges (the rounded page panel goes); top bar 52px with a hairline under it. Every navigation item stays.
- `Button` gains variant `"glass"`: white pill, navy text (`bg-white text-[#062c40] rounded-full`), hover `bg-white/90`, focus ring white.
- `Stage` becomes a `Glass field="band"` about 148px tall at desktop (radius 18px, `overflow-hidden`): page title (white, 32 to 36px, weight 500), the one sentence, and `action` on the right inside a `Frost` pill or as `glass` buttons. The `equipment` prop is removed and every caller updated. At 375px the title and sentence stack and the action wraps below.
- `PageLoading` uses the new stage.
- [ ] Write `test/stage.test.tsx`: `Stage` renders inside `.rf-glass` with its title as the page's `h1`, its sentence and its action; passing a `glass` Button renders a white pill. Update `ui.test.tsx` if it pinned the old stage. See it fail.
- [ ] Implement. Web suite and typecheck. Controller checks in the browser, including a learner theme (Catppuccin Mocha) where the stage must be flat. Commit "Put every page under a glass stage".

### Task B2: Today

**Files:** `components/today/today-body.tsx`, `rack.tsx`, `today-page.tsx`, `lines.ts`; `app/globals.css`; test `today.test.tsx`, new `test/today-plan.test.tsx`.

- Stage: "Today's workout", the greeting and date as its sentence, and on the right a `Frost` pill with glass `Ticks` (15 ticks) and mono "N of M min", where M is the day's planned minutes (`warmup.minutes + main.minutes + cooldown.minutes` from today's data, counting only sets that exist) and N the planned minutes of the sets already done today. It is not time spent.
- The rack becomes one hairline panel with a row per set (the mockup's `.plan`): `Equipment` tile at 48px (cards, book or dumbbell; `dim` for sets that are not the learner's turn), "Set n" in mono, the set's name and line, minutes in mono on the right. The set the learner is on carries `Chip tone="now"` "Now" and is open, showing today's existing set content (`WarmupSet`, `MainSet`, `PractiseSet`) inside the row with the first action as the `primary` button. Other rows are buttons that open them. No coloured edge bar. Keep the test IDs (`workout-rack`, `rack-<key>`, `workout-warmup`, `workout-main`, `workout-cooldown`, `today-workout`) and keep `aria-pressed` (or `aria-expanded`) on the row buttons.
- First-track Today (`FirstTrackStage`): the stage, then one hairline panel that explains the three sets with their equipment and the button to pick a track.
- Below: "This week": seven boxes, studied days filled `bg-brand`, today a dashed `border-now` box when not yet studied (the kettlebells go), the goal line and a `brand` bar; "Your tracks": `TrackCover variant="thumb"`, name, mono count, a thin `brand` bar, the next section; "Recent" or "Pick up where you left off": hairline rows.
- `rf-stage` and `kettlebell-*` are no longer used here.
- [ ] Write `test/today-plan.test.tsx` from the fixtures in `today.test.tsx`: the current set's row shows "Now" and its actions; the other rows are buttons that open them; the stage ticks label reads "0 of 38 min" for the fixture with nothing done (adjust to the fixture's minutes); a view with no tracks renders the first-track panel; there are at most two elements with a `now` class in the page. See it fail.
- [ ] Implement; keep `today.test.tsx` green, changing it only where it pinned a look. Web suite and typecheck. Controller browser check. Commit "Redesign Today as one plan".

### Task B3: Tracks

**Files:** `components/tracks/tracks-page.tsx`, `track-page.tsx`, `community.tsx`, `community-route.tsx`, `import.tsx`, `designer.tsx`, `track-utils.ts`; `components/progress/gear.tsx`; tests `tracks.test.tsx`.

- Tracks: shelves by area with `TrackCover variant="shelf"` cards (name, source, mono sections and hours, `brand` progress bar for tracks the learner has), the learner's own and community tracks with their generated covers, "N reviews due" as a navy "Due" chip (pink only on the most urgent).
- A track's page: the stage with the track's title; the cover at shelf size beside the facts; sections as a hairline table with mono numbers and done ticks; "Due for review" list following the pink list rule; community and import and the designer restyled with hairline panels.
- `trackArt` and `shelfColor` remain for now (tests pin them) but screens stop using colour fills: progress bars are `var(--rf-brand)`, closed-book pictures become covers.
- [ ] Add to `tracks.test.tsx`: the tracks page renders one cover SVG per track card; a due list marks only its first row with the now chip. See them fail.
- [ ] Implement. Web suite and typecheck. Controller browser check. Commit "Put track covers on the shelves".

### Task B4: A session, set complete and welcome

**Files:** `components/chat/lesson-bar.tsx`, `chat-view.tsx`, `transcript.tsx`, the composer component in `components/chat/`; `components/set-complete/set-complete.tsx`, `week-row.tsx`; `components/welcome/*`; tests `set-complete.test.tsx`, chat tests that exist.

- Session header: the track's `TrackCover variant="thumb"`, the section, and `Ticks` counting the day's sets ("Set 2 of 3"); "Finish section" as a secondary button. The learner's messages sit in a `bg-secondary` row; the composer is a hairline box with a `primary` send button. Reading column stays `.rf-prose`.
- Set complete: the one place glass fills the screen: `Glass field="hero"` with a `Frost` panel holding the existing content (title, streak, week row, takeaway, next action as a white pill). Keep its test IDs.
- Welcome: stage-less steps on white with the three sets' equipment, track choice with covers.
- [ ] Update `set-complete.test.tsx` only where it pins a look; add one test that set complete renders inside `.rf-glass`. Web suite and typecheck. Controller browser check. Commit "Redesign the session, set complete and welcome".

### Task B5: Every other screen

**Files:** `components/{progress,week,notebook,cards,recall,graph,background,profile,settings}/*`, `components/log-dialog.tsx`, `components/ui/{dialog,empty-state}.tsx`, quick search; tests that cover them.

- Each takes the stage (B1), hairline panels, flat equipment on empty states, mono numbers, and sky for every chart (second tones navy and light sky). Pink only for what is due now, under the list rule. Settings, appearance: the theme previews keep working; the Renfy default preview shows sky and white.
- [ ] For each screen, keep its tests green; add a test only where a behaviour could break (for example the cards page's due list follows the pink list rule). Web suite and typecheck. Controller browser check of every screen in both themes and widths. Commit per screen group.

---

## After these tracks

- Merge `redesign/public` and `redesign/app` into `redesign/sky-glass` (controller, locally), run every suite, and do the whole-branch review.
- Phase 4 (separate plan): the other fourteen covers, fresh landing-page screenshots, removal of the clay pictures, Bricolage, the track colours and the temporary stage tokens, the admin app and the phone app.
