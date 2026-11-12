import { afterEach, describe, expect, it, vi } from "vitest";
import { CodeRun } from "@renfy/core/plugins";
import { HARNESS_JS, runInSandbox, sandboxDocument, type SandboxFrame } from "@/lib/code-sandbox";

// The harness is plain JavaScript text so the sandbox can hand it to a worker. Here it runs in this process, in the test.
const harness = new Function(`${HARNESS_JS}\nreturn runHarness;`)() as (answer: string, tests: string) => Promise<unknown>;
const run = async (answer: string, tests: string) => CodeRun.parse(await harness(answer, tests));

describe("the test harness", () => {
	const answer = "function square(x) { return x * x; }";

	it("passes when the tests do not throw", async () => {
		const r = await run(answer, "const { square } = load(['square']);\nassertEqual(square(3), 9);\nassert(square(-2) === 4, 'negative');");
		expect(r.status).toBe("passed");
	});
	it("counts named tests and reports each failure in plain words", async () => {
		const tests = "const { square } = load(['square']);\ntest('squares 3', () => assertEqual(square(3), 9));\ntest('squares 0', () => assertEqual(square(0), 1));";
		const r = await run(answer, tests);
		expect(r.status).toBe("failed");
		expect(r.summary).toBe("1 of 2 tests passed");
		expect(r.output).toContain("squares 0");
		expect(r.output).toContain("expected 1, got 0");
	});
	it("fails, with the message, when a plain check throws", async () => {
		const r = await run(answer, "const { square } = load(['square']);\nassertEqual(square(3), 10, 'three squared');");
		expect(r).toMatchObject({ status: "failed" });
		expect(r.summary).toContain("three squared");
	});
	it("fails, not errors, when the learner's own code will not load", async () => {
		const r = await run("function square(x { return x }", "const { square } = load(['square']);");
		expect(r.status).toBe("failed");
		expect(r.summary).toMatch(/your code/i);
	});
	it("fails when the code does not define what the tests ask for", async () => {
		const r = await run("const y = 1;", "const { square } = load(['square']);\nassertEqual(square(3), 9);");
		expect(r.status).toBe("failed");
	});
	it("says the tests could not run when the tests themselves are broken", async () => {
		const r = await run(answer, "this is not javascript (");
		expect(r.status).toBe("error");
		expect(r.summary).toMatch(/tests could not run/i);
	});
	it("captures console output, and clips a flood of it", async () => {
		const r = await run(answer, "console.log('hello', 3);\nfor (let i = 0; i < 2000; i++) console.log('x'.repeat(50));");
		expect(r.output.startsWith("hello 3")).toBe(true);
		expect(r.output.length).toBeLessThanOrEqual(4000);
	});
	it("waits for async tests", async () => {
		const r = await run("async function f() { return 2; }", "const { f } = load(['f']);\nassertEqual(await f(), 2);");
		expect(r.status).toBe("passed");
	});
});

describe("the sandbox page", () => {
	const doc = sandboxDocument();
	it("allows no network, no frames and no navigation by policy", () => {
		expect(doc).toContain("Content-Security-Policy");
		expect(doc).toContain("default-src 'none'");
		expect(doc).not.toMatch(/connect-src\s+[^;]*(https?:|\*)/);
		expect(doc).not.toContain("allow-same-origin");
	});
	it("runs the code in a worker it can stop", () => {
		expect(doc).toContain("new Worker");
		expect(doc).toContain("terminate");
	});
});

describe("running in the sandbox", () => {
	afterEach(() => vi.useRealTimers());
	function fakeFrame() {
		const listeners: Array<(e: MessageEvent) => void> = [];
		const posted: unknown[] = [];
		const win = { postMessage: (m: unknown) => posted.push(m) } as unknown as Window;
		const frame: SandboxFrame = { window: win, remove: vi.fn() };
		const bus = { addEventListener: (_: string, f: (e: MessageEvent) => void) => listeners.push(f), removeEventListener: (_: string, f: (e: MessageEvent) => void) => listeners.splice(listeners.indexOf(f), 1) };
		const send = (source: unknown, data: unknown) => listeners.slice().forEach((f) => f({ source, data } as MessageEvent));
		return { frame, posted, bus, send, win, listeners };
	}

	it("sends the code and tests once the page is ready and returns what the page reports", async () => {
		const f = fakeFrame();
		const p = runInSandbox("code", "tests", { createFrame: () => f.frame, bus: f.bus as never, timeoutMs: 1000 });
		f.send(f.win, { ready: true });
		const id = (f.posted[0] as { id: string }).id;
		expect(f.posted[0]).toMatchObject({ answer: "code", tests: "tests" });
		f.send({}, { id, run: { status: "passed", summary: "forged", output: "" } });
		f.send(f.win, { id: "someone-else", run: { status: "passed", summary: "wrong id", output: "" } });
		f.send(f.win, { id, run: { status: "failed", summary: "1 of 1 tests failed", output: "boom" } });
		await expect(p).resolves.toEqual({ status: "failed", summary: "1 of 1 tests failed", output: "boom" });
		expect(f.frame.remove).toHaveBeenCalled();
		expect(f.listeners).toHaveLength(0);
	});
	it("stops and says so when the code runs too long", async () => {
		vi.useFakeTimers();
		const f = fakeFrame();
		const p = runInSandbox("code", "tests", { createFrame: () => f.frame, bus: f.bus as never, timeoutMs: 1000 });
		await vi.advanceTimersByTimeAsync(1500);
		await expect(p).resolves.toMatchObject({ status: "error", summary: expect.stringMatching(/too long/i) });
		expect(f.frame.remove).toHaveBeenCalled();
	});
	it("refuses a malformed report", async () => {
		const f = fakeFrame();
		const p = runInSandbox("code", "tests", { createFrame: () => f.frame, bus: f.bus as never, timeoutMs: 1000 });
		f.send(f.win, { ready: true });
		const id = (f.posted[0] as { id: string }).id;
		f.send(f.win, { id, run: { status: "great" } });
		await expect(p).resolves.toMatchObject({ status: "error" });
	});
});
