import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ProfilePage } from "@renfy/core/contract";
import { PROFILE_BLOCKS } from "@renfy/core/profile";
import { ProfileView } from "@/components/profile/profile-view";
import { EMPTY_SAMPLE, SAMPLE_PROFILE } from "@/components/profile/sample";
import { TopBarProvider } from "@/components/shell/top-bar";
import { renderWithApi } from "./workspace-helpers";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
afterEach(cleanup);

const TODAY = SAMPLE_PROFILE.builtOn;

const page = (extra: Partial<ProfilePage> = {}, settings: Partial<ProfilePage["settings"]> = {}): ProfilePage => ({
	view: { builtOn: TODAY, since: "2026-01", topics: [], calibration: null, calibrationHint: null, tracks: [], takeaways: [], days: [], hoursPerWeek: 4 },
	settings: { name: "Maya Okafor", bio: "", public: true, hide: [], hiddenTracks: [], sharedTakeaways: [], handle: "maya", avatar: "m4y4ok4f0r", links: [], argumentId: null, backdrop: "plain", showNote: false, ...settings },
	show: SAMPLE_PROFILE,
	arguments: [],
	note: null,
	preview: SAMPLE_PROFILE,
	url: "http://localhost:3040/u/maya",
	...extra,
});

function draw(p: ProfilePage) {
	return renderWithApi(
		<TopBarProvider>
			<ProfileView />
		</TopBarProvider>,
		(name) => (name === "profile" || name === "updateProfile" ? p : name === "me" ? { user: { name: "Maya" } } : {}),
	);
}

describe("the profile page", () => {
	it("is the public page with an owner bar: the address, Copy, a way to edit, and the page itself", async () => {
		const { container } = draw(page());
		expect(await screen.findByText("Your page, as others see it")).toBeTruthy();
		expect(screen.getByText("Public")).toBeTruthy();
		expect(screen.getByText("localhost:3040/u/maya")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
		expect(screen.getByRole("link", { name: "Edit name and bio" }).getAttribute("href")).toBe("/settings/profile");
		// The hero and the sections of the public page.
		expect(screen.getByRole("heading", { level: 1, name: "Maya Okafor" })).toBeTruthy();
		for (const h of ["Days studied", "The shelf", "What I know", "In my own words", "Work", "Lately"]) expect(screen.getByRole("heading", { name: h })).toBeTruthy();
		// The old page is gone.
		expect(screen.queryByRole("heading", { name: "What I've covered" })).toBeNull();
		expect(screen.queryByRole("heading", { name: "My map" })).toBeNull();
		expect(container.textContent).not.toMatch(/streak|in a row|showed up|weekly goal/i);
	});

	it("has one switch for each block, and turning one off saves at once", async () => {
		const { client } = draw(page());
		await screen.findByText("Your page, as others see it");
		const switches = screen.getAllByRole("switch");
		expect(switches).toHaveLength(PROFILE_BLOCKS.length);
		expect(switches.map((s) => s.textContent)).toEqual(["The numbers", "Days studied", "The shelf", "Knowledge graph", "Areas and topics", "In my own words", "Problems solved", "Papers read", "Tracks I wrote", "Lately"]);
		expect(switches.every((s) => s.getAttribute("aria-checked") === "true")).toBe(true);
		fireEvent.click(screen.getByRole("switch", { name: "Days studied" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("updateProfile", expect.objectContaining({ body: { hiddenBlocks: ["days"] } })));
	});

	it("shows a block's switch even when that block has nothing in it", async () => {
		draw(page({ show: EMPTY_SAMPLE }, { hide: ["lately"] }));
		await screen.findByText("Your page, as others see it");
		expect(screen.getAllByRole("switch")).toHaveLength(PROFILE_BLOCKS.length);
		expect(screen.getByRole("switch", { name: "Lately" }).getAttribute("aria-checked")).toBe("false");
		expect(screen.getByRole("heading", { name: "Nothing to show yet" })).toBeTruthy();
		expect(screen.getByRole("link", { name: "Go to your tracks" })).toBeTruthy();
	});

	it("says nobody can see it while private, with no address to copy", async () => {
		draw(page({ url: null }, { public: false }));
		await screen.findByText("Your page, as others see it");
		expect(screen.getByText("Private")).toBeTruthy();
		expect(screen.getByText("Nobody else can see this. Turn on your public page in Settings to share it.")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Copy" })).toBeNull();
	});

	it("changes the picture: eight to choose from, more on request, and the one picked is saved", async () => {
		const { client } = draw(page());
		await screen.findByText("Your page, as others see it");
		fireEvent.click(screen.getByRole("button", { name: "Change picture" }));
		const dialog = await screen.findByRole("dialog", { name: "Choose a picture" });
		expect(within(dialog).getAllByRole("button", { name: /^Use picture/ })).toHaveLength(8);
		fireEvent.click(within(dialog).getByRole("button", { name: "Show more" }));
		expect(within(dialog).getAllByRole("button", { name: /^Use picture/ })).toHaveLength(16);
		fireEvent.click(within(dialog).getByRole("button", { name: "Use picture 3" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		const call = client.call.mock.calls.find((c) => c[0] === "updateProfile")!;
		expect((call[1] as { body: { avatar: string } }).body.avatar).toMatch(/^[a-z0-9]{6,16}$/);
	});

	it("says so when the page cannot load", async () => {
		renderWithApi(
			<TopBarProvider>
				<ProfileView />
			</TopBarProvider>,
			(name) => {
				if (name === "profile") throw new Error("down");
				return {};
			},
		);
		expect(await screen.findByRole("heading", { name: "Your profile could not load" })).toBeTruthy();
	});
});
