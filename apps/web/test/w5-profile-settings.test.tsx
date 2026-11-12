import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { BillingView } from "@renfy/core/contract";
import type { PublicProfile } from "@renfy/core/profile";
import { PLAN_FACTS } from "@renfy/core/pricing";
import { ProfileSections } from "@/components/profile/sections";
import { calendarCells, cleanHandle, handleProblem, headline, relativeDay, sinceLine } from "@/components/profile/model";
import { confirmsDelete, passwordProblem, planSentence, priceLine, profileAddress, sectionOf } from "@/components/settings/helpers";
import { SwitchRow } from "@/components/settings/switch";

afterEach(cleanup);

const TODAY = "2026-11-12";

const profile: PublicProfile = {
	version: 1,
	builtOn: TODAY,
	name: "Asha",
	bio: "Learning slowly.",
	since: "2026-03",
	hoursPerWeek: 5,
	topics: [
		{ name: "Loops", strength: 0.8, marker: 0.66, label: "solid", fadesOn: null, track: 0, trackName: "Python", sections: 4 },
		{ name: "Vectors", strength: 0.3, marker: null, label: "fading", fadesOn: "2026-11-01", track: 1, trackName: "Maths", sections: 2 },
	],
	moreTopics: 3,
	calibration: "Fairly well calibrated: when I say I'm very sure, I'm right about 7 times in 10.",
	tracks: [
		{ title: "Python", done: 4, total: 40, line: "About 2 sections a week.", lastActiveOn: "2026-11-10" },
		{ title: "Old track", done: 1, total: 10, line: "", lastActiveOn: "2026-01-01" },
	],
	map: true,
	takeaways: [{ text: "A loop repeats a block.", section: "Loops", on: "2026-11-11" }],
	days: [
		{ day: "2026-11-12", level: 2 },
		{ day: "2026-11-11", level: 1 },
	],
};

describe("profile model", () => {
	it("words the date lines plainly", () => {
		expect(sinceLine("2026-03")).toBe("Training here since March 2026.");
		expect(sinceLine(null)).toBe("");
		expect(relativeDay("2026-11-12", TODAY)).toBe("today");
		expect(relativeDay("2026-11-11", TODAY)).toBe("yesterday");
		expect(relativeDay("2026-11-05", TODAY)).toBe("7 days ago");
		expect(relativeDay("2026-10-01", TODAY)).toBe("6 weeks ago");
	});

	it("counts days shown up in the last 21, and drops stale hours", () => {
		expect(headline(profile, TODAY)).toBe("Showed up 2 of the last 21 days. About 5 hours a week.");
		expect(headline({ ...profile, builtOn: "2026-09-01" }, TODAY)).toBe("Showed up 2 of the last 21 days.");
	});

	it("lays the calendar out as 26 weeks with future days blank", () => {
		const cells = calendarCells(profile.days!, TODAY);
		expect(cells).toHaveLength(182);
		expect(cells.find((c) => c.day === TODAY)?.level).toBe(2);
		expect(cells.filter((c) => c.level === null).every((c) => c.day > TODAY)).toBe(true);
	});

	it("checks the address", () => {
		expect(cleanHandle("  @Asha-K ")).toBe("asha-k");
		expect(handleProblem("")).toBeNull();
		expect(handleProblem("asha-k")).toBeNull();
		expect(handleProblem("a")).not.toBeNull();
		expect(handleProblem("-bad-")).not.toBeNull();
		expect(handleProblem("has space")).not.toBeNull();
	});
});

