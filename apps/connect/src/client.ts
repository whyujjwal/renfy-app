/** Renfy's side of the conversation: poll for work, post events. Only talks to the paired address. */
import type { ConnectEventsReply, ConnectPollBody, ConnectPollJob, ConnectSeqEvent } from "@renfy/core/connect";
import type { Fetchish } from "./providers/types.ts";

export class Unpaired extends Error {}
export class Throttled extends Error {}

export interface RenfyClient {
	poll(body: ConnectPollBody, signal?: AbortSignal): Promise<ConnectPollJob | null>;
	postEvents(jobId: string, events: ConnectSeqEvent[], signal?: AbortSignal): Promise<ConnectEventsReply>;
}

export function renfyClient(server: string, token: string, doFetch: Fetchish = (u, i) => fetch(u, i)): RenfyClient {
	const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
	async function call(path: string, body: unknown, signal: AbortSignal | undefined, timeoutMs: number): Promise<Response> {
		const res = await doFetch(`${server}/api/v1/connect/${path}`, {
			method: "POST",
			headers,
			body: JSON.stringify(body),
			redirect: "error",
			signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
		});
		if (res.status === 401 || res.status === 403) throw new Unpaired("Renfy does not accept this pairing token. Make a new one in Renfy settings, then run pair again.");
		if (res.status === 429) throw new Throttled("Renfy asked this computer to slow down.");
		return res;
	}
	return {
		async poll(body, signal) {
			const res = await call("poll", body, signal, 45_000);
			if (res.status === 204) return null;
			if (!res.ok) throw new Error(`Renfy could not be reached (status ${res.status}).`);
			return (await res.json()) as ConnectPollJob;
		},
		async postEvents(jobId, events, signal) {
			const res = await call(`jobs/${encodeURIComponent(jobId)}/events`, { events }, signal, 20_000);
			if (!res.ok) throw new Error(`Renfy did not take the reply (status ${res.status}).`);
			return (await res.json()) as ConnectEventsReply;
		},
	};
}
