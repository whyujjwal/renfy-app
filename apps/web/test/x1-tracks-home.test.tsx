import { describe, expect, it, vi } from "vitest";
import TodayPage from "@/app/(app)/today/page";
import RecallPage from "@/app/(app)/recall/page";
import CardsPage from "@/app/(app)/cards/page";
import NotebookPage from "@/app/(app)/notebook/page";
import ProgressPage from "@/app/(app)/progress/page";
import WeekPage from "@/app/(app)/week/page";
import { safeNext } from "@/lib/auth-client";
import { sectionOf, sectionsFor } from "@/components/settings/helpers";

vi.mock("next/navigation", () => ({
	redirect: (to: string) => {
		throw new Error(`NEXT_REDIRECT ${to}`);
	},
}));
vi.mock("better-auth/react", () => ({ createAuthClient: () => ({ useSession: () => ({}), signIn: {}, signUp: {}, signOut: () => {} }) }));

/**
 * Tracks is the home. The retention pages are hidden: their routes send the learner to Tracks, and their
 * API, tables and components stay where they are.
 */
describe("the hidden pages", () => {
	const pages = { "/today": TodayPage, "/recall": RecallPage, "/cards": CardsPage, "/notebook": NotebookPage, "/progress": ProgressPage, "/week": WeekPage };
	for (const [route, Page] of Object.entries(pages)) {
		it(`${route} redirects to /tracks`, () => {
			expect(() => Page()).toThrow("NEXT_REDIRECT /tracks");
		});
	}
});

describe("Tracks is the home", () => {
	it("is where signing in lands when there is nowhere else to go", () => {
		expect(safeNext(null)).toBe("/tracks");
		expect(safeNext("//evil.example")).toBe("/tracks");
		expect(safeNext("/chat/abc")).toBe("/chat/abc");
	});
});

describe("settings", () => {
	it("hides Study, which only set the daily plan, the weekly goal and reviews", () => {
		for (const pricing of [true, false]) {
			expect(sectionsFor(pricing).map((s) => s.id)).not.toContain("study");
			expect(sectionOf(["study"], pricing)).toBeNull();
		}
		// Everything else is still there.
		expect(sectionsFor(true).map((s) => s.id)).toEqual(["account", "profile", "appearance", "keyboard", "dictation", "tutor", "connections", "computer", "billing", "data"]);
	});
});
