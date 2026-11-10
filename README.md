# Renfy

Renfy is a gym for thinking and learning. It is an AI tutor with learning tracks for any subject, a daily workout, and a place to see how far you have come.

It is a personal fork of LearnHarness (see "Built on LearnHarness" below).

## The main parts

- **Today.** A daily workout: warm up with spaced reviews, learn the next lesson, then practise with a few problems.
- **Tracks.** A learning plan for any subject. The AI can design one from your goal, or you can import your own list.
- **Tutor.** Lessons and practice sessions where the AI asks, listens to your thinking and adapts.
- **Progress.** This week against your goal, a calendar, your streak and the pace of each track.
- **Notebook.** Every takeaway you wrote, newest first, with search.
- **Knowledge graph.** The ideas you have learned and how they connect.

## How the owner runs it

Renfy runs from source on the owner's Mac.

1. To start it, double-click `Start Renfy.command`. Keep its Terminal window open while you use the app.
2. To update it, quit the app and double-click `Update Renfy.command`.

These two launchers are not part of the git repo.

## Where data lives

Chats, the knowledge graph, settings and track progress live outside the code folder, in `~/Learning/renfy-data`. API keys and sign-in files sit beside the data folder, in the same place.

## Built on LearnHarness

Renfy is a personal fork of [LearnHarness](https://github.com/amosblomqvist/learnharness) by Amos Blomqvist. The teaching agents, the knowledge graph and most of the app come from that project. Thank you to its author.

LearnHarness is licensed under AGPL-3.0, and so is Renfy. See [LICENSE](LICENSE). If you host a modified Renfy for other people, you must offer them its source.

For more on how the code works, see [docs/README.md](docs/README.md).
