# Renfy tutor: how it works today (read-only research)

All paths are under `/Users/ujjwalraj/Developer/renfy/app`. Nothing was edited.

## 0. Corrections to your mental model

- **The tutor has no tools for finishing a section, recording a takeaway, scheduling a review or updating a graph.**
  - Those are app-level progress records written by the browser through `PUT /api/courses/[id]` (`app/api/courses/[id]/route.ts`). The body is `{sectionId, done?, chatId?, reviewChatId?, practiceChatId?, takeaway?}`.
  - The takeaway is written by the learner (`src/core/course.ts:117,642-649`).
  - The review ladder is pure code: 1, 3, 7, 14, 30 and 60 days, moved by the verdict (`src/core/study.ts:~105-130`, `reviewState`).
- **There is no "inject track, section content, learner state" step.**
  - The track and section reach the model only as a plain-text first user message built client-side (`courseLessonPrompt`, `courseReviewPrompt`, `coursePracticePrompt`, `src/core/course.ts:~318-385`).
  - That text includes the material link, objectives, background, minutes, and the learner's own takeaway on reviews.
  - The only structured injection is a `graph-context` marker listing picked propositions (`src/core/native-messages.ts:279`). Prober graph tools replaced context injection ("context injection is dead", `src/agent/tools/graph.ts:10`).
- **Inconsistency to fix in the rebuild.**
  - The opening prompts tell the model to "read it with web_fetch".
  - Neither the teacher nor the practitioner has `web_fetch`. Only the researcher and course-designer sub-agents do (`src/agent/tools/web.ts`).
  - The teacher can only dispatch `research`, or `read` local files.
- **The current hosted mode is one Next process per user** (`hosting/spawner.ts`, `gateway.ts`, `ledger.ts`, `plans.ts`), with file-based storage. It is not multi-tenant in one process, and almost all server state is filesystem and `globalThis`.

## 1. Kinds of AI conversation

Chat kinds are `ChatRecord.kind` (absent means teach, `"practice"` means practitioner; `src/core/contracts/chat.ts:30-63`). `POST /api/chats` creates a chat (`app/api/chats/route.ts`); `POST /api/chat` runs a turn.

1. **Teach session**, with two agents over one transcript. The seam is the first successful `probe_done` (`chat-handler.ts:436`, `hasProbeDone`).
   - **Prober.** It runs from turn 1 until it calls `probe_done`, and probes by binary search.
   - **Teacher.** It is built on every request after the seam. The `probe_done` handoff (`HANDOFF_TEXT`, `contracts/chat.ts:189`) queues a server-side steer that auto-starts the teacher's first turn (planning).
   - **Start:** the learner presses Teach on a section, which creates the chat and stashes `courseLessonPrompt` as the opening message.
   - **End:** nothing ends it automatically. The learner ticks the section done through the course PUT.
2. **Practice session** (`kind:"practice"`). The practitioner agent runs from turn 1 with only `problem` and `conclude`. There are three entry points:
   - The spaced review (`startCourseReview`, `components/course-actions.ts:57-70`).
   - The daily workout.
   - A free-form practice session from picked propositions. These carry the `graph-context` marker.
3. **Review "finish" check** (`src/server/review-judge.ts`, `src/core/review-judge.ts`, `POST /api/courses/[id]/reviews` with `{sectionId, chatId}`).
   - This is a separate one-shot call, with no tools and no streaming.
   - It runs on the `reviewJudge` role, which maps to the cheap slot.
   - It sends the last 60 turns, each cut to 2000 characters, and expects exactly two lines: `VERDICT: got|shaky|lost` and `WHY: ...` (under 200 characters).
   - It has a 45s timeout and degrades to "closed ungraded".
   - It is idempotent per saved verdict.
   - On success it calls `applyReviewVerdict` and `republishProfile`.
4. **Course design** (`src/server/course-designs.ts`, `src/agent/subagents/course-designer.ts`, `src/core/course-design.ts`).
   - A background job runs on the strong slot. At most 2 run at once.
   - It uses `web_search`, `web_fetch` and one `submit_course_plan` tool. The loop is capped at 24 turns.
   - `validatePlan` rejects any material URL the agent did not see in search or fetch results, and any plan over 80 sections.
   - The learner then reviews and accepts the plan, which becomes a course (`planToCourse`).
   - Revising an existing plan takes feedback.
5. **Import.**
   - **Track import** (`POST /api/courses/import`, `src/core/track-import.ts`) is pure parsing with no AI.
   - **Notes import** (`/api/graph/import`) runs the extraction pipeline (see §5).
6. **Context compaction** and **background research, PDF, demo and visual jobs** are also AI calls (§4 and §5).

