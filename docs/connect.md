# Renfy Connect

Renfy Connect is a small program a learner runs on their own computer. It signs in to their subscriptions there, opens an outgoing connection to Renfy, and answers model requests that arrive over it. Renfy's server never sees the sign-in. In the app it is a provider called "My computer", and it works only while the program is running.

It exists because a hosted server cannot hold thousands of people's ChatGPT, Copilot, Grok or Claude Code sign-ins: that is a security problem and very likely against those services' terms.

## Run it today

From the Renfy folder, with pnpm (Node 22 or newer):

```
pnpm install
pnpm --filter @renfy/connect start login chatgpt     # or copilot, grok
pnpm --filter @renfy/connect start pair --server https://renfy.app
pnpm --filter @renfy/connect start run
```

1. In Renfy, open Settings, My computer, and create a device token. It is shown once.
2. `login` opens the browser for ChatGPT, Copilot or Grok. Claude Code signs in on its own (run `claude`). A local model server (Ollama, LM Studio) needs no sign-in; `login local --url http://127.0.0.1:11434/v1` adds one on another port.
3. `pair` saves the Renfy address and the token (it asks for the token; `--token` or `RENFY_CONNECT_TOKEN` also work).
4. `run` connects and serves. Leave it open. `status` shows what is ready and the models each offers.

Other commands: `unpair`, `logout <chatgpt|copilot|grok>`, `help`. Files live in `~/.config/renfy-connect` (`RENFY_CONNECT_HOME` changes it), the folder is mode 700 and every file 600.

Packaged installs (a single download, `npx`, a signed app) are the owner's decision and are not built.

## Safety rules

- **It only relays model calls.** It never executes commands, reads files, or runs tool calls for the server. A tool request in a model's reply goes back to Renfy as an event, and Renfy handles it as it does today. A test checks that only two source files can start a process at all: the Claude Code launcher and the sign-in page opener.
- **Claude Code has every tool of its own switched off.** The launch flags are LearnHarness's (`src/agent/claude-code/stream.ts`) without its tool bridge: `--tools ""`, `--strict-mcp-config` with an empty MCP config, `--disable-slash-commands`, `--no-session-persistence`, `--permission-prompts none`, hooks off, instruction files off, an empty throwaway working folder, no shell. Tool requests travel as plain text that the program parses and sends back. A test runs a fake `claude` executable that records its arguments and proves it. Renfy's pairing details are removed from the CLI's environment.
- **Requests are bounded.** At most 2 at once (a busy program stays online but is handed no work), 2 MB per request, 5 minutes per call, 64 tools, 400 messages. The server also limits replies (20,000 events, 4 MB per job) and polling rates.
- **It refuses anything that is not a well-formed model request**: strict schema, unknown fields, block types and providers are all refused, on both the server (before queueing) and the program.
- **Sign-ins stay local**, in owner-only files, and are only sent to the provider's own address (ChatGPT: OpenAI; Copilot and Grok: addresses checked as LearnHarness checks them). Anything sent to Renfy is scrubbed of known secrets and token-shaped text, and provider error text is replaced by plain sentences.
- A local model server must be on this computer (localhost, 127.0.0.1). Renfy's address must be https, except a server on the same computer.

## Providers

ChatGPT: a port of LearnHarness's OAuth (`electron/chatgpt.cjs`) with id-token checks, requests through pi-ai's OpenAI Responses code. Copilot and Grok: sign-in and requests through `@earendil-works/pi-ai` 1.4.0 (MIT), the version LearnHarness pins, as `electron/subscriptions.cjs` does. Claude Code: see above. Local: OpenAI-compatible chat completions.

None of these could be run against the real services here. Whether each provider's terms allow this use on a learner's own computer is for the owner to confirm.

## Protocol

Shared by both sides in `packages/core/src/connect.ts` (zod). Postgres is the meeting point, so the requester and the computer may be on different API instances; no sticky sessions, no WebSocket.

- **Pairing** (learner session): `GET/POST /api/v1/connect/devices`, `DELETE /api/v1/connect/devices/:id`. A token (`rcn_...`) is shown once and only its SHA-256 is stored. Up to 5 computers; creating tokens is limited to 10 an hour; revoking ends the computer's running jobs.
- **Poll** (device token): `POST /api/v1/connect/poll` with `{ providers, waitSeconds?, busy? }`. The server records the report and last-used time, then waits up to 25 seconds for a queued job for that learner whose provider and model the computer reported. 200 `{ jobId, request }`, or 204. Limited to 30 a minute per computer.
- **Events** (device token): `POST /api/v1/connect/jobs/:id/events` with `{ events: [{ seq, event }] }`. The first copy of each seq wins, so retries are safe. The reply is `{ ok, cancel }`; `cancel` true means the requester left. Only the computer that claimed the job can post.
- **Events**: `text`, `tool_call`, `usage`, `stop` (`end_turn`, `tool_use`, `max_tokens`, `refusal`), `error`. Exactly one `stop` or `error` ends a job.
- **Scoping**: a job is claimed only by a device of the same learner. Tables: `connect_devices`, `connect_jobs`, `connect_events`. Jobs older than an hour are deleted, with their events, as a side effect of polling.
- **Presence**: online if the computer polled within 60 seconds; the providers and models are from its last poll.
- **Budget**: usage is written to `ai_usage` with `own_key = true` and $0, model `connect:<provider>/<model>`. It is not counted against Renfy's budget.

## In the tutor

One saved connection per learner stands for "My computer" (provider `computer`, id `computer:<userId>`, no key). It is created when the first computer is paired, and its models (`<connectProvider>/<modelId>`, such as `chatgpt/gpt-5`) follow what the learner's computers report and drop away when one is revoked. A model on an offline computer stays listed; the pickers say the computer is not running. It is picked for the Strong and Cheap slots and per chat like any other connection, on the same plan rule (Your own AI). `ConnectModelClient` (`apps/api/src/services/models/connect-client.ts`) carries the request; an error from Connect reaches the learner as Connect's own sentence. Usage is recorded once, by the tutor, as `connect:<provider>/<model>` at $0 for the learner.

## Server interface for the model layer

```ts
import { runViaConnect } from "../services/connect.ts";

runViaConnect(deps: { db; now? }, userId: string, request: ConnectModelRequest, opts?: {
  signal?: AbortSignal; chatId?: string | null; work?: "turn" | "judge" | "design" | "compaction";
}): AsyncGenerator<ConnectEvent>
```

`ConnectModelRequest` is `{ provider: "chatgpt" | "copilot" | "grok" | "claude-code" | "local", model, system, messages, tools, maxTokens }`, messages in the Anthropic block format the tutor stores (`text`, `tool_use`, `tool_result`), tools as `{ name, description?, input_schema }`.

It yields `{type:"text",text}`, `{type:"tool_call",id,name,input}`, `{type:"usage",inputTokens,outputTokens}`, `{type:"stop",reason}` or `{type:"error",message}`. Problems (offline, model not offered, invalid or oversized request, too many waiting, no pick-up in 30 seconds, quiet for 120 seconds, whole call over 5.5 minutes) come back as one `error` event, never a throw. Aborting the signal cancels the job and tells the computer to stop. To list "My computer" models for a picker, read `listDevices(db, userId, now)`, which gives each paired computer's `online` and `providers`.
