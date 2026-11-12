/**
 * Runs the tutor's JavaScript tests against the learner's code, in the learner's own browser and nowhere else.
 *
 * The code runs in a Web Worker inside a sandboxed iframe. The iframe has no `allow-same-origin`, so it has an
 * opaque origin: no cookies, no storage, no way to call Renfy's API as the learner. Its page carries a
 * Content-Security-Policy with `default-src 'none'`, which also covers the worker, so fetch, XMLHttpRequest and
 * WebSocket are blocked, and the worker is stopped when time runs out. Nothing from here ever reaches the server
 * except the short result the learner chooses to send with their answer.
 *
 * This is a safety net for the learner's own machine, not a promise that hostile code is harmless: it can burn
 * CPU until the time limit. It runs only when the learner presses the button or submits.
 */
import { CodeRun } from "@renfy/core/plugins";

export const SANDBOX_TIMEOUT_MS = 5000;

/** The test harness, as plain text so a worker can run it. `runHarness(answer, tests)` returns a CodeRun. */
export const HARNESS_JS = String.raw`
async function runHarness(answer, tests) {
	var OUT_MAX = 4000, SUM_MAX = 400, out = [], size = 0;
	function emit(line) { if (size < OUT_MAX) { out.push(line); size += line.length + 1; } }
	function fmt(v) { if (typeof v === "string") return v; try { var s = JSON.stringify(v); return s === undefined ? String(v) : s; } catch (e) { return String(v); } }
	function show(v) { try { var s = JSON.stringify(v); return s === undefined ? String(v) : s; } catch (e) { return String(v); } }
	function words(e) { return e && e.message ? String(e.message) : String(e); }
	var cons = { log: function () { emit(Array.prototype.map.call(arguments, fmt).join(" ")); } };
	cons.error = cons.warn = cons.info = cons.log;
	function done(status, summary) { return { status: status, summary: String(summary).slice(0, SUM_MAX), output: out.join("\n").slice(0, OUT_MAX) }; }
	function LoadError(m) { this.message = m; }
	function load(names) {
		try { return new Function(answer + "\nreturn {" + names.join(",") + "};")(); }
		catch (e) { throw new LoadError("Your code did not load: " + words(e)); }
	}
	function assert(c, m) { if (!c) throw new Error(m || "A check did not hold"); }
	function assertEqual(a, b, m) { if (show(a) !== show(b)) throw new Error((m ? m + ": " : "") + "expected " + show(b) + ", got " + show(a)); }
	var registered = [];
	function test(name, fn) { registered.push({ name: String(name), fn: fn }); }
	var AsyncFunction = Object.getPrototypeOf(async function () {}).constructor, body;
	try { body = new AsyncFunction("load", "assert", "assertEqual", "test", "console", tests); }
	catch (e) { return done("error", "The tests could not run: " + words(e)); }
	try { await body(load, assert, assertEqual, test, cons); }
	catch (e) { return done("failed", e instanceof LoadError ? e.message : words(e)); }
	if (registered.length === 0) return done("passed", "The tests passed.");
	var passed = 0;
	for (var i = 0; i < registered.length; i++) {
		try { await registered[i].fn(); passed++; }
		catch (e) { emit("Failed: " + registered[i].name + ": " + (e instanceof LoadError ? e.message : words(e))); }
	}
	return done(passed === registered.length ? "passed" : "failed", passed + " of " + registered.length + " tests passed");
}
`;

/** What the worker runs: cut off the ways out first, then the harness. */
const WORKER_JS = `
var post = self.postMessage.bind(self);
["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "importScripts", "indexedDB", "caches", "Worker", "SharedWorker", "BroadcastChannel"].forEach(function (k) {
	try { Object.defineProperty(self, k, { value: undefined, configurable: false, writable: false }); } catch (e) {}
});
${HARNESS_JS}
self.onmessage = async function (e) {
	var r;
	try { r = await runHarness(e.data.answer, e.data.tests); }
	catch (err) { r = { status: "error", summary: "The tests could not run.", output: String(err && err.message || err).slice(0, 1000) }; }
	post(r);
};
`;

