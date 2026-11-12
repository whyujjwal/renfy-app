# Restoring what the SaaS rewrite cut

Status: draft for the owner's approval, written 2026-11-12 by Claude. Nothing in it is built yet.

## Why this exists

The SaaS rewrite (`docs/superpowers/specs/2026-11-12-renfy-saas-design.md`) listed these as "non-goals (v1)": the knowledge graph, free-form teach and practice sessions that start from it, every AI provider except Anthropic (other models, ChatGPT / Copilot / Grok sign-ins, the Claude Code bridge, custom endpoints), dictation, and the background-agents screen. The owner never chose that. The rewrite was handed over with "use any stack which would be best", and cutting features was treated as a technical call. It was a product call. The owner's words when they found out: restore **all of them**.

So the job is to bring every one of them back, each in the form that works for many learners on one server, and to say plainly where a feature cannot come back exactly as it was and what stands in its place.

The old app is intact in git history (commit `abc657c`, `app/` and `src/`): read any old file with `git show abc657c:<path>`. Its notes are in `docs/research/` (`screens-and-look.md`, `tutor.md`, `learning-domain.md`).

## Goals

1. A learner can use any AI model they have a key for, not only Claude, and Renfy does not meter or limit their own usage.
2. The knowledge graph is back: ideas extracted from the learner's own sessions and notes, linked by arguments, viewable on a canvas, usable as the context for a session.
3. Free-form sessions are back: the learner starts a teach or practice session from nothing, from picked graph ideas, or from a track, and finds earlier sessions in a list.
4. Dictation is back on the web.
5. The background-agents view is back: what research, PDF, demo and visual jobs the tutor is running, and what they returned.
6. ChatGPT / Copilot / Grok subscription sign-ins and the Claude Code bridge work for a learner who has them, without Renfy's server ever holding those sign-ins.
7. Everything already working keeps working: tracks, daily sets, reviews, the budget and plans, the public pages and the admin app.

## Non-goals and anti-goals

- No desktop app and no local-folder access. The tutor reading folders on the learner's computer cannot exist on a server. This is the one thing that stays cut, and it is the only one.
- Nothing is cut again without asking the owner first.
- A learner's keys and sign-ins never reach a browser, a phone, a log or an admin screen. The app shows the last four characters at most.
- Learners never see dollars, tokens or model names unless they chose a model themselves.
- The graph is private to each learner. It does not appear on public profiles (the old profile spec kept it out on purpose).
- A learner on their own provider is not limited by Renfy's AI budget, and Renfy's owner key is never used for them.

## Constraints

- One Postgres, Drizzle migrations, Hono API, Next.js web and admin, Expo phone app, TypeScript, tests in vitest and `tsx --test`. Test first.
- The tutor's saved messages are stored in Anthropic's block format (text, `tool_use`, `tool_result`). Existing chats must keep opening.
- Learner-supplied secrets use the existing encrypted store (AES-256-GCM, `ENCRYPTION_KEY`), the same as the Own key plan.
- Everything stays licensed AGPL-3.0, and any code or library brought back from the old app keeps its notices.

## How it gets built (Claude's calls, in order)

Each step ships on its own and leaves the app working.

### 1. Free-form sessions and a sessions list

Smallest, and the API is ready: the chat kinds already include `free`, but no screen starts one. Add "New session" (teach or practice, with an optional track), a Sessions list in the sidebar and on the phone, rename and delete. Starting from picked graph ideas comes with step 4.

### 2. A model layer that is not tied to Anthropic, and Connections

The tutor today calls `Anthropic.messages.stream` directly (`apps/api/src/services/tutor/runner.ts`) and a learner's key must be an Anthropic key. Replace that with a small `ModelClient` interface (stream a turn with tools, return text, tool calls and token counts) and two implementations:

- Anthropic (what exists today, unchanged in behaviour, including prompt caching and thinking).
- An OpenAI-compatible one. It covers OpenAI, Google Gemini (its compatible endpoint), OpenRouter, Groq, Together, DeepSeek, local servers such as Ollama, and any custom endpoint the learner types in.

