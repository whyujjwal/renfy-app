import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiProvider } from "@renfy/client/react";
import type { ApiClient } from "@renfy/client";
import type { ChatModelView, ChatUsageView, ConnectionsView, ModelEntry } from "@renfy/core/connections";
import type { ConnectDeviceView } from "@renfy/core/connect";
import { ConnectionsSection } from "@/components/settings/connections-section";
import { MyComputerSection } from "@/components/connect/my-computer-section";
import { ModelBar } from "@/components/models/model-bar";
import { usageLines } from "@/components/models/format";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
afterEach(cleanup);

const slots = { strong: null, cheap: null, vision: null, strongThinking: null, cacheStrong: "default", cacheCheap: "default", cacheVision: "default" } as const;
const openai = { id: "c1", provider: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", last4: "1234", models: ["gpt-4.1"], contextTokens: null, reasoning: false, createdAt: "2026-11-12T00:00:00Z" } as const;
const keyed = (id: string): ModelEntry => ({ connectionId: "c1", provider: "openai", connectionLabel: "OpenAI", id, name: id, contextWindow: 1_000_000, input: ["text", "image"], price: null, supportedLevels: ["off"] });
const pc = (id: string, name: string, offline: boolean, contextWindow = 400_000): ModelEntry => ({ connectionId: "computer:u1", provider: "computer", connectionLabel: "My computer", id, name, contextWindow, input: ["text"], price: null, supportedLevels: ["off"], offline });
const view = (over: Partial<ConnectionsView> = {}): ConnectionsView =>
	({ enabled: true, connections: [openai], computer: null, slots, search: null, models: [keyed("gpt-4.1")], ...over }) as unknown as ConnectionsView;
const online = (over: Partial<ConnectionsView> = {}) =>
	view({ computer: { connectionId: "computer:u1", paired: 1, online: true }, models: [keyed("gpt-4.1"), pc("chatgpt/gpt-5", "GPT-5 on ChatGPT", false), pc("local/llama3.2", "Llama 3.2 on Local model server", false, 32_000)], ...over });
const offline = (over: Partial<ConnectionsView> = {}) =>
	view({ computer: { connectionId: "computer:u1", paired: 1, online: false }, models: [keyed("gpt-4.1"), pc("chatgpt/gpt-5", "GPT-5 on ChatGPT", true)], ...over });

function harness(handlers: Record<string, (arg: { params?: Record<string, string>; body?: unknown }) => unknown>) {
	const call = vi.fn(async (name: string, arg: { params?: Record<string, string>; body?: unknown } = {}) => {
		const h = handlers[name];
		if (!h) throw new Error(`no handler for ${name}`);
		return h(arg);
	});
	const client = { call } as unknown as ApiClient;
	const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	const wrap = (ui: React.ReactNode) => (
		<QueryClientProvider client={qc}>
			<ApiProvider client={client}>{ui}</ApiProvider>
		</QueryClientProvider>
	);
	return { call, wrap };
}

describe("Connections: My computer", () => {
	it("does not list the computer among the keyed providers, and says whether it is running", async () => {
		const { wrap } = harness({ connections: () => online({ connections: [] }) });
		render(wrap(<ConnectionsSection />));
		expect(await screen.findByText("My computer is running. Its models are in the lists below.")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Test connection" })).toBeNull();
		expect(screen.queryByText(/Key ending in/)).toBeNull();
		expect(screen.queryByText("No provider yet. Add one below.")).toBeNull();
	});

	it("says calmly how to start the program when the computer is offline", async () => {
		const { wrap } = harness({ connections: () => offline() });
		render(wrap(<ConnectionsSection />));
		expect(await screen.findByText(/My computer is not running/)).toBeTruthy();
		expect(screen.getByText(/Start Renfy Connect on your computer/)).toBeTruthy();
		expect(screen.getByRole("link", { name: "Open My computer settings" }).getAttribute("href")).toBe("/settings/computer");
	});

	it("points to My computer when no computer is paired", async () => {
		const { wrap } = harness({ connections: () => view() });
		render(wrap(<ConnectionsSection />));
		const link = await screen.findByRole("link", { name: "Set up My computer" });
		expect(link.getAttribute("href")).toBe("/settings/computer");
		expect(screen.getByText(/ChatGPT, Copilot or Grok plan, Claude Code, or a local model/)).toBeTruthy();
	});

	it("lists its models under My computer in the Strong picker, named for the subscription", async () => {
		const { wrap, call } = harness({ connections: () => online(), saveModelSlots: () => online() });
		render(wrap(<ConnectionsSection />));
		fireEvent.click(await screen.findByRole("button", { name: "Strong model" }));
		const list = screen.getByRole("listbox");
		const headers = within(list).getAllByRole("presentation").map((h) => h.textContent);
		expect(headers).toEqual(["OpenAI", "My computer"]);
		fireEvent.click(within(list).getByRole("button", { name: /GPT-5 on ChatGPT/ }));
		await waitFor(() => expect(call).toHaveBeenCalledWith("saveModelSlots", expect.objectContaining({ body: { strong: { connectionId: "computer:u1", model: "chatgpt/gpt-5" } } })));
	});

	it("shows the chosen computer model by its name, with no thinking or caching rows it cannot use", async () => {
		const { wrap } = harness({ connections: () => online({ slots: { ...slots, strong: { connectionId: "computer:u1", model: "chatgpt/gpt-5" } } as never }) });
		render(wrap(<ConnectionsSection />));
		expect((await screen.findByRole("button", { name: "Strong model" })).textContent).toContain("GPT-5 on ChatGPT");
		expect(screen.queryByRole("button", { name: "Thinking level" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Strong caching" })).toBeNull();
	});

	it("marks a model whose computer is offline, and says what to do", async () => {
		const { wrap } = harness({ connections: () => offline() });
		render(wrap(<ConnectionsSection />));
		fireEvent.click(await screen.findByRole("button", { name: "Cheap model" }));
		const list = screen.getByRole("listbox");
		expect(within(list).getByText(/Offline\./)).toBeTruthy();
		expect(screen.getAllByText(/My computer is not running/).length).toBeGreaterThan(0);
		expect(within(screen.getByRole("listbox").parentElement as HTMLElement).getByRole("link", { name: "Open My computer settings" }).getAttribute("href")).toBe("/settings/computer");
	});

	it("keeps computer models out of the Vision picker, which needs pictures", async () => {
		const { wrap } = harness({ connections: () => online() });
		render(wrap(<ConnectionsSection />));
		fireEvent.click(await screen.findByRole("button", { name: "Vision model" }));
		expect(within(screen.getByRole("listbox")).queryByText(/GPT-5 on ChatGPT/)).toBeNull();
	});

	it("tells a learner on another plan that the tutor uses Renfy's Claude even with a computer paired", async () => {
		const { wrap } = harness({ connections: () => view({ enabled: false, connections: [], computer: { connectionId: "computer:u1", paired: 1, online: true }, models: [] }) });
		render(wrap(<ConnectionsSection />));
		expect(await screen.findByText("Use your own AI")).toBeTruthy();
		expect(screen.getByText(/My computer/)).toBeTruthy();
		expect(screen.getByText(/Other plans use Renfy's Claude, even when a computer is paired/)).toBeTruthy();
	});
});

describe("the model bar with My computer", () => {
	const usage: ChatUsageView = { calls: 1, inputTokens: 200, outputTokens: 40, cacheReadTokens: 0, lastContextTokens: 240, contextWindow: 400_000, usd: 0, partlyUnpriced: false };
	const chat = (over: Partial<ChatModelView> = {}): ChatModelView => ({ connectionId: "computer:u1", model: "chatgpt/gpt-5", thinking: null, own: true, pinned: true, supportedLevels: ["off"], contextTokens: 400_000, ...over });

	it("labels the chip with the model's name and groups the list under My computer", async () => {
		const { wrap, call } = harness({ chatModel: () => chat(), chatUsage: () => usage, connections: () => online(), saveChatModel: () => chat() });
		render(wrap(<ModelBar chatId="x" busy={false} />));
		const chip = await screen.findByRole("button", { name: "Model for this chat" });
		await waitFor(() => expect(chip.textContent).toContain("GPT-5 on ChatGPT"));
		expect(screen.queryByText(/not running/)).toBeNull();
		fireEvent.click(chip);
		const list = await screen.findByRole("listbox");
		expect(within(list).getAllByRole("presentation").map((h) => h.textContent)).toEqual(["OpenAI", "My computer"]);
		fireEvent.click(within(list).getByRole("button", { name: /Llama 3\.2 on Local model server/ }));
		await waitFor(() => expect(call).toHaveBeenCalledWith("saveChatModel", { params: { id: "x" }, body: { connectionId: "computer:u1", model: "local/llama3.2", thinking: null } }));
	});

	it("says in the bar that My computer is not running, with a way to fix it", async () => {
		const { wrap } = harness({ chatModel: () => chat(), chatUsage: () => usage, connections: () => offline() });
		render(wrap(<ModelBar chatId="x" busy={false} />));
		expect(await screen.findByText(/My computer is not running/)).toBeTruthy();
		expect(screen.getByRole("link", { name: "Open My computer settings" }).getAttribute("href")).toBe("/settings/computer");
	});

	it("does not call a chat on My computer free of charge by saying $0", () => {
		expect(usageLines(usage).spent).toBe("Nothing charged by Renfy in this chat");
		expect(usageLines({ ...usage, usd: 0.5 }).spent).toBe("$0.50 spent in this chat");
	});
});

describe("the My computer settings section", () => {
	const device = (over: Partial<ConnectDeviceView> = {}): ConnectDeviceView => ({
		id: "d1",
		name: "Home laptop",
		createdAt: "2026-11-01T00:00:00Z",
		lastUsedAt: "2026-11-12T11:57:00Z",
		online: true,
		providers: [{ id: "chatgpt", label: "ChatGPT", models: [{ id: "gpt-5", name: "GPT-5" }] }],
		...over,
	});

	it("tells the learner they can now pick the models in Connections, once a computer is online", async () => {
		const { wrap } = harness({ connectDevices: () => [device()], connections: () => online() });
		render(wrap(<MyComputerSection site="http://localhost:3040" />));
		expect(await screen.findByText(/Your computer is ready/)).toBeTruthy();
		expect(screen.getByRole("link", { name: "Choose its models in Connections" }).getAttribute("href")).toBe("/settings/connections");
	});

	it("says the tutor will not use it on a plan without Your own AI", async () => {
		const { wrap } = harness({ connectDevices: () => [device()], connections: () => online({ enabled: false }) });
		render(wrap(<MyComputerSection site="http://localhost:3040" />));
		expect(await screen.findByText(/Your plan uses Renfy's Claude, so the tutor does not use this computer/)).toBeTruthy();
		expect(screen.getByRole("link", { name: "See the plans" }).getAttribute("href")).toBe("/settings/billing");
		expect(screen.queryByRole("link", { name: "Choose its models in Connections" })).toBeNull();
	});

	it("shows neither message while the computer is offline, or when nothing is paired", async () => {
		const a = harness({ connectDevices: () => [device({ online: false })], connections: () => offline() });
		render(a.wrap(<MyComputerSection site="http://localhost:3040" />));
		await screen.findByText("Offline", { selector: "span" });
		expect(screen.queryByText(/Your computer is ready/)).toBeNull();
		cleanup();
		const b = harness({ connectDevices: () => [], connections: () => view() });
		render(b.wrap(<MyComputerSection site="http://localhost:3040" />));
		await screen.findByText("No computer paired");
		expect(screen.queryByText(/Your computer is ready/)).toBeNull();
	});

	it("still works when the plan cannot be read", async () => {
		const { wrap } = harness({
			connectDevices: () => [device()],
			connections: () => {
				throw new Error("boom");
			},
		});
		render(wrap(<MyComputerSection site="http://localhost:3040" />));
		expect(await screen.findByText("GPT-5")).toBeTruthy();
		expect(screen.queryByText(/Your computer is ready/)).toBeNull();
	});
});
