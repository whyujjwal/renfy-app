/**
 * The Settings page (Renfy platform, Task 14): the section list per mode and
 * role, what hosted mode hides, and the Study save. Effects never run under
 * renderToStaticMarkup, so sections that fetch show their loading state;
 * every group heading that depends on the platform is rendered outside those
 * loading gates, so its presence or absence is a real assertion.
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { SettingsPageBody, settingsNav, type SettingsSectionId } from "../components/settings/settings-page.tsx";
import { putSettingsSection } from "../components/settings/settings-write.ts";
import { composeStudy, StudySectionBody } from "../components/settings/study-section.tsx";
import { platformFeatures, type PlatformInfo } from "../src/core/platform.ts";

const platform = (mode: "personal" | "hosted"): PlatformInfo => ({
	mode,
	sourceUrl: "https://example.org/renfy-source",
	features: platformFeatures(mode),
	busy: false,
});
const personal = platform("personal");
const hosted = platform("hosted");

function page(info: PlatformInfo, active: SettingsSectionId, role: "owner" | "member" | null = null) {
	return renderToStaticMarkup(
		<SettingsPageBody
			platform={info}
			role={role}
			active={active}
			record={{ version: 1 }}
			error={null}
			fileAccessError={null}
			onWrite={() => {}}
			onNavigate={() => {}}
		/>,
	);
}

/** The entries in the desktop nav (one testid per entry). */
function navEntries(html: string): string[] {
	return [...html.matchAll(/data-testid="settings-nav-([a-z-]+)"/g)].map((m) => m[1] ?? "");
}

describe("settingsNav", () => {
	it("has 9 sections in personal mode and no Account or People", () => {
		const ids = settingsNav("personal", null).map((s) => s.id);
		assert.deepEqual(ids, ["ai", "study", "profile", "tutor", "appearance", "graph", "data", "keyboard", "about"]);
	});
	it("has 10 for a hosted member (Account added)", () => {
		const ids = settingsNav("hosted", "member").map((s) => s.id);
		assert.equal(ids.length, 10);
		assert.equal(ids[0], "account");
		assert.ok(!ids.includes("people"));
	});
	it("has 11 for a hosted owner (Account first, People last)", () => {
		const ids = settingsNav("hosted", "owner").map((s) => s.id);
		assert.equal(ids.length, 11);
		assert.equal(ids[0], "account");
		assert.equal(ids[10], "people");
	});
	it("shows Account while a hosted person's role is still loading, never People", () => {
		const ids = settingsNav("hosted", null).map((s) => s.id);
		assert.equal(ids[0], "account");
		assert.ok(!ids.includes("people"));
	});
});

describe("the page frame", () => {
	it("renders the same counts in the markup nav", () => {
		assert.equal(navEntries(page(personal, "ai")).length, 9);
		assert.equal(navEntries(page(hosted, "ai", "member")).length, 10);
		assert.equal(navEntries(page(hosted, "ai", "owner")).length, 11);
	});
	it("marks the open section and offers a section menu for phones", () => {
		const html = page(personal, "study");
		assert.match(html, /data-testid="settings-nav-study"[^>]*aria-current="page"/);
		assert.ok(html.includes('data-testid="settings-section-menu"'));
	});
	it("uses plain, sentence-case words and no all-caps styling", () => {
		const html = page(personal, "ai");
		assert.ok(!html.includes("uppercase"));
		assert.ok(!html.includes("Strong"), "no 'strong slot' wording");
		assert.ok(html.includes("Tutor model"));
		assert.ok(html.includes("Helper model"));
		assert.ok(html.includes("Images model"));
	});
});

describe("AI section", () => {
	it("personal mode shows subscriptions, Claude Code and the custom endpoint", () => {
		const html = page(personal, "ai");
		assert.ok(html.includes('data-testid="group-subscriptions"'));
		assert.ok(html.includes('data-testid="group-claude-code"'));
		assert.ok(html.includes('data-testid="group-custom-endpoint"'));
	});
	it("hosted mode hides subscriptions, Claude Code and the custom endpoint", () => {
		const html = page(hosted, "ai", "member");
		assert.ok(!html.includes('data-testid="group-subscriptions"'));
		assert.ok(!html.includes('data-testid="group-claude-code"'));
		assert.ok(!html.includes('data-testid="group-custom-endpoint"'));
		assert.ok(html.includes("Connect your AI"), "the key rows stay");
	});
	it("keeps the technical options in a More options disclosure that starts closed", () => {
		const html = page(personal, "ai");
		const i = html.indexOf('data-testid="more-options-ai"');
		assert.ok(i >= 0);
		const tag = html.slice(html.lastIndexOf("<", i), html.indexOf(">", i) + 1);
		assert.ok(tag.startsWith("<details"));
		assert.ok(!/\sopen(=|\s|>)/.test(tag), "closed by default");
		assert.ok(html.includes("More options"));
	});
	it("explains where to get a key in plain words", () => {
		assert.ok(page(personal, "ai").includes("Web search for the track designer"));
	});
});

