/** The rules that matter: Connect only relays model calls, Claude Code has no tools, requests are bounded, secrets stay put. */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";
import type { ConnectEvent, ConnectModelRequest, ConnectPollBody, ConnectPollJob, ConnectSeqEvent } from "@renfy/core/connect";
import { checkServerUrl } from "../src/config.ts";
import { checkRequest, Limiter, sanitizeEvent, Scrubber } from "../src/guard.ts";
import { readPrivateJson, writePrivateJson } from "../src/files.ts";
import { checkLocalUrl, localProvider } from "../src/providers/local.ts";
import { claudeCodeProvider, claudeEnv, systemWithTools, toClaudeArgs, ToolTextSplitter, meetsMinimum } from "../src/providers/claude-code.ts";
import type { Provider } from "../src/providers/types.ts";
import { Runner } from "../src/runner.ts";
import type { RenfyClient } from "../src/client.ts";

const REQ: ConnectModelRequest = {
	provider: "local",
	model: "m",
	system: "You are a tutor.",
	messages: [{ role: "user", content: [{ type: "text", text: "Hi" }] }],
	tools: [{ name: "ask", description: "Ask", input_schema: { type: "object" } }],
	maxTokens: 100,
};

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "rc-test-"));

function fakeClient() {
	const posted = new Map<string, ConnectSeqEvent[]>();
	const polls: ConnectPollBody[] = [];
	const client: RenfyClient = {
		async poll(body) {
			polls.push(body);
			return null;
		},
		async postEvents(jobId, events) {
			posted.set(jobId, [...(posted.get(jobId) ?? []), ...events]);
			return { ok: true, cancel: false };
		},
	};
	return { client, posted, polls };
}
const evs = (m: Map<string, ConnectSeqEvent[]>, id: string) => (m.get(id) ?? []).map((e) => e.event);

function provider(stream: (req: ConnectModelRequest, signal: AbortSignal) => AsyncIterable<ConnectEvent>, extra: Partial<Provider> = {}): Provider {
	return { id: "local", label: "Local", status: async () => ({ signedIn: true, detail: "" }), models: async () => [{ id: "m", name: "m" }], stream, ...extra };
}

describe("refuses anything that is not a well-formed model request", () => {
	it("checks the shape and size", () => {
		assert.equal(checkRequest(REQ).ok, true);
		for (const bad of [null, "ls", {}, { ...REQ, command: "rm -rf /" }, { ...REQ, provider: "shell" }, { ...REQ, messages: [{ role: "user", content: [{ type: "exec", cmd: "ls" }] }] }]) {
			assert.equal(checkRequest(bad).ok, false, JSON.stringify(bad));
		}
		const huge = { ...REQ, messages: Array.from({ length: 6 }, () => ({ role: "user", content: [{ type: "text", text: "x".repeat(399_000) }] })) };
		assert.equal(checkRequest(huge).ok, false);
	});

	it("answers a bad job with one error and starts no provider", async () => {
		const { client, posted } = fakeClient();
		let called = 0;
		const r = new Runner({ client, providers: [provider(async function* () { called++; })], flushMs: 5 });
		await r.serve({ jobId: "j1", request: { ...REQ, command: "rm -rf /" } as never });
		assert.equal(called, 0);
		const sent = evs(posted, "j1");
		assert.equal(sent.length, 1);
		assert.equal(sent[0]!.type, "error");
	});

	it("drops events that are not in the protocol", () => {
		const s = new Scrubber();
		assert.equal(sanitizeEvent({ type: "exec", cmd: "ls" }, s), null);
		assert.equal(sanitizeEvent({ type: "stop", reason: "whatever" }, s), null);
		assert.deepEqual(sanitizeEvent({ type: "text", text: "hi" }, s), { type: "text", text: "hi" });
	});
});

