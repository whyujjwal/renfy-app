/**
 * The course designer (Renfy platform, Task 6): the pure plan helpers
 * (input parsing, URL normalising, validation, plan -> course) and the agent
 * run, driven by scripted pi-ai fakes with fetch stubbed. No network, no real
 * data.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFauxCore, fauxAssistantMessage, fauxToolCall, type FauxResponseStep } from "@earendil-works/pi-ai";
import {
	designFailureMessage,
	matchSections,
	normalizeUrl,
	parseDesignInput,
	planToCourse,
	validatePlan,
	type DesignInput,
	type PlanSubmission,
} from "../src/core/course-design.ts";
import { parseCourseDefinition } from "../src/core/course.ts";
import type { SearchProvider } from "../src/core/search.ts";
import { designerSystemPrompt, designerUserPrompt, runCourseDesigner } from "../src/agent/subagents/course-designer.ts";

const BOOK = "https://mml-book.github.io/";
const LECTURES = "https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/";

function plan(overrides: Partial<PlanSubmission> = {}): PlanSubmission {
	return {
		title: "Linear Algebra for Machine Learning",
		code: "LA",
		summary: "Vectors, matrices and the ideas behind them, using one open book and one lecture series.",
		materials: [
			{ id: "mml", title: "Mathematics for Machine Learning", author: "Deisenroth, Faisal, Ong", url: BOOK, kind: "book", free: true, why: "Free, written for learners, covers the linear algebra you need." },
			{ id: "mit", title: "MIT 18.06 Linear Algebra", author: "Gilbert Strang", url: LECTURES, kind: "course", free: true, why: "The classic lecture series." },
		],
		units: [
			{
				title: "Vectors and matrices",
				sections: [
					{ title: "Vectors and spaces", minutes: 45, objectives: ["Add and scale vectors by hand", "Say what a linear combination is"], materialId: "mml", where: "Chapter 2, sections 2.1 to 2.4" },
					{ title: "Matrices as transformations", minutes: 60, objectives: ["Multiply a matrix and a vector", "Explain a matrix as a function"], materialId: "mit", where: "Lecture 1, 0:00 to 40:00", practice: "Draw what a 2 by 2 matrix does to a square." },
				],
			},
			{
				title: "Solving systems",
				sections: [
					{ title: "Elimination", minutes: 50, objectives: ["Solve a 3 by 3 system by elimination"], materialId: "mit", where: "Lecture 2" },
				],
			},
		],
		...overrides,
	};
}

const INPUT: DesignInput = { goal: "Learn linear algebra for machine learning", hoursPerWeek: 4 };

function engineOf(steps: FauxResponseStep[]) {
	const faux = createFauxCore({});
	faux.setResponses(steps);
	return { model: faux.getModel(), streamFn: faux.streamSimple };
}

function submitStep(p: PlanSubmission, id = "submit") {
	return () => fauxAssistantMessage([fauxToolCall("submit_course_plan", p as never, { id })], { stopReason: "toolUse" });
}

function fetchStep(url: string, id: string) {
	return () => fauxAssistantMessage([fauxToolCall("web_fetch", { url }, { id })], { stopReason: "toolUse" });
}

async function withFetch<T>(run: (fetched: string[]) => Promise<T>): Promise<T> {
	const realFetch = globalThis.fetch;
	const fetched: string[] = [];
	globalThis.fetch = (async (input: unknown) => {
		fetched.push(String(input));
		return new Response("Synthetic page. ".repeat(40), { headers: { "content-type": "text/plain" } });
	}) as typeof fetch;
	try {
		return await run(fetched);
	} finally {
		globalThis.fetch = realFetch;
	}
}

describe("parseDesignInput", () => {
	it("rejects an empty or too-short goal and over-long fields", () => {
		assert.deepEqual(parseDesignInput({ goal: "   " }), { error: "Say what you want to learn." });
		assert.ok("error" in parseDesignInput({ goal: "ab" }));
		assert.ok("error" in parseDesignInput({ goal: "x".repeat(301) }));
		assert.ok("error" in parseDesignInput({ goal: "Learn Go", why: "y".repeat(1001) }));
		assert.ok("error" in parseDesignInput(null));
		assert.ok("error" in parseDesignInput({ goal: "Learn Go", hoursPerWeek: -3 }));
	});

	it("keeps clean fields and drops blank ones", () => {
		assert.deepEqual(
			parseDesignInput({ goal: "  Learn Go  ", why: " ", background: "Python", hoursPerWeek: 6, haveMaterials: "", preferences: "videos" }),
			{ goal: "Learn Go", background: "Python", hoursPerWeek: 6, preferences: "videos" },
		);
	});
});

describe("normalizeUrl", () => {
	it("lowercases the host, drops the hash and a trailing slash", () => {
		assert.equal(normalizeUrl("https://MML-Book.github.io/"), "https://mml-book.github.io");
		assert.equal(normalizeUrl("https://Example.com/Docs/Intro/#top"), "https://example.com/Docs/Intro");
		assert.equal(normalizeUrl("https://example.com/a?x=1#y"), "https://example.com/a?x=1");
		assert.equal(normalizeUrl("not a url"), "not a url");
	});
});

describe("validatePlan", () => {
	const seen = new Set([normalizeUrl(BOOK), normalizeUrl(LECTURES)]);

	it("accepts a plan whose links were all seen (trailing slash and case do not matter)", () => {
		assert.equal(validatePlan(plan(), seen), null);
		assert.equal(validatePlan(plan(), new Set([normalizeUrl(BOOK.toUpperCase().replace("HTTPS", "https")), normalizeUrl(LECTURES)])), null);
	});

	it("names an unseen link", () => {
		const message = validatePlan(plan(), new Set([normalizeUrl(BOOK)]));
		assert.ok(message);
		assert.match(message, /ocw\.mit\.edu/);
		assert.match(message, /web_fetch/);
	});

	it("names an unknown materialId and an unused-link mistake together", () => {
		const bad = plan();
		bad.units[0]!.sections[0]!.materialId = "ghost";
		const message = validatePlan(bad, new Set());
		assert.ok(message);
		assert.match(message, /ghost/);
		assert.match(message, /mml-book/, "the unseen links are reported in the same message");
	});

	it("rejects duplicate material ids and more than 80 sections", () => {
		const dup = plan();
		dup.materials[1]!.id = "mml";
		assert.match(validatePlan(dup, seen) ?? "", /twice/);
		const big = plan({
			units: Array.from({ length: 9 }, (_, u) => ({
				title: `Unit ${u + 1}`,
				sections: Array.from({ length: 10 }, (_, s) => ({ title: `S${u}.${s}`, minutes: 30, objectives: ["Do it"], materialId: "mml", where: "p. 1" })),
			})),
		});
		assert.match(validatePlan(big, seen) ?? "", /90 sections/);
	});
});

describe("planToCourse", () => {
	it("numbers sections unit.n, points each at its material's link, and marks the course designed", () => {
		const course = planToCourse(plan(), INPUT, { id: "c-la-1234", existingCodes: [], now: new Date("2026-11-09T10:00:00.000Z") });
		assert.deepEqual(course.sections.map((s) => s.id), ["1.1", "1.2", "2.1"]);
		assert.deepEqual(course.sections.map((s) => s.chapter), [1, 1, 2]);
		assert.equal(course.sections[2]!.chapterTitle, "Solving systems");
		assert.equal(course.sections[1]!.url, LECTURES);
		assert.equal(course.sections[0]!.url, BOOK);
		assert.equal(course.origin, "designed");
		assert.equal(course.code, "LA");
		assert.equal(course.goal, INPUT.goal);
		assert.equal(course.hoursPerWeek, 4);
		assert.equal(course.createdAt, "2026-11-09T10:00:00.000Z");
		assert.equal(course.url, BOOK);
		assert.deepEqual(parseCourseDefinition(course), course, "the result is a valid saved course");
	});

	it("adds a digit to a code that clashes", () => {
		const course = planToCourse(plan(), INPUT, { id: "c-la-1234", existingCodes: ["LA", "D2L"], now: new Date() });
		assert.equal(course.code, "LA2");
	});
});

describe("the designer prompts", () => {
	it("says plainly when there is no search engine", () => {
		assert.match(designerSystemPrompt({ searchAvailable: false }), /no search engine/);
		assert.doesNotMatch(designerSystemPrompt({ searchAvailable: true }), /no search engine/);
	});

	it("carries the rules that make a good course", () => {
		const prompt = designerSystemPrompt({ searchAvailable: true });
		for (const rule of [/open textbooks/i, /prerequisites/i, /never invent/i, /hours per week/i, /objective/i, /submit_course_plan/]) {
			assert.match(prompt, rule);
		}
	});

	it("puts the learner's answers, and for a revision the old plan and feedback, in the user prompt", () => {
		const first = designerUserPrompt({ goal: "Learn Go", why: "Write servers", haveMaterials: "https://go.dev/tour", hoursPerWeek: 6, preferences: "videos" });
		for (const piece of ["Learn Go", "Write servers", "https://go.dev/tour", "6", "videos"]) assert.ok(first.includes(piece), piece);
		const course = planToCourse(plan(), INPUT, { id: "c-la-1234", existingCodes: [], now: new Date() });
		const revised = designerUserPrompt(INPUT, { course, feedback: "Less theory, more code" });
		assert.ok(revised.includes("Less theory, more code"));
		assert.ok(revised.includes("Matrices as transformations"));
		assert.ok(revised.includes(BOOK));
	});
});

describe("runCourseDesigner", () => {
	it("fetches a page, then submits a plan; the fetched links are returned as seen", async () => {
		await withFetch(async (fetched) => {
			const activity: string[] = [];
			const result = await runCourseDesigner({
				input: INPUT,
				engine: engineOf([fetchStep(BOOK, "f1"), fetchStep(LECTURES, "f2"), submitStep(plan())]),
				search: () => null,
				onActivity: (t) => activity.push(t),
			});
			assert.deepEqual(fetched, [BOOK, LECTURES]);
			assert.equal(result.plan.title, "Linear Algebra for Machine Learning");
			assert.deepEqual([...result.seen].sort(), [normalizeUrl(BOOK), normalizeUrl(LECTURES)].sort());
			assert.deepEqual(activity, ["Reading: mml-book.github.io", "Reading: ocw.mit.edu", "Planning the units"]);
		});
	});

	it("sends the validation text back for an unseen link, then accepts the fixed plan", async () => {
		await withFetch(async () => {
			let echoed = "";
			const result = await runCourseDesigner({
				input: INPUT,
				engine: engineOf([
					fetchStep(BOOK, "f1"),
					submitStep(plan(), "s1"), // the lecture link was never opened
					(context) => {
						const rejected = context.messages.find((m) => m.role === "toolResult" && m.toolCallId === "s1");
						assert.ok(rejected && rejected.role === "toolResult");
						assert.equal(rejected.isError, true);
						echoed = JSON.stringify(rejected.content);
						return fetchStep(LECTURES, "f2")();
					},
					submitStep(plan(), "s2"),
				]),
				search: () => null,
			});
			assert.match(echoed, /ocw\.mit\.edu/);
			assert.equal(result.plan.materials.length, 2);
		});
	});

	it("counts links from search hits as seen, and reports the search in plain words", async () => {
		const provider: SearchProvider = {
			id: "tavily",
			async search() {
				return [
					{ title: "MML", url: BOOK, snippet: "book" },
					{ title: "MIT", url: LECTURES, snippet: "course" },
				];
			},
		};
		const activity: string[] = [];
		const result = await runCourseDesigner({
			input: INPUT,
			engine: engineOf([
				() => fauxAssistantMessage([fauxToolCall("web_search", { query: "free linear algebra textbook" }, { id: "q1" })], { stopReason: "toolUse" }),
				submitStep(plan()),
			]),
			search: () => provider,
			onActivity: (t) => activity.push(t),
		});
		assert.equal(result.plan.code, "LA");
		assert.deepEqual(activity, ["Searching: free linear algebra textbook", "Planning the units"]);
	});

	it("does not count a failed fetch as seen", async () => {
		const realFetch = globalThis.fetch;
		globalThis.fetch = (async () => new Response("nope", { status: 404, statusText: "Not Found" })) as typeof fetch;
		try {
			await assert.rejects(
				runCourseDesigner({
					input: INPUT,
					engine: engineOf(Array.from({ length: 30 }, (_, i) => (i === 0 ? fetchStep(BOOK, "f1") : submitStep(plan(), `s${i}`)))),
					search: () => null,
				}),
				/never submitted|couldn't/i,
			);
		} finally {
			globalThis.fetch = realFetch;
		}
	});

	it("counts the links of the previous plan as seen (a revision)", async () => {
		const previous = planToCourse(plan(), INPUT, { id: "c-la-1234", existingCodes: [], now: new Date() });
		const result = await runCourseDesigner({
			input: INPUT,
			previous: { course: previous, feedback: "Shorter please" },
			engine: engineOf([submitStep(plan({ title: "Linear Algebra, shorter" }))]),
			search: () => null,
		});
		assert.equal(result.plan.title, "Linear Algebra, shorter");
		assert.ok(result.seen.includes(normalizeUrl(BOOK)));
	});

	it("gives up with a plain error when the model never produces a valid plan", async () => {
		await assert.rejects(
			runCourseDesigner({
				input: INPUT,
				engine: engineOf(Array.from({ length: 30 }, (_, i) => submitStep(plan({ units: [] }), `s${i}`))), // schema-invalid every time
				search: () => null,
			}),
			/never submitted/,
		);
	});

	it("offers the model web_search and web_fetch plus the submit call, nothing else", async () => {
		const names: string[] = [];
		const faux = createFauxCore({});
		faux.setResponses([
			(context) => {
				for (const m of context.messages) if (m.role === "system") names.push(...(m.toolsAdded ?? []).map((t) => t.name));
				return fauxAssistantMessage([fauxToolCall("submit_course_plan", plan() as never, { id: "s" })], { stopReason: "toolUse" });
			},
		]);
		const previous = planToCourse(plan(), INPUT, { id: "c-la-1234", existingCodes: [], now: new Date() });
		await runCourseDesigner({ input: INPUT, previous: { course: previous, feedback: "" }, engine: { model: faux.getModel(), streamFn: faux.streamSimple }, search: () => null });
		assert.deepEqual(names.sort(), ["submit_course_plan", "web_fetch", "web_search"]);
	});
});


describe("designFailureMessage", () => {
	const cases: Array<[string, string, string]> = [
		["a refused key", "401 Unauthorized: invalid api key sk-abc", "Your AI provider refused the key. Check it in Settings → AI."],
		["a 403", "Request failed with status 403", "Your AI provider refused the key. Check it in Settings → AI."],
		["no credit", "402 Payment Required: insufficient credits", "Your AI account is out of credit or over its limit. Check it with your provider."],
		["a quota", "You exceeded your current quota, check billing", "Your AI account is out of credit or over its limit. Check it with your provider."],
		["a rate limit", "429 Too Many Requests: rate limit reached", "Your AI provider is busy right now. Try again in a minute."],
		["a missing model", "404 model not found: claude-x", "The tutor model isn't available. Choose another in Settings → AI."],
		["a network failure", "request to https://api.example.com failed, reason: getaddrinfo ENOTFOUND api.example.com", "Renfy couldn't reach your AI provider. Check your internet and try again."],
		["a refused connection", "connect ECONNREFUSED 127.0.0.1:443", "Renfy couldn't reach your AI provider. Check your internet and try again."],
		["fetch failed", "fetch failed", "Renfy couldn't reach your AI provider. Check your internet and try again."],
		["a timeout", "AbortError: The operation was aborted due to timeout", "Renfy couldn't reach your AI provider. Check your internet and try again."],
		["no plan submitted", "the course designer never submitted a plan", "Renfy couldn't build a plan for this. Try again, or change what you asked for."],
		["anything else", "kaboom", "Something went wrong while designing your course. Try again."],
		["no reason", "", "Something went wrong while designing your course. Try again."],
	];
	for (const [name, reason, message] of cases) {
		it(`says the right thing for ${name}`, () => {
			assert.equal(designFailureMessage(reason), message);
			assert.ok(!message.includes(reason) || reason === "");
		});
	}
});

describe("matchSections", () => {
	const sec = (id: string, title: string, materialId = "m") => ({ id, title, materialId });
	it("matches moved sections by title and material, ignoring case and spacing", () => {
		const m = matchSections([sec("1.1", "Vectors")], [sec("1.1", "Prerequisites"), sec("1.2", "  vectors ")]);
		assert.deepEqual([...m], [["1.1", "1.2"]]);
	});
	it("does not match a different material, and an unchanged plan maps to itself", () => {
		assert.equal(matchSections([sec("1.1", "A", "x")], [sec("1.1", "A", "y")]).size, 0);
		const same = [sec("1.1", "A"), sec("1.2", "B")];
		assert.deepEqual([...matchSections(same, same)], [["1.1", "1.1"], ["1.2", "1.2"]]);
	});
	it("pairs repeated titles one to one, same id first", () => {
		const m = matchSections([sec("1.2", "Review"), sec("2.1", "Review")], [sec("1.1", "Review"), sec("2.1", "Review")]);
		assert.deepEqual([...m].sort(), [["1.2", "1.1"], ["2.1", "2.1"]]);
	});
});
