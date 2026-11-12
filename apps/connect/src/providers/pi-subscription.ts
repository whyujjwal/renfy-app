/**
 * GitHub Copilot and xAI Grok subscription sign-ins, through pi-ai (MIT), the way LearnHarness does it
 * (electron/subscriptions.cjs and src/agent/subscription-stream.ts). The sign-in is kept in an owner-only
 * file on this computer and is never sent to Renfy. Requests are made with pi-ai's own provider code.
 */
import * as path from "node:path";
import type { Api, AssistantMessageEvent, Model, Provider as PiProvider } from "@earendil-works/pi-ai";
import type { ConnectEvent, ConnectModelRequest } from "@renfy/core/connect";
import { readPrivateJson, removeFile, writePrivateJson } from "../files.ts";
import { piEvents, toPiContext } from "./pi-context.ts";
import type { Provider, ProviderStatus } from "./types.ts";

type PiId = "github-copilot" | "xai";
const APIS = new Set(["openai-responses", "openai-completions", "anthropic-messages"]);

/** The slice of pi-ai used here. Tests pass a fake. */
export interface PiSdk {
	createModels(options?: unknown): {
		setProvider(p: PiProvider): void;
		login(id: string, type: "oauth", interaction: unknown, options?: unknown): Promise<unknown>;
		getAuth(model: Model<Api>): Promise<{ auth: { apiKey?: string; headers?: Record<string, string | null>; baseUrl?: string } } | undefined>;
		logout(id: string): Promise<void>;
	};
	normalizeContext(c: unknown): unknown;
	githubCopilotProvider(): PiProvider;
	xaiProvider(): PiProvider;
}

export async function loadPiSdk(): Promise<PiSdk> {
	const [core, copilot, xai] = await Promise.all([import("@earendil-works/pi-ai"), import("@earendil-works/pi-ai/providers/github-copilot"), import("@earendil-works/pi-ai/providers/xai")]);
	return { createModels: core.createModels as never, normalizeContext: core.normalizeContext as never, githubCopilotProvider: copilot.githubCopilotProvider as never, xaiProvider: xai.xaiProvider as never };
}

interface Cred {
	type: "oauth";
	access: string;
	refresh: string;
	expires: number;
	enterpriseUrl?: string;
	availableModelIds?: string[];
	[k: string]: unknown;
}
const nonempty = (v: unknown): v is string => typeof v === "string" && v.length > 0 && !/[\x00-\x20\x7f]/.test(v);
function validCredential(c: unknown): c is Cred {
	const x = c as Cred | undefined;
	return !!x && x.type === "oauth" && nonempty(x.access) && nonempty(x.refresh) && Number.isFinite(x.expires) && x.expires >= 0;
}

/** The request goes only to the provider's own address. Same rule as LearnHarness's validEndpoint. */
export function validEndpoint(id: PiId, auth: { apiKey?: string; headers?: Record<string, string | null>; baseUrl?: string } | undefined, cred: Cred | undefined): boolean {
	const hasAuth = !!auth && ((typeof auth.apiKey === "string" && auth.apiKey.length > 0) || Object.entries(auth.headers ?? {}).some(([k, v]) => ["authorization", "x-api-key", "api-key"].includes(k.toLowerCase()) && typeof v === "string" && v.trim()));
	if (!hasAuth) return false;
	const value = auth!.baseUrl ?? (id === "xai" ? "https://api.x.ai/v1" : "https://api.individual.githubcopilot.com");
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		return false;
	}
	if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return false;
	if (id === "xai") return url.origin === "https://api.x.ai" && url.pathname.replace(/\/$/, "") === "/v1";
	const domain = cred?.enterpriseUrl;
	return url.pathname === "/" && (!url.port || url.port === "443") && (url.hostname.endsWith(".githubcopilot.com") || (!!domain && (url.hostname === domain || url.hostname.endsWith(`.${domain}`))));
}

export interface SignInIO {
	/** Show where to go and, for a device code, what to type. */
	show(info: { url: string; code?: string }): void;
	/** Answer a question the provider asks during sign-in. */
	ask?(question: { message: string; options?: Array<{ id: string; label?: string }> }): Promise<string>;
}

