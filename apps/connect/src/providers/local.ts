/** A model server on this same computer that speaks the OpenAI API: Ollama, LM Studio and the like. */
import type { ConnectEvent, ConnectModelRequest } from "@renfy/core/connect";
import { streamChatCompletions } from "./chat-completions.ts";
import type { Fetchish, Provider, ProviderStatus } from "./types.ts";

/** Only this computer. A hostname that is not loopback is refused, so this can never be pointed at another machine. */
export function checkLocalUrl(raw: string): string {
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		throw new Error(`"${raw}" is not an address. Use something like http://127.0.0.1:11434/v1.`);
	}
	if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("A local server address starts with http:// or https://.");
	if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new Error("Only a server on this computer can be used (localhost or 127.0.0.1).");
	if (url.username || url.password) throw new Error("Leave the user name and password out of the address.");
	return url.href.replace(/\/$/, "");
}

export function localProvider(opts: { urls: string[]; fetch?: Fetchish }): Provider {
	const doFetch: Fetchish = opts.fetch ?? ((u, i) => fetch(u, i));
	const urls = opts.urls.flatMap((u) => {
		try {
			return [checkLocalUrl(u)];
		} catch {
			return [];
		}
	});
	const byModel = new Map<string, string>();

	async function discover(): Promise<Array<{ id: string; name: string }>> {
		const out: Array<{ id: string; name: string }> = [];
		byModel.clear();
		for (const base of urls) {
			try {
				const res = await doFetch(`${base}/models`, { signal: AbortSignal.timeout(2000), redirect: "error" });
				if (!res.ok) continue;
				const body = (await res.json()) as { data?: Array<{ id?: unknown }> };
				for (const m of body.data ?? []) {
					if (typeof m.id === "string" && m.id && !byModel.has(m.id)) {
						byModel.set(m.id, base);
						out.push({ id: m.id, name: m.id });
					}
				}
			} catch {
				// not running: skip
			}
		}
		return out;
	}

	return {
		id: "local",
		label: "Local model server",
		async status(): Promise<ProviderStatus> {
			const models = await discover();
			return models.length
				? { signedIn: true, detail: `Ready. ${models.length} model${models.length === 1 ? "" : "s"} found on this computer.` }
				: { signedIn: false, detail: "No local server found. Start Ollama or LM Studio, or run \"renfy-connect login local --url <address>\"." };
		},
		models: discover,
		async *stream(req: ConnectModelRequest, signal: AbortSignal): AsyncGenerator<ConnectEvent> {
			if (!byModel.has(req.model)) await discover();
			const base = byModel.get(req.model);
			if (!base) {
				yield { type: "error", message: `No local server on this computer has ${req.model}. Start it, or choose another model.` };
				return;
			}
			yield* streamChatCompletions({ fetch: doFetch, url: `${base}/chat/completions`, headers: {}, label: "The local server", req, signal });
		},
	};
}
