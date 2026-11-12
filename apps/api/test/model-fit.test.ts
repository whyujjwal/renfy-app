import { describe, expect, it } from "vitest";
import { fitToContext } from "../src/services/models/fit.ts";
import type { ChatMsg } from "../src/services/models/types.ts";

const user = (t: string): ChatMsg => ({ role: "user", content: [{ type: "text", text: t }] });
const tutor = (t: string): ChatMsg => ({ role: "assistant", content: [{ type: "text", text: t }] });
const call = (id: string): ChatMsg => ({ role: "assistant", content: [{ type: "tool_use", id, name: "probe", input: { q: "x".repeat(200) } }] });
const result = (id: string): ChatMsg => ({ role: "user", content: [{ type: "tool_result", tool_use_id: id, content: "ok" }] });
const big = "word ".repeat(2000); // about 10 000 characters

describe("fitToContext", () => {
	it("leaves a chat that fits alone", () => {
		const msgs = [user("hi"), tutor("hello")];
		const r = fitToContext({ system: "s", tools: [], messages: msgs, contextTokens: 100_000, maxOutput: 1000 });
		expect(r.dropped).toBe(0);
		expect(r.messages).toBe(msgs);
	});

	it("drops the oldest turns first and counts them", () => {
		const msgs = [user(big), tutor(big), user(big), tutor(big), user("latest question")];
		const r = fitToContext({ system: "s", tools: [], messages: msgs, contextTokens: 9000, maxOutput: 1000 });
		expect(r.dropped).toBeGreaterThan(0);
		expect(r.messages.at(-1)).toBe(msgs.at(-1));
		expect(r.messages[0]!.role).toBe("user");
	});

	it("never starts on a tool result whose call was dropped", () => {
		const msgs = [user(big), call("a"), result("a"), tutor(big), user(big), call("b"), result("b"), tutor("ok"), user("now")];
		const r = fitToContext({ system: "s", tools: [], messages: msgs, contextTokens: 6000, maxOutput: 500 });
		const first = r.messages[0]!;
		expect(first.role).toBe("user");
		expect(first.content.some((b) => b.type === "tool_result")).toBe(false);
	});

	it("keeps the newest turn even when it alone is too big", () => {
		const msgs = [user(big), tutor(big), user(big.repeat(5))];
		const r = fitToContext({ system: "s", tools: [], messages: msgs, contextTokens: 3000, maxOutput: 500 });
		expect(r.messages).toHaveLength(1);
	});

	it("does nothing when the window is unknown", () => {
		const msgs = [user(big), user(big)];
		expect(fitToContext({ system: "s", tools: [], messages: msgs, contextTokens: null, maxOutput: 1000 }).dropped).toBe(0);
	});
});