export function piSubscriptionProvider(o: { id: "copilot" | "grok"; dir: string; sdk?: PiSdk; loadSdk?: () => Promise<PiSdk> }): Provider & {
	login(io: SignInIO, signal?: AbortSignal): Promise<void>;
	logout(): Promise<void>;
} {
	const piId: PiId = o.id === "copilot" ? "github-copilot" : "xai";
	const label = o.id === "copilot" ? "GitHub Copilot" : "Grok";
	const file = path.join(o.dir, `${piId}-credentials.json`);
	let secrets: string[] = [];
	let sdkP: Promise<PiSdk> | null = o.sdk ? Promise.resolve(o.sdk) : null;
	const sdk = () => (sdkP ??= (o.loadSdk ?? loadPiSdk)());

	const readCred = async (): Promise<Cred | undefined> => {
		const s = await readPrivateJson<{ version: 1; credential?: unknown }>(file);
		return s && validCredential(s.credential) ? s.credential : undefined;
	};
	let current: Cred | undefined;
	const store = {
		read: async (id: string) => (id === piId ? ((current ??= await readCred()) ?? undefined) : undefined),
		list: async () => ((current ??= await readCred()) ? [{ providerId: piId, type: "oauth" as const }] : []),
		modify: async (id: string, fn: (c: Cred | undefined) => Promise<Cred | undefined>) => {
			if (id !== piId) throw new Error("unavailable");
			current ??= await readCred();
			const next = await fn(current);
			if (next !== undefined && JSON.stringify(next) !== JSON.stringify(current)) {
				if (!validCredential(next)) throw new Error("storage");
				await writePrivateJson(file, { version: 1, credential: next });
				current = next;
			}
			return current;
		},
		delete: async (id: string) => {
			if (id === piId) {
				await removeFile(file);
				current = undefined;
			}
		},
	};

	async function setup() {
		const s = await sdk();
		const native = piId === "github-copilot" ? s.githubCopilotProvider() : s.xaiProvider();
		// Only the sign-in method. No API-key method exists here, so an ambient key can never become a fallback.
		const provider = { ...native, auth: { oauth: (native as never as { auth: { oauth: unknown } }).auth.oauth } } as unknown as PiProvider & { auth: { oauth: { toAuth(c: unknown): Promise<never> } } };
		const models = s.createModels({ credentials: store });
		models.setProvider(provider);
		return { s, provider, models };
	}

	async function catalog(provider: PiProvider, cred: Cred | undefined): Promise<Array<Model<Api>>> {
		if (!cred) return [];
		let list = provider.getModels().filter((m) => APIS.has(m.api)) as Array<Model<Api>>;
		if (piId === "github-copilot") {
			if (!Array.isArray(cred.availableModelIds)) return [];
			if (provider.filterModels) list = [...provider.filterModels(list as never, cred as never)] as Array<Model<Api>>;
		}
		return list;
	}

	return {
		id: o.id,
		label,
		secrets: () => secrets,
		async status(): Promise<ProviderStatus> {
			try {
				const c = (current ??= await readCred());
				return c ? { signedIn: true, detail: "Signed in." } : { signedIn: false, detail: `Not signed in. Run "renfy-connect login ${o.id}".` };
			} catch {
				return { signedIn: false, detail: `The saved sign-in could not be read. Run "renfy-connect logout ${o.id}", then sign in again.` };
			}
		},
		async models() {
			try {
				const { provider } = await setup();
				return (await catalog(provider, await store.read(piId))).map((m) => ({ id: m.id, name: m.name }));
			} catch {
				return [];
			}
		},
		async *stream(req: ConnectModelRequest, signal: AbortSignal): AsyncGenerator<ConnectEvent> {
			const { s, provider, models } = await setup();
			const cred = await store.read(piId);
			const model = (await catalog(provider, cred)).find((m) => m.id === req.model);
			if (!cred || !model) {
				yield { type: "error", message: `${label} does not offer that model on this computer. Choose another.` };
				return;
			}
			const resolved = await models.getAuth(model).catch(() => undefined);
			if (!validEndpoint(piId, resolved?.auth, (await store.read(piId)) as Cred)) {
				yield { type: "error", message: `${label} did not accept the sign-in. Run "renfy-connect login ${o.id}" again.` };
				return;
			}
			const auth = resolved!.auth;
			secrets = [auth.apiKey ?? "", ...Object.values(auth.headers ?? {}).map((v) => v ?? "")].filter(Boolean);
			const context = s.normalizeContext(toPiContext(req, model));
			const source = provider.streamSimple({ ...model, ...(auth.baseUrl ? { baseUrl: auth.baseUrl } : {}) } as never, context as never, {
				apiKey: auth.apiKey,
				headers: auth.headers,
				signal,
				maxRetries: 0,
				maxTokens: req.maxTokens,
			} as never);
			yield* piEvents(source as AsyncIterable<AssistantMessageEvent>, req, label);
		},
		async login(io, signal) {
			const { s, provider } = await setup();
			const staging = s.createModels();
			staging.setProvider(provider);
			const abort = signal ?? new AbortController().signal;
			const credential = await staging.login(
				piId,
				"oauth",
				{
					signal: abort,
					notify: (event: { type: string; url?: string; verificationUri?: string; userCode?: string }) => {
						if (event.type === "auth_url" && event.url) io.show({ url: event.url });
						if (event.type === "device_code" && event.verificationUri) io.show({ url: event.verificationUri, ...(event.userCode ? { code: event.userCode } : {}) });
					},
					prompt: async (p: { message: string; options?: Array<{ id: string; label?: string }> }) => {
						if (!io.ask) throw new Error("cancel");
						return io.ask(p);
					},
				},
				{ agentName: "Renfy Connect" },
			).catch(() => {
				throw new Error(`The ${label} sign-in did not finish. Run "renfy-connect login ${o.id}" to try again.`);
			});
			if (!validCredential(credential)) throw new Error(`The ${label} sign-in gave an unexpected answer. Try again.`);
			const auth = await (provider as never as { auth: { oauth: { toAuth(c: unknown): Promise<{ apiKey?: string; headers?: Record<string, string | null>; baseUrl?: string }> } } }).auth.oauth.toAuth(credential);
			if (!validEndpoint(piId, auth, credential)) throw new Error(`${label} gave an unexpected address, so the sign-in was not saved.`);
			await writePrivateJson(file, { version: 1, credential });
			current = credential;
		},
		async logout() {
			await store.delete(piId);
		},
	};
}
