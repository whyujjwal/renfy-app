/** Fakes and helpers for the tutor tests: a scripted Anthropic client and a way to read the SSE stream. */
import type { BudgetNotice } from "@renfy/core/budget";
import type { TutorStreamEvent } from "@renfy/core/contract";
import { tracks } from "@renfy/db";
import type { AnthropicLike } from "../src/lib/deps.ts";
import { streamOf } from "../src/services/tutor/simulated.ts";
import type { Block, ModelMessage } from "../src/services/tutor/types.ts";
import type { TestApp } from "./helpers.ts";

process.env.TUTOR_SIM_DELAY_MS = "0";

export type Step = Omit<ModelMessage, "id" | "model" | "usage"> & { usage?: ModelMessage["usage"]; throws?: unknown; pause?: number; model?: string };
type StepSource = Step | ((params: Record<string, unknown>) => Step);

export const text = (t: string): Block => ({ type: "text", text: t });
export const use = (name: string, input: Record<string, unknown>, id = `toolu_${crypto.randomUUID().slice(0, 8)}`): Block => ({ type: "tool_use", id, name, input });
export const say = (...content: Block[]): Step => ({ content, stop_reason: content.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn" });

/** A client that plays the steps in order and records every request it was sent. */
export function scriptedClient(steps: StepSource[], judge: (params: Record<string, unknown>) => Promise<{ content: Block[] }> | { content: Block[] } = () => ({ content: [text("VERDICT: got\nWHY: You remembered it well.")] })) {
	const calls: Array<Record<string, unknown>> = [];
	const judged: Array<Record<string, unknown>> = [];
	let i = 0;
	const client = {
		messages: {
			create: async (params: Record<string, unknown>) => {
				judged.push(params);
				return judge(params);
			},
			stream: () => {
				throw new Error("not used");
			},
		},
		beta: {
			messages: {
				stream: (params: Record<string, unknown>) => {
					calls.push(JSON.parse(JSON.stringify(params)) as Record<string, unknown>);
					const source = steps[i++];
					if (!source) throw new Error(`the script has no step ${i}`);
					const step = typeof source === "function" ? source(params) : source;
					if (step.throws) throw step.throws;
					return streamOf({ ...step, usage: step.usage ?? { input_tokens: 1000, output_tokens: 500 }, model: step.model ?? "claude-sonnet-5-5" }, step.pause ?? 0);
				},
			},
		},
	};
	return { client: client as unknown as AnthropicLike, calls, judged, get used() { return i; } };
}

export async function readEvents(res: Response): Promise<TutorStreamEvent[]> {
	const body = await res.text();
	return body
		.split("\n")
		.filter((l) => l.startsWith("data:"))
		.map((l) => JSON.parse(l.slice(5).trim()) as TutorStreamEvent);
}

export const mcQuestion = (over: Record<string, unknown> = {}) => ({
	question: "Which is right?",
	options: [
		{ label: "First claim", value: "a" },
		{ label: "Second claim", value: "b" },
	],
	explanation: "SECRET-EXPLANATION because b holds.",
	correctAnswer: ["b"],
	...over,
});

/** A small track the learner owns, with a web link on each section. */
export async function addTrack(t: TestApp, userId: string, id = `tt-${crypto.randomUUID().slice(0, 4)}`, code = "TT") {
	const definition = {
		id: "template",
		code,
		title: "Test track",
		origin: "library",
		materials: [],
		sections: [
			{ id: "1.1", chapter: 1, chapterTitle: "One", title: "First", isIntro: false, words: 400, url: "https://example.com/one" },
			{ id: "1.2", chapter: 1, chapterTitle: "One", title: "Second", isIntro: false, words: 400, url: "https://example.com/two" },
		],
	};
	await t.db.insert(tracks).values({ id, userId, code, title: "Test track", origin: "library", libraryId: "template", definition });
	return id;
}

export interface Session {
	headers: Record<string, string>;
	userId: string;
}

export async function startChat(t: TestApp, me: Session, body: Record<string, unknown>) {
	const res = await t.request("/api/v1/chats", { method: "POST", headers: me.headers, json: body });
	return { res, chatId: res.ok ? ((await res.clone().json()) as { chatId: string }).chatId : "" };
}

export async function turn(t: TestApp, me: Session, chatId: string, input: Record<string, unknown>) {
	const res = await t.request(`/api/v1/chats/${chatId}/turns`, { method: "POST", headers: me.headers, json: input });
	return { res, events: res.headers.get("content-type")?.includes("event-stream") ? await readEvents(res) : [] };
}

export const getChat = async (t: TestApp, me: Session, chatId: string) => t.json<import("@renfy/core/contract").ChatView>(await t.request(`/api/v1/chats/${chatId}`, { headers: me.headers }));

export type { BudgetNotice };
