/**
 * ChatGPT subscription sign-in, ported from LearnHarness (electron/chatgpt.cjs and src/agent/chatgpt-stream.ts):
 * a public-client OAuth login in the learner's browser, with the result kept in an owner-only file on this
 * computer. The access token is only ever sent to OpenAI. Simplified to one account and no background-use switch.
 */
import * as crypto from "node:crypto";
import * as http from "node:http";
import * as path from "node:path";
import type { Api, AssistantMessageEvent, Model } from "@earendil-works/pi-ai";
import type { ConnectEvent, ConnectModelRequest } from "@renfy/core/connect";
import { readPrivateJson, removeFile, writePrivateJson } from "../files.ts";
import { piEvents, toPiContext } from "./pi-context.ts";
import type { Fetchish, Provider, ProviderStatus } from "./types.ts";

export const ISSUER = "https://auth.openai.com";
export const RESOURCE = "https://api.openai.com/v1";
const AUTHORIZE = `${ISSUER}/api/accounts/authorize`;
const TOKEN = `${ISSUER}/api/accounts/oauth/token`;
const JWKS = `${ISSUER}/.well-known/jwks.json`;
export const SCOPES = ["openid", "profile", "email", "offline_access", "resource.invoke", "chatgpt.tokens.use.direct"];
const nonempty = (v: unknown): v is string => typeof v === "string" && v.length > 0 && !/[\x00-\x20\x7f]/.test(v);
const random = () => crypto.randomBytes(32).toString("base64url");

interface Tokens {
	accessToken?: string;
	refreshToken?: string;
	idToken: string;
	scopes: string[];
	expiresAt: number;
}
interface State {
	version: 1;
	hostId: string;
	registration?: { clientId: string; issuer: string; subject: string; email?: string; tokens?: Tokens };
}

export const hasPlanScopes = (t: Tokens | undefined) => !!t?.accessToken && SCOPES.every((s) => t.scopes.includes(s));

function validState(s: unknown): s is State {
	const x = s as State | null;
	if (!x || x.version !== 1 || !nonempty(x.hostId)) return false;
	const r = x.registration;
	if (r === undefined) return true;
	if (!nonempty(r.clientId) || r.clientId === "dynamic_agent_client" || r.issuer !== ISSUER || !nonempty(r.subject)) return false;
	const t = r.tokens;
	if (t === undefined) return true;
	return nonempty(t.idToken) && Array.isArray(t.scopes) && Number.isFinite(t.expiresAt) && (t.accessToken === undefined || (nonempty(t.accessToken) && !t.accessToken.startsWith("sk-"))) && (t.refreshToken === undefined || nonempty(t.refreshToken));
}

/** Turns a token response into stored tokens. An API key (sk-) is never accepted: this is a plan sign-in only. */
export function tokenSet(body: Record<string, unknown>, previous?: Tokens, now = Date.now()): Tokens {
	const scopes = typeof body.scope === "string" ? body.scope.split(/\s+/) : previous?.scopes;
	const idToken = (body.id_token as string | undefined) ?? previous?.idToken ?? "";
	if (!scopes || SCOPES.some((s) => !scopes.includes(s))) {
		return { idToken, scopes: scopes ?? [], expiresAt: 0, ...(nonempty(body.refresh_token) ? { refreshToken: body.refresh_token } : previous?.refreshToken ? { refreshToken: previous.refreshToken } : {}) };
	}
	const at = body.access_token;
	const type = typeof body.token_type === "string" ? body.token_type.toLowerCase() : "";
	const exp = body.expires_in;
	if (typeof at !== "string" || !at || at.startsWith("sk-") || type !== "bearer" || typeof exp !== "number" || !Number.isFinite(exp) || exp <= 0) throw new Error("identity");
	const refreshToken = (body.refresh_token as string | undefined) ?? previous?.refreshToken;
	if (!nonempty(refreshToken)) throw new Error("identity");
	return { accessToken: at, refreshToken, idToken, scopes, expiresAt: now + exp * 1000 };
}

