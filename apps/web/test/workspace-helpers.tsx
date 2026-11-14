import { vi } from "vitest";
import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiProvider } from "@renfy/client/react";
import { DEFAULT_APPEARANCE } from "@renfy/core/appearance";
import type { WorkspacePrefs } from "@renfy/core/workspace";

export const PREFS: WorkspacePrefs = { keymap: {}, appearance: DEFAULT_APPEARANCE, dictationLanguage: "en" };

type Call = { params?: Record<string, string>; body?: unknown; query?: Record<string, unknown> };

/** What the server returns for GET /chats?track=...: a track's id, "free" for no track, or everything. */
export function chatsFor<T extends { trackId: string | null }>(rows: readonly T[], o?: Call): T[] {
	const asked = o?.query?.track;
	return rows.filter((r) => asked === undefined || (asked === "free" ? r.trackId === null : r.trackId === asked));
}
type Handler = (name: string, o?: Call) => unknown;

/** Render with a fake API client: `handler` answers each endpoint call. */
export function renderWithApi(ui: ReactNode, handler: Handler) {
	const client = { call: vi.fn(async (name: string, o?: Call) => handler(name, o)), streamTurn: vi.fn(), options: {} };
	const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	const out = render(
		<QueryClientProvider client={qc}>
			<ApiProvider client={client as never}>{ui}</ApiProvider>
		</QueryClientProvider>,
	);
	return { client, qc, ...out };
}
