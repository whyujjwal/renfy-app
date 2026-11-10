/**
 * Study activity (Renfy): the Today and Progress pages share one chat listing
 * and read each chat's messages once, until that chat changes. Runs on a temp
 * data root; never the learner's real data.
 */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-activity-cache-"));
process.env.RENFY_DATA_DIR = path.join(tmp, "data");
process.env.RENFY_COURSE_FILE = path.join(tmp, "no-such-sections.json");

const { stores } = await import("../src/server/stores.ts");
const { courseViews } = await import("../src/server/courses.ts");
const { collectStudyActivity } = await import("../src/server/study-activity.ts");
const { todayView } = await import("../src/server/today.ts");
const { progressView } = await import("../src/server/progress.ts");
const { localDay } = await import("../src/core/study.ts");
const { estimateMinutesByDay } = await import("../src/core/study-time.ts");

const NOW = new Date(2026, 10, 9, 12, 0);
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).getTime();
const user = (t: number) => ({ role: "user", content: [{ type: "text", text: "hi" }], timestamp: t });
const tutor = (t: number) => ({ role: "assistant", content: [{ type: "text", text: "hello" }], timestamp: t });
const result = (t: number) => ({ role: "toolResult", toolCallId: "t", toolName: "ask", content: [{ type: "text", text: "ok" }], isError: false, timestamp: t });

const one = stores.chatStore.createChat("Attention basics");
const two = stores.chatStore.createChat("Review of D2L 2.1: Data Manipulation", "practice");
const messagesOne = [user(at(8, 9)), tutor(at(8, 9, 2)), user(at(9, 10)), tutor(at(9, 10, 4)), result(at(9, 10, 6))];
const messagesTwo = [user(at(9, 11)), tutor(at(9, 11, 1))];
stores.chatStore.saveMessages(one.id, messagesOne as never);
stores.chatStore.saveMessages(two.id, messagesTwo as never);

/** The walk as it was before the cache: every chat read through getChat. */
function reference(messagesById: Record<string, unknown[]>) {
	const activity = new Map<string, number>();
	const minutes = new Map<string, number>();
	for (const [, messages] of Object.entries(messagesById)) {
		for (const m of messages as { role: string; timestamp: number }[]) {
			if (m.role === "user" || m.role === "toolResult") activity.set(localDay(m.timestamp), (activity.get(localDay(m.timestamp)) ?? 0) + 1);
		}
		for (const [day, mins] of estimateMinutesByDay(messages as never)) minutes.set(day, (minutes.get(day) ?? 0) + mins);
	}
	return { activity, minutes };
}

function countGetChat<T>(run: () => T): { value: T; calls: Map<string, number> } {
	const calls = new Map<string, number>();
	const original = stores.chatStore.getChat;
	stores.chatStore.getChat = (id: string) => {
		calls.set(id, (calls.get(id) ?? 0) + 1);
		return original(id);
	};
	try {
		return { value: run(), calls };
	} finally {
		stores.chatStore.getChat = original;
	}
}

function countListChats<T>(run: () => T): { value: T; lists: number } {
	let lists = 0;
	const original = stores.chatStore.listChats;
	stores.chatStore.listChats = () => {
		lists++;
		return original();
	};
	try {
		return { value: run(), lists };
	} finally {
		stores.chatStore.listChats = original;
	}
}

describe("study activity", () => {
	it("gives the same activity and minutes as reading every chat afresh", () => {
		const got = collectStudyActivity(NOW, courseViews({ includeArchived: true }));
		const want = reference({ [one.id]: messagesOne, [two.id]: messagesTwo });
		assert.deepEqual([...got.activity].sort(), [...want.activity].sort());
		assert.deepEqual([...got.minutes].sort(), [...want.minutes].sort());
		assert.equal(got.sessions.length, 2);
	});

	it("lists the chats once per Today build and once per Progress build", () => {
		assert.equal(countListChats(() => todayView(NOW)).lists, 1);
		assert.equal(countListChats(() => progressView(NOW)).lists, 1);
	});

	it("reads each chat once across Today builds, and again only for a chat that changed", async () => {
		const first = countGetChat(() => todayView(NOW));
		assert.ok([...first.calls.values()].every((n) => n === 1), "a first build reads a chat at most once");
		const second = countGetChat(() => todayView(NOW));
		assert.deepEqual(second.calls, new Map(), "nothing changed, nothing re-read");
		assert.deepEqual(first.value, second.value);
		const progress = countGetChat(() => progressView(NOW));
		assert.equal(progress.calls.size, 0, "Progress shares the cache");

		await new Promise((r) => setTimeout(r, 5));
		stores.chatStore.saveMessages(one.id, [...messagesOne, user(at(9, 10, 20))] as never);
		const third = countGetChat(() => todayView(NOW));
		assert.deepEqual(third.calls, new Map([[one.id, 1]]));
		assert.notDeepEqual(third.value, first.value);
	});
});
