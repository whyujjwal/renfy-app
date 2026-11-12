import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { PageTitle, TopBarProvider } from "@/components/shell/top-bar";

vi.mock("next/navigation", () => ({ usePathname: () => "/chat/c1" }));

afterEach(() => {
	cleanup();
	window.history.replaceState({}, "", "/");
});

const page = (title: string | null) => (
	<TopBarProvider>
		<PageTitle title={title} />
	</TopBarProvider>
);

/**
 * A session or a track names the browser tab, so several open tabs, the history and bookmarks
 * can be told apart. Every session used to be "Session - Renfy".
 */
describe("the browser tab's name", () => {
	it("is the session's or track's own name while that page is open", () => {
		document.title = "Session - Renfy";
		const view = render(page("The event loop"));
		expect(document.title).toBe("The event loop - Renfy");
		view.rerender(page("The event loop, renamed"));
		expect(document.title).toBe("The event loop, renamed - Renfy");
	});

	it("goes back to the section's name when the page closes or has no name yet", () => {
		document.title = "Session - Renfy";
		const view = render(page("The event loop"));
		view.rerender(page(null));
		expect(document.title).toBe("Session - Renfy");
		view.rerender(page("Promises"));
		view.unmount();
		expect(document.title).toBe("Session - Renfy");
	});

	it("keeps its name when the app writes the section's name again while the page is open", async () => {
		// With the session already loaded, its name is known before the page's own metadata arrives,
		// and the metadata then put "Session - Renfy" back.
		window.history.replaceState({}, "", "/chat/c1");
		document.title = "Today - Renfy";
		const view = render(page("The event loop"));
		expect(document.title).toBe("The event loop - Renfy");
		document.title = "Session - Renfy";
		await waitFor(() => expect(document.title).toBe("The event loop - Renfy"));
		// And closing the page puts back the newest section name, not the one from the page before.
		view.unmount();
		expect(document.title).toBe("Session - Renfy");
	});

	it("leaves the name alone once the app has named the next page", async () => {
		window.history.replaceState({}, "", "/chat/c1");
		document.title = "Session - Renfy";
		const view = render(page("The event loop"));
		// The learner moved to Today, and the app set that page's name before this one finished closing.
		window.history.pushState({}, "", "/today");
		document.title = "Today - Renfy";
		await new Promise((r) => setTimeout(r, 20));
		expect(document.title).toBe("Today - Renfy");
		view.unmount();
		expect(document.title).toBe("Today - Renfy");
	});
});