/** Checks an RS256 id token against OpenAI's published keys: signature, issuer, audience, expiry and nonce. */
export async function verifyIdToken(idToken: string, jwks: { keys: Array<Record<string, unknown>> }, o: { clientId: string; nonce?: string; subject?: string; now?: number }): Promise<{ subject: string; email?: string }> {
	const parts = idToken.split(".");
	if (parts.length !== 3) throw new Error("identity");
	const header = JSON.parse(Buffer.from(parts[0]!, "base64url").toString("utf8")) as { alg?: string; kid?: string };
	const payload = JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")) as Record<string, unknown>;
	if (header.alg !== "RS256") throw new Error("identity");
	const jwk = jwks.keys.find((k) => (k as { kid?: string }).kid === header.kid);
	if (!jwk) throw new Error("identity");
	const ok = crypto.verify("RSA-SHA256", Buffer.from(`${parts[0]}.${parts[1]}`), crypto.createPublicKey({ key: jwk as never, format: "jwk" }), Buffer.from(parts[2]!, "base64url"));
	if (!ok) throw new Error("identity");
	const now = Math.floor((o.now ?? Date.now()) / 1000);
	const aud = payload.aud;
	if (payload.iss !== ISSUER || !(aud === o.clientId || (Array.isArray(aud) && aud.includes(o.clientId))) || typeof payload.exp !== "number" || payload.exp + 5 < now || typeof payload.iat !== "number") throw new Error("identity");
	if (typeof payload.sub !== "string" || !payload.sub || (o.nonce !== undefined && payload.nonce !== o.nonce) || (o.subject && payload.sub !== o.subject)) throw new Error("identity");
	if ((payload.azp !== undefined && payload.azp !== o.clientId) || (Array.isArray(aud) && aud.length > 1 && payload.azp !== o.clientId)) throw new Error("identity");
	return { subject: payload.sub, ...(typeof payload.email === "string" ? { email: payload.email } : {}) };
}

/** Restricts the request body at the last step, as upstream does: only these fields, no stored responses, our tools only. */
export function chatGPTPayload(raw: unknown, selectedModelId: string): Record<string, unknown> {
	const payload = raw as Record<string, unknown>;
	const out: Record<string, unknown> = { model: selectedModelId, store: false, stream: true };
	for (const key of ["instructions", "reasoning", "include", "text", "tool_choice", "parallel_tool_calls", "prompt_cache_key"]) if (payload[key] !== undefined) out[key] = payload[key];
	if (!Array.isArray(payload.input)) throw new Error("ChatGPT needs the whole conversation in the request");
	out.input = payload.input.map((item: { role?: string }) => (item?.role === "system" ? { ...item, role: "developer" } : item));
	if (Array.isArray(payload.tools) && payload.tools.length) {
		if (payload.tools.some((t: { type?: string }) => t.type !== "function" && t.type !== "custom")) throw new Error("That kind of tool is not allowed");
		out.tools = [{ type: "namespace", name: "renfy", description: "Renfy learning tools", tools: payload.tools }];
	}
	return out;
}

export interface ChatGPTDeps {
	dir: string;
	fetch?: Fetchish;
	now?: () => number;
	/** Known models, from pi-ai's catalog. Tests pass a fake. */
	catalog?: () => Promise<Array<Model<"openai-responses">>>;
	streamSimple?: (model: Model<Api>, context: unknown, options: Record<string, unknown>) => AsyncIterable<AssistantMessageEvent>;
	normalizeContext?: (c: unknown) => unknown;
}

