import type { ApiClient } from "@renfy/client";
import type { DictationEnv, SocketLike } from "./dictation-engine";

/** One audio context for the whole page: making one per run costs time and is not needed. */
let shared: { ctx: AudioContext; module: Promise<void> } | null = null;

function graph() {
	if (!shared) {
		const ctx = new AudioContext({ sampleRate: 16000 });
		shared = { ctx, module: ctx.audioWorklet.addModule("/worklets/pcm-capture.js") };
		shared.module.catch(() => void (shared = null));
	}
	return shared;
}

/** The real thing: the server's token, the microphone through an audio worklet, and a browser WebSocket to Deepgram. */
export function browserDictationEnv(api: Pick<ApiClient, "call">): DictationEnv {
	return {
		fetchToken: async () => (await api.call("dictationToken")).token,
		async openMic(onAudio, onLevel) {
			const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
			try {
				const { ctx, module } = graph();
				await module;
				if (ctx.state === "suspended") await ctx.resume();
				const worklet = new AudioWorkletNode(ctx, "pcm-capture");
				worklet.port.onmessage = (e: MessageEvent<{ type: string; rms?: number; buffer?: ArrayBuffer }>) => {
					if (e.data.type === "level") onLevel(e.data.rms ?? 0);
					else if (e.data.type === "audio" && e.data.buffer) onAudio(e.data.buffer);
				};
				const source = ctx.createMediaStreamSource(stream);
				source.connect(worklet);
				// Nothing is written to the output, but an unconnected worklet is never run.
				worklet.connect(ctx.destination);
				return {
					stop() {
						for (const track of stream.getTracks()) track.stop();
						source.disconnect();
						worklet.disconnect();
						worklet.port.onmessage = null;
					},
				};
			} catch (e) {
				for (const track of stream.getTracks()) track.stop();
				throw e;
			}
		},
		// A minted token authenticates through the "bearer" subprotocol.
		openSocket: (url, token) => new WebSocket(url, ["bearer", token]) as unknown as SocketLike,
	};
}
