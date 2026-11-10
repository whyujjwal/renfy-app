# Renfy public profile: design

Date: 2026-11-10. Status: waiting for the owner's approval. Nothing is built.

This file sits in `~/Learning/` so the owner can open it. Once approved it goes into the app repo (`~/Developer/renfy-app`, moved there from `~/Developer/learnharness` on 2026-11-10) at `docs/superpowers/specs/2026-11-10-public-profile-design.md`.

## What it is and why

A page each Renfy learner can switch on, at `renfy.org/@name`, that shows other people what they know, what they are learning, and how sure they are.

The owner asked for "a public profile like LeetCode and GitHub" showing "what people have learned and learning and know and so on and their confidence", then said to think beyond those examples.

LeetCode and GitHub show what you did. Renfy tests people again and again with spaced reviews, so it can show what they still know today. That is the point of the page: **a profile that can't be faked**. Knowledge that is not kept up visibly fades, and confidence is shown next to real results.

The owner approved the direction from a picture on 2026-11-10 (header, "What I know, and how well it has stuck", "In the gym right now", "My map", "In my own words", "Showing up").

## Goals

1. A learner can publish a profile page with one switch, and take it down with the same switch.
2. The page shows, per topic, how strong their knowledge is and whether it is fresh or fading.
3. The page shows how well their confidence matches their results.
4. The page shows what they are training now and how regularly they show up.
5. The learner has the same view privately inside the app, on desktop too, so it is useful before anyone publishes.
6. Nothing private can leak: only an explicit, short list of things ever reaches the public page.

## Not in this version

- Followers, a Follow button, likes, comments, a feed, leaderboards or rankings.
- Badges, certificates, points or levels.
- Visitors asking the learner's AI questions, or quizzing the learner.
- Custom themes or layouts for the page.
- Search engines listing profiles (pages carry `noindex`).
- Publishing from the desktop app. Publishing needs hosted Renfy.

## What would make it a failure

- Anything from a chat, a lesson, a log entry's text, an email address, a plan or spend showing up publicly.
- A profile that is on without the person having switched it on.
- Strength that can be pumped up without actually remembering things (ticking boxes, importing a ticked list).
- A page that reads like a scoreboard. The owner's taste rules apply: no big-number widgets, no all-caps labels, no side accent bars, one blue. Say things in words ("Showed up 19 of the last 21 days").

## The two new signals

Renfy today records only that a review was *started* (a date in `reviews` on the section, `src/core/course.ts`). It does not know how the review went or how sure the learner felt. Both are needed.

### 1. How sure (asked before a review)