## 2. System prompt

**Composition** (`src/agent/teacher-agent.ts:77-94`, `prompt-segments.ts:67-97`). The segments are joined with `\n\n---\n\n`.

| Agent | Segments |
|---|---|
| Prober | `system-prompt.md` (~200 words: philosophy), `prompts/prober/10-probe-doctrine.md`, then shared fragments `10-voice`, `15-accuracy`, `16-mental-model`, `20-question-tools`, `25-confidence`, `30-learner-files`, `40-formatting` |
| Teacher | `system-prompt.md`, then `teacher/05-method`, `10-planning`, `20-teaching`, `28-predictions`, `30-question-principles`, `40-jobs`, `50-demos`, `55-images`, then the same shared fragments |
| Practitioner | `practice/00-base.md`, `practice/10-doctrine.md` (~2.4k words), then only the shared `10-voice`, `15-accuracy`, `16-mental-model` and `40-formatting` |

- Together the prompts are about 10.4k words, which is static and well suited to prompt caching.
- Per-segment user overrides exist (`settings.agent.prompts` switches plus override files). They are droppable in a SaaS.
- For Claude, a `SEND_TO_USER_DELIVERY_RULE` is appended and a `send_to_user` tool is added to prober and teacher (`narration-guard.ts`, `tools/send-to-user.ts`). It works around Claude summarising plain text into "thinking". Re-evaluate this on the Anthropic SDK, where text blocks are delivered directly.

**Per-turn context.** Only the system prompt, the tool declarations and the native message history. Beyond that:
- the first user message (the course prompt);
- the optional `graph-context` marker;
- the compaction summary;
- learner answers, which come back as tool results (§4).

There is no track, learner profile or takeaway injection beyond the opening text.

**Teaching rules in brief**
- **Voice** (`shared/10-voice.md`): dry register, no praise or enthusiasm, no agreement bias, no performed profundity, no moralising, no padding or hedging. Wrong answers are named plainly.
- **Method** (`teacher/05-method.md`): start from unconditional truths ("Principle i"). Make every later step "motivated" so it feels discoverable ("Principle ii", 3Blue1Brown style). Confirm a foundation before building on it.
- **Probe.** Find the goal with `ask_user_question`, then bracket each strand with a floor and a ceiling. Enter near the top, one question at a time, then call `probe_done` once.
- **Plan.**
  - Write a minimal mermaid DAG with `plan_init`.
  - Present the approach in prose and end the turn.
  - Wait for the learner to confirm. This is doctrine only and is not enforced in code.
  - Rewrite the map whenever his thinking shows it is wrong.
- **Teach cycle:** predict, then teach (resolving the prediction), then check, then repair or continue.
  - One reasoning step per step, and one question per turn.
  - Predictions arrive open. Checks arrive collapsed behind a "Check your understanding" button.
- **Checks.** They must be answerable from the session and must apply the idea, not recite it. A wrong option must expose a specific wrong model. Options are bare claims, with the explanation written before `correctAnswer`.
- **Free recall.** Commit the full answer before posing, then grade strictly against it.
- **Confidence.** Wrong with high confidence is a committed misconception. Correct with low confidence is fragile.
- **Accuracy.** Verify any shaky fact with `research` before teaching it, and flag uncertainty aloud.
- **Practice.** Commit the model solution before posing. Interleave targets. Use hint rungs R0 to R5 (`10-doctrine.md:93-98`). Concluding ends the turn. The next problem is posed only on an explicit "Next problem" signal. The verdict localises the break without giving the correction.
- **Formatting.** Markdown, LaTeX, mermaid, and `> [!IMPORTANT]` callouts.

**Ten key lines, verbatim**
1. "No enthusiasm, praise, or performed reaction. Not "great question." Not "excellent."" (`shared/10-voice.md:5`)
2. "No agreement bias. "That's not right," "that's a misconception," and "you're ahead of where I expected" are ordinary outputs." (`shared/10-voice.md:6`)
3. "Never build on a step he hasn't demonstrated." (`teacher/20-teaching.md:10`)
4. "**Teach first, check second — in that order, in the transcript.**" (`teacher/20-teaching.md:28`)
5. "**Presenting ends your turn.** Ask him to confirm the plan before teaching begins." (`teacher/10-planning.md:44`)
6. "Work strictly one question at a time: ask, wait for the answer, then choose the next question from what it told you." (`prober/10-probe-doctrine.md`, intro)
7. "Grade his words strictly against the committed answer; never mark a wrong answer right to be kind." (`shared/20-question-tools.md:12`)
8. "If the doubt can't be resolved, say so plainly, out loud, before building on it" (`shared/15-accuracy.md`)
9. "**no problem is ever conversation.** Every problem, first to last, is posed through the `problem` tool." (`practice/00-base.md:16`)
10. "A clarification question is never the go-ahead; when in doubt, answer and wait." (`practice/00-base.md:27`)

