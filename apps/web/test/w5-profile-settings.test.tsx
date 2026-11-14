import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { BillingView, ProfilePage } from "@renfy/core/contract";
import { PLAN_FACTS } from "@renfy/core/pricing";
import { confirmsDelete, passwordProblem, planSentence, priceLine, profileAddress, sectionOf } from "@/components/settings/helpers";
import { SwitchRow } from "@/components/settings/switch";
import { ProfileSection } from "@/components/settings/profile-section";
import { SAMPLE_PROFILE } from "@/components/profile/sample";
import { renderWithApi } from "./workspace-helpers";

afterEach(cleanup);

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
		expect(profileAddress("", "https://renfy.org")).toBe("renfy.org/u/your-name");
		expect(profileAddress("@Asha", "https://renfy.org")).toBe("renfy.org/u/asha");
		expect(profileAddress("x", "http://localhost:3090")).toBe("localhost:3090/u/x");
		// Never the old address.
		expect(profileAddress("x", "https://renfy.org")).not.toMatch(/renfy\.app|@/);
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

describe("Settings > Profile", () => {
	const base: ProfilePage = {
		view: { builtOn: "2026-11-14", since: "2026-01", topics: [], calibration: null, calibrationHint: null, tracks: [{ id: "t1", title: "Operating Systems", done: 3, total: 10, line: "", lastActiveOn: null }], takeaways: [], days: [], hoursPerWeek: 4 },
		settings: { name: "Maya", bio: "", public: true, hide: ["lately"], hiddenTracks: [], sharedTakeaways: [], handle: "maya", avatar: "m4y4ok4f0r", links: [], argumentId: null, backdrop: "plain", showNote: false },
		show: SAMPLE_PROFILE,
		arguments: [
			{ id: "arg1", conclusion: "Switching between processes costs more than switching between threads." },
			{ id: "arg2", conclusion: "A lock needs the hardware under it." },
		],
		note: null,
		preview: null,
		url: "http://localhost:3040/u/maya",
	};
	const draw = (p: ProfilePage = base) => renderWithApi(<ProfileSection site="http://localhost:3040" />, (name) => (name === "profile" || name === "updateProfile" ? p : {}));

	it("lists the ten blocks with the new names, and the learner's tracks", async () => {
		draw();
		await screen.findByRole("switch", { name: /The numbers/ });
		for (const label of ["The numbers", "Days studied", "The shelf", "Knowledge graph", "Areas and topics", "In my own words", "Problems solved", "Papers read", "Tracks I wrote", "Lately"]) {
			expect(screen.getByRole("switch", { name: new RegExp(label) })).toBeTruthy();
		}
		expect(screen.getByRole("switch", { name: /Lately/ }).getAttribute("aria-checked")).toBe("false");
		expect(screen.getByRole("switch", { name: /Operating Systems/ })).toBeTruthy();
		expect(screen.queryByText("What I've covered")).toBeNull();
	});

	it("is grouped in four parts, in order, under the real address", async () => {
		draw();
		await screen.findByRole("switch", { name: /The numbers/ });
		const labels = [...document.querySelectorAll("[data-settings-group]")].map((g) => g.getAttribute("data-settings-group"));
		expect(labels).toEqual(["Your page", "Look", "What it shows", "The tutor's note"]);
		expect(document.body.textContent).toContain("localhost:3040/u/maya");
		expect(document.body.textContent).not.toMatch(/renfy\.app/);
		// Live: a way to the page at the top.
		expect(screen.getByRole("link", { name: "View your page" }).getAttribute("href")).toBe(base.url);
	});

	it("has no way to the page while it is private", async () => {
		draw({ ...base, url: null, settings: { ...base.settings, public: false } });
		await screen.findByRole("switch", { name: /The numbers/ });
		expect(screen.queryByRole("link", { name: "View your page" })).toBeNull();
	});

	it("lets the learner choose what their header sits on, saved at once", async () => {
		const { client } = draw();
		const group = await screen.findByRole("radiogroup", { name: "Header background" });
		expect(within(group).getAllByRole("radio").map((o) => o.getAttribute("aria-label"))).toEqual(["Nothing", "Sky paper", "Blue", "Glass"]);
		expect(within(group).getByRole("radio", { name: "Nothing" }).getAttribute("aria-checked")).toBe("true");
		expect(within(group).getByRole("radio", { name: "Blue" }).getAttribute("aria-checked")).toBe("false");
		fireEvent.click(within(group).getByRole("radio", { name: "Blue" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("updateProfile", expect.objectContaining({ body: { backdrop: "sky" } })));
	});

	it("marks the background the learner already chose", async () => {
		draw({ ...base, settings: { ...base.settings, backdrop: "glass" } });
		const group = await screen.findByRole("radiogroup", { name: "Header background" });
		expect(within(group).getByRole("radio", { name: "Glass" }).getAttribute("aria-checked")).toBe("true");
		expect(within(group).getByRole("radio", { name: "Nothing" }).getAttribute("aria-checked")).toBe("false");
	});

	it("saves a link, cleaned, with the rest of the form", async () => {
		const { client } = draw();
		const first = await screen.findByLabelText("Link 1");
		fireEvent.change(first, { target: { value: "github.com/maya" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("updateProfile", expect.objectContaining({ body: expect.objectContaining({ links: ["https://github.com/maya"] }) })));
	});

	it("flags a link that is not a web address, and does not send it", async () => {
		const { client } = draw();
		const first = await screen.findByLabelText("Link 1");
		fireEvent.change(first, { target: { value: "javascript:alert(1)" } });
		expect(screen.getByText("Use a full web address, like github.com/you")).toBeTruthy();
		expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
		expect(client.call).not.toHaveBeenCalledWith("updateProfile", expect.anything());
	});

	it("picks the argument to show, or none", async () => {
		const { client } = draw();
		const select = await screen.findByLabelText("Argument to show");
		expect(Array.from((select as HTMLSelectElement).options).map((o) => o.text)).toEqual(["None", "Switching between processes costs more than switching between threads.", "A lock needs the hardware under it."]);
		fireEvent.change(select, { target: { value: "arg2" } });
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("updateProfile", expect.objectContaining({ body: { argumentId: "arg2" } })));
	});

	it("changes the picture from Settings too", async () => {
		const { client } = draw();
		fireEvent.click(await screen.findByRole("button", { name: "Change picture" }));
		fireEvent.click(await screen.findByRole("button", { name: "Use picture 1" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("updateProfile", expect.objectContaining({ body: { avatar: expect.stringMatching(/^[a-z0-9]{6,16}$/) } })));
	});

	it("turns a block off at once", async () => {
		const { client } = draw();
		fireEvent.click(await screen.findByRole("switch", { name: /Days studied/ }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("updateProfile", expect.objectContaining({ body: { hiddenBlocks: ["lately", "days"] } })));
	});
});
