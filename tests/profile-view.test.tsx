/** The private Profile page (Renfy): topics, marker, calibration, the desktop line and the empty state. */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ProfileViewPage } from "../components/profile-view.tsx";
import { EMPTY_PROFILE_SETTINGS, type ProfileTopic, type ProfileView } from "../src/core/profile.ts";

const topic = (n: number, over: Partial<ProfileTopic> = {}): ProfileTopic => ({
	id: `t:${n}`, trackId: "t", name: `Topic ${n}`, sections: 4, finished: 3, strength: 0.7, marker: 0.66, label: "solid", fadesOn: null, ...over,
});
const view = (over: Partial<ProfileView> = {}): ProfileView => ({
	builtOn: "2026-11-10",
	since: "2026-11",
	topics: [topic(1)],
	calibration: null,
	trackResults: [],
	calibrationHint: "Answer 'how sure' on a few more reviews to see how well your confidence matches your results.",
	tracks: [{ id: "t", title: "Linear Algebra", done: 3, total: 8, line: "Section 4 of 8.", lastActiveOn: "2026-11-09" }],
	takeaways: [
		{ id: "t:1.1", text: "Vectors add tip to tail.", section: "Vectors", on: "2026-11-04" },
		{ id: "t:1.2", text: "A matrix moves space.", section: "Matrices", on: "2026-11-05" },
	],
	days: [{ day: "2026-11-09", level: 2 }],
	hoursPerWeek: 3.2,
	...over,
});
const render = (v: ProfileView, o: { hosted?: boolean; shared?: string[]; name?: string; fallback?: string } = {}) =>
	renderToStaticMarkup(
		<ProfileViewPage view={v} settings={{ ...EMPTY_PROFILE_SETTINGS, name: o.name ?? "", sharedTakeaways: o.shared ?? [] }} hosted={o.hosted ?? false} today="2026-11-10" fallbackName={o.fallback} />,
	);

describe("profile page", () => {
	it("shows the header, a topic with its label word and the legend", () => {
		const html = render(view());
		assert.match(html, />Profile</);
		assert.match(html, /Add your name in .*Settings → Profile/);
		assert.match(html, /Training here since November 2026/);
		assert.match(html, /Showed up 1 of the last 21 days\./);
		assert.match(html, /About 3 hours a week\./);
		assert.match(html, /What I know, and how well it has stuck/);
		assert.match(html, /Blue is what my reviews show\. The dark line is how sure I said I felt\./);
		assert.match(html, /Topic 1/);
		assert.match(html, />Solid</);
		assert.match(html, /data-testid="profile-marker"/);
		assert.doesNotMatch(html, /data-testid="profile-empty"/);
	});
	it("uses the name and its initial when set", () => {
		const html = render(view(), { name: "Maya" });
		assert.match(html, />Maya</);
		assert.match(html, /data-testid="profile-initial"[^>]*>M</);
	});
	it("hides the marker when it is null and shows the hint when calibration is null", () => {
		const html = render(view({ topics: [topic(1, { marker: null })] }));
		assert.doesNotMatch(html, /data-testid="profile-marker"/);
		assert.match(html, /data-testid="profile-calibration-hint"/);
		assert.match(html, /Answer &#x27;how sure&#x27; on a few more reviews/);
	});
	it("shows the calibration sentence when there is one", () => {
		const html = render(view({ calibration: { sentence: "Well calibrated: when I say I'm very sure, I'm right about 9 times in 10." }, calibrationHint: null }));
		assert.match(html, /data-testid="profile-calibration"/);
		assert.match(html, /Well calibrated/);
		assert.doesNotMatch(html, /profile-calibration-hint/);
	});
	it("shows the desktop line only when not hosted", () => {
		assert.match(render(view(), { hosted: false }), /Publishing your profile needs hosted Renfy\./);
		assert.doesNotMatch(render(view(), { hosted: true }), /Publishing your profile needs hosted Renfy\./);
	});
	it("shows twelve topics then how many more", () => {
		const html = render(view({ topics: Array.from({ length: 15 }, (_, i) => topic(i + 1)) }));
		assert.equal((html.match(/data-testid="profile-topic"/g) ?? []).length, 12);
		assert.match(html, /and 3 more/);
	});
	it("lists the tracks active in the last 30 days, the map and marks shared takeaways", () => {
		const v = view({ tracks: [...view().tracks, { id: "old", title: "Old track", done: 1, total: 2, line: "x", lastActiveOn: "2026-09-01" }] });
		const html = render(v, { shared: ["t:1.1"] });
		assert.match(html, /In the gym right now/);
		assert.match(html, /Linear Algebra/);
		assert.doesNotMatch(html, /Old track/);
		assert.match(html, /data-testid="profile-map"/);
		assert.match(html, /In my own words/);
		assert.equal((html.match(/>Shared</g) ?? []).length, 1);
		assert.match(html, /data-testid="profile-calendar"/);
	});
	it("invites a brand new learner and hides the map, calendar and the showed-up line", () => {
		const html = render(view({ topics: [], tracks: [], takeaways: [], days: [], since: null, hoursPerWeek: 0 }));
		assert.match(html, /data-testid="profile-empty"/);
		assert.match(html, /Your profile fills in as you train\. Finish a section and it shows up here\./);
		assert.match(html, /href="\/"/);
		assert.doesNotMatch(html, /data-testid="profile-map"/);
		assert.doesNotMatch(html, /data-testid="profile-calendar"/);
		assert.doesNotMatch(html, /Showed up/);
		assert.doesNotMatch(html, /Training here since/);
		assert.doesNotMatch(html, />\?</);
	});
	it("says section in the singular when there is one", () => {
		const html = render(view({ topics: [topic(1, { sections: 1, finished: 1 }), topic(2, { sections: 4, finished: 2 })] }));
		assert.match(html, /1 of 1 section finished/);
		assert.match(html, /2 of 4 sections finished/);
	});
	it("greets with the Settings name when there is no profile name", () => {
		const html = render(view(), { fallback: "Maya" });
		assert.match(html, />Maya</);
		assert.doesNotMatch(html, /Add your name in/);
		assert.match(render(view(), { name: "Sam", fallback: "Maya" }), />Sam</);
		assert.match(render(view()), /Add your name in/);
	});
	it("groups the map by track, each with its own label and labelled dots", () => {
		const v = view({
			topics: [topic(1), topic(2, { label: "fading" }), topic(3, { id: "u:1", trackId: "u", name: "Joins" })],
			tracks: [...view().tracks, { id: "u", title: "SQL with SQLBolt", done: 1, total: 2, line: "x", lastActiveOn: "2026-11-09" }],
		});
		const html = render(v);
		assert.equal((html.match(/data-testid="profile-map-track"/g) ?? []).length, 2);
		assert.match(html, /SQL with SQLBolt/);
		assert.match(html, /aria-label="Topic 2: Fading"/);
		assert.match(html, /aria-label="2026-11-09: studied"/);
	});
});