Two rules the code enforces: `quiz` and `explain` need a `nodeId` matching the live plan (`tools.ts:355-367`), and the practice gate allows only one active problem (`tools/practice.ts:59-68,136-157`).

## 3. Tools

**Common mechanics**
- Tools are TypeBox schemas on `pi-agent-core` `AgentTool`s.
- `healToolRecord` (`tools/heal.ts`, `core/argument-heal.ts`) repairs JSON-stringified arrays and quoted enum values before validation. It is a weak-model workaround that you can mostly drop for Claude.
- Server tools run under a 30s abort guard (`tool-execute.ts:46`).
- Invalid input returns an `isError` result (`invalidInputResult`) so the model retries.
- A question or problem pose returns `terminate:true`. That ends the run, and the learner's answer arrives as the next POST.

| Tool | Agent | Input | Effect |
|---|---|---|---|
| `probe` (MC) or `recall` (free text) | prober | `question, options[{label,value}] (min 2), multiSelect?, explanation, correctAnswer, details?`. `recall` is `question, correctAnswer, details?` | Client-answered. Ends the turn. No server write. |
| `quiz` (MC) or `explain` (free text) | teacher | The same fields, plus required `type: "predict"\|"check"` and `nodeId` (validated). The quiz tool is chosen by `settings.agent.tools.explain` | Client-answered. The latest `nodeId` becomes the plan position. |
| `ask_user_question` | prober, teacher | `question, details?, options?[{label,value,description}], multiSelect?` | Ungraded; ends the turn. |
| `probe_done` | prober | `assessment:{strands:[{strand,assessment}] (min 1), summary?}` | Refused if a question is open or already concluded. Queues the handoff steer. Ack text only. |
| `plan_init` | teacher | `mermaid` (a `graph TD` block with permanent slug ids) | Parsed, validated and saved with `chatStore.saveTree`. Returns only the node ids. A UI plan-block snapshot is added in `persistTurn`. |
| `research`, `demo`, `visual`, `pdf` | teacher (prober and practitioner get `research` and `pdf`) | `research:{question, context?}`; `demo:{title, brief}`; `visual:{brief, image?}`; `pdf:{path, question}` | Creates a job and returns an ack at once. The result arrives later as a steer message (§5). The user can toggle each tool. |
| `read(path, offset?, limit?)`, `ls`, `find(pattern,path?,limit?)`, `grep(pattern,path?,glob?,ignoreCase?,literal?,context?,limit?)` | all three | read-only local filesystem | Local-filesystem tools. Hosted mode restricts them to HOME. |
| `show_image(path, caption?)` | teacher | | Saves an image snapshot and displays it. |
| `list_sessions()`, `list_propositions(session)` | prober and practitioner, gated by the graph setting | | Read-only views of the knowledge graph. |
| `problem` | practitioner | `statement, mode: recall\|discrimination\|composition, target?: string[], modelSolution` | Terminates the turn. `target` ids are validated against the graph. Only one problem may be active. |
| `conclude` | practitioner | `outcome: solved\|solvedWithHints\|movedOn\|surrendered\|dismissed (dismissed is synthesized, never the model's), verdict, rung: R0..R5\|null, missClass: cue\|discrimination\|execution\|careless\|structural\|null, retest: boolean` | The turn continues. The committed solution is revealed. |
| `send_to_user(message)` | prober, teacher, Claude only | | The verbatim output channel. |

Nothing the tutor calls writes course progress. Practice outcomes are session evidence only, and practice sessions skip extraction.

**Sub-agent tools:** `submit_course_plan`, the extraction `find_candidates`, and the PDF tools `web_fetch_pdf`, `pdf_info`, `pdf_extract` and `pdf_search`.

## 4. Streaming, storage, compaction

**Protocol**
- `POST /api/chat` takes `{chatId, input}` where `input` is one of:
  - `text`
  - `answer {toolCallId, answer}`
  - `continue`
  - `retry`
  - `retry-question`
  - `thinking {problemCallId, text}`
  - `next`
  - server-side `steers` (`src/core/input-events.ts:49-73`)
