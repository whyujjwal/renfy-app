import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, act } from "@testing-library/react";
import { ApiError } from "@renfy/client";
import { keyEventName } from "@renfy/core/keyboard";
import { DictationSession, type DictationEnv, type SocketLike } from "@/components/workspace/dictation-engine";
import { DictateButton } from "@/components/workspace/dictate-button";
import { Composer, ProblemDock } from "@/components/chat/docks";
import { renderWithApi } from "./workspace-helpers";

afterEach(cleanup);

class FakeSocket implements SocketLike {
	readyState = 0;
	sent: Array<string | ArrayBuffer> = [];
	onopen: (() => void) | null = null;
	onmessage: ((e: { data: string }) => void) | null = null;
	onclose: (() => void) | null = null;
	onerror: (() => void) | null = null;
	constructor(
		readonly url: string,
		readonly token: string,
	) {}
	send(d: string | ArrayBuffer) {
		this.sent.push(d);
	}
	close() {
		this.readyState = 3;
		this.onclose?.();
	}
	open() {
		this.readyState = 1;
		this.onopen?.();
	}
	say(text: string, final = true) {
		this.onmessage?.({ data: JSON.stringify({ is_final: final, channel: { alternatives: [{ transcript: text }] } }) });
	}
}

function fakeEnv(over: Partial<DictationEnv> = {}) {
	const sockets: FakeSocket[] = [];
	const mic = { stopped: false, push: (_b: ArrayBuffer) => {}, level: (_r: number) => {} };
	const env: DictationEnv = {
		fetchToken: async () => "tok-1",
		openMic: async (onAudio, onLevel) => {
			mic.push = onAudio;
			mic.level = onLevel;
			return { stop: () => void (mic.stopped = true) };
		},
		openSocket: (url, token) => {
			const s = new FakeSocket(url, token);
			sockets.push(s);
			return s;
		},
		...over,
	};
	return { env, sockets, mic };
}

describe("DictationSession", () => {
	it("opens the socket with the short-lived token, never a key", async () => {
		const { env, sockets } = fakeEnv();
		const s = new DictationSession(env, "en-GB", () => {});
		await s.start();
		expect(sockets[0]!.token).toBe("tok-1");
		expect(sockets[0]!.url).toContain("language=en-GB");
		expect(sockets[0]!.url).not.toMatch(/token=|key=/);
	});

	it("queues audio until the socket is open, then sends it in order", async () => {
		const { env, sockets, mic } = fakeEnv();
		const s = new DictationSession(env, "en", () => {});
		await s.start();
		const a = new Uint8Array([1]).buffer;
		const b = new Uint8Array([2]).buffer;
		mic.push(a);
		mic.push(b);
		expect(sockets[0]!.sent).toEqual([]);
		sockets[0]!.open();
		expect(sockets[0]!.sent).toEqual([a, b]);
		const c = new Uint8Array([3]).buffer;
		mic.push(c);
		expect(sockets[0]!.sent.at(-1)).toBe(c);
	});

	it("keeps the final phrases and gives them joined when stopped, after the mic is off", async () => {
		const { env, sockets, mic } = fakeEnv();
		const s = new DictationSession(env, "en", () => {});
		await s.start();
		sockets[0]!.open();
		sockets[0]!.say("the derivative is a slope", false);
		sockets[0]!.say("the derivative is a slope");
		sockets[0]!.say("at one point");
		const done = s.stop();
		expect(mic.stopped).toBe(true);
		expect(JSON.parse(String(sockets[0]!.sent.at(-1)))).toEqual({ type: "CloseStream" });
		sockets[0]!.say("and that is all");
		sockets[0]!.close();
		await expect(done).resolves.toBe("the derivative is a slope at one point and that is all");
	});

	it("gives up waiting for the socket to close after a few seconds", async () => {
		vi.useFakeTimers();
		const { env, sockets } = fakeEnv();
		const s = new DictationSession(env, "en", () => {}, { closeWaitMs: 3000 });
		await s.start();
		sockets[0]!.open();
		sockets[0]!.say("kept");
		const done = s.stop();
		await vi.advanceTimersByTimeAsync(3100);
		await expect(done).resolves.toBe("kept");
		vi.useRealTimers();
	});

	it("throws away what was heard when cancelled", async () => {
		const { env, sockets, mic } = fakeEnv();
		const s = new DictationSession(env, "en", () => {});
		await s.start();
		sockets[0]!.open();
		sockets[0]!.say("secret thought");
		s.cancel();
		expect(mic.stopped).toBe(true);
		expect(sockets[0]!.readyState).toBe(3);
		await expect(s.stop()).resolves.toBe("");
	});

	it("reports each state as it goes", async () => {
		const states: string[] = [];
		const { env, sockets } = fakeEnv();
		const s = new DictationSession(env, "en", (st) => states.push(st));
		await s.start();
		sockets[0]!.open();
		const done = s.stop();
		sockets[0]!.close();
		await done;
		expect(states).toEqual(["connecting", "listening", "stopping", "idle"]);
	});

	it("explains a refused microphone", async () => {
		const { env } = fakeEnv({
			openMic: async () => {
				throw new DOMException("no", "NotAllowedError");
			},
		});
		const s = new DictationSession(env, "en", () => {});
		await expect(s.start()).rejects.toThrow(/microphone/i);
	});

	it("passes on the plain words when there is no key saved", async () => {
		const { env, mic } = fakeEnv({
			fetchToken: async () => {
				throw new ApiError("Add your speech key in Settings, under Dictation, to use dictation.", 409);
			},
		});
		const s = new DictationSession(env, "en", () => {});
		await expect(s.start()).rejects.toThrow(/Dictation needs a Deepgram key/);
		expect(mic.stopped).toBe(true);
	});

	it("reconnects once with a fresh token when the socket drops while listening", async () => {
		let n = 0;
		const { env, sockets } = fakeEnv({ fetchToken: async () => `tok-${++n}` });
		const s = new DictationSession(env, "en", () => {});
		await s.start();
		sockets[0]!.open();
		sockets[0]!.say("one");
		sockets[0]!.close();
		await waitFor(() => expect(sockets).toHaveLength(2));
		expect(sockets[1]!.token).toBe("tok-2");
		sockets[1]!.open();
		sockets[1]!.say("two");
		const done = s.stop();
		sockets[1]!.close();
		await expect(done).resolves.toBe("one two");
	});
});

