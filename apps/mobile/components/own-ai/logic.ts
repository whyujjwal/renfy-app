import { PROVIDER_PRESETS, orderModels, modelName, type ConnectionBody, type ConnectionsView, type ConnectionView, type ModelEntry, type ModelSlot, type ProviderId, type ProviderPreset, type SlotsBody, type TestConnectionResult } from "@renfy/core/connections";
import type { ConnectDeviceView } from "@renfy/core/connect";
import { lastSeenText } from "@renfy/core/connect-status";

export const OWN_AI_INTRO = "Run the tutor on a key from a provider you use, or on the AI on your own computer. Renfy keeps keys private and shows only the last four characters.";
export const NOT_ON_PLAN =
	"On the Your own AI plan the tutor runs on the models you choose: a key from any provider, or the AI on your own computer through My computer. Renfy puts no limit on your use. Other plans use Renfy's Claude, even when a computer is paired.";
export const PAIR_LINE = "Pairing is done from your computer. On your computer, open Settings on renfy.app, choose My computer, and follow the steps there.";
export const MODELS_INTRO = "Strong teaches your sessions. Cheap helps with quick jobs.";
export const REMOVE_BODY = "Renfy forgets the key. Any model you picked from it is cleared, and chats that used it go back to your saved models.";
export const COMPUTER_OFFLINE = "My computer is not running, so its models will not answer. Start Renfy Connect on your computer.";

/** Whether the learner can use their own AI now. The server decides, from the plan, or from free mode where everyone can. */
export const ownAiOpen = (view: Pick<ConnectionsView, "enabled">) => view.enabled;

export const keyLine = (last4: string) => `Key ending in ${last4}`;

export function providerRows(list: readonly ConnectionView[]): Array<{ id: string; title: string; detail: string }> {
	return list.map((c) => ({ id: c.id, title: c.label, detail: c.provider === "custom" ? `${c.baseUrl}. ${keyLine(c.last4)}` : keyLine(c.last4) }));
}

/** Providers not saved yet. A custom endpoint can be added more than once. */
export function providerOptions(saved: readonly Pick<ConnectionView, "provider">[]): ProviderPreset[] {
	const have = new Set(saved.map((c) => c.provider));
	return PROVIDER_PRESETS.filter((p) => p.id === "custom" || !have.has(p.id));
}

export interface AddFields {
	key: string;
	label: string;
	baseUrl: string;
	models: string;
}

/** What is wrong with the form, in words, or null when it can be saved. */
export function addError(provider: ProviderId, f: AddFields): string | null {
	if (f.key.trim().length < 8) return "Paste the whole key. It should be at least 8 characters.";
	if (provider !== "custom") return null;
	if (!f.label.trim()) return "Give this endpoint a name.";
	if (!f.baseUrl.trim()) return "Write the address of your endpoint, such as https://example.com/v1.";
	if (!/^https:\/\//i.test(f.baseUrl.trim())) return "The address must start with https://.";
	return null;
}

export function addBody(provider: ProviderId, f: AddFields): ConnectionBody {
	if (provider !== "custom") return { provider, apiKey: f.key.trim() };
	const models = f.models.split(/[\s,]+/).filter(Boolean);
	return { provider, apiKey: f.key.trim(), label: f.label.trim(), baseUrl: f.baseUrl.trim(), ...(models.length ? { models } : {}) };
}

export const testLine = (r: TestConnectionResult) => r.message;

export const SLOTS: ReadonlyArray<{ slot: Extract<ModelSlot, "strong" | "cheap">; label: string; help: string }> = [
	{ slot: "strong", label: "Strong", help: "The main model for your sessions." },
	{ slot: "cheap", label: "Cheap", help: "The helper that grades reviews and does quick jobs." },
];

export function slotLabel(view: Pick<ConnectionsView, "slots" | "models">, slot: "strong" | "cheap"): string {
	const pick = view.slots[slot];
	return pick ? modelName(view.models, pick.connectionId, pick.model) : "Choose a model";
}

export function slotOptions(view: Pick<ConnectionsView, "models">): Array<{ label: string; models: ModelEntry[] }> {
	const groups = new Map<string, { label: string; models: ModelEntry[] }>();
	for (const m of orderModels(view.models)) {
		const g = groups.get(m.connectionId) ?? { label: m.connectionLabel, models: [] };
		g.models.push(m);
		groups.set(m.connectionId, g);
	}
	return [...groups.values()];
}

export function slotBody(slot: "strong" | "cheap", pick: { connectionId: string; model: string } | null): SlotsBody {
	return { [slot]: pick } as SlotsBody;
}

export interface ComputerCard {
	state: "none" | "off" | "on";
	chip: string | null;
	line: string;
}

/** My computer has no key. This says whether it is set up, and whether the program is running. */
export function computerCard(view: Pick<ConnectionsView, "computer" | "models">): ComputerCard {
	const c = view.computer;
	if (!c) return { state: "none", chip: null, line: "Use your ChatGPT, Copilot or Grok plan, Claude Code, or a local model by pairing your computer." };
	if (!c.online) return { state: "off", chip: "Not running", line: COMPUTER_OFFLINE };
	const count = view.models.filter((m) => m.connectionId === c.connectionId).length;
	return { state: "on", chip: "Running", line: count > 0 ? "My computer is running. Its models are in the lists above." : "My computer is running, but it offers no models yet. Sign in to a provider on your computer." };
}

export function deviceRows(devices: readonly ConnectDeviceView[], now: Date): Array<{ id: string; title: string; detail: string }> {
	return devices.map((d) => ({ id: d.id, title: d.name, detail: `${d.online ? "Running" : "Not running"}. Last seen ${lastSeenText(d.lastUsedAt, now).toLowerCase()}.` }));
}
