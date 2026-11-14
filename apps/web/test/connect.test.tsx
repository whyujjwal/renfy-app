import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiProvider } from "@renfy/client/react";
import type { ConnectDeviceView } from "@renfy/core/connect";
import { MyComputerSection } from "@/components/connect/my-computer-section";
import { lastSeenText, summarize } from "@renfy/core/connect-status";
import { setupCommands, tokenProblem } from "@/components/connect/model";
import { SECTIONS, sectionOf } from "@/components/settings/helpers";

afterEach(cleanup);

const NOW = new Date("2026-11-12T12:00:00Z");
const device = (over: Partial<ConnectDeviceView> = {}): ConnectDeviceView => ({
	id: "d1",
	name: "Home laptop",
	createdAt: "2026-11-01T00:00:00Z",
	lastUsedAt: "2026-11-12T11:57:00Z",
	online: true,
	providers: [{ id: "chatgpt", label: "ChatGPT", models: [{ id: "gpt-5", name: "GPT-5" }] }],
	...over,
});

describe("model", () => {
	it("words last seen plainly", () => {
		expect(lastSeenText(null, NOW)).toBe("Never");
		expect(lastSeenText("2026-11-12T11:59:40Z", NOW)).toBe("Just now");
		expect(lastSeenText("2026-11-12T11:57:00Z", NOW)).toBe("3m ago");
		expect(lastSeenText("2026-11-12T09:00:00Z", NOW)).toBe("3h ago");
		expect(lastSeenText("2026-11-11T11:00:00Z", NOW)).toBe("Yesterday");
		expect(lastSeenText("2026-11-05T12:00:00Z", NOW)).toBe("7 days ago");
	});
	it("summarises online computers only, and merges models", () => {
		const s = summarize([device(), device({ id: "d2", providers: [{ id: "chatgpt", label: "ChatGPT", models: [{ id: "gpt-6", name: "GPT-6" }] }] }), device({ id: "d3", online: false, providers: [{ id: "local", label: "Local", models: [{ id: "x", name: "x" }] }] })]);
		expect(s.online).toBe(true);
		expect(s.providers.map((p) => p.id)).toEqual(["chatgpt"]);
		expect(s.providers[0]!.models.map((m) => m.id)).toEqual(["gpt-5", "gpt-6"]);
		expect(summarize([device({ online: false })])).toMatchObject({ online: false, providers: [] });
		expect(summarize([])).toEqual({ online: false, lastSeen: null, providers: [] });
	});
	it("builds the commands and checks the name", () => {
		expect(setupCommands("https://renfy.app").pair).toBe("pnpm --filter @renfy/connect start pair --server https://renfy.app");
		expect(tokenProblem("  ")).not.toBeNull();
		expect(tokenProblem("x".repeat(41))).not.toBeNull();
		expect(tokenProblem("Home laptop")).toBeNull();
	});
	it("adds My computer to the settings sections", () => {
		const ids = SECTIONS.map((s) => s.id);
		expect(SECTIONS.find((s) => s.id === "computer")).toEqual({ id: "computer", label: "My computer" });
		// It sits right after Connections, with the other ways to bring your own AI.
		expect(ids.indexOf("computer")).toBe(ids.indexOf("connections") + 1);
		expect(sectionOf(["computer"])).toBe("computer");
	});
});

function mount(call: (name: string, o?: Record<string, unknown>) => unknown) {
	const client = { call: vi.fn(async (name: string, o?: Record<string, unknown>) => call(name, o)), streamTurn: vi.fn(), options: {} };
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<ApiProvider client={client as never}>
				<MyComputerSection site="http://localhost:3040" />
			</ApiProvider>
		</QueryClientProvider>,
	);
	return client;
}

