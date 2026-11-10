# Renfy mind gym: redesign

Date: 2026-11-10. Branch `renfy-redesign` (from `learning`). Builds on `2026-11-09-renfy-platform-design.md` and `2026-11-09-learning-centre-design.md`.

## Intent

The owner: "improve this platform end to end, I want the best UI/UX, you can redo the whole thing, we are building this for great learners." Then, after seeing the navy look and three safe alternatives: "I don't like the UI and colour theme", "be creative and think outside the box", "you have full freedom, you can use 3D objects and images too", "make a really crazy logo".

They opted out of questions ("Just start"), so every decision here is the builder's call, made to be easy to reverse. They were shown `~/Learning/redesign-preview/mind-gym-concept.png` (this design) while it was being built.

## The idea

Renfy calls itself a gym for thinking, so it becomes one you can see. A learner's day is a rack of 3D equipment: flashcards for the warm-up, a book for the lesson, a puzzle cube for a problem, a dumbbell for practice. Each day studied puts a kettlebell on the week. Each track has its own object. The objects are sculpted from simple shapes in one soft, matte material, lit the same way everywhere, so they read as one set.

Everything else stays quiet so the objects carry the personality: plain words, calm surfaces, one blue for actions.

## Goals

1. A look the owner has not seen before in a learning tool, that still gets a learner into today's session in one click.
2. Real 3D on Today (the rack turns, floats and answers the pointer) and rendered 3D images everywhere else.
3. A logo with character: a one-eyed R whose leg is a dumbbell, and whose eye follows the pointer.
4. Every page redrawn in the new look, light and dark.
5. Close the loop inside a lesson: finish the section, write a takeaway and move to the next step without going back to Today.
6. Find anything from the keyboard (a quick search).
7. A Notebook page that collects takeaways.

## Non-goals

- Game mechanics (XP, levels, badges, leaderboards, confetti), big-number widgets, coloured side accent bars, all-caps labels. The owner rejected these earlier and the learning-centre spec rules them out.
- Changing how lessons are taught, the tutor's prompts, the data formats on disk, or hosted mode's security.
- 3D inside lessons. A lesson is for reading and thinking.

## Constraints

- The owner's data (`~/Learning/learnharness-data`) is never touched by this work. Dev servers for checking run with a disposable `HOME`, `LH_DATA_DIR` and `LH_AUTH_FILE`.
- The app runs from source on Node 26 (`~/.local/share/learnharness/node/bin`). The desktop window is Electron; hosted mode is the standalone server. Both must keep working, including offline: no CDN at runtime.
- Upstream files (the chat, the graph, the settings controls) get token and class changes only where possible, so `Update Renfy` (a rebase onto `origin/main`) stays workable. Renfy's own pages can be rewritten.
- `three` is the only new runtime dependency. It loads only in the browser, only where a live scene is shown.
- Server rendering and the test suite (Node, no WebGL) must render every page: live 3D always has an image fallback.
- Reduced motion is respected: no idle animation, no parallax.
- Lesson prose stays Source Sans 3 (the plan diagram's text metrics are fitted to it).

## Design system

### Colour (tokens in `app/globals.css`)

| Role | Light | Dark |
| --- | --- | --- |
| Window behind the sidebar (`--lh-shell`) | `#eeede8` | `#0b0c0f` |
| Page panel (`--background`) | `#fbfbf9` | `#131419` |
| Card (`--card`) | `#ffffff` | `#1a1c23` |
| Text (`--foreground`) | `#15161b` | `#f1f1f4` |
| Quiet text (`--muted-foreground`) | `#5b5e6a` | `#a4a8b6` |
| Line (`--border`) | `#e7e5de` | `#272a33` |
| Sunken (`--secondary`, `--muted`) | `#f1f0eb` | `#1f2129` |
| Hover (`--accent`) | `#eceae3` | `#262933` |
| Action (`--primary`) | `#2f5bff` | `#4268f5` |
| Action edge (`--primary-edge`) | `#1f43c9` | `#2a47b8` |
| Soft blue (`--brand-soft`) | `#e8edff` | `rgb(77 116 255 / 0.18)` |

Equipment colours (also the track colours): cobalt `#2f5bff`, coral `#ff6b4a`, sun `#ffc53d`, mint `#2cc69a`, violet `#7b61ff`. Text set in a track colour uses the darker text-safe value of that colour.

### Type

- Display: Bricolage Grotesque (700 to 800, tight tracking) for page titles, section titles and the wordmark.
- Interface: Instrument Sans.
- Lessons: Source Sans 3. Code: JetBrains Mono.

### Shape

- The sidebar sits on the window colour. The page is an inset panel with an 18px radius and a hairline border (full-bleed on phones).
- Radii: 8, 10, 12, 16, 20, 28. Hero "stages" use 28.
- The primary button looks pressable: a 2px darker bottom edge that flattens when pressed.

### The equipment (`components/gym/`)

One module builds every object from primitives with one material and one light rig. The same builders feed the live rack and a script that renders transparent images into `public/gym/`.

| Object | Stands for |
| --- | --- |
| Flashcards | warm-up, reviews |
| Open book | a lesson |
| Puzzle cube | a problem to solve, a problem track |
| Dumbbell | practice |
| Kettlebell | a day studied (ghost: not yet) |
| Closed book, five colours | a reading track |
| Notebook, pencil | notebook, log learning |
| Molecule | the knowledge graph |
| Stopwatch | time, pace |
| One-eyed R | the logo |

A track's object and colour are a pure function of the track, so they are the same on every page.

## Pages

- **Today.** A stage with the day's title and the rack. The three sets sit on pedestals, left to right; the set to do now is raised. Pointing at an object lifts it, clicking selects it, and the words and buttons beside the rack describe the selected set. Below: the week in kettlebells with the goal, tracks with their objects, and what to pick up.
- **Tracks.** A shelf: one tile per track with its object, progress and next section. Tiles for designing, importing and ready-made tracks.
- **A track.** A stage with the track's object, progress and the next section's button; the chapter strip; chapters with their sections.
- **Progress.** The week, the 26-week calendar, the streak in words, each track's pace, the timeline.
- **Notebook.** Every takeaway, newest first, by track, searchable.
- **Lesson.** The same reading column, restyled. The header names the track and section, shows where the session sits in today's workout, and has Finish section, which asks for the optional takeaway and then offers the next step.
- **Add a track, Import, Settings, New session, Knowledge graph.** Restyled, with an object on each empty state.
- **Quick search (Cmd/Ctrl+K).** Pages, tracks, sections, sessions and actions.

## Left to the builder

Exact copy, spacing, the camera and poses of each object, and motion timing. Copy stays in plain words and sentence case.
