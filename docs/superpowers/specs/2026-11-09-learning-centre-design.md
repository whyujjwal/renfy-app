# Renfy learning centre: design

Date: 2026-11-09. Branch `learning`. This builds on `2026-11-09-renfy-platform-design.md`.

## Intent

The owner: "I want to build a learning centre where I can track my learning and practices and everything." Then: "Think like a senior product designer and design this with the features you'd like. Don't ask me questions, keep working on this."

So these are product calls made on the owner's behalf. They follow the owner's taste: calm, plain words, no gimmicks, and nothing that looks "AI vibe coded".

## The loop

**Plan → Train → Track → Reflect.** Every piece of learning counts, nothing gets lost, and you can see your effort build up.

- **Plan:** tracks (renamed from courses). You can design one with AI, import a list, or add a ready-made one.
- **Train:** Today's workout: warm up, learn or solve, practise.
- **Track:** log anything, and the Progress page.
- **Reflect:** a one-line takeaway when you finish something. Reviews bring those takeaways back.

## Sidebar

Today, Tracks, **Progress** (new), Practice, Knowledge graph.

## Features

### 1. Practice tracks (problems)
- A track whose sections are problems to solve, not lessons to read. Examples: a DSA sheet such as Striver's A2Z, a LeetCode list, a maths problem set.
- A problem section has `kind: "problem"`, an optional `difficulty` (easy, medium or hard) and a link to the problem.
- The track page shows each problem row with a difficulty chip, "Open problem" (the link), "Solve with the tutor", and a tick labelled Solved.
- "Solve with the tutor" starts a Teach session that coaches. The tutor:
  - reads the problem first
  - asks what you've tried
  - gives one hint at a time
  - checks your reasoning
  - shows a full solution only if you ask
  - at the end, asks for the key idea in one sentence
- Solved problems come back as "Solve it again" in the warm-up, on the usual 1, 3, 7, 14, 30 and 60-day schedule. Re-solving is how problem skill sticks.
- On Today, the Learn step becomes **Solve**: the next unsolved problem, plus up to two more that fit the time.

### 2. Import a list
- From Tracks: Add a track, then "Import a list". Paste any list and Renfy turns it into a track. No AI is needed.
- It accepts:
  - Markdown with headings (each heading becomes a unit) and bullet or checkbox items
  - plain lines
  - `Title - URL`
  - `[Title](URL)`
  - bare URLs (the title comes from the URL slug)
  - a difficulty word anywhere in the line ("Easy", "Medium", "Hard")
- You pick "Problems to solve" or "Things to study", give it a name, see a preview ("3 units, 42 items"), and create it. Origin: "imported".
- Already-ticked checkboxes (`- [x]`) import as done.

### 3. Log anything
- "Log learning" opens a short form:
  - what you did (required)
  - kind: Read, Watched, Practised, Built, Other
  - minutes (quick picks 10, 20, 30, 45, 60, 90, or type a number)
  - track (optional)
  - takeaway (optional)
- It's on the Today page header and on the Progress page.
- Entries count toward your streak, this week's time, the track's activity and the timeline. You can edit or delete them from the timeline.

### 4. Takeaways
- When you mark a section done or a problem solved, an optional one-line field appears: "Your takeaway (optional). One line you want to remember." Writing it down helps you remember.
- Takeaways are saved on the section and shown in three places:
  - on the track page, under the section
  - in the Progress timeline
  - in that section's review session ("When I finished this I wrote: …")

### 5. Progress page (`/progress`)
- **This week:** a sentence ("4 days and 3 hours 20 minutes this week. Your goal is 5 hours.") with a slim bar toward the goal, plus the week's day dots.
- **Calendar:** the last 26 weeks as a grid of days in four blue shades by time studied, with month labels. Hovering a day gives a plain summary ("Tue 4 Nov: 2 lessons, 1 practice, 45 minutes").
- **Streak, in words:** "12 days in a row. Your longest is 19." The streak counts any study: a lesson, practice, review, tick or log.
- **Tracks:** each track gets a row with:
  - a progress bar
  - its recent pace ("about 3 sections a week lately")
  - a finish estimate ("about 6 weeks to go at this pace")
  - or a nudge ("No study in 2 weeks")
- **Timeline:** the last 30 days, grouped by day (Today, Yesterday, Mon 3 Nov). It lists lessons, practice, reviews, finished sections and solved problems (with their takeaways), and log entries. Each links to its session or track.
  - A "Takeaways only" switch turns the timeline into your notebook of insights.

### 6. Weekly goal
Settings → Study → Weekly goal: 2, 3, 5, 7, 10 or 15 hours (default 5). Today's "This week" panel and the Progress page show the week against the goal in words.

### 7. Time
Time is an estimate, so it is always written as "about". It comes from two sources:
- the gaps between the learner's and tutor's messages in a session on that day, with each gap capped at 10 minutes
- the minutes in log entries

Ticks alone add no time. Nothing invents time.

## Non-goals
- **Game mechanics:** no XP, levels, badges, leaderboards, confetti or big-number widgets.
- **Social:** no social features and no sharing between people.
- **Account import:** no automatic import from LeetCode or other accounts.

## Data contracts (groundwork, done first)
- **Sections** (`src/core/course.ts`):
  - `CourseSection.kind?: "lesson" | "problem"` and `difficulty?: "easy" | "medium" | "hard"`.
  - `CourseOrigin` adds `"imported"`.
- **Progress:**
  - `SectionProgress.takeaway?: string` (at most 500 characters) and `takeawayAt?: string`.
  - `CourseUpdate.takeaway?: string`. An empty string clears it.
  - `CourseSectionView.takeaway?` and `takeawayAt?` carry it to the views.
- **Labels and prompts:**
  - Problems get the label "Problem 1.3: Two Sum".
  - The lesson, review and practice prompts each have a problem variant (coach, re-solve, variations).
- **Workout:**
  - `main` gains `kind: "lesson" | "problem"` and `more: CourseSectionView[]`, the extra problems that fit the time.
  - A main step for a problem track uses the next unsolved problem plus up to 2 more within the time left.
- **Settings:** `StudySettings.weeklyHours`, one of 2, 3, 5, 7, 10 or 15, default 5, resolved and parsed like the other study settings.

## Build split
1. **Groundwork (lead):** the contracts above, with tests. Committed before the agents start.
2. **Agent L, logging and progress:**
   - learning log: core, store, server, `/api/log`, and the "Log learning" dialog
   - time estimates
   - the Progress page and `/api/progress`
   - the sidebar Progress row
   - Today: the Log button, log entries in activity and the streak, This week against the goal, the Solve step and its extra problems, and the takeaway field on Mark as done
   - Settings → Study weekly goal control
3. **Agent T, practice tracks:**
   - the import parser and `POST /api/courses/import`
   - the `/tracks/import` page, linked from Tracks and the designer
   - track page problem rows (difficulty, Open problem, Solve with the tutor, Solved)
   - the takeaway field on the track page
   - takeaways shown under sections
4. **Lead:** review, the full suite, and a hosted and desktop check.