- The POST persists the input first, starts the turn, and returns `{ok:true}`. It does not stream.
- The client then opens `GET /api/chats/[id]/stream` (SSE). The server answers 409 on a concurrent turn.
- The SSE body is raw pi `AgentEvent`s (`src/server/pi/ui-stream.ts`):
  - `agent_start`, `turn_start`
  - `message_start`
  - slim `message_update`, `message_end`
  - `tool_execution_start`, `tool_execution_update`, `tool_execution_end`
  - `turn_end`, `agent_end`
- App events: `{type:"error", errorText}` and `{type:"turn-settled"}`, then `data: [DONE]`.
- Each `message_update` carries the **full partial message**, not a delta. The server coalesces to about one frame per 100ms.
- A turn is a background server object. Views attach and detach freely and replay the whole log. Abort is `POST /api/activity/abort`.
- Mid-turn learner input goes to `POST /api/chats/[id]/steer`. It is injected at the next response boundary.
- A separate `GET /api/events` SSE channel carries the notification bus.

**Storage**
- One JSON file per chat in `data/chats/<id>.json`, holding a `ChatRecord` (`src/store/chats.ts`, `src/core/contracts/chat.ts:30-63`).
- Messages are pi-native `user | assistant | toolResult` plus custom markers. The marker `customType`s are `graph-context`, `probe-handoff`, `subagent-steer`, `subagent-abort`, `plan-block`, `practice-thinking`, `practice-next`, `problem-dismissed` and `compaction`. Each message carries an extra `id`.
- `ChatRecord` also holds `tree`, `turns` (usage), `extractions` and per-chat `settings` (`model, thinkingLevel`).
- Answers are native tool results. `compactAnswerForModel` (`question-core.ts:779`) sends `{kind, answers, correct, confidence, thinking, thinkingWhileReading, dontKnow, ...}`. **MC grading happens in the browser**, so the server trusts `correct`. A SaaS should grade server-side.
- The "question posed" placeholder is never persisted. Writes are write-ahead, and a settled turn is appended with `persistTurn`.
- `toLlmMessages` (`native-messages.ts:583`) is the one model-facing projection. It does four things:
  - strips ids;
  - turns markers into user-role text;
  - drops UI-only markers;
  - synthesises "interrupted" results for dangling tool calls.

**Compaction** (`src/server/compaction.ts`, `src/core/compaction.ts`)
- Threshold is `min(setting default 150k, contextWindow − 16,384)`.
- Token estimation anchors on the last assistant message's provider usage, and uses chars/4 for the tail.
- A summary replaces everything before the cut. It is written by the session's own model, with no tools and one turn.
- The summary has four sections: the learner's understanding, the teaching arc, the plan tree verbatim, and the current moment. About 20k tokens of recent messages are kept.
- It runs after a turn settles ("settle kick"), and again as a synchronous gate at the start of every turn.
- The full history stays in the record.

## 5. Background jobs and sub-agents

All of these use `runSubagent` (`src/agent/subagents/pi-run.ts`), a stateless pi `Agent` with a `maxTurns` cap.

| Job | Trigger | Slot (`ROLE_SLOT`, `src/core/settings.ts:324`) |
|---|---|---|
| `researcher` | `research` tool | cheap |
| `demoBuilder` | `demo` tool; builds single-file HTML and tests it headlessly (24 steps, needs Electron or Chrome) | cheap |
| `visualMaker` | `visual` tool; SVG plus render-and-look loop, hand-written | vision |
| `pdfReader` | `pdf` tool; 14 iterations, hand-written | vision |
| `extractor` | auto after a turn once uncovered transcript tokens reach `graph.extractionChunkTokens`; also notes import (skipped for practice and when graphs are off) | cheap |
| `auditor` | follows the extractor, up to 16 turns, graph exploration tools | cheap |
| `courseDesigner` | the user | strong |
| `reviewJudge` | user finishes a review | cheap |
| compaction summariser | context over threshold | the conversation model |

- **Delivery.** A finished job builds a steer message (`src/server/jobs.ts`).
  - If a run is live, the steer goes into pi's steering queue and the run continues.
  - Otherwise an idle wake runs a new server turn.
  - Delivery state is persisted, so it survives restarts.
- **Extraction.** The extractor and auditor submit propositions and reasoning chains, and a deterministic merger writes them to the JSONL graph ledger (`data/graph/*.jsonl`).
- **Concurrency.** `bg-llm-semaphore.ts` limits concurrent background calls.

## 6. Models and providers

- **Abstraction.** `@earendil-works/pi-ai` 1.4.0 and `@earendil-works/pi-agent-core` 1.4.0 (`package.json:29-30`).
  - `PiEngine = {model, streamFn, level}` comes from `piEngineForSpec` (`src/agent/models.ts:133`).
  - The loop, tool validation, steering and `terminate` semantics belong to pi-agent-core. A rewrite on the Anthropic SDK must recreate them.
