# Renfy as a coach: the first five minutes and every finish

Date: 2026-11-10. Branch: `renfy-redesign` (commits are added on top; nothing is rebased).

## Why

The owner asked for "a world class learning tool which captivates our users". A read of the app on 2026-11-10 found that the lesson itself is already strong (the tutor probes, teaches in steps and asks graded check questions), and the look is new. The weak moments are around the lesson:

1. A new learner lands on an empty Today that says "Add a track". There is no welcome, no name, one ready-made track (D2L), and a seven-field form with a wait of a few minutes before anything happens.
2. Finishing a section changes one button to "Finished". Nothing marks the moment, nothing shows the week or the streak, and nothing says when the section comes back.
3. Reviews and practice sessions have no finish at all.

The idea that ties the fixes together: **Renfy behaves like a coach.** It welcomes you by name, hands you a first track off a shelf, gets you into a lesson within two minutes, and at the end of every set it marks the moment and tells you what comes next.

## Goals

- A brand-new learner is inside their first lesson within two minutes and three decisions.
- Every set (warm up, learn, practise) ends with a moment worth reaching.
- A shelf of ready-made tracks good enough to start from, across several subjects.

## Not in this round

- Reminders, emails and sounds.
- Changing how the tutor teaches (prompts, tools, the check-question dock).
- Changing what counts as "done" for reviews and practice (they still count when started).
- The hosted gateway pages.

## Things that would make this a failure

- Anything the owner has already rejected: side accent bars, all-caps labels, big-number stat widgets, a second action colour, emoji.
- A celebration that blocks the learner, cannot be dismissed, or ignores "reduce motion".
- A ready-made track with a dead or wrong link, or text copied from a source.
- Any change that makes a lesson, review or practice session behave differently for a learner who dismisses the new screens.

## Look and wording (all parts)

Follow `.superpowers/sdd/2026-11-10-mind-gym/agent-guide.md` (the mind gym look rules). In short: warm off-white page, white cards, near-black ink, one blue for actions, Bricolage Grotesque (`font-display`) for titles, Instrument Sans for UI, 12px corners, the big rounded panel with the blue arc, clay 3D pictures from `components/gym/` and `public/gym/`. Light and dark both matter. Check 1440, 1024 and 390 wide. Tap targets at least 40px on a phone. Text contrast at least 4.5:1.

Wording is plain, warm and short. Sentences, not metrics: "6 days in a row", never a giant "6". The learner-facing word is "track". No exclamation marks in a row, no emoji, no arrows typed as characters (use an icon).

There is no mascot. The first draft of this design gave the coach a face (the one-eyed R); the owner turned that logo down on 2026-11-10 ("keep marks minimal, no mascots"), and the logo is now a plain post-and-ball r that stays in the sidebar. The clay equipment carries the welcome and each finish.

## Part A: the welcome

**When.** A learner with no tracks sees the welcome where Today's empty stage (`FirstTrackStage` in `components/today-view.tsx`) is now. The same flow is also a real page at `/welcome`, which works for any learner at any time (the owner uses it to see the flow; quick search lists it as "Welcome").

**Flow.** One panel, three steps, with step marks and Back. A clay picture follows the step: the three pieces of a workout (cards, book, dumbbell), then the chosen track's book or cube, then a kettlebell that grows with the minutes.

1. **Hello.** Title "Welcome to Renfy" (or "Welcome, Maya" when the name is known). One line: "A gym for your mind. A short workout every day: warm up what you know, learn one new thing, then practise it." An optional field "What should I call you?" and Continue. When a name is already known the step still shows: the title reads "Welcome back, Maya" and the field holds the name.
2. **Pick your first track.** A shelf of the ready-made tracks the learner does not have yet. Each is a card with a clay picture (a closed book in one of the five colours; the cube for a practice track), the title, one line, and a size in words ("24 sections, about 3 hours of material"; a practice track says "33 problems, about 12 hours"). The hours of a lesson track are how long its material takes to read or watch, which is less than the lessons take, so the words say "of material". Choosing one selects it; it is added only when the learner confirms at step 3. Under the shelf: "Want something else?" with "Plan a track for me" (opens `/tracks/new`) and "Import a list" (opens `/tracks/import`).
3. **How long is a good workout?** 15, 30, 45 or 60 minutes (default 30), with "You can change this in Settings → Study." The main button is "Start my first lesson". It adds the track, makes it the focus track, saves the length and the name, starts the first lesson the same way Today's "Start lesson" does, and opens it.

**If no AI is connected** (`slotsConfigured` is false): step 3 still adds the track and saves the choices, but the main button reads "Connect an AI" and opens Settings → AI, with one line saying the tutor needs it. After connecting, Today shows the normal workout.

