import { describe, expect, it } from "vitest";
import { parsePlan } from "../src/services/tutor/plan.ts";
import { systemPrompt } from "../src/services/tutor/prompts.ts";
import { toTranscript } from "../src/services/tutor/transcript.ts";
import { clientToolNames, toolsFor } from "../src/services/tutor/tools.ts";
import type { StoredMessage } from "../src/services/tutor/types.ts";

const at = new Date("2026-03-10T12:00:00Z");
let seq = 0;
const msg = (role: "user" | "assistant", content: StoredMessage["content"], meta: StoredMessage["meta"] = null, id = `m${++seq}`): StoredMessage => ({ id, seq, role, content, meta, createdAt: at });

describe("parsePlan", () => {
	it("reads nodes in order of first appearance", () => {
		const r = parsePlan("```mermaid\ngraph TD\n  limits[Limits] --> deriv[The derivative]\n  deriv --> rules[\"Rules, quick\"]\n  limits --> rules\n```");
		expect(r.ok && r.plan.nodes).toEqual([
			{ id: "limits", title: "Limits" },
			{ id: "deriv", title: "The derivative" },
			{ id: "rules", title: "Rules, quick" },
		]);
	});
	it("explains what is wrong", () => {
		expect(parsePlan("a --> b")).toMatchObject({ ok: false });
		expect(parsePlan("graph TD\n  a[Only]")).toMatchObject({ ok: false });
	});
});

describe("the system prompts", () => {
	it("are the same every time and carry no dates or ids", () => {
		for (const agent of ["prober", "teacher", "practitioner"] as const) {
			const a = systemPrompt(agent);
			expect(systemPrompt(agent)).toBe(a);
			expect(a).not.toMatch(/\b20\d\d-\d\d-\d\d\b/);
			expect(a).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
			expect(a.length).toBeGreaterThan(3000);
		}
	});
	it("mention no tool that does not exist", () => {
		const removed = /send_to_user|list_sessions|list_propositions|\bpdf tool|`read`/;
		for (const agent of ["prober", "teacher", "practitioner"] as const) expect(systemPrompt(agent)).not.toMatch(removed);
		expect(systemPrompt("teacher")).toContain("web_fetch");
		expect(systemPrompt("prober")).toContain("probe_done");
	});
	it("give each agent the tools its prompt names", () => {
		expect([...clientToolNames("prober")]).toEqual(["probe", "recall", "ask_user_question", "probe_done", "read_file", "show_image"]);
		expect([...clientToolNames("teacher")]).toEqual(["quiz", "explain", "ask_user_question", "plan_init", "read_file", "show_image", "research", "visual", "demo", "coding_question"]);
		expect([...clientToolNames("practitioner")]).toEqual(["problem", "conclude", "read_file", "show_image", "coding_problem"]);
		for (const agent of ["prober", "teacher", "practitioner"] as const) {
			const names = toolsFor(agent).map((t) => t.name);
			expect(names).toContain("web_search");
			expect(names).toContain("web_fetch");
		}
	});
});

describe("toTranscript", () => {
	it("never shows the answer to an open problem, and shows it once concluded", () => {
		const problem = msg("assistant", [{ type: "text", text: "Try this." }, { type: "tool_use", id: "p1", name: "problem", input: { statement: "What is 6 x 7?", mode: "recall", modelSolution: "SECRET-42" } }]);
		const open = toTranscript([msg("user", [{ type: "text", text: "go" }], { kind: "opening" }), problem]);
		expect(JSON.stringify(open)).not.toContain("SECRET-42");
		expect(open.pending).toBe("p1");
		const thought = msg("user", [{ type: "tool_result", tool_use_id: "p1", content: "Your thinking: 42" }], { kind: "thinking", toolUseId: "p1", answer: "42" });
		const concluded = msg("assistant", [{ type: "tool_use", id: "c1", name: "conclude", input: { outcome: "solved", verdict: "Right." } }]);
		const still = toTranscript([problem, thought]);
		expect(JSON.stringify(still)).not.toContain("SECRET-42");
		expect(still.pending).toBe("p1");
		const done = toTranscript([problem, thought, concluded]);
		expect(JSON.stringify(done)).toContain("SECRET-42");
		expect(done.pending).toBeNull();
	});

	it("leaves out questions the server refused", () => {
		const bad = msg("assistant", [{ type: "tool_use", id: "x1", name: "quiz", input: { question: "Bad?", nodeId: "zzz" } }]);
		const refusal = msg("user", [{ type: "tool_result", tool_use_id: "x1", content: "nodeId must be one of", is_error: true }], { kind: "tool-result" });
		const t = toTranscript([bad, refusal]);
		expect(t.items).toEqual([]);
		expect(t.pending).toBeNull();
	});
});
