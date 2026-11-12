import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiProvider } from "@renfy/client/react";
import type { ApiClient } from "@renfy/client";
import type { ChatModelView, ChatUsageView, ConnectionsView } from "@renfy/core/connections";
import { ConnectionsSection } from "@/components/settings/connections-section";
import { ModelBar } from "@/components/models/model-bar";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
afterEach(cleanup);

const slots = { strong: null, cheap: null, vision: null, strongThinking: null, cacheStrong: "default", cacheCheap: "default", cacheVision: "default" } as const;
const openai = { id: "c1", provider: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", last4: "1234", models: ["gpt-4.1", "o4-mini"], contextTokens: null, reasoning: false, createdAt: "2026-11-12T00:00:00Z" } as const;
const entry = (id: string, levels: string[]) => ({ connectionId: "c1", provider: "openai", connectionLabel: "OpenAI", id, name: id, contextWindow: 1_000_000, input: ["text", "image"], price: null, supportedLevels: levels });
const view = (over: Partial<ConnectionsView> = {}): ConnectionsView =>
	({ enabled: true, connections: [openai], slots, search: null, models: [entry("gpt-4.1", ["off"]), entry("o4-mini", ["low", "medium", "high"])], ...over }) as unknown as ConnectionsView;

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

describe("Connections settings", () => {
	it("points a learner on a Renfy plan to the Your own AI plan and shows no key fields", async () => {
		const { wrap } = harness({ connections: () => view({ enabled: false, connections: [], models: [] }) });
		render(wrap(<ConnectionsSection />));
		expect(await screen.findByText("Use your own AI")).toBeTruthy();
		expect(screen.getByRole("link", { name: "See the plans" }).getAttribute("href")).toBe("/settings/billing");
		expect(screen.queryByLabelText("Key")).toBeNull();
	});

	it("shows saved keys as dots and the last four characters only, and tests a connection", async () => {
		const { wrap, call } = harness({ connections: () => view(), testConnection: () => ({ ok: true, message: "Connected. 2 models found.", models: ["gpt-4.1"] }) });
		render(wrap(<ConnectionsSection />));
		expect(await screen.findByText("••••1234")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Test connection" }));
		expect(await screen.findByText("Connected. 2 models found.")).toBeTruthy();
		expect(call).toHaveBeenCalledWith("testConnection", expect.objectContaining({ params: { id: "c1" } }));
	});

	it("asks before removing a connection", async () => {
		const { wrap, call } = harness({ connections: () => view(), deleteConnection: () => ({ ok: true }) });
		render(wrap(<ConnectionsSection />));
		fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
		expect(screen.getByRole("dialog")).toBeTruthy();
		expect(call).not.toHaveBeenCalledWith("deleteConnection", expect.anything());
		fireEvent.click(screen.getByRole("button", { name: "Remove OpenAI" }));
		await waitFor(() => expect(call).toHaveBeenCalledWith("deleteConnection", expect.objectContaining({ params: { id: "c1" } })));
	});

	it("adds a provider from the searchable list, then saves and tests it", async () => {
		const { wrap, call } = harness({
			connections: () => view({ connections: [], models: [] }),
			addConnection: () => ({ ...openai, id: "c9", provider: "groq", label: "Groq", last4: "9999" }),
			testConnection: () => ({ ok: true, message: "Connected.", models: [] }),
		});
		render(wrap(<ConnectionsSection />));
		fireEvent.click(await screen.findByRole("button", { name: "Add a provider" }));
		fireEvent.change(screen.getByLabelText("Search providers"), { target: { value: "gro" } });
		fireEvent.click(screen.getByRole("button", { name: "Groq" }));
		fireEvent.change(screen.getByLabelText("Key"), { target: { value: "gsk_secret_9999" } });
		fireEvent.click(screen.getByRole("button", { name: "Save and test" }));
		await waitFor(() => expect(call).toHaveBeenCalledWith("addConnection", expect.objectContaining({ body: { provider: "groq", apiKey: "gsk_secret_9999" } })));
		await waitFor(() => expect(call).toHaveBeenCalledWith("testConnection", expect.anything()));
	});

	it("offers every provider the owner named", async () => {
		const { wrap } = harness({ connections: () => view({ connections: [], models: [] }) });
		render(wrap(<ConnectionsSection />));
		fireEvent.click(await screen.findByRole("button", { name: "Add a provider" }));
		for (const name of ["Anthropic", "OpenAI", "Google Gemini", "xAI", "OpenRouter", "Groq", "DeepSeek", "Mistral", "Together", "Fireworks", "Cerebras", "Custom endpoint"]) {
			expect(screen.getByRole("button", { name }), name).toBeTruthy();
		}
	});

	it("picks a Strong model and offers only the thinking levels that model has", async () => {
		const state = { v: view({ slots: { ...slots, strong: { connectionId: "c1", model: "o4-mini" } } as never }) };
		const { wrap, call } = harness({ connections: () => state.v, saveModelSlots: () => state.v });
		render(wrap(<ConnectionsSection />));
		fireEvent.click(await screen.findByRole("button", { name: "Thinking level" }));
		expect(screen.getByRole("button", { name: /^Low/ })).toBeTruthy();
		expect(screen.queryByRole("button", { name: /^Off/ })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /^High/ }));
		await waitFor(() => expect(call).toHaveBeenCalledWith("saveModelSlots", expect.objectContaining({ body: { strongThinking: "high" } })));
	});

	it("keeps a marked spot for the speech key", async () => {
		const { wrap } = harness({ connections: () => view() });
		render(wrap(<ConnectionsSection />));
		expect(await screen.findByTestId("speech-key-slot")).toBeTruthy();
	});
});

