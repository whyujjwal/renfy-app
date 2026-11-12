/**
 * The Claude Code CLI as a model, ported from LearnHarness (src/agent/claude-code/*): the same discovery, the same
 * version check and the same launch flags. The one difference is deliberate. LearnHarness hands the CLI a local
 * tool bridge; here the CLI gets NO tools at all (`--tools ""`) and no MCP servers, and tool requests travel as
 * plain text that this file parses and hands back to Renfy. Nothing the model asks for is ever run on this computer.
 *
 * This file and open-url.ts are the only code that starts a process (a test checks that).
 */
import { spawn, execFile, type ChildProcessWithoutNullStreams } from "node:child_process";
import * as fs from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import type { ConnectEvent, ConnectModelRequest } from "@renfy/core/connect";
import type { Provider, ProviderStatus } from "./types.ts";

export const CLAUDE_CODE_MINIMUM_VERSION = "2.1.259";
const STDERR_LIMIT = 8_192;

// ---- finding the program (binary.ts, unchanged in behaviour)

export function resolveClaudeBinary(o: { env: Record<string, string | undefined>; platform: NodeJS.Platform; homeDir: string; cwd?: string; isExecutable: (p: string) => boolean }): string | null {
	const win = o.platform === "win32";
	const paths = win ? path.win32 : path.posix;
	const names = win ? ["claude.exe"] : ["claude"];
	const known = win
		? [paths.join(o.homeDir, ".local", "bin"), paths.join(o.homeDir, ".claude", "local"), o.env.npm_config_prefix ?? paths.join(o.env.APPDATA ?? paths.join(o.homeDir, "AppData", "Roaming"), "npm")]
		: [
				paths.join(o.homeDir, ".local", "bin"),
				paths.join(o.homeDir, ".claude", "local"),
				o.env.npm_config_prefix ? paths.join(o.env.npm_config_prefix, "bin") : paths.join(o.homeDir, ".npm-global", "bin"),
				"/opt/homebrew/bin",
				"/usr/local/bin",
				...(o.env.USER ? [paths.join("/etc/profiles/per-user", o.env.USER, "bin")] : []),
				paths.join(o.homeDir, ".nix-profile", "bin"),
				"/run/current-system/sw/bin",
			];
	const pathDirs = (o.env.PATH ?? "").split(paths.delimiter).filter(Boolean);
	for (const name of names) for (const dir of [...pathDirs, ...known]) {
		const candidate = paths.resolve(o.cwd ?? process.cwd(), dir, name);
		if (o.isExecutable(candidate)) return candidate;
	}
	return null;
}

const isExecutableFile = (p: string) => {
	try {
		fs.accessSync(p, fs.constants.X_OK);
		return fs.statSync(p).isFile();
	} catch {
		return false;
	}
};
export const findClaudeBinary = () => resolveClaudeBinary({ env: process.env, platform: process.platform, homeDir: os.homedir(), isExecutable: isExecutableFile });

/** Only `--version`: no sign-in check and no model call. Never a shell. */
export const readClaudeVersion = (binary: string): Promise<string> =>
	new Promise((resolve, reject) => {
		execFile(binary, ["--version"], { cwd: os.tmpdir(), env: claudeEnv(), windowsHide: true, timeout: 5_000, killSignal: "SIGKILL", maxBuffer: 4_096 }, (error, stdout) => (error ? reject(error) : resolve(stdout)));
	});

export function meetsMinimum(output: string): { version: string | null; ok: boolean } {
	const m = /^(\d+)\.(\d+)\.(\d+)(?: \(Claude Code\))?$/.exec(output.trim());
	if (!m) return { version: null, ok: false };
	const parts = m.slice(1).map(Number);
	const min = CLAUDE_CODE_MINIMUM_VERSION.split(".").map(Number);
	const i = parts.findIndex((p, k) => p !== min[k]);
	return { version: parts.join("."), ok: i === -1 || parts[i]! > min[i]! };
}

// ---- how it is launched