describe("My computer", () => {
	it("explains what Connect does and never does", async () => {
		mount(() => []);
		expect(await screen.findByText(/It never runs commands, opens files or changes anything/i)).toBeTruthy();
		expect(screen.getByText(/works only while the program is running/i)).toBeTruthy();
	});

	it("shows an empty state with one action when nothing is paired", async () => {
		mount(() => []);
		expect(await screen.findByText("No computer paired")).toBeTruthy();
		expect(screen.getAllByRole("button", { name: "Create a device token" })).toHaveLength(1);
	});

	it("shows online, last seen, and the providers and models", async () => {
		mount(() => [device()]);
		expect(await screen.findByText("Online", { selector: "span" })).toBeTruthy();
		expect(screen.getByText("ChatGPT")).toBeTruthy();
		expect(screen.getByText("GPT-5")).toBeTruthy();
		expect(screen.getAllByText(/Last seen/).length).toBeGreaterThan(0);
	});

	it("says how to start it when offline", async () => {
		mount(() => [device({ online: false })]);
		expect(await screen.findByText("Offline", { selector: "span" })).toBeTruthy();
		expect(screen.getByText(/Start the program on your computer/)).toBeTruthy();
	});

	it("lists the setup steps with a copy button on each command", async () => {
		mount(() => []);
		await screen.findByText("Set it up");
		expect(screen.getByRole("heading", { name: "Install the program" })).toBeTruthy();
		expect(screen.getAllByRole("button", { name: /^Copy:/ })).toHaveLength(4);
		expect(screen.getByText("pnpm install")).toBeTruthy();
	});

	it("creates a token, shows it once, and never again", async () => {
		let devices: ConnectDeviceView[] = [];
		const client = mount((name) => {
			if (name === "connectDevices") return devices;
			if (name === "createConnectDevice") {
				devices = [device({ online: false, lastUsedAt: null, providers: [] })];
				return { device: devices[0], token: "rcn_SECRETTOKENVALUE" };
			}
		});
		fireEvent.click(await screen.findByRole("button", { name: "Create a device token" }));
		const dialog = await screen.findByRole("dialog");
		fireEvent.change(within(dialog).getByLabelText("Computer name"), { target: { value: "Home laptop" } });
		fireEvent.click(within(dialog).getByRole("button", { name: "Create token" }));
		expect(await screen.findByText("rcn_SECRETTOKENVALUE")).toBeTruthy();
		expect(screen.getByText(/You won't see this again/)).toBeTruthy();
		expect(client.call).toHaveBeenCalledWith("createConnectDevice", expect.objectContaining({ body: { name: "Home laptop" } }));
		fireEvent.click(screen.getByRole("button", { name: "I have copied it" }));
		await waitFor(() => expect(screen.queryByText("rcn_SECRETTOKENVALUE")).toBeNull());
		expect(await screen.findByText("Home laptop")).toBeTruthy();
		expect(document.body.textContent).not.toContain("rcn_SECRETTOKENVALUE");
	});

	it("asks for a name before it creates anything", async () => {
		const client = mount(() => []);
		fireEvent.click(await screen.findByRole("button", { name: "Create a device token" }));
		fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Create token" }));
		expect(await screen.findByText("Give this computer a name.")).toBeTruthy();
		expect(client.call).not.toHaveBeenCalledWith("createConnectDevice", expect.anything());
	});

	it("revokes only after a confirmation", async () => {
		let devices = [device()];
		const client = mount((name) => {
			if (name === "connectDevices") return devices;
			if (name === "revokeConnectDevice") {
				devices = [];
				return { ok: true };
			}
		});
		fireEvent.click(await screen.findByRole("button", { name: "Revoke Home laptop" }));
		const dialog = await screen.findByRole("dialog");
		expect(client.call).not.toHaveBeenCalledWith("revokeConnectDevice", expect.anything());
		fireEvent.click(within(dialog).getByRole("button", { name: "Revoke token" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("revokeConnectDevice", expect.objectContaining({ params: { id: "d1" } })));
		expect(await screen.findByText("No computer paired")).toBeTruthy();
	});

	it("says what to do when the list cannot load", async () => {
		mount(() => {
			throw new Error("boom");
		});
		expect(await screen.findByText("Your computers could not load")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
	});
});