describe("the model bar under the message box", () => {
	const usage: ChatUsageView = { calls: 1, inputTokens: 200, outputTokens: 40, cacheReadTokens: 0, lastContextTokens: 240, contextWindow: 1_000_000, usd: null, partlyUnpriced: true };
	const chatModel = (over: Partial<ChatModelView> = {}): ChatModelView => ({ connectionId: "c1", model: "o4-mini", thinking: "medium", own: true, pinned: false, supportedLevels: ["low", "medium", "high"], contextTokens: 1_000_000, ...over });

	it("shows nothing to a learner on a Renfy plan", async () => {
		const { wrap, call } = harness({ chatModel: () => chatModel({ own: false, connectionId: null, model: null }) });
		const { container } = render(wrap(<ModelBar chatId="x" busy={false} />));
		await waitFor(() => expect(call).toHaveBeenCalledWith("chatModel", expect.anything()));
		expect(container.textContent).toBe("");
	});

	it("shows the model and thinking chips and the meter, with tokens when there is no price", async () => {
		const { wrap } = harness({ chatModel: () => chatModel(), chatUsage: () => usage, connections: () => view() });
		render(wrap(<ModelBar chatId="x" busy={false} />));
		expect(await screen.findByRole("button", { name: "Model for this chat" })).toBeTruthy();
		expect(screen.getByRole("button", { name: "Thinking level" }).textContent).toContain("medium");
		expect(await screen.findByText("240 of 1M read")).toBeTruthy();
		expect(screen.getByText("200 in, 40 out. Price not known")).toBeTruthy();
	});

	it("sets this chat's model from the picker", async () => {
		const { wrap, call } = harness({ chatModel: () => chatModel(), chatUsage: () => usage, connections: () => view(), saveChatModel: () => chatModel({ model: "gpt-4.1", pinned: true }) });
		render(wrap(<ModelBar chatId="x" busy={false} />));
		fireEvent.click(await screen.findByRole("button", { name: "Model for this chat" }));
		fireEvent.click(await screen.findByRole("button", { name: /gpt-4\.1/ }));
		await waitFor(() => expect(call).toHaveBeenCalledWith("saveChatModel", { params: { id: "x" }, body: { connectionId: "c1", model: "gpt-4.1", thinking: "medium" } }));
	});

	it("locks the chips while the tutor is answering", async () => {
		const { wrap } = harness({ chatModel: () => chatModel(), chatUsage: () => usage, connections: () => view() });
		render(wrap(<ModelBar chatId="x" busy />));
		expect((await screen.findByRole("button", { name: "Model for this chat" }) as HTMLButtonElement).disabled).toBe(true);
	});
});

describe("Connections for a learner on Renfy's free tutoring", () => {
	it("shows the key fields and never mentions a plan", async () => {
		const { wrap } = harness({ connections: () => view({ connections: [], models: [] }) });
		const { container } = render(wrap(<ConnectionsSection />));
		expect(await screen.findByText("Providers")).toBeTruthy();
		expect(screen.queryByText("Use your own AI")).toBeNull();
		expect(container.textContent).not.toMatch(/your own ai plan|see the plans|billing/i);
	});
});