export interface ClaudeArgsInput {
	model: string;
	effort: "low" | "medium" | "high" | "xhigh" | "max";
	systemPromptFile: string;
	mcpConfigFile: string;
}

/**
 * The launch arguments, as LearnHarness builds them, with no allowed tools. `--tools ""` turns off every built-in
 * tool (Bash, edits, reads, web); `--strict-mcp-config` with an empty config means no MCP server can add any back.
 */
export function toClaudeArgs(input: ClaudeArgsInput): string[] {
	return [
		"-p",
		"--input-format",
		"stream-json",
		"--output-format",
		"stream-json",
		"--verbose",
		"--include-partial-messages",
		"--model",
		input.model,
		"--effort",
		input.effort,
		"--system-prompt-file",
		input.systemPromptFile,
		"--tools",
		"",
		"--strict-mcp-config",
		"--mcp-config",
		input.mcpConfigFile,
		"--setting-sources",
		"user",
		"--settings",
		JSON.stringify({ disableAllHooks: true, outputStyle: "default", env: { CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1" } }),
		"--disable-slash-commands",
		"--no-session-persistence",
		"--permission-prompts",
		"none",
	];
}

/** The learner's own Claude Code sign-in and settings stay available; Renfy's pairing details never reach the CLI. */
export function claudeEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
	const out: NodeJS.ProcessEnv = { ...env, CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1" };
	for (const k of Object.keys(out)) if (k.startsWith("RENFY_CONNECT")) delete out[k];
	return out;
}

// ---- tools as text

export function systemWithTools(req: Pick<ConnectModelRequest, "system" | "tools">): string {
	if (req.tools.length === 0) return req.system;
	const list = req.tools.map((t) => `- ${t.name}: ${t.description ?? ""}\n  input schema: ${JSON.stringify(t.input_schema)}`).join("\n");
	return `${req.system}\n\nYou cannot run anything yourself. When you need one of the tools below, end your reply with one block per call, exactly like this, then stop:\n<tool_call>{"name":"tool_name","input":{}}</tool_call>\nThe application runs the tool and sends you the result as a <tool_result> block. Use only these tools:\n${list}\n`;
}

const resultText = (c: string | Array<{ text: string }>) => (typeof c === "string" ? c : c.map((b) => b.text).join("\n"));

/** The whole conversation as the one user message the CLI is given. */
export function transcriptText(messages: ConnectModelRequest["messages"]): string {
	const parts: string[] = [];
	for (const m of messages) {
		const body = m.content
			.map((b) => {
				if (b.type === "text") return b.text;
				if (b.type === "tool_use") return `<tool_call>${JSON.stringify({ id: b.id, name: b.name, input: b.input })}</tool_call>`;
				return `<tool_result id="${b.tool_use_id}"${b.is_error ? ' error="true"' : ""}>${resultText(b.content)}</tool_result>`;
			})
			.join("\n");
		parts.push(`[${m.role === "user" ? "User" : "Assistant"}]\n${body}`);
	}
	return `${parts.join("\n\n")}\n\n[Assistant]\n`;
}

const OPEN = "<tool_call>";
const CLOSE = "</tool_call>";

/** Passes text through until a tool call starts, holding back anything that might be the start of one. */
export class ToolTextSplitter {
	private held = "";
	private inCall = false;
	/** Returns the text that is safe to show now. */
	push(chunk: string): string {
		if (this.inCall) {
			this.held += chunk;
			return "";
		}
		const all = this.held + chunk;
		const at = all.indexOf(OPEN);
		if (at >= 0) {
			this.inCall = true;
			this.held = all.slice(at);
			return all.slice(0, at);
		}
		let keep = 0;
		for (let k = Math.min(OPEN.length - 1, all.length); k > 0; k--) {
			if (OPEN.startsWith(all.slice(all.length - k))) {
				keep = k;
				break;
			}
		}
		this.held = all.slice(all.length - keep);
		return all.slice(0, all.length - keep);
	}
	/** The rest: any held plain text, and the tool calls found. */
	finish(declared: Set<string>): { text: string; calls: Array<{ id: string; name: string; input: Record<string, unknown> }> } {
		if (!this.inCall) return { text: this.held, calls: [] };
		const calls: Array<{ id: string; name: string; input: Record<string, unknown> }> = [];
		let n = 0;
		for (const m of this.held.matchAll(/<tool_call>([\s\S]*?)<\/tool_call>/g)) {
			try {
				const v = JSON.parse(m[1]!) as { name?: unknown; input?: unknown };
				if (typeof v.name === "string" && declared.has(v.name) && v.input && typeof v.input === "object" && !Array.isArray(v.input)) {
					calls.push({ id: `toolu_${Date.now().toString(36)}_${++n}`, name: v.name, input: v.input as Record<string, unknown> });
				}
			} catch {
				// not a valid call: dropped
			}
		}
		return { text: "", calls };
	}
}

// ---- the provider

export type SpawnClaude = (binary: string, args: string[], options: { cwd: string; env: NodeJS.ProcessEnv }) => ChildProcessWithoutNullStreams;
const defaultSpawn: SpawnClaude = (binary, args, o) => spawn(binary, args, { cwd: o.cwd, env: o.env, stdio: "pipe", windowsHide: true });

export function claudeCodeProvider(o: { findBinary?: () => string | null; readVersion?: (b: string) => Promise<string>; spawnProcess?: SpawnClaude } = {}): Provider {
	const find = o.findBinary ?? findClaudeBinary;
	const readVersion = o.readVersion ?? readClaudeVersion;
	const run = o.spawnProcess ?? defaultSpawn;

	async function ready(): Promise<{ binary: string } | { problem: string }> {
		const binary = find();
		if (!binary) return { problem: "Claude Code is not installed. Install it and sign in with the claude command, then run this again." };
		try {
			const v = meetsMinimum(await readVersion(binary));
			if (v.version === null) return { problem: "Claude Code's version could not be checked. Check your installation." };
			if (!v.ok) return { problem: `Claude Code ${v.version} is too old. Update it to ${CLAUDE_CODE_MINIMUM_VERSION} or newer.` };
			return { binary };
		} catch {
			return { problem: "Claude Code's version could not be checked. Check your installation." };
		}
	}

	return {
		id: "claude-code",
		label: "Claude Code",
		async status(): Promise<ProviderStatus> {
			const r = await ready();
			return "binary" in r ? { signedIn: true, detail: "Found. Sign in with the claude command if you have not yet." } : { signedIn: false, detail: r.problem };
		},
		async models() {
			return "binary" in (await ready()) ? [{ id: "opus", name: "Opus" }, { id: "sonnet", name: "Sonnet" }, { id: "haiku", name: "Haiku" }] : [];
		},
		async *stream(req: ConnectModelRequest, signal: AbortSignal): AsyncGenerator<ConnectEvent> {
			const r = await ready();
			if (!("binary" in r)) {
				yield { type: "error", message: r.problem };
				return;
			}
			const cwd = await mkdtemp(path.join(os.tmpdir(), "claude-code-cwd-"));
			const priv = await mkdtemp(path.join(os.tmpdir(), "claude-code-private-"));
			try {
				const systemPromptFile = path.join(priv, "system-prompt.md");
				const mcpConfigFile = path.join(priv, "mcp.json");
				await writeFile(systemPromptFile, systemWithTools(req), { mode: 0o600 });
				await writeFile(mcpConfigFile, JSON.stringify({ mcpServers: {} }), { mode: 0o600 });
				const args = toClaudeArgs({ model: req.model, effort: "medium", systemPromptFile, mcpConfigFile });
				yield* readCli(run(r.binary, args, { cwd, env: claudeEnv() }), req, signal);
			} finally {
				await Promise.all([rm(cwd, { recursive: true, force: true }), rm(priv, { recursive: true, force: true })]);
			}
		},
	};
}

async function* readCli(child: ChildProcessWithoutNullStreams, req: ConnectModelRequest, signal: AbortSignal): AsyncGenerator<ConnectEvent> {
	let killTimer: NodeJS.Timeout | undefined;
	const kill = () => {
		if (child.exitCode !== null || child.killed) return;
		child.kill();
		killTimer = setTimeout(() => child.kill("SIGKILL"), 1000);
	};
	signal.addEventListener("abort", kill, { once: true });
	let stderr = "";
	child.stderr.on("data", (d: Buffer) => {
		if (stderr.length < STDERR_LIMIT) stderr += d.toString("utf8");
	});
	const exited = new Promise<number | null>((resolve) => {
		child.once("error", () => resolve(null));
		child.once("close", (code) => resolve(code));
	});
	child.stdin.on("error", () => {});
	child.stdin.end(`${JSON.stringify({ type: "user", message: { role: "user", content: [{ type: "text", text: transcriptText(req.messages) }] } })}\n`);

	const splitter = new ToolTextSplitter();
	const declared = new Set(req.tools.map((t) => t.name));
	let usage = { inputTokens: 0, outputTokens: 0 };
	let stopReason: string | null = null;
	let failed: string | null = null;
	let buf = "";
	try {
		for await (const chunk of child.stdout) {
			buf += (chunk as Buffer).toString("utf8");
			let nl: number;
			while ((nl = buf.indexOf("\n")) >= 0) {
				const line = buf.slice(0, nl).trim();
				buf = buf.slice(nl + 1);
				if (!line) continue;
				let v: Record<string, unknown>;
				try {
					v = JSON.parse(line) as Record<string, unknown>;
				} catch {
					continue;
				}
				if (v.type === "stream_event") {
					const ev = v.event as { type?: string; message?: { usage?: Record<string, number> }; delta?: { type?: string; text?: string; stop_reason?: string | null }; usage?: Record<string, number> } | undefined;
					if (ev?.type === "message_start" && ev.message?.usage) usage.inputTokens = (ev.message.usage.input_tokens ?? 0) + (ev.message.usage.cache_read_input_tokens ?? 0) + (ev.message.usage.cache_creation_input_tokens ?? 0);
					if (ev?.type === "content_block_delta" && ev.delta?.type === "text_delta" && typeof ev.delta.text === "string") {
						const safe = splitter.push(ev.delta.text);
						if (safe) yield { type: "text", text: safe };
					}
					if (ev?.type === "message_delta") {
						stopReason = ev.delta?.stop_reason ?? stopReason;
						if (ev.usage?.output_tokens !== undefined) usage.outputTokens = ev.usage.output_tokens;
					}
				} else if (v.type === "assistant" && typeof v.error === "string") {
					failed = v.error === "authentication_failed" ? "Claude Code is not signed in. Run the claude command and sign in, then try again." : "Claude Code could not answer. Check it works in a terminal, then try again.";
				} else if (v.type === "result" && v.is_error === true) {
					failed ??= "Claude Code could not answer. Check it works in a terminal, then try again.";
				}
			}
		}
		const code = await exited;
		if (signal.aborted) {
			yield { type: "error", message: "The request was cancelled." };
			return;
		}
		if (failed || (code !== 0 && stopReason === null)) {
			yield { type: "error", message: failed ?? "Claude Code stopped before it answered. Check it works in a terminal, then try again." };
			return;
		}
		const rest = splitter.finish(declared);
		if (rest.text) yield { type: "text", text: rest.text };
		for (const c of rest.calls) yield { type: "tool_call", ...c };
		yield { type: "usage", ...usage };
		yield { type: "stop", reason: rest.calls.length ? "tool_use" : stopReason === "max_tokens" ? "max_tokens" : stopReason === "refusal" ? "refusal" : "end_turn" };
	} finally {
		signal.removeEventListener("abort", kill);
		kill();
		if (killTimer) clearTimeout(killTimer);
		await Promise.race([exited, new Promise((r) => setTimeout(r, 1500))]);
		if (killTimer) clearTimeout(killTimer);
	}
}