/** The page inside the sandboxed iframe. `timeoutMs` is how long the worker may run before it is stopped. */
export function sandboxDocument(timeoutMs = SANDBOX_TIMEOUT_MS * 0.8): string {
	const worker = JSON.stringify(WORKER_JS).replace(/</g, "\\u003c");
	return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:"></head><body><script>
var WORKER = ${worker};
window.addEventListener("message", function (e) {
	if (e.source !== parent) return;
	var d = e.data;
	if (!d || typeof d.id !== "string") return;
	var url = URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" }));
	var w = new Worker(url), finished = false;
	function finish(run) {
		if (finished) return;
		finished = true; clearTimeout(t); w.terminate(); URL.revokeObjectURL(url);
		parent.postMessage({ id: d.id, run: run }, "*");
	}
	var t = setTimeout(function () { finish({ status: "error", summary: "The code ran too long and was stopped.", output: "" }); }, ${Math.round(timeoutMs)});
	w.onmessage = function (ev) { finish(ev.data); };
	w.onerror = function (ev) { finish({ status: "error", summary: "The code stopped with an error.", output: String(ev.message || "").slice(0, 1000) }); };
	w.postMessage({ answer: String(d.answer), tests: String(d.tests) });
});
parent.postMessage({ ready: true }, "*");
</script></body></html>`;
}

export interface SandboxFrame {
	window: Window;
	remove(): void;
}

interface Bus {
	addEventListener(type: "message", fn: (e: MessageEvent) => void): void;
	removeEventListener(type: "message", fn: (e: MessageEvent) => void): void;
}

function browserFrame(timeoutMs: number): SandboxFrame {
	const frame = document.createElement("iframe");
	frame.setAttribute("sandbox", "allow-scripts");
	frame.setAttribute("aria-hidden", "true");
	frame.tabIndex = -1;
	frame.style.cssText = "position:absolute;width:0;height:0;border:0;visibility:hidden";
	frame.srcdoc = sandboxDocument(timeoutMs * 0.8);
	document.body.appendChild(frame);
	return { window: frame.contentWindow!, remove: () => frame.remove() };
}

const tooLong: CodeRun = { status: "error", summary: "The code ran too long and was stopped.", output: "" };

/** Run the tests against the code. Always resolves; a stuck or broken run is reported as an error result. */
export function runInSandbox(
	answer: string,
	tests: string,
	opts: { timeoutMs?: number; createFrame?: (timeoutMs: number) => SandboxFrame; bus?: Bus } = {},
): Promise<CodeRun> {
	const timeoutMs = opts.timeoutMs ?? SANDBOX_TIMEOUT_MS;
	const bus: Bus = opts.bus ?? (window as unknown as Bus);
	const frame = (opts.createFrame ?? browserFrame)(timeoutMs);
	const id = crypto.randomUUID();
	return new Promise<CodeRun>((resolve) => {
		let sent = false;
		const finish = (run: CodeRun) => {
			clearTimeout(timer);
			bus.removeEventListener("message", onMessage);
			frame.remove();
			resolve(run);
		};
		const onMessage = (e: MessageEvent) => {
			if (e.source !== frame.window) return;
			const d = e.data as { ready?: boolean; id?: string; run?: unknown } | null;
			if (!d || typeof d !== "object") return;
			if (d.ready && !sent) {
				sent = true;
				frame.window.postMessage({ id, answer, tests }, "*");
				return;
			}
			if (d.id !== id) return;
			const parsed = CodeRun.safeParse(d.run);
			finish(parsed.success ? parsed.data : { status: "error", summary: "The tests could not report a result.", output: "" });
		};
		const timer = setTimeout(() => finish(tooLong), timeoutMs);
		bus.addEventListener("message", onMessage);
	});
}
