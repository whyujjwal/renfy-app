import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import type { ProfilePage } from "@renfy/core/contract";
import { ProfileView } from "@/components/profile/profile-view";
import { TopBarProvider } from "@/components/shell/top-bar";
import { renderWithApi } from "./workspace-helpers";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
afterEach(cleanup);

const TODAY = "2026-11-13";
/** Studied every day this month: a streak the old page would have shown. */
const days = Array.from({ length: 13 }, (_, i) => ({ day: `2026-11-${String(i + 1).padStart(2, "0")}`, level: 2 as const }));

const page: ProfilePage = {
	view: {
		builtOn: TODAY,
		since: "2026-10",
		topics: [{ id: "js:1", trackId: "js", name: "The language", sections: 7, finished: 5, strength: 0.6, marker: 0.8, label: "building", fadesOn: null }],
		calibration: { sentence: "Well calibrated: when I say I'm very sure, I'm right about 9 times in 10." },
		calibrationHint: null,
		tracks: [{ id: "js", title: "JavaScript", done: 6, total: 22, line: "About 3 weeks to go at this pace.", lastActiveOn: TODAY }],
		takeaways: [{ id: "js:1.1", text: "Use === so JavaScript does not decide for me.", section: "Values", on: "2026-11-01" }],
		days,
		hoursPerWeek: 4,
	},
	settings: { name: "Maya", bio: "", public: true, hide: [], hiddenTracks: [], sharedTakeaways: [], handle: "maya" },
	preview: null,
	url: "http://localhost:3040/u/maya",
};

/** The private profile keeps what the learner knows and drops streaks, the week, the goal and progress panels. */
describe("the profile page", () => {
	it("shows topics, calibration, the map, takeaways and the public link, and no streak, week, goal or progress", async () => {
		const { container } = renderWithApi(
			<TopBarProvider>
				<ProfileView />
			</TopBarProvider>,
			(name) => (name === "profile" ? page : name === "me" ? { user: { name: "Maya" } } : {}),
		);
		expect(await screen.findByRole("heading", { name: "What I've covered" })).toBeTruthy();
		// The profile no longer talks about memory decay.
		expect(document.body.textContent).not.toMatch(/how well it has stuck|\bfading\b/i);
		expect(screen.getByText(/Well calibrated/)).toBeTruthy();
		expect(screen.getByRole("heading", { name: "My map" })).toBeTruthy();
		expect(screen.getByRole("heading", { name: "In my own words" })).toBeTruthy();
		expect(screen.getByRole("link", { name: "View your public page" }).getAttribute("href")).toBe(page.url);
		expect(screen.getAllByRole("link", { name: "Edit profile" })[0]!.getAttribute("href")).toBe("/settings/profile");

		// No streak, showing-up line, hours a week, weekly goal, calendar or track progress panel.
		expect(screen.queryByRole("heading", { name: "Showing up" })).toBeNull();
		expect(screen.queryByRole("heading", { name: "Learning now" })).toBeNull();
		expect(screen.queryByRole("img", { name: /Calendar/ })).toBeNull();
		expect(container.textContent).not.toMatch(/streak|showed up|a week|weekly goal|this week|in a row/i);
		expect(screen.queryByRole("link", { name: /Today/ })).toBeNull();
	});
});