export function chatgptProvider(d: ChatGPTDeps): Provider & {
	login(io: { show(info: { url: string }): void }, signal?: AbortSignal, timeoutMs?: number): Promise<void>;
	logout(): Promise<void>;
} {
	const doFetch: Fetchish = d.fetch ?? ((u, i) => fetch(u, i));
	const now = d.now ?? Date.now;
	const file = path.join(d.dir, "chatgpt-credentials.json");
	let secrets: string[] = [];
	let visible: Array<{ id: string; name: string }> = [];

	const load = async (): Promise<State | null> => {
		const s = await readPrivateJson<State>(file);
		if (s && !validState(s)) throw new Error("The saved ChatGPT sign-in is damaged.");
		return s;
	};

	async function json(url: string, init: RequestInit = {}) {
		const res = await doFetch(url, { ...init, redirect: "error", signal: init.signal ?? AbortSignal.timeout(15_000) });
		if (!res.ok) {
			const body = (await res.json().catch(() => ({}))) as { error?: unknown };
			const code = typeof body.error === "string" ? body.error : (body.error as { code?: string } | undefined)?.code;
			throw Object.assign(new Error(code === "invalid_grant" || res.status === 401 || res.status === 403 ? "expired" : "network"), { oauthCode: code });
		}
		return (await res.json()) as Record<string, unknown>;
	}
	const grant = (fields: Record<string, string>, signal?: AbortSignal) =>
		json(TOKEN, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body: new URLSearchParams({ ...fields, resource: RESOURCE }), ...(signal ? { signal } : {}) });

	/** A usable access token, refreshed when it is about to run out. */
	async function accessToken(): Promise<string> {
		const state = await load();
		const reg = state?.registration;
		if (!state || !reg?.tokens) throw new Error("not signed in");
		let t = reg.tokens;
		if (!hasPlanScopes(t)) throw new Error("scope");
		if (t.expiresAt <= now() + 60_000) {
			let body: Record<string, unknown>;
			try {
				body = await grant({ grant_type: "refresh_token", client_id: reg.clientId, refresh_token: t.refreshToken ?? "" });
			} catch (e) {
				if ((e as { oauthCode?: string }).oauthCode === "invalid_grant") {
					delete reg.tokens;
					await writePrivateJson(file, state);
				}
				throw e;
			}
			if (body.id_token !== undefined) await verifyIdToken(body.id_token as string, (await json(JWKS)) as never, { clientId: reg.clientId, subject: reg.subject, now: now() });
			t = tokenSet(body, t, now());
			reg.tokens = t;
			await writePrivateJson(file, state);
		}
		secrets = [t.accessToken ?? "", t.refreshToken ?? "", t.idToken];
		return t.accessToken!;
	}

	async function discover(): Promise<Array<{ id: string; name: string }>> {
		const token = await accessToken();
		const body = await json(`${RESOURCE}/models`, { headers: { authorization: `Bearer ${token}` } });
		if (!Array.isArray(body.models)) return [];
		const known = new Set((await (d.catalog ?? defaultCatalog)()).map((m) => m.id));
		visible = (body.models as Array<{ visibility?: string; slug?: unknown; display_name?: unknown }>)
			.filter((m) => m && m.visibility === "list" && nonempty(m.slug) && typeof m.display_name === "string" && known.has(m.slug))
			.map((m) => ({ id: m.slug as string, name: m.display_name as string }));
		return visible;
	}

	return {
		id: "chatgpt",
		label: "ChatGPT",
		secrets: () => secrets,
		async status(): Promise<ProviderStatus> {
			try {
				const s = await load();
				const t = s?.registration?.tokens;
				if (!t) return { signedIn: false, detail: 'Not signed in. Run "renfy-connect login chatgpt".' };
				if (!hasPlanScopes(t)) return { signedIn: false, detail: 'ChatGPT plan permission is missing. Run "renfy-connect login chatgpt" and allow plan use.' };
				return { signedIn: true, detail: s.registration?.email ? `Signed in as ${s.registration.email}.` : "Signed in." };
			} catch {
				return { signedIn: false, detail: 'The saved sign-in could not be read. Run "renfy-connect logout chatgpt", then sign in again.' };
			}
		},
		async models() {
			try {
				return await discover();
			} catch {
				return [];
			}
		},
		async *stream(req: ConnectModelRequest, signal: AbortSignal): AsyncGenerator<ConnectEvent> {
			if (visible.length === 0) await this.models();
			if (!visible.some((m) => m.id === req.model)) {
				yield { type: "error", message: "ChatGPT does not offer that model on this account. Choose another." };
				return;
			}
			let token: string;
			try {
				token = await accessToken();
			} catch {
				yield { type: "error", message: 'The ChatGPT sign-in has expired. Run "renfy-connect login chatgpt" again.' };
				return;
			}
			const model = (await (d.catalog ?? defaultCatalog)()).find((m) => m.id === req.model);
			if (!model) {
				yield { type: "error", message: "ChatGPT does not offer that model on this account. Choose another." };
				return;
			}
			const sdk = d.streamSimple ? { streamSimple: d.streamSimple, normalizeContext: d.normalizeContext ?? ((c: unknown) => c) } : await defaultSdk();
			// Sent to OpenAI only, never through a generic openai provider that could fall back to an API key.
			const transport = { ...model, api: "openai-responses", provider: "openai", baseUrl: RESOURCE, headers: undefined, samplingParams: undefined, compat: { ...model.compat, supportsDeveloperRole: true } };
			const source = sdk.streamSimple(transport as never, sdk.normalizeContext(toPiContext(req, model)), {
				apiKey: token,
				signal,
				maxRetries: 0,
				maxTokens: req.maxTokens,
				headers: { "OpenAI-Beta": null },
				onPayload: (raw: unknown) => chatGPTPayload(raw, req.model),
			});
			yield* piEvents(source, req, "ChatGPT");
		},
		async login(io, signal, timeoutMs = 180_000) {
			const prev = await load().catch(() => null);
			const state: State = prev ?? { version: 1, hostId: `urn:uuid:${crypto.randomUUID()}` };
			const verifier = random();
			const nonce = random();
			const expected = random();
			const listener = http.createServer();
			await new Promise<void>((resolve, reject) => {
				listener.once("error", reject);
				listener.listen(0, "127.0.0.1", resolve);
			});
			const redirectUri = `http://127.0.0.1:${(listener.address() as { port: number }).port}/auth/callback`;
			const origin = new URL(redirectUri);
			const done = new Promise<URLSearchParams>((resolve, reject) => {
				const timer = setTimeout(() => reject(new Error("The sign-in took too long. Run the login again.")), timeoutMs);
				signal?.addEventListener("abort", () => reject(new Error("Sign-in cancelled.")), { once: true });
				let consumed = false;
				listener.on("request", (req, res) => {
					res.setHeader("Cache-Control", "no-store");
					res.setHeader("Content-Security-Policy", "default-src 'none'");
					let cb: URL;
					try {
						cb = new URL(req.url ?? "/", redirectUri);
					} catch {
						res.writeHead(400).end();
						return;
					}
					if (req.method !== "GET" || cb.origin !== origin.origin || cb.pathname !== "/auth/callback" || req.headers.host !== origin.host || consumed) {
						res.writeHead(404).end();
						return;
					}
					const p = cb.searchParams;
					if (["state", "code", "client_id", "error"].some((k) => p.getAll(k).length > 1) || p.get("state") !== expected) {
						res.writeHead(400).end("Sign-in could not be verified.");
						return;
					}
					consumed = true;
					res.writeHead(200, { "content-type": "text/plain; charset=utf-8" }).end("You can close this tab and return to the terminal.");
					clearTimeout(timer);
					resolve(p);
				});
			});
			try {
				const url = new URL(AUTHORIZE);
				url.search = new URLSearchParams({
					client_id: "dynamic_agent_client",
					agent_name_hint: "Renfy Connect",
					ext_agent_host_id: state.hostId,
					response_type: "code",
					redirect_uri: redirectUri,
					scope: SCOPES.join(" "),
					resource: RESOURCE,
					state: expected,
					nonce,
					code_challenge_method: "S256",
					code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"),
				}).toString();
				io.show({ url: url.toString() });
				const p = await done;
				if (p.has("error")) throw new Error(p.get("error") === "access_denied" ? "Sign-in cancelled." : "ChatGPT did not complete the sign-in. Try again.");
				const clientId = p.get("client_id");
				const code = p.get("code");
				if (!clientId || clientId === "dynamic_agent_client" || clientId.length > 512 || /[\s\x00-\x1f]/.test(clientId) || !code) throw new Error("ChatGPT gave an unexpected answer. Try again.");
				const body = await grant({ grant_type: "authorization_code", client_id: clientId, code, code_verifier: verifier, redirect_uri: redirectUri });
				if (typeof body.id_token !== "string") throw new Error("ChatGPT gave an unexpected answer. Try again.");
				const who = await verifyIdToken(body.id_token, (await json(JWKS)) as never, { clientId, nonce, now: now() });
				const tokens = tokenSet(body, undefined, now());
				state.registration = { clientId, issuer: ISSUER, ...who, tokens };
				await writePrivateJson(file, state);
				if (!hasPlanScopes(tokens)) throw new Error("ChatGPT plan permission is missing. Run the login again and allow plan use.");
			} finally {
				listener.close();
				listener.closeAllConnections();
			}
		},
		async logout() {
			const s = await load().catch(() => null);
			const reg = s?.registration;
			if (reg?.tokens?.refreshToken) {
				try {
					const cfg = await json(`${ISSUER}/.well-known/openid-configuration`);
					const ep = typeof cfg.revocation_endpoint === "string" ? new URL(cfg.revocation_endpoint) : null;
					if (cfg.issuer === ISSUER && ep && ep.origin === ISSUER && !ep.search && !ep.hash) {
						await doFetch(ep.href, { method: "POST", redirect: "error", signal: AbortSignal.timeout(5000), headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: reg.tokens.refreshToken, token_type_hint: "refresh_token", client_id: reg.clientId }) });
					}
				} catch {
					// Signing out here always works, even when OpenAI cannot be reached.
				}
			}
			visible = [];
			await removeFile(file);
		},
	};
}

async function defaultSdk() {
	const [core, responses] = await Promise.all([import("@earendil-works/pi-ai"), import("@earendil-works/pi-ai/api/openai-responses")]);
	return { streamSimple: responses.streamSimple as never as NonNullable<ChatGPTDeps["streamSimple"]>, normalizeContext: core.normalizeContext as never as (c: unknown) => unknown };
}
async function defaultCatalog(): Promise<Array<Model<"openai-responses">>> {
	const { openaiProvider } = await import("@earendil-works/pi-ai/providers/openai");
	return [...openaiProvider().getModels()] as Array<Model<"openai-responses">>;
}