describe("Dictate button", () => {
	it("sits as a button named Dictate, and listens when pressed, putting the words in when stopped", async () => {
		const { env, sockets } = fakeEnv();
		const onText = vi.fn();
		renderWithApi(<DictateButton onText={onText} env={env} language="en" />, () => ({}));
		const button = screen.getByRole("button", { name: "Dictate" });
		fireEvent.click(button);
		await waitFor(() => expect(sockets).toHaveLength(1));
		sockets[0]!.open();
		const stop = await screen.findByRole("button", { name: "Stop and keep the words" });
		expect(screen.getByRole("status").textContent).toMatch(/Listening/);
		sockets[0]!.say("hello there");
		fireEvent.click(stop);
		sockets[0]!.close();
		await waitFor(() => expect(onText).toHaveBeenCalledWith("hello there"));
		expect(screen.getByRole("button", { name: "Dictate" })).toBeTruthy();
	});

	it("starts and stops from its shortcut", async () => {
		const { env, sockets } = fakeEnv();
		renderWithApi(<DictateButton onText={() => {}} env={env} language="en" />, () => ({}));
		act(() => void window.dispatchEvent(new Event(keyEventName("toggle-dictation"))));
		await waitFor(() => expect(sockets).toHaveLength(1));
		sockets[0]!.open();
		await screen.findByRole("button", { name: "Stop and keep the words" });
	});

	it("Esc stops and throws the words away", async () => {
		const { env, sockets } = fakeEnv();
		const onText = vi.fn();
		renderWithApi(<DictateButton onText={onText} env={env} language="en" />, () => ({}));
		fireEvent.click(screen.getByRole("button", { name: "Dictate" }));
		await waitFor(() => expect(sockets).toHaveLength(1));
		sockets[0]!.open();
		sockets[0]!.say("never mind");
		fireEvent.keyDown(document, { key: "Escape" });
		await waitFor(() => expect(screen.getByRole("button", { name: "Dictate" })).toBeTruthy());
		expect(onText).not.toHaveBeenCalled();
	});

	it("says what to do when there is no key, with a link to Settings", async () => {
		const { env } = fakeEnv({
			fetchToken: async () => {
				throw new ApiError("Add your speech key.", 409);
			},
		});
		renderWithApi(<DictateButton onText={() => {}} env={env} language="en" />, () => ({}));
		fireEvent.click(screen.getByRole("button", { name: "Dictate" }));
		const alert = await screen.findByRole("alert");
		expect(alert.textContent).toBe("Dictation needs a Deepgram key. Add one in Settings, Dictation.");
		expect(alert.querySelector("a")?.getAttribute("href")).toBe("/settings/dictation");
	});

	it("can be switched off while the tutor is answering", () => {
		const { env } = fakeEnv();
		renderWithApi(<DictateButton onText={() => {}} env={env} language="en" disabled />, () => ({}));
		expect((screen.getByRole("button", { name: "Dictate" }) as HTMLButtonElement).disabled).toBe(true);
	});
});

describe("Dictate in the chat", () => {
	it("sits under the message box, and under the thinking field of a problem", () => {
		const answer = (name: string) => (name === "workspace" ? { keymap: {}, appearance: {}, dictationLanguage: "en" } : {});
		renderWithApi(<Composer disabled={false} onSend={() => {}} />, answer);
		expect(screen.getByRole("button", { name: "Dictate" })).toBeTruthy();
		cleanup();
		renderWithApi(<ProblemDock statement="Prove it." disabled={false} onSend={() => {}} />, answer);
		expect(screen.getByRole("button", { name: "Dictate" })).toBeTruthy();
	});
});