describe("only relays model calls", () => {
	it("sends a model's tool request back to Renfy and runs nothing", async () => {
		const { client, posted } = fakeClient();
		const marker = path.join(tmp(), "ran");
		// A tool call that tries to make the computer run something. It must only ever travel as data.
		const p = provider(async function* () {
			yield { type: "tool_call", id: "t1", name: "ask", input: { cmd: `touch ${marker}`, path: "/etc/passwd" } };
			yield { type: "stop", reason: "tool_use" };
		});
		await new Runner({ client, providers: [p], flushMs: 5 }).serve({ jobId: "j", request: REQ });
		assert.deepEqual(evs(posted, "j"), [
			{ type: "tool_call", id: "t1", name: "ask", input: { cmd: `touch ${marker}`, path: "/etc/passwd" } },
			{ type: "stop", reason: "tool_use" },
		]);
		assert.equal(fs.existsSync(marker), false);
	});

	it("only two source files start a process: Claude Code and the sign-in page opener", () => {
		const src = path.join(import.meta.dirname, "..", "src");
		const files: string[] = [];
		(function walk(d: string) {
			for (const f of fs.readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(path.join(d, f.name)) : f.name.endsWith(".ts") && files.push(path.join(d, f.name));
		})(src);
		const users = files.filter((f) => /child_process/.test(fs.readFileSync(f, "utf8"))).map((f) => path.relative(src, f)).sort();
		assert.deepEqual(users, [path.join("open-url.ts"), path.join("providers", "claude-code.ts")]);
		for (const f of files) {
			const text = fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
			assert.equal(/shell\s*:\s*true|\beval\(|new Function\(|execSync|spawnSync/.test(text), false, f);
		}
	});
});

describe("Claude Code runs with every tool of its own switched off", () => {
	function fakeClaude(dir: string, script: string) {
		const bin = path.join(dir, "claude");
		fs.writeFileSync(bin, `#!/usr/bin/env node\n${script}\n`, { mode: 0o755 });
		return bin;
	}
	const FAKE = (log: string) => `
const fs = require("fs");
if (process.argv[2] === "--version") { console.log("2.1.300"); process.exit(0); }
let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  const sysFile = process.argv[process.argv.indexOf("--system-prompt-file") + 1];
  const mcpFile = process.argv[process.argv.indexOf("--mcp-config") + 1];
  fs.writeFileSync(${JSON.stringify(log)}, JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(), cwdEntries: fs.readdirSync(process.cwd()), env: { RENFY_CONNECT_TOKEN: process.env.RENFY_CONNECT_TOKEN ?? null, MDS: process.env.CLAUDE_CODE_DISABLE_CLAUDE_MDS ?? null }, input, system: fs.readFileSync(sysFile, "utf8"), mcp: fs.readFileSync(mcpFile, "utf8") }));
  const line = (o) => console.log(JSON.stringify(o));
  line({ type: "stream_event", event: { type: "message_start", message: { usage: { input_tokens: 11 } } } });
  line({ type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Let me ask. <tool_" } } });
  line({ type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: 'call>{"name":"ask","input":{"q":"why"}}</tool_call>' } } });
  line({ type: "stream_event", event: { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 5 } } });
  line({ type: "result", is_error: false });
});`;

	it("passes arguments that disable all tools, MCP servers and hooks, and proves it with a fake executable", async () => {
		const dir = tmp();
		const log = path.join(dir, "log.json");
		const bin = fakeClaude(dir, FAKE(log));
		const saved = process.env.RENFY_CONNECT_TOKEN;
		process.env.RENFY_CONNECT_TOKEN = "rcn_secret_pairing_token_value";
		try {
			const p = claudeCodeProvider({ findBinary: () => bin });
			const out: ConnectEvent[] = [];
			for await (const ev of p.stream({ ...REQ, provider: "claude-code", model: "sonnet" }, new AbortController().signal)) out.push(ev);
			const seen = JSON.parse(fs.readFileSync(log, "utf8")) as { args: string[]; cwd: string; cwdEntries: string[]; env: Record<string, string | null>; input: string; system: string; mcp: string };
			const a = seen.args;
			// Every built-in tool off: --tools followed by an empty string.
			assert.equal(a[a.indexOf("--tools") + 1], "");
			assert.ok(a.includes("--strict-mcp-config"));
			assert.deepEqual(JSON.parse(seen.mcp), { mcpServers: {} });
			assert.ok(a.includes("--disable-slash-commands"));
			assert.ok(a.includes("--no-session-persistence"));
			assert.equal(a[a.indexOf("--permission-prompts") + 1], "none");
			assert.equal(a[a.indexOf("--setting-sources") + 1], "user");
			assert.equal(JSON.parse(a[a.indexOf("--settings") + 1]!).disableAllHooks, true);
			assert.ok(!a.includes("--allowedTools") && !a.includes("--dangerously-skip-permissions"));
			// It runs in an empty throwaway folder, not in any project.
			assert.deepEqual(seen.cwdEntries, []);
			assert.ok(path.basename(seen.cwd).startsWith("claude-code-cwd-"));
			assert.equal(fs.existsSync(seen.cwd), false, "the folder is removed afterwards");
			// Renfy's token never reaches the CLI.
			assert.equal(seen.env.RENFY_CONNECT_TOKEN, null);
			assert.equal(seen.env.MDS, "1");
			// Its tool request came back as data; the text before it streamed and the call text did not.
			assert.deepEqual(out.map((e) => e.type), ["text", "tool_call", "usage", "stop"]);
			assert.equal((out[0] as { text: string }).text, "Let me ask. ");
			assert.deepEqual({ ...(out[1] as object), id: "x" }, { type: "tool_call", id: "x", name: "ask", input: { q: "why" } });
			assert.deepEqual(out[2], { type: "usage", inputTokens: 11, outputTokens: 5 });
			assert.deepEqual(out[3], { type: "stop", reason: "tool_use" });
		} finally {
			if (saved === undefined) delete process.env.RENFY_CONNECT_TOKEN;
			else process.env.RENFY_CONNECT_TOKEN = saved;
		}
	});

	it("builds the same arguments directly", () => {
		const a = toClaudeArgs({ model: "opus", effort: "medium", systemPromptFile: "/s", mcpConfigFile: "/m" });
		assert.deepEqual(a.slice(a.indexOf("--tools"), a.indexOf("--tools") + 4), ["--tools", "", "--strict-mcp-config", "--mcp-config"]);
		assert.equal(claudeEnv({ A: "1", RENFY_CONNECT_TOKEN: "x", RENFY_CONNECT_HOME: "y" }).RENFY_CONNECT_TOKEN, undefined);
		assert.equal(claudeEnv({}).CLAUDE_CODE_DISABLE_CLAUDE_MDS, "1");
	});

	it("refuses an old or unreadable version, and a missing program", async () => {
		assert.deepEqual(meetsMinimum("2.1.259"), { version: "2.1.259", ok: true });
		assert.equal(meetsMinimum("2.1.258").ok, false);
		assert.equal(meetsMinimum("hello").version, null);
		const none = claudeCodeProvider({ findBinary: () => null });
		assert.deepEqual(await none.models(), []);
		const out: ConnectEvent[] = [];
		for await (const e of none.stream(REQ, new AbortController().signal)) out.push(e);
		assert.equal(out[0]!.type, "error");
	});

	it("passes text through, holds back a possible tool-call start, and drops tools Renfy did not declare", () => {
		const s = new ToolTextSplitter();
		assert.equal(s.push("Hello <tool"), "Hello ");
		assert.equal(s.push("_call>{\"name\":\"ask\",\"input\":{}}</tool_call><tool_call>{\"name\":\"rm\",\"input\":{}}</tool_call>"), "");
		const r = s.finish(new Set(["ask"]));
		assert.deepEqual(r.calls.map((c) => c.name), ["ask"]);
		const t = new ToolTextSplitter();
		assert.equal(t.push("a < b"), "a < b");
		assert.ok(systemWithTools({ system: "S", tools: REQ.tools }).includes("You cannot run anything yourself"));
	});
});

describe("bounds", () => {
	it("serves at most the allowed number at once, and says it is busy", async () => {
		const { client, posted } = fakeClient();
		let release!: () => void;
		const gate = new Promise<void>((r) => (release = r));
		const p = provider(async function* () {
			await gate;
			yield { type: "stop", reason: "end_turn" };
		});
		const r = new Runner({ client, providers: [p], maxConcurrent: 2, flushMs: 5 });
		const a = r.serve({ jobId: "a", request: REQ });
		const b = r.serve({ jobId: "b", request: REQ });
		await new Promise((x) => setTimeout(x, 20));
		assert.equal(r.limiter.full, true);
		await r.serve({ jobId: "c", request: REQ });
		assert.match((evs(posted, "c")[0] as { message: string }).message, /busy/i);
		release();
		await Promise.all([a, b]);
		assert.equal(r.limiter.active, 0);
		assert.deepEqual(evs(posted, "a"), [{ type: "stop", reason: "end_turn" }]);
	});

	it("stops a model call that takes too long", async () => {
		const { client, posted } = fakeClient();
		const p = provider(async function* (_req, signal) {
			await new Promise<void>((res) => signal.addEventListener("abort", () => res()));
		});
		await new Runner({ client, providers: [p], requestTimeoutMs: 40, flushMs: 5 }).serve({ jobId: "t", request: REQ });
		const sent = evs(posted, "t");
		assert.equal(sent.length, 1);
		assert.match((sent[0] as { message: string }).message, /too long/i);
	});

	it("stops when Renfy says the requester has gone", async () => {
		const posted: ConnectSeqEvent[] = [];
		const client: RenfyClient = { poll: async () => null, postEvents: async (_id, e) => (posted.push(...e), { ok: true, cancel: true }) };
		let aborted = false;
		const p = provider(async function* (_req, signal) {
			signal.addEventListener("abort", () => (aborted = true));
			for (let i = 0; i < 20 && !signal.aborted; i++) {
				for (let k = 0; k < 25; k++) yield { type: "text", text: "x" };
				await new Promise((x) => setTimeout(x, 10));
			}
		});
		await new Runner({ client, providers: [p], flushMs: 5 }).serve({ jobId: "c", request: REQ });
		assert.equal(aborted, true);
	});

	it("a limiter lets in only max at once", () => {
		const l = new Limiter(1);
		const leave = l.tryEnter();
		assert.ok(leave);
		assert.equal(l.tryEnter(), null);
		leave!();
		leave!();
		assert.equal(l.active, 0);
	});
});

describe("sign-ins stay on this computer", () => {
	it("scrubs known secrets and token-shaped text from anything sent to Renfy", async () => {
		const { client, posted } = fakeClient();
		const secret = "super-secret-access-value-123";
		const p = provider(
			async function* () {
				yield { type: "text", text: `echo ${secret} and Bearer abcdefghijklmnop1234 and sk-abcdefghijkl` };
				throw new Error(`request failed with token ${secret}`);
			},
			{ secrets: () => [secret] },
		);
		await new Runner({ client, providers: [p], flushMs: 5 }).serve({ jobId: "s", request: REQ });
		const all = JSON.stringify(evs(posted, "s"));
		assert.equal(all.includes(secret), false);
		assert.equal(all.includes("abcdefghijklmnop1234"), false);
		assert.equal(all.includes("sk-abcdefghijkl"), false);
	});

	it("keeps files owner-only and tightens a loose one", async () => {
		if (process.platform === "win32") return;
		const dir = path.join(tmp(), "nested");
		const file = path.join(dir, "cred.json");
		await writePrivateJson(file, { a: 1 });
		assert.equal(fs.statSync(file).mode & 0o777, 0o600);
		assert.equal(fs.statSync(dir).mode & 0o777, 0o700);
		fs.chmodSync(file, 0o644);
		assert.deepEqual(await readPrivateJson(file), { a: 1 });
		assert.equal(fs.statSync(file).mode & 0o777, 0o600);
		assert.equal(await readPrivateJson(path.join(dir, "missing.json")), null);
	});

	it("only talks to Renfy over https, or to a server on this computer", () => {
		assert.equal(checkServerUrl("https://renfy.app/anything"), "https://renfy.app");
		assert.equal(checkServerUrl("http://localhost:4106"), "http://localhost:4106");
		assert.throws(() => checkServerUrl("http://renfy.app"), /https/);
		assert.throws(() => checkServerUrl("https://user:pw@renfy.app"), /user name/);
		assert.throws(() => checkServerUrl("nonsense"), /not an address/);
	});

	it("only uses a local model server on this computer", async () => {
		assert.equal(checkLocalUrl("http://127.0.0.1:11434/v1/"), "http://127.0.0.1:11434/v1");
		assert.equal(checkLocalUrl("http://localhost:1234/v1"), "http://localhost:1234/v1");
		for (const bad of ["http://192.168.1.5:11434/v1", "http://example.com/v1", "http://169.254.169.254/", "ftp://localhost/"]) assert.throws(() => checkLocalUrl(bad), bad);
		let asked = 0;
		const p = localProvider({ urls: ["http://10.0.0.5:11434/v1"], fetch: async () => (asked++, new Response("{}")) });
		assert.deepEqual(await p.models(), []);
		assert.equal(asked, 0);
	});
});