**The name.** Stored in the app's settings as an optional learner name. In hosted Renfy, when the setting is empty, the name from the account (`/hosting-api/me`) is used. It is editable in Settings → Study. Today greets with it in the small line above the title: "Good morning, Maya. Tuesday 10 November." (morning before 12, afternoon before 18, evening after; worked out in the browser so a hosted server's clock does not matter; no flash or hydration warning). With no name: the date alone, as now.

**Elsewhere.** `/tracks/new` gains one link above the form: "Or start from a ready-made track" to `/tracks`.

## Part B: the finish

**Set complete.** A centred panel over the lesson, opened:

- after "Finish section" or "Mark as solved" in the lesson bar is saved (or the takeaway is skipped);
- from a new bar button on a review ("Finish review") and on a practice session ("Finish practice"). These save nothing new: they only open the panel.

The panel shows, top to bottom:

1. The set's clay piece (cards for warm up, book for learn, dumbbell for practise) in a small live 3D scene, which is the only picture on the panel: it lifts, a tick pops in, and a burst of small clay shapes in the brand colours falls away. `three` is loaded lazily as the rack does; without WebGL, or with "reduce motion" on, it is the still picture with the tick.
2. The title: "Set complete", or "Workout complete" when no set is left for today.
3. One or two sentences about what happened:
   - lesson: "You finished <section>. It comes back for a short review tomorrow, before it fades."
   - problem: "You solved <problem>. It comes back to solve again tomorrow."
   - review: "<section> is fresh again." plus when the next one is due, if known.
   - practice: "Practice done on <section>."
   - then, when there is something to say: "About 18 minutes and 5 checks, 4 right first time." Parts with no data are left out.
   - the very first finished section ever adds: "That was your first one. Come back tomorrow and it starts to stick."
4. The takeaway, if one was written, shown as it looks in the Notebook.
5. This week: the seven kettlebells with today's filling in, and the streak sentence the app already writes.
6. Buttons. Main: the next set ("Next set: Practise") when there is one, else "Back to today" (reads "Done for today" on workout complete). Second: "Keep going here", which closes the panel. Escape and a click outside also close it.

Closing the panel leaves the lesson bar exactly as it behaves today ("Finished", the next step).

**Data.** `GET /api/chats/<id>/lesson` gains what the panel needs and does not already have: the session's estimated minutes and its check questions (answered, right first time), whether this is the learner's first finished section, and the next review date. The week and streak come from `GET /api/progress`, fetched after the save so today is counted.

**The rack on Today.** When the learner arrives on Today straight from a finish, the set that was just finished plays the tick popping in once (a flag in `sessionStorage`, read and cleared by the rack). Otherwise the rack is unchanged.

## Part C: the starter shelf

Ten new ready-made tracks in `courses/library/`, in the same format as `d2l.json`, registered the same way, so they appear on Tracks and in the welcome. Links only: titles and addresses of free material, with summaries in our own words. As built, in shelf order (D2L sits between the last two):

1. Python with the official tutorial (docs.python.org): 24 sections.
2. JavaScript with Eloquent JavaScript, 4th edition: 22 sections.
3. SQL with SQLBolt: 22 sections.
4. Git with Pro Git, the chapters a working developer needs: 22 sections.
5. Classic algorithm problems: a practice track of 33 well-known problems with difficulty, linked to their public problem pages.
6. Linear algebra with 3Blue1Brown (Essence of linear algebra): 17 sections.
7. Calculus with 3Blue1Brown (Essence of calculus): 11 sections.
8. Probability and statistics with Seeing Theory (Brown University): 18 sections.
9. Machine learning with Google's crash course: 85 sections.
10. Economics with CORE's The Economy: 124 sections.

Every address is opened and checked before it goes in. A test loads every library file and checks its shape, unique ids, and that every section points at a material that exists.

**One section is one sitting.** The daily workout teaches one section a day, so a ready-made track is cut to lessons of roughly 5 to 15 minutes of material, each one sensible thing to learn. Where the source is cut finer (the Python tutorial has 53 sub-sections, most under 5 minutes), neighbours are merged into one section with a title in our own words, the address of the first part, and a `where` that names the range ("Sections 4.1 to 4.6") so the tutor knows where to stop. A test fails if more than a fifth of a lesson track's sections are under 5 minutes (D2L is exempt: it mirrors the book).

**What the tutor is told.** A ready-made track is "the book X (host)" only when its material is a book (D2L, Eloquent JavaScript, Pro Git, The Economy); the others are `my learning track "X"`. For a video the message says the tutor cannot watch it: it reads the page for any written version, teaches the ideas in the same order, and tells the learner when to watch. The "Plan the lesson for about N minutes" sentence is left out for ready-made tracks, because their minutes are the material's reading or watching time, not a lesson length. D2L's own messages are unchanged.

## Later (not built now)

- A proper "Done for today" stage on Today with a look at tomorrow.
- Reminders at a time the learner picks.
- A recall deck made from takeaways that needs no AI.
- The hosted sign-in pages in the app's fonts.
