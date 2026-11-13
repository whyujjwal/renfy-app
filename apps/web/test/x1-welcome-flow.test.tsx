import { LIBRARY_ID } from "./ids";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { LibraryEntry } from "@renfy/core/course-library";
import { WelcomeFlow } from "@/components/welcome";
import { renderWithApi } from "./workspace-helpers";

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav, usePathname: () => "/welcome" }));
afterEach(() => {
	cleanup();
	nav.push.mockReset();
	nav.replace.mockReset();
});

const shelf: LibraryEntry[] = [{ id: LIBRARY_ID, title: "JavaScript", summary: "Learn JavaScript.", sections: 16, hours: 6, unit: "section" }];
const me = { onboarded: false, user: { name: "Maya" }, settings: {} };

async function toStepTwo() {
	fireEvent.click(await screen.findByTestId("welcome-continue"));
	fireEvent.click(await screen.findByTestId(`shelf-${LIBRARY_ID}`));
}

describe("the welcome, with the server", () => {
	it("adds the picked track once and goes to Tracks", async () => {
		const { client } = renderWithApi(<WelcomeFlow />, (name) => (name === "me" ? me : name === "library" ? shelf : name === "onboard" ? { trackId: "t1" } : {}));
		await toStepTwo();
		fireEvent.click(screen.getByTestId("welcome-finish"));
		await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/tracks"));
		expect(client.call).toHaveBeenCalledWith("onboard", expect.objectContaining({ body: expect.objectContaining({ libraryId: LIBRARY_ID, workoutMinutes: 30 }) }));
	});

	it("never adds the track twice: a retry after the track was added only moves on", async () => {
		// The track is added, then going on to Tracks fails once.
		nav.push.mockImplementationOnce(() => {
			throw new Error("navigation failed");
		});
		const { client } = renderWithApi(<WelcomeFlow />, (name) => (name === "me" ? me : name === "library" ? shelf : name === "onboard" ? { trackId: "t1" } : {}));
		await toStepTwo();
		fireEvent.click(screen.getByTestId("welcome-finish"));
		expect(await screen.findByRole("alert")).toBeTruthy();
		fireEvent.click(screen.getByTestId("welcome-finish"));
		await waitFor(() => expect(nav.push).toHaveBeenCalledTimes(2));
		expect(nav.push).toHaveBeenLastCalledWith("/tracks");
		expect(client.call.mock.calls.filter(([name]) => name === "onboard")).toHaveLength(1);
	});

	it("tries the onboarding call again when it was the call that failed", async () => {
		let tries = 0;
		const { client } = renderWithApi(<WelcomeFlow />, (name) => {
			if (name === "me") return me;
			if (name === "library") return shelf;
			if (name === "onboard") {
				tries += 1;
				if (tries === 1) throw new Error("offline");
				return { trackId: "t1" };
			}
			return {};
		});
		await toStepTwo();
		fireEvent.click(screen.getByTestId("welcome-finish"));
		expect(await screen.findByRole("alert")).toBeTruthy();
		fireEvent.click(screen.getByTestId("welcome-finish"));
		await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/tracks"));
		expect(client.call.mock.calls.filter(([name]) => name === "onboard")).toHaveLength(2);
	});
});