describe("Tutor section", () => {
	it("shows File access in personal mode", () => {
		assert.ok(page(personal, "tutor").includes('data-testid="file-access-row"'));
	});
	it("hides File access in hosted mode and keeps the rest", () => {
		const html = page(hosted, "tutor", "member");
		assert.ok(!html.includes('data-testid="file-access-row"'));
		assert.ok(html.includes('data-testid="tool-row-research"'));
		assert.ok(html.includes("Memory"));
	});
});

describe("Account and People", () => {
	it("hosted shows the Account section with sign-out", () => {
		const html = page(hosted, "account", "member");
		assert.ok(html.includes('data-testid="section-account"'));
		assert.ok(html.includes('action="/auth/sign-out"'));
		assert.ok(html.includes('method="post"'));
	});
	it("personal mode never shows Account or People", () => {
		const html = page(personal, "account");
		assert.ok(!html.includes('data-testid="section-account"'));
		assert.ok(!html.includes('data-testid="section-people"'));
		assert.ok(!page(personal, "people").includes('data-testid="section-people"'));
	});
	it("a hosted member cannot open People; an owner can", () => {
		assert.ok(!page(hosted, "people", "member").includes('data-testid="section-people"'));
		assert.ok(page(hosted, "people", "owner").includes('data-testid="section-people"'));
	});
});

describe("About section", () => {
	it("links the source and the AGPL licence", () => {
		const html = page(personal, "about");
		assert.ok(html.includes('href="https://example.org/renfy-source"'));
		assert.ok(html.includes("Source code"));
		assert.ok(html.includes('href="https://www.gnu.org/licenses/agpl-3.0.html"'));
		assert.ok(html.includes("AGPL-3.0"));
	});
});

describe("Study section", () => {
	const courses = [
		{ id: "d2l", title: "Dive into Deep Learning", archived: false },
		{ id: "old", title: "Old course", archived: true },
	];
	it("shows the lengths, the focus select and the review toggle with defaults", () => {
		const html = renderToStaticMarkup(<StudySectionBody study={undefined} courses={courses} onSave={() => {}} />);
		for (const m of [15, 30, 45, 60]) assert.ok(html.includes(`>${m} min<`), `${m} minutes`);
		assert.ok(html.includes("The track I used last"));
		assert.ok(html.includes("Dive into Deep Learning"));
		assert.ok(!html.includes("Old course"), "archived courses are not offered");
		assert.ok(html.includes("Bring back finished sections for review"));
		assert.match(html, /aria-checked="true"[^>]*aria-label="reviews"|aria-label="reviews"[^>]*aria-checked="true"/);
	});
	it("offers the weekly goal in hours and marks the chosen one", () => {
		const html = renderToStaticMarkup(<StudySectionBody study={{ weeklyHours: 7 }} courses={courses} onSave={() => {}} />);
		assert.match(html, /Weekly goal/);
		for (const h of [2, 3, 5, 7, 10, 15]) assert.ok(html.includes(`data-testid="weekly-${h}"`), `${h} hours`);
		assert.match(html, /aria-checked="true"[^>]*data-testid="weekly-7"/);
		const defaults = renderToStaticMarkup(<StudySectionBody study={undefined} courses={courses} onSave={() => {}} />);
		assert.match(defaults, /aria-checked="true"[^>]*data-testid="weekly-5"/);
	});
	it("carries the weekly goal when another study setting changes", () => {
		assert.equal(composeStudy({ weeklyHours: 10 }, { reviews: false }).weeklyHours, 10);
		assert.equal(composeStudy(undefined, {}).weeklyHours, 5);
	});
	it("saves through PUT /api/settings/study with the whole section", async () => {
		const calls: { url: string; init: RequestInit }[] = [];
		const fakeFetch = (async (url: string, init: RequestInit) => {
			calls.push({ url, init });
			return new Response(JSON.stringify({ settings: { version: 1, study: { workoutMinutes: 45, reviews: true } } }), { status: 200 });
		}) as unknown as typeof fetch;
		const result = await putSettingsSection("study", { workoutMinutes: 45, focusCourseId: null, reviews: true }, fakeFetch);
		assert.equal(calls.length, 1);
		assert.equal(calls[0]!.url, "/api/settings/study");
		assert.equal(calls[0]!.init.method, "PUT");
		assert.deepEqual(JSON.parse(String(calls[0]!.init.body)), { workoutMinutes: 45, focusCourseId: null, reviews: true });
		assert.equal(result.ok, true);
	});
	it("reports the server's error text when a save fails", async () => {
		const fakeFetch = (async () => new Response(JSON.stringify({ error: "bad length" }), { status: 400 })) as unknown as typeof fetch;
		const result = await putSettingsSection("study", { workoutMinutes: 7 }, fakeFetch);
		assert.equal(result.ok, false);
		assert.ok(!result.ok && result.error.includes("bad length"));
	});
});