describe("ProfileSections", () => {
	it("draws every block with the old page's words", () => {
		render(<ProfileSections data={profile} today={TODAY} />);
		for (const h of ["What I know, and how well it has stuck", "My map", "In the gym right now", "In my own words", "Showing up"]) {
			expect(screen.getByRole("heading", { name: h })).toBeTruthy();
		}
		expect(screen.getByText("and 3 more")).toBeTruthy();
		expect(screen.getByText("The thin dark tick is how sure I felt.")).toBeTruthy();
		expect(screen.getByText("Loops")).toBeTruthy();
		// Past its fade day, a topic reads Fading.
		expect(screen.getAllByText("Fading").length).toBeGreaterThan(0);
		// A track not touched in 30 days is not "right now".
		expect(screen.queryByText("Old track")).toBeNull();
		expect(screen.getByText("A loop repeats a block.")).toBeTruthy();
		expect(screen.getByText("Loops, yesterday")).toBeTruthy();
	});

	it("draws nothing for blocks the owner hid", () => {
		const { container } = render(<ProfileSections data={{ version: 1, builtOn: TODAY, name: "Asha", bio: "", since: null, hoursPerWeek: null }} today={TODAY} />);
		expect(container.textContent).toBe("");
	});

	it("escapes text instead of treating it as markup", () => {
		const evil: PublicProfile = { ...profile, takeaways: [{ text: "<img src=x onerror=alert(1)>", section: "", on: null }] };
		const { container } = render(<ProfileSections data={evil} today={TODAY} />);
		expect(container.querySelector("img")).toBeNull();
		expect(container.textContent).toContain("<img src=x onerror=alert(1)>");
	});
});

describe("settings helpers", () => {
	it("maps the url to a section", () => {
		expect(sectionOf(undefined)).toBe("account");
		expect(sectionOf(["billing"])).toBe("billing");
		expect(sectionOf(["nope"])).toBeNull();
		expect(sectionOf(["billing", "x"])).toBeNull();
	});

	it("needs the exact phrase to delete", () => {
		expect(confirmsDelete("delete my account")).toBe(true);
		expect(confirmsDelete("  Delete My Account ")).toBe(true);
		expect(confirmsDelete("delete")).toBe(false);
		expect(confirmsDelete("")).toBe(false);
	});

	it("checks a new password before sending it", () => {
		expect(passwordProblem("", "long enough password")).toMatch(/current/);
		expect(passwordProblem("old", "short")).toMatch(/at least 10/);
		expect(passwordProblem("same-password", "same-password")).toMatch(/different/);
		expect(passwordProblem("old", "a long new password")).toBeNull();
	});

	it("previews the address", () => {
		expect(profileAddress("")).toBe("renfy.app/@your-name");
		expect(profileAddress("@Asha")).toBe("renfy.app/@asha");
	});

	it("prices plans monthly and yearly", () => {
		const steady = PLAN_FACTS.find((p) => p.id === "steady")!;
		expect(priceLine(steady, "month").main).toBe("$19 a month");
		expect(priceLine(steady, "year")).toEqual({ main: "$180 a year", note: "$15 a month, billed once a year" });
	});

	it("says where the plan stands without dollars or tokens", () => {
		const base: BillingView = {
			plan: "steady",
			interval: "month",
			status: "active",
			periodEnd: "2026-12-12T00:00:00.000Z",
			cancelAtPeriodEnd: false,
			budget: { state: "ok", plan: "steady", locked: false, percentUsed: 20, comesBack: "12 December", ownerName: "" },
			stripeEnabled: true,
			ownKeyLast4: null,
			plans: [...PLAN_FACTS],
		};
		expect(planSentence(base)).toBe("You are on Steady. It renews on 12 December 2026.");
		expect(planSentence({ ...base, cancelAtPeriodEnd: true })).toBe("You are on Steady. It ends on 12 December 2026 and will not renew.");
		expect(planSentence({ ...base, plan: "trial", periodEnd: null, budget: { ...base.budget, plan: "trial", trialEnds: "17 November" } })).toBe("You are on the free trial. It ends 17 November.");
	});
});

describe("SwitchRow", () => {
	it("is a switch that reports the next value", () => {
		const onChange = vi.fn();
		render(<SwitchRow label="Reviews" checked={false} onChange={onChange} />);
		const s = screen.getByRole("switch", { name: /Reviews/ });
		expect(s.getAttribute("aria-checked")).toBe("false");
		fireEvent.click(s);
		expect(onChange).toHaveBeenCalledWith(true);
	});
});
