/**
 * The welcome (Renfy coach, Part A): each step as a learner sees it, the
 * "Connect an AI" path, and Today's empty stage and greeting line.
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime.js";
import { finishWelcome, LENGTH_LINE, WelcomePanel, type AddedTrack, type WelcomeStep } from "../components/welcome/welcome-flow.tsx";
import { TodayBody } from "../components/today-view.tsx";
import { StudySectionBody } from "../components/settings/study-section.tsx";
import { buildTodayView } from "../src/core/today.ts";
import type { LibraryEntry } from "../src/core/course-library.ts";
import type { WelcomeData } from "../src/core/welcome.ts";

const shelf: LibraryEntry[] = [
	{ id: "python", title: "Python: the official tutorial", summary: "Learn Python from its own guide.", sections: 53, hours: 3, unit: "section" },
	{ id: "algo", title: "Classic algorithm problems", summary: "Thirty well-known problems.", sections: 30, hours: 15, unit: "problem" },
];

function panel(over: Partial<Parameters<typeof WelcomePanel>[0]> = {}) {
	return renderToStaticMarkup(
		<WelcomePanel
			step={1 as WelcomeStep}
			name=""
			onName={() => {}}
			shelf={shelf}
			pickedId={null}
			onPick={() => {}}
			minutes={30}
			onMinutes={() => {}}
			configured
			busy={false}
			error={null}
			canGoBack={false}
			onBack={() => {}}
			onNext={() => {}}
			onFinish={() => {}}
			{...over}
		/>,
	);
}

describe("welcome step 1", () => {
	it("greets a new learner and asks for an optional name", () => {
		const html = panel();
		assert.match(html, /Welcome to Renfy/);
		assert.match(html, /A gym for your mind\./);
		assert.match(html, /What should I call you\?/);
		assert.match(html, /aria-label="Step 1 of 3"/);
		assert.doesNotMatch(html, /renfy-logo/, "no mascot in the panel");
		for (const kind of ["cards", "book", "dumbbell"]) assert.match(html, new RegExp(`data-equipment="${kind}"`), `${kind} stands on the arc`);
		assert.doesNotMatch(html, /opacity-40/, "the hero pieces are never faded");
		assert.match(html, /tabindex="-1"/);
		assert.match(html, /Continue/);
	});
	it("says welcome back with the saved name filled in", () => {
		const html = panel({ name: "Maya", knownName: true });
		assert.match(html, /Welcome back, Maya/);
		assert.match(html, /value="Maya"/);
	});
});

describe("welcome step 2", () => {
	it("shows the shelf as cards with a closed book or the cube", () => {
		const html = panel({ step: 2, canGoBack: true });
		assert.match(html, /Pick your first track/);
		assert.match(html, /aria-label="Step 2 of 3"/);
		assert.match(html, /data-testid="shelf-python"/);
		assert.match(html, /53 sections, <span[^>]*>about 3 hours of material</);
		assert.match(html, /30 problems, <span[^>]*>about 15 hours</);
		assert.match(html, /\/gym\/cube\.webp/);
		assert.match(html, /Want something else\?/);
		assert.match(html, /href="\/tracks\/new"[^>]*>Plan a track for me/);
		assert.match(html, /href="\/tracks\/import"[^>]*>Import a list/);
		assert.match(html, /Back/);
		assert.match(html, /<button[^>]*disabled[^>]*data-testid="welcome-continue"|data-testid="welcome-continue"[^>]*disabled/, "Continue waits for a choice");
	});
	it("shows three books before a pick and the chosen track's book after", () => {
		assert.match(panel({ step: 2 }), /data-testid="welcome-books"/);
		const picked = panel({ step: 2, pickedId: "algo" });
		assert.doesNotMatch(picked, /welcome-books/);
		assert.match(picked, /data-equipment="cube"/);
	});
	it("marks the chosen card pressed and lets Continue through", () => {
		const html = panel({ step: 2, pickedId: "python" });
		assert.match(html, /data-testid="shelf-python"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-testid="shelf-python"/);
		assert.doesNotMatch(html, /data-testid="welcome-continue"[^>]*disabled/);
	});
	it("with an empty shelf points to planning or importing", () => {
		const html = panel({ step: 2, shelf: [] });
		assert.match(html, /already have every ready-made track/);
	});
});

describe("welcome step 3", () => {
	it("offers four lengths, says what the chosen one holds and starts the lesson", () => {
		const html = panel({ step: 3, pickedId: "python", minutes: 45, canGoBack: true });
		for (const m of [15, 30, 45, 60]) assert.match(html, new RegExp(`data-testid="welcome-minutes-${m}"`));
		assert.match(html, /data-testid="welcome-minutes-45"[^>]*aria-checked="true"|aria-checked="true"[^>]*data-testid="welcome-minutes-45"/);
		assert.ok(html.includes(LENGTH_LINE[45]!));
		assert.match(html, /Settings → Study/);
		assert.match(html, /Start my first lesson/);
		assert.match(html, /data-testid="welcome-bell"/);
		assert.doesNotMatch(html, /Connect an AI/);
	});
	it("with no AI connected, says the tutor needs one and offers Connect an AI", () => {
		const html = panel({ step: 3, pickedId: "python", configured: false });
		assert.match(html, /Connect an AI/);
		assert.match(html, /data-testid="welcome-needs-ai"/);
		assert.doesNotMatch(html, /Start my first lesson/);
	});
	it("gives each length its own sentence", () => {
		assert.equal(new Set(Object.values(LENGTH_LINE)).size, 4);
	});
	it("shows a failed start as a red line, and a budget refusal as the plain notice (hosted Renfy)", () => {
		assert.match(panel({ step: 3, pickedId: "python", error: "Couldn’t start the session. Try again." }), /role="alert"[^>]*>Couldn’t start the session\./);
		const notice = { title: "Your free trial has ended", body: "Everything you have learned is kept.", ask: "To keep going, ask Ujjwal to put you on a plan." };
		const html = panel({ step: 3, pickedId: "python", error: JSON.stringify({ code: "budget_used", error: notice.title, notice }) });
		assert.match(html, /data-testid="budget-notice"/);
		assert.match(html, /Your free trial has ended/);
		assert.doesNotMatch(html, /budget_used/);
		assert.doesNotMatch(html, /text-destructive/);
	});
});

const NOW = new Date("2026-11-10T12:00:00.000Z");
const emptyView = buildTodayView({ now: NOW, sessions: [], activity: new Map(), courses: [], study: { workoutMinutes: 30, reviews: true, focusCourseId: null } });
const data: WelcomeData = { name: "", configured: true, hosted: false, workoutMinutes: 30, shelf };
const noop = () => {};
const router = { push: noop, replace: noop, refresh: noop, back: noop, forward: noop, prefetch: noop } as never;
const today = (welcome?: WelcomeData) =>
	renderToStaticMarkup(<AppRouterContext.Provider value={router}><TodayBody view={emptyView} busyId={null} error={null} onStart={noop} onReview={noop} onPractice={noop} onMarkDone={noop} welcome={welcome} /></AppRouterContext.Provider>);

describe("Today for a learner with no tracks", () => {
	it("shows the welcome in place of the empty stage", () => {
		const html = today(data);
		assert.match(html, /data-testid="welcome"/);
		assert.match(html, /Welcome to Renfy/);
		assert.doesNotMatch(html, /Add a track to get your first workout/);
	});
	it("skips Hello when a name is known and goes straight to the shelf", () => {
		const html = today({ ...data, name: "Maya" });
		assert.match(html, /Pick your first track/);
	});
	it("keeps the plain invitation when no welcome data is given", () => {
		assert.match(today(), /Add a track to get your first workout/);
	});
});

describe("Settings, Study name", () => {
	it("has a field for what Renfy calls you, filled from the record", () => {
		const html = renderToStaticMarkup(<StudySectionBody study={{ learnerName: "Maya" }} courses={[]} onSave={noop} />);
		assert.match(html, /data-testid="input-learner-name"/);
		assert.match(html, /value="Maya"/);
	});
});

function fakeCourse(id: string, title: string) {
	return {
		id,
		code: id.toUpperCase(),
		title,
		url: "https://example.com/",
		origin: "library",
		materials: [{ id: "m", title: "Book", url: "https://example.com/", kind: "book", free: true, why: "Good." }],
		sections: [{ id: "1.1", chapter: 1, chapterTitle: "One", title: `First of ${title}`, isIntro: false, url: "https://example.com/", words: 0, minutes: 30, materialId: "m" }],
	};
}

/** A fetch that adds library tracks as "<id>-new", and fails the settings save while `failSave` is set. */
function fakeServer() {
	const calls: string[] = [];
	const state = { failSave: false, saved: null as Record<string, unknown> | null };
	const fetchLike = (async (url: string, init?: { method?: string; body?: string }) => {
		const method = init?.method ?? "GET";
		calls.push(`${method} ${url}`);
		if (url === "/api/courses") {
			const { libraryId } = JSON.parse(init!.body!) as { libraryId: string };
			return Response.json(fakeCourse(`${libraryId}-new`, libraryId), { status: 201 });
		}
		if (url === "/api/settings") return Response.json({ settings: { study: { reviews: false } } });
		if (url === "/api/settings/study") {
			if (state.failSave) return new Response("{}", { status: 500 });
			state.saved = JSON.parse(init!.body!) as Record<string, unknown>;
			return Response.json({});
		}
		throw new Error(`unexpected ${url}`);
	}) as unknown as typeof fetch;
	return { calls, state, fetchLike };
}