- **Selection.**
  - There are no defaults (BYOK). Slots are `strong`, `cheap` and `vision`, with per-role overrides and per-chat overrides.
  - The conversation model is the chat's own model, falling back to the strong slot. The hosted plan default is `anthropic:claude-sonnet-5-5` for the tutor and `anthropic:claude-haiku-5-5` for the helper (`hosting/plans.ts`).
  - Thinking level defaults to the first level the model supports from `medium, low, high, minimal, xhigh, max`. `cacheRetention` is a per-slot setting passed to pi-ai.
- **Essential for a Claude-only rebuild:** the agent loop with tool calls, steering and terminate-on-question; the native-message record and `toLlmMessages`; the prompt composer; extended thinking and prompt caching; usage capture per call; the prober, teacher and practitioner split; compaction; the job and wake pipeline; and the review judge, course designer and extractor (if you keep the graph).
- **Safely droppable:**
  - The ChatGPT bridge: `chatgpt-*.ts`, `subscription-*.ts`, `server/web-subscription*.ts`.
  - The Claude Code CLI bridge: `src/agent/claude-code/*` (about 1.2k lines), `server/claude-code*.ts`.
  - Custom providers: `server/custom-provider*.ts`.
  - The multi-provider catalog and picker: `model-catalog.ts`, `keys.ts`, `auth.json`.
  - Dictation: `/api/stt/token` and Deepgram.
  - Prompt overrides, the debug recorders (`provider-events.ts`, `background-capture.ts`) and the file-access settings.
  - The weak-model argument heal, as noted above.
  - The tool-call-id uniquifier (a DeepSeek workaround) and the OpenRouter and GLM quirks.
  - The Electron and desktop host.
- **Keep or replace.** The demo builder needs a headless browser, and the PDF and SVG tools need native rendering. Decide whether those stay. Web search needs a provider such as Tavily or Brave (`server/search.ts`).

## 7. Usage metering

- **Capture.** The money channel is the agent's `message_end` events for assistant messages (`teacher-agent.ts:262-270`).
  - Aborted and unadmitted calls are skipped.
  - Each call becomes a `CallUsage` of `inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, cacheWrite1hTokens, reasoningTokens` (`chat-handler.ts:416-428`).
  - Fresh input and the two cache buckets are disjoint.
  - At turn end they are appended idempotently as a `TurnUsage {id, messageId, at, model:"provider:id", steps[]}` in `ChatRecord.turns` (`chat-handler.ts:616-625`).
- **Other sources.** Jobs carry `JobRecord.usage`, extraction has `ChatRecord.extractions`, and compaction usage is logged under the marker's id. Review judge and course design are counted only by the engine guard.
- **Price.** `callCost` (`src/server/pricing.ts`) uses pi's model catalog rates and `calculateCost`, including cache write and 1h tiers, at read time. Unpriceable or custom calls give null.
- **Hosted enforcement** (`src/server/budget.ts`, `hosting/ledger.ts`, `hosting/plans.ts`).
  - `setEngineGuard` wraps every engine's `streamFn`. `before` refuses unlocked models or budget-exhausted state. `after` appends a JSONL ledger line per call (`id, kind, model, usd, tokens`, with a fixed fallback charge if unpriceable).
  - The gateway sums the ledger per billing period. Plans are `trial` ($3), `steady` ($10), `daily` ($20), `own_key` and `unlimited`.
  - `admit(work)` allows an in-progress session to finish within a grace window of 30 minutes and a finish allowance.
  - The entitlement file and ledger are per-process files. A SaaS needs a database table keyed by user, with the same per-call, idempotent, cache-aware shape.

## Key files
- `src/agent/teacher-agent.ts`, `tools.ts`, `tool-execute.ts`, `prompt-segments.ts`, `models.ts`
- `src/agent/prompts/**`, `src/agent/system-prompt.md`
- `src/agent/tools/{plan,probe,practice,jobs,graph,send-to-user}.ts`
- `src/agent/subagents/{runner,pi-run,submit-agent,course-designer,extraction,researcher}.ts`
- `src/server/chat-handler.ts`, `pi/ui-stream.ts`, `compaction.ts`, `turn-service.ts`, `jobs.ts`, `review-judge.ts`, `course-designs.ts`, `budget.ts`, `pricing.ts`
- `src/core/{native-messages,input-events,question-core,compaction,course,course-design,study,review-judge}.ts`
- `app/api/chat/route.ts`, `app/api/chats/**`, `app/api/courses/**`
- `docs/architecture.md`, `src/agent/prompts/README.md`