A translation step turns the stored Anthropic-format messages into the other format and back, so one chat can move between models. Features that only some models have (prompt caching, extended thinking) switch off for the others and are not faked.

A new Settings section, "Connections": add a provider (a preset or a custom address), paste a key, pick the tutor, helper and vision model, test the connection. Keys are stored encrypted, shown as last four characters, never returned. Price and budget: usage on a learner's own connection is recorded but not metered against the Renfy budget. Which plan this belongs to is the owner's call (below). Reasoning about the old design: it used the Pi library for every provider; it is not being brought back because the SaaS owns its own loop, tool checks and usage counting, and Pi would have to be wired around all three.

### 3. The knowledge graph

Port the pure logic from the old app (`src/core/graph.ts`, `contracts/graph.ts`, `graph-deletion.ts`, clusters) and replace its JSONL files with Postgres tables per learner: nodes (name, statement, aliases, where it came from), chains (premises and a conclusion; edges are derived, never stored), session checkpoints and coverage (so a session is folded in once), notes sources, saved node positions and render settings.

The extraction pipeline (a cheap-model pass that finds ideas and arguments in a finished session or imported notes) runs as a background job through the new model layer and counts as the learner's own usage when they use their own connection, otherwise against the plan budget as helper work.

The web page is a canvas (pan, zoom, drag) with a "chains" list as the fallback and for phones, as the old research notes recommend. Notes import takes pasted text and uploaded files. The old `graph-view.tsx` and `graph-canvas.ts` (about 140 KB) are the starting point, rewritten against the new API.

### 4. Graph tools and graph-fed sessions

Give the prober and the practitioner their graph tools back (`list_sessions`, `list_propositions`) behind a per-learner "graph tools" setting, and add "Pick nodes" so a free-form teach or practice session carries the chosen ideas as context (the old `graph-context` marker). A practice problem's `target` ideas are checked against the learner's own graph.

### 5. Dictation and the background-agents view

Dictation: the browser microphone streams to a speech service. The server mints a short-lived token (`/api/stt/token`) from a key the learner saved in Connections, so the key never reaches the page. On the phone, the keyboard's own dictation already works in any text box; a custom native path is a later step, only if wanted.

Background agents: a dock and a page that list the tutor's jobs (research, PDF, demo, visual) with what each is doing and what it returned, built on the job runner the API already has.

### 6. Renfy Connect: subscriptions and the Claude Code bridge

These cannot run on the server: a ChatGPT, Copilot, Grok or Claude Code sign-in belongs to one person on one computer, and a shared server holding thousands of them would be a security problem and very probably against those services' terms. They worked in the old app only because it ran on the learner's own machine.

The design that keeps them: a small program, Renfy Connect, that the learner runs on their own computer. It signs in to their subscriptions locally, opens an outgoing connection to Renfy and answers model requests that come over it. Renfy's server never sees the sign-in. It appears in Connections as a provider called "My computer". It only works while that program is running, and the app says so. This is the last step and the biggest design risk; it needs the owner's go-ahead on the approach before any code (see below).

## Also cut by the rewrite (smaller; say which you want)

Prompt-override editor, per-model thinking and cache controls, session find, the context and cost stats row, demo artifacts and annotated-image visuals (they need a headless browser), PDF tools, keyboard shortcuts and rebinding, and the appearance extras (background colour, reading font, heading weight). All can come back after the six steps above, in the owner's order.

## Where things go: the old app's own screenshots

The owner pointed at the landing-page screenshots (`apps/web/public/site/app-today-light.webp`, `app-finish-light.webp`, `app-tracks-light.webp`). They show where the old app put each feature, and the restored ones follow it:

- **Sessions are a block in the sidebar**, under the menu: a heading with a "+" (new session) and a second icon beside it (start from the graph), a "Search sessions" box, tabs **Teaching / Practice / All**, then each session as a title and "1d ago". Not a page of its own. (Step 1 was first built as a page and was rebuilt to this.)
- **Knowledge graph** is a menu item after Profile (step 3). The icon beside "+" opens the graph composer (step 4).
- **Background agents** sits at the bottom of the sidebar, above Settings (step 5).
- **"Search or jump to"** is a search box at the top of the sidebar: one box to find a page, track or session. Cut by the rewrite too; to restore after step 1.
- **Under the message box** in a chat: a **Dictate** button (step 5), a model chip and a thinking-level chip (step 2 and the "also cut" list), and a small context row.

## Settled after the first review (Claude's calls; tell me if one is wrong)

A fresh reader of this plan asked seven questions. These are the answers I am building to.

1. **What the background-agents view shows.** The jobs the app really runs: track design today, graph extraction from step 3, and any job kind added later. Research, PDF, demo and visual jobs, and the tutor tools that start them, need the headless browser and are in the "also cut" list, to follow after step 6. In the SaaS the tutor does its research inline, so there is nothing else to list yet.
2. **Local models and private addresses.** The server makes the calls to a learner's custom endpoint, so it refuses private, loopback and link-local addresses (an outbound-address guard, with tests), so a learner cannot aim it at Renfy's own network. That means Ollama on a laptop does not work in step 2. It moves to Renfy Connect (step 6), and a public address such as a tunnel works in the meantime.
3. **Web search and fetch for other models.** Anthropic's own search and fetch tools only exist on Claude. Other models get a Renfy-side fetch (a plain, guarded page fetch, no key, no cost). Search needs a search service, so it works when the learner saves their own search key (Tavily or Brave) in Connections, as in the old app; without one the tutor is told it has no search and says so. Anthropic-only features (caching, thinking, compaction) are off for other models. A long chat that would overflow a smaller model drops its oldest turns and shows a notice.
4. **Dictation and plans.** Speech keys are not model keys. The speech section of Connections is open to every plan, because it costs Renfy nothing. Only other AI models are tied to the plan decision below. The speech service is Deepgram, as before, with a short-lived token minted by the server.
5. **The phone.** Each step ships with the phone as well as the web for everything a learner uses: sessions, Connections (keys), the graph as a list of chains, and dictation through the keyboard's own button. The graph canvas, pick-nodes and the background view start on the web and reach the phone in the same step if they fit, otherwise right after it. Renfy Connect is a program for a computer, so it has no phone side.
6. **Graph extraction: when and who pays.** It runs when a session finishes, on the cheap helper model, and only for sessions with enough substance (the old "extraction threshold" setting, kept). It counts as helper work against the plan budget, and when the budget is used it waits and catches up when tutoring returns. A per-learner switch turns it off. The admin app's AI-cost page gets "graph extraction" as its own line, so the real cost is visible in the first week. The Steady and Daily budgets were sized without it; if the numbers show they need to move, that is the owner's decision to make then, with data.
7. **Teach from picked graph ideas.** Yes, both. Pick-nodes feeds teach and practice sessions.

## What the owner has to decide

1. **Renfy Connect.** Decided by the owner on 2026-11-12: yes, build it. The program on the learner's own computer brings back ChatGPT, Copilot and Grok subscription sign-ins, the Claude Code bridge, and local model servers (Ollama, LM Studio). It only relays model requests: it never runs commands or tools for the server, and Claude Code's own tools are switched off.
2. **Which plan unlocks other providers and your own keys?** Default if you do not say: the existing "Own key" plan ($7 a month, $60 a year) becomes "Your own AI" and takes a key for any provider, same price. Trial and paid plans stay Claude-only on Renfy's key.
3. **Who pays for dictation.** Default: the learner brings their own Deepgram key in Connections, on any plan (no cost to Renfy). The alternative, Renfy paying for dictation, adds a cost per learner that the plan budgets do not cover today.

## Left to the builder

File and table names, the exact message-translation rules for the OpenAI-compatible client, canvas rendering details, the shape of the Connections screens, and test layout, within the constraints above.