describe("finishing the welcome after a failed try", () => {
	const [a, b] = [shelf[0]!, shelf[1]!];
	const run = (server: ReturnType<typeof fakeServer>, picked: LibraryEntry, added: { current: AddedTrack | null }, started: string[]) =>
		finishWelcome({
			picked,
			added,
			minutes: 45,
			name: "Maya",
			configured: true,
			fetchLike: server.fetchLike,
			start: async (view) => {
				started.push(view.id);
				return `/chat/${view.id}`;
			},
		});

	it("adds and starts the track on screen, not the one a failed try added", async () => {
		const server = fakeServer();
		const added: { current: AddedTrack | null } = { current: null };
		const started: string[] = [];
		server.state.failSave = true;
		await assert.rejects(run(server, a, added, started));
		assert.equal(added.current?.libraryId, "python", "A stays added");
		server.state.failSave = false;
		const to = await run(server, b, added, started);
		assert.deepEqual(started, ["algo-new"], "the lesson starts for B");
		assert.equal(to, "/chat/algo-new");
		assert.equal(server.state.saved?.focusCourseId, "algo-new", "B is the focus track");
		assert.equal(server.state.saved?.workoutMinutes, 45);
		assert.equal(server.state.saved?.reviews, false, "other study settings are kept");
	});

	it("does not add the same track twice when the same pick is retried", async () => {
		const server = fakeServer();
		const added: { current: AddedTrack | null } = { current: null };
		const started: string[] = [];
		server.state.failSave = true;
		await assert.rejects(run(server, a, added, started));
		server.state.failSave = false;
		await run(server, a, added, started);
		assert.equal(server.calls.filter((c) => c === "POST /api/courses").length, 1);
		assert.deepEqual(started, ["python-new"]);
	});

	it("opens Settings, AI when no AI is connected, and Plan a track with no pick", async () => {
		const server = fakeServer();
		const none = { current: null };
		assert.equal(await finishWelcome({ picked: a, added: none, minutes: 30, name: "", configured: false, fetchLike: server.fetchLike }), "/settings/ai");
		assert.equal(await finishWelcome({ picked: null, added: { current: null }, minutes: 30, name: "", configured: true, fetchLike: server.fetchLike }), "/tracks/new");
	});
});
