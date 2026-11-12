/**
 * The typed Renfy API client, shared by the web, phone and admin apps.
 *
 *   const api = createApiClient({ baseUrl: "", platform: "web" })     // web: same origin (Next rewrites /api)
 *   const api = createApiClient({ baseUrl: API_URL, platform: "ios", headers: () => ({ cookie }) , fetch: expoFetch })
 *
 *   await api.call("today")
 *   await api.call("updateSection", { params: { id, key }, body: { done: true } })
 *   await api.streamTurn(chatId, { type: "text", text }, (ev) => ...)
 */
import {
	endpoints,
	fillPath,
	PLATFORM_HEADER,
	type BodyOf,
	type EndpointName,
	type Platform,
	type QueryOf,
	type ResOf,
	type TurnInput,
	type TutorStreamEvent,
} from "@renfy/core/contract";
import type { FileView } from "@renfy/core/teaching";
import type { BudgetNotice } from "@renfy/core/budget";

export class ApiError extends Error {
	constructor(
		message: string,
		readonly status: number,
		readonly code?: string,
		readonly notice?: BudgetNotice,
	) {
		super(message);
		this.name = "ApiError";
	}
}

export interface ApiClientOptions {
	/** "" for same-origin (web/admin), or the API origin (phone). */
	baseUrl: string;
	platform: Platform;
	/** Extra headers per request (the phone's auth cookie/bearer). */
	headers?: () => Record<string, string> | Promise<Record<string, string>>;
	/** A fetch that can stream response bodies (expo/fetch on the phone). */
	fetch?: typeof fetch;
	/** Send cookies cross-origin (web pointing at another origin). */
	credentials?: RequestCredentials;
}

export interface CallOptions<N extends EndpointName> {
	params?: Record<string, string>;
	query?: QueryOf<N>;
	body?: BodyOf<N>;
	signal?: AbortSignal;
}

export type ApiClient = ReturnType<typeof createApiClient>;

function queryString(query: object | undefined): string {
	if (!query) return "";
	const qs = new URLSearchParams();
	for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
	const s = qs.toString();
	return s ? `?${s}` : "";
}

async function errorFrom(res: Response): Promise<ApiError> {
	let body: { error?: string; code?: string; notice?: BudgetNotice } = {};
	try {
		body = (await res.json()) as typeof body;
	} catch {
		// not JSON
	}
	return new ApiError(body.error ?? `Request failed (${res.status})`, res.status, body.code, body.notice);
}

export function createApiClient(opts: ApiClientOptions) {
	const doFetch = opts.fetch ?? fetch;

	async function request(method: string, url: string, body: unknown, signal?: AbortSignal, accept = "application/json"): Promise<Response> {
		const extra = (await opts.headers?.()) ?? {};
		return doFetch(`${opts.baseUrl}${url}`, {
			method,
			headers: {
				accept,
				[PLATFORM_HEADER]: opts.platform,
				...(body === undefined ? {} : { "content-type": "application/json" }),
				...extra,
			},
			body: body === undefined ? undefined : JSON.stringify(body),
			credentials: opts.credentials ?? "include",
			signal,
		});
	}

	async function call<N extends EndpointName>(name: N, o: CallOptions<N> = {}): Promise<ResOf<N>> {
		const def = endpoints[name];
		const url = fillPath(def.path, o.params) + queryString(o.query);
		const res = await request(def.method, url, o.body, o.signal);
		if (!res.ok) throw await errorFrom(res);
		const type = res.headers.get("content-type") ?? "";
		return (type.includes("application/json") ? await res.json() : await res.text()) as ResOf<N>;
	}

	/**
	 * Send one tutor turn and receive its events as they stream. Resolves after
	 * the final `done` or `error` event (which is also passed to onEvent).
	 */
	async function streamTurn(chatId: string, input: TurnInput, onEvent: (ev: TutorStreamEvent) => void, signal?: AbortSignal): Promise<void> {
		const res = await request("POST", fillPath(endpoints.turn.path, { id: chatId }), input, signal, "text/event-stream");
		if (!res.ok) {
			const err = await errorFrom(res);
			onEvent({ type: "error", message: err.message, code: err.code, notice: err.notice });
			return;
		}
		if (!res.body) throw new ApiError("This device cannot stream responses", 0);
		const reader = res.body.getReader();
		const decoder = new TextDecoder();
		let buffer = "";
		for (;;) {
			const { value, done } = await reader.read();
			if (done) break;
			buffer += decoder.decode(value, { stream: true });
			let cut: number;
			while ((cut = buffer.indexOf("\n\n")) !== -1) {
				const frame = buffer.slice(0, cut);
				buffer = buffer.slice(cut + 2);
				for (const line of frame.split("\n")) {
					if (!line.startsWith("data:")) continue;
					const data = line.slice(5).trim();
					if (!data) continue;
					onEvent(JSON.parse(data) as TutorStreamEvent);
				}
			}
		}
	}

	/**
	 * Upload one file for a message (POST /files, multipart). Reports progress from 0 to 1 where the platform can
	 * (the browser can; other fetches report 1 when done). Resolves to the stored file.
	 */
	async function uploadFile(file: File | Blob, o: { name?: string; onProgress?: (fraction: number) => void; signal?: AbortSignal } = {}): Promise<FileView> {
		const extra = (await opts.headers?.()) ?? {};
		const url = `${opts.baseUrl}${endpoints.uploadFile.path}`;
		const form = new FormData();
		form.set("file", file, o.name ?? (file instanceof File ? file.name : "file"));
		if (typeof XMLHttpRequest !== "undefined" && !opts.fetch) {
			return new Promise<FileView>((resolve, reject) => {
				const xhr = new XMLHttpRequest();
				xhr.open("POST", url);
				xhr.withCredentials = (opts.credentials ?? "include") === "include";
				xhr.setRequestHeader(PLATFORM_HEADER, opts.platform);
				for (const [k, v] of Object.entries(extra)) xhr.setRequestHeader(k, v);
				xhr.upload.onprogress = (e) => e.lengthComputable && o.onProgress?.(e.loaded / e.total);
				xhr.onerror = () => reject(new ApiError("The upload failed. Check your connection and try again.", 0));
				xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
				xhr.onload = () => {
					let body: unknown = {};
					try {
						body = JSON.parse(xhr.responseText);
					} catch {
						// not JSON
					}
					if (xhr.status >= 200 && xhr.status < 300) resolve(body as FileView);
					else {
						const b = body as { error?: string; code?: string };
						reject(new ApiError(b.error ?? `Request failed (${xhr.status})`, xhr.status, b.code));
					}
				};
				o.signal?.addEventListener("abort", () => xhr.abort(), { once: true });
				xhr.send(form);
			});
		}
		const res = await doFetch(url, { method: "POST", headers: { accept: "application/json", [PLATFORM_HEADER]: opts.platform, ...extra }, body: form, credentials: opts.credentials ?? "include", signal: o.signal });
		if (!res.ok) throw await errorFrom(res);
		o.onProgress?.(1);
		return (await res.json()) as FileView;
	}

	return { call, streamTurn, uploadFile, options: opts };
}

export { endpoints };
export type * from "@renfy/core/contract";