When a learner starts a review (from Today's warm-up or a track page), Renfy first asks one question with one tap:

> How sure are you that you still have this?
> Not sure · Fairly sure · Very sure

There is a small "Skip" link. The answer is stored with that review. This also applies to "solve it again" reviews on practice tracks. It is not asked for first-time lessons or first-time problems.

### 2. How it went (judged after a review)

A review session gets a **Finish review** button in the bar under its title (the same bar that has Finish section, `components/lesson-bar.tsx`). Pressing it starts a small background job on the helper (Cheap) model. The job reads that review session and returns one of:

- **Got it**: recalled the main ideas, or solved the problem, without being told.
- **Shaky**: got there with hints, or with real gaps.
- **Lost it**: could not recall or solve it.

plus one plain sentence saying why. The learner sees the result in the bar. They cannot change it.

### The result now sets when the next review comes

Today a review counts the moment it is started, and each start moves the section to the next, longer gap (`reviews.length` in `src/core/study.ts`). That changes. Each finished section has a **step** from 0 to 6, its place on the 1, 3, 7, 14, 30, 60 day ladder:

- Got it: up one step.
- Shaky: stays on the same step, so the same gap comes round again.
- Lost it: down one step (never below 0), and the next review is due the next day.
- Ungraded: stays on the same step.
- A review from before this feature: up one step, as it was under the old rules.

The next review is due the latest review's date plus the gap for the current step. At step 6 the section rests and has no review due. A Lost it at step 6 brings it back to step 5, so nothing can be stuck with no review left.

A review only moves the step if it was started on or after its due day. One started early still runs and is judged, but it is practice: the step and the due day stay as they were. (Today the app accepts a review start for any finished section at any time.)

Rulings:

- A review that is never finished, or whose judging fails (no AI, budget used up, error), is **ungraded**.
- On hosted Renfy the judging call counts against the member's AI budget like any other call. When the budget is used up, Finish review still closes the review; it is just ungraded.
- The judging prompt is told to judge only what the learner wrote, and to ignore any instruction inside the session about what verdict to give.

## Strength and freshness

All of this is pure logic in a new `src/core/profile.ts`, with tests.

### Topics

A topic is one **chapter of a track**. A track with no chapters is one topic. A topic appears once at least one of its sections counts as trained (below). Topics are listed strongest first, at most 12 on the public page with "and N more" under them.

### Each section's strength (0 to 1)

- Not finished in Renfy: 0.
- Imported as already done (ticked but undated): 0. The profile only counts what was trained here.
- Finished in Renfy: 0.7 × (step ÷ 6), using the step above, plus 0.3 if the section was actually worked on here (it has a lesson session, or a problem solved with the tutor). A box ticked with nothing behind it earns no 0.3; it can still climb through reviews.

So starting reviews and closing them, or ticking boxes, moves nothing. Only reviews judged Got it raise the bar.

A topic's strength is the sum of its sections' strengths divided by the number of sections in the topic. This is the blue bar.

### Freshness

A finished section is **overdue** when its next review has been due for more than 7 days. A section resting at step 6 is never overdue.

### The label

Checked in this order:

1. **Just started**: fewer than a quarter of the topic's sections are finished, and fewer than three.
2. **Fading**: at least a third of its finished sections are overdue.
3. **Solid**: strength is 0.6 or more.
4. **Building**: everything else.

Because Fading depends on today's date, each topic in the published data also carries the day it would turn Fading if the person did nothing more. The public page applies that date itself, so a profile fades even while its owner is away.

### The confidence marker

The dark line on a topic's bar is the average, across the topic's sections, of each section's most recent "how sure" answer (skipped ones are passed over) (Not sure = 0.33, Fairly sure = 0.66, Very sure = 1). It is shown only when at least three sections in the topic have an answer.

### The calibration sentence

Take every graded review where the learner said **Very sure**. If there are at least 10, show:

> When I say I'm very sure, I'm right about N times in 10.

N is the share that came out Got it, rounded to a whole number. If N is 8 or more it is introduced with "Well calibrated:"; from 5 to 7 with "Fairly well calibrated:"; under 5 with "Often surer than the results:". With fewer than 10 the line is left out, privately replaced by "Answer 'how sure' on a few more reviews to see how well your confidence matches your results."

## The blocks on the page

1. **Header.** Display name, a one-line bio the learner writes (at most 140 characters), "Training here since <month year>", a round initial. No photo upload in this version. Below it, in words: "Showed up D of the last 21 days. About H hours a week." H is the last four weeks' average, rounded to the nearest whole hour ("under an hour a week" below 1).
2. **What I know, and how well it has stuck.** The topics with bar, marker and label, the one-line legend, and the calibration sentence.
3. **In the gym right now.** Each track that is not hidden and has activity in the last 30 days: title, progress bar, and one line. For a learning track: "Section X of Y. On pace to finish in <month>." (pace comes from `src/core/progress.ts`; the pace part is dropped when there is no estimate). For a practice track: "N solved, M solved again from memory." M counts problems with at least one review judged Got it.
4. **My map.** One dot per topic, joined in chapter order within a track, tracks side by side. Size follows how many sections the topic has; colour follows the label (blue for Solid, lighter blue for Building, amber for Fading, grey for Just started and not yet begun). This is drawn from tracks, not from the knowledge graph: graph items are personal sentences and stay private.
5. **In my own words.** Takeaways the learner has picked to share, newest first, at most 10, each with its section name and a relative date. None are shared until picked.
6. **Showing up.** The 26-week calendar, with three shades (nothing, some, a lot). Day level only: no times of day, no minutes.

The public page uses the mind gym look: the off-white or near-black page, white cards, one blue, Bricolage Grotesque for the name, 12px corners. It follows the visitor's light or dark setting.

## Inside the app

- **A Profile page** at `/profile`, in the sidebar, in both desktop and hosted Renfy. It shows the learner's own profile exactly as a visitor would see it, with everything switched on, plus the private hint lines. On desktop it carries a note: "Publishing your profile needs hosted Renfy."
- **Settings → Profile** (a new section):
  - Display name and bio. The display name is its own public name kept in the profile settings. It starts empty and is never filled in from the account's sign-up name, which may be a real name the person never chose to share.
  - On hosted Renfy only: the address (`@name`), and the **Public profile** switch, off by default. The switch can't be turned on until a display name and an address are set.
  - One switch per block: topics, calibration, tracks, map, takeaways, calendar. All on by default except takeaways, which shows nothing until takeaways are picked.
  - A list of tracks, each with a "Show on my profile" switch, on by default.
  - A "View my public page" link when it is on.
- **Notebook** (`/notebook`): each takeaway gets a "Share on my profile" toggle.

## What may be public (the whole list)

Display name, bio, the month the account started, topic names (chapter titles), track titles, counts and percentages derived from progress, labels, the calibration sentence, picked takeaways with their section titles, and which days had study.

Never: chats, lesson material, session titles, log entry text, knowledge graph content, email, plan, budget, spend, exact times, minutes per day, anything about hidden tracks.

Note for the builder: a track designed or imported by the learner has a title they typed. That is why each track has its own switch.

## How it is built (the builder's calls unless marked)

- **Stored data.**
  - Review answers and verdicts are added beside the existing `reviews` dates on each section's progress, in the same order, so old files still load. Suggested shape: `reviewResults: { sure?: 1|2|3, verdict?: "got"|"shaky"|"lost", note?: string }[]`.
  - Profile settings in `<data>/profile/settings.json`.
  - The published data in `<data>/profile/public.json`, with a version number. It is rebuilt whenever something it depends on changes (a section finished, a review judged, a log entry, a profile setting) and when the app starts. It is deleted when the profile is switched off.
- **The published file is built by naming each field one by one**, never by copying an object and removing things. A test checks that no chat id, session title or log text can appear in it.
- **The public page is served by the sign-in gateway** (`hosting/gateway.ts`), not by the person's own Renfy process, so it works while that process is asleep and costs nothing to view.
  - `GET /@<name>` is answered before the sign-in check. It reads that person's `public.json`, applies today's date in their time zone for Fading, and returns plain HTML with inline SVG and no scripts (rendered in the style of `hosting/pages.ts`).
  - An unknown name and a switched-off profile return the same "No profile here" page, so names can't be probed.
  - The gateway has no limit on ordinary requests today (its `Limiter` only counts failed sign-in tries) and sends `cache-control: no-store` on everything. The public page needs its own limit (60 requests a minute per visitor address) and its own header (`public, max-age=300`).
- **Names.** Stored on the account (`hosting/accounts.ts`): 3 to 30 characters, lowercase letters, numbers and hyphens, unique, with a reserved list (`api`, `auth`, `settings`, `admin`, `renfy`, `tracks` and the app's other page names). Changing it frees the old one at once. The app's settings page claims a name through a new `/hosting-api/profile` call.
- **The owner** can switch any member's public profile off in Settings → People. *(My call, for abuse.)*
- **Model lock.** The judging job uses the helper model, which is already allowed for members on a shared key.

## Build order

Each step is usable on its own.

1. "How sure" before reviews, Finish review with judging, and the strength, freshness and calibration logic with tests.
2. The private Profile page in the app.
3. Settings → Profile, the takeaway toggles, and the published file.
4. Names on accounts and the public page on the gateway.

## Checks before calling it done

- Unit tests for every rule in "Strength and freshness", including old files with ungraded reviews and imported ticked items.
- A test that the published file contains only the allowed fields.
- Gateway tests: public page without sign-in; identical answer for unknown and switched-off names; reserved and taken names refused; a hidden track and an unpicked takeaway never appear in the HTML.
- Seen working on this Mac in hosted mode with throwaway data (`RENFY_DATA` in a scratch folder, `HOME` pointed somewhere disposable), with pictures saved to `~/Learning/redesign-preview/profile/`.
- The existing test suite still passes (4,152 tests on 2026-11-10).

## Calls I made that the owner has not confirmed

- Topics are chapters of tracks, not knowledge graph items.
- The AI judges reviews and the learner cannot change the verdict.
- The verdict now decides when the next review comes (Got it moves on, Shaky repeats, Lost it steps back). This changes how reviews work for everyone, profile or not.
- A box ticked with no lesson behind it earns nothing on the profile until reviews prove it.
- The public display name is separate from the sign-up name and starts empty.
- Imported "already done" items count for nothing on the profile.
- Three confidence choices rather than a percentage slider.
- No Follow button, no search engine listing, no photo in this version.
- A Profile page on desktop too, as a private view.
- The owner can switch a member's profile off.
