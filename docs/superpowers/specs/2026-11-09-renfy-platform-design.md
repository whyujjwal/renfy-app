# Renfy platform: design

Date: 2026-11-09. Branch: `learning` (local fork of LearnHarness v0.5.0, AGPL-3.0).

## Intent

Renfy becomes "a gym for thinking and learning" that other people can use (owner's words). Anyone signs in, adds a course on any subject, and an AI course designer finds the best material and builds the plan. Every day Renfy hands them a short workout (recall what you learned, take the next lesson, practise) so they never hit zero. The owner's own desktop Renfy keeps working exactly as it does now, including the D2L course and the Claude subscription.

**Who it is for (owner confirmed):** self-learners like the owner who are teaching themselves something hard (deep learning, coding interviews) with no teacher keeping them on track.

**How this was decided:** the owner gave the vision, confirmed the audience, and then asked for it to be built end to end without more questions ("complete the platform end to end completely, redo the settings tab too"). Every decision below marked *(my call)* was made by the builder and should be easy for the owner to reverse.

## Goals

1. **Courses for any subject.** A course is an ordered plan (units → sections, each with minutes, goals and where to read or watch), the materials it draws on, and the learner's progress: done ticks, the sessions that taught each section, and spaced reviews at 1, 3, 7, 14, 30 and 60 days. D2L becomes one course among many; its data and titles are unchanged.
2. **AI course designer.** The learner says:
   - what they want to learn
   - why
   - what they already know
   - how many hours a week they have
   - optionally, links to material they already have

   A background job researches and submits a structured plan. The learner watches its progress, reads the plan, can ask for changes, then starts it.
3. **The daily workout (Today page).** A warm-up (spaced reviews due), the main set (the next section of the focus course) and a cool-down (practice problems on the last lesson). Any day with study counts toward the streak ("never zero", from the owner's My Learning Hub).
4. **Other people can use it.** A hosted website where people sign in with email and password. Each person's chats, courses, keys and settings are private to them.
5. **Settings redone.** A full page in plain language, organised around what a learner cares about, with technical options tucked under "More options".

## Non-goals (v1)

- Payments or billing.
- A public course marketplace.
- Mobile apps.
- Real-time collaboration.
- Sending email. The owner copies invite and password-reset links to people themselves.
- Per-person spending caps. Use the AI provider's own spend limits on any shared key.

## Anti-goals

- Coloured side accent bars, ALL-CAPS labels, big-number widgets, AI-generated-looking chrome (owner rejected these), and jargon in the UI.
- Any way for one person to see another person's chats, keys, courses or settings.
- Breaking the owner's desktop app, their D2L progress, or the `Update Renfy` rebase onto upstream. Keep upstream files' diffs small.

## Decisions

1. **Two ways to run, one codebase.** *(my call)*
   - **Personal:** today's desktop app, with no sign-in and every feature.
   - **Hosted:** a website, for example `learn.renfy.org`. Invite-only by default: the owner creates invite links in Settings → People.
2. **Hosted architecture: a front door plus one private Renfy per person**, the design JupyterHub uses for single-user apps. *(my call)*
   - The gateway (`hosting/`) handles accounts, sessions, invites and password resets. It starts a Renfy server process per person with that person's own `LH_DATA_DIR`, `LH_AUTH_FILE` and `HOME`, and forwards their requests to it.
   - Processes that are idle and not busy stop after 30 minutes.
   - **Why:** the app keeps AI keys in `process.env` (pi-ai reads them there) and holds global state on `globalThis`: the event bus, the jobs and wake pipeline, and the model collection. A process per person isolates all of it without rewriting internals, and keeps the diff to upstream small.
   - **Cost:** about 150–300 MB of memory per active person.
3. **AI in hosted mode.** *(my call)*
   - Each person connects their own AI key in Settings → AI.
   - The owner may share their own keys with everyone by listing them in `RENFY_SHARED_KEYS`. The deploy guide says to use a spend-limited key for this.
   - Personal mode only: the Claude Code CLI, ChatGPT and native subscriptions, and the custom OpenAI-compatible endpoint. They are tied to one machine and one account, or they would let a person aim server requests at private addresses. Ollama search stays available everywhere: it is ollama.com's public web-search API, not a local address.
4. **Course designer research.** *(my call)*
   - With a search key configured (Tavily, Brave, Exa or Firecrawl), it uses `web_search` and `web_fetch`.
   - Without one, it proposes well-known resources it is confident exist and checks each link with `web_fetch`.
   - A plan is accepted only if every material link was seen in search results or fetched successfully, so there are no invented URLs.
   - The model role is `courseDesigner`, which uses the Strong model.
5. **D2L.**
   - The owner's local-file course stays, built from `~/Learning/d2l/sections.json` with progress in `<data>/course/d2l-progress.json`.
   - A library copy that uses d2l.ai links (no book text is copied) lets anyone add D2L with one click.
6. **Licence.** LearnHarness is AGPL-3.0. Hosting a modified Renfy means offering its source to the people who use it.
   - The app shows a "Source code" link (`RENFY_SOURCE_URL`).
   - Publishing the fork, for example on GitHub, is the owner's decision. The deploy guide says so before the first launch.
7. **Hosted security.**
   - Per-person process capability: the existing `LH_DESKTOP_API_SECRET` header, required on every path (pages too) when `RENFY_HOSTED=1`.
   - Web fetches to private, loopback, link-local and metadata addresses are blocked after DNS resolution, re-checked on each redirect.
   - File tools are confined to the person's own (empty) home folder.
   - Passwords are hashed with scrypt.
   - Session cookies are HttpOnly, SameSite=Lax and HMAC-signed, with a per-user epoch so "sign out everywhere" works.
   - The gateway checks the Origin header on every mutating request.
   - Sign-in attempts are rate-limited per IP and email.
8. **Settings layout.** *(my call)*
   - Account (hosted) or Profile (personal)
   - AI: connect your AI, models (Tutor / Helper / Images), web search, and More options
   - Study: workout length, focus course, reviews
   - Tutor: what it may use, file access (personal), how it teaches, memory
   - Appearance
   - Knowledge graph
   - Keyboard
   - About: version, updates, data folder, source code, licence
   - People (hosted, owner only)

## What's left to the builder

Exact copy, spacing and component structure within the Renfy blue look. The look is already in the app: Inter for the UI, Source Sans 3 for lessons, `#2F68EB` primary, soft rounded corners.
