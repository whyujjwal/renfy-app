"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Mic } from "lucide-react";
import { useApi } from "@renfy/client/react";
import { keyEventName } from "@renfy/core/keyboard";
import { Button } from "@/components/ui";
import { DICTATION_KEYLESS, DictationSession, type DictationEnv, type DictationState } from "./dictation-engine";
import { browserDictationEnv } from "./dictation-env";
import { useWorkspace } from "./use-workspace";

const BARS = 14;

/** A small loudness meter. It only moves while listening, and it is decoration: the words "Listening" carry the state. */
function Meter({ read }: { read: () => number }) {
	const [levels, setLevels] = useState<number[]>(() => Array(BARS).fill(0));
	useEffect(() => {
		const id = setInterval(() => {
			const db = 20 * Math.log10(Math.max(read(), 1e-4));
			const v = Math.max(0, Math.min(1, (db + 50) / 40));
			setLevels((cur) => [...cur.slice(1), v]);
		}, 80);
		return () => clearInterval(id);
	}, [read]);
	return (
		<span aria-hidden="true" className="flex h-6 items-center gap-0.5">
			{levels.map((v, i) => (
				<span key={i} className="w-0.5 rounded-full bg-primary transition-[height] duration-150 motion-reduce:transition-none" style={{ height: `${Math.round(4 + v * 20)}px` }} />
			))}
		</span>
	);
}

/**
 * The Dictate control that sits under a message box or thinking field. Press it, speak, press it again: the words
 * are added to the field. Esc stops and throws them away. Ctrl or Cmd with D does the same as the button.
 */
export function DictateButton({ onText, disabled = false, env, language }: { onText: (text: string) => void; disabled?: boolean; env?: DictationEnv; language?: string }) {
	const api = useApi();
	const prefs = useWorkspace();
	const [state, setState] = useState<DictationState>("idle");
	const [error, setError] = useState<string | null>(null);
	const session = useRef<DictationSession | null>(null);
	const live = useRef({ onText, disabled, language: language ?? prefs?.dictationLanguage ?? "en" });
	live.current = { onText, disabled, language: language ?? prefs?.dictationLanguage ?? "en" };
	const dictationEnv = useMemo(() => env ?? browserDictationEnv(api), [env, api]);
	const stateRef = useRef<DictationState>("idle");
	stateRef.current = state;

	const start = useCallback(async () => {
		if (live.current.disabled || stateRef.current !== "idle") return;
		setError(null);
		const s = new DictationSession(dictationEnv, live.current.language, setState);
		session.current = s;
		try {
			await s.start();
		} catch (e) {
			if (session.current === s) session.current = null;
			setError(e instanceof Error ? e.message : "Dictation could not start. Try again.");
		}
	}, [dictationEnv]);

	const stop = useCallback(async () => {
		const s = session.current;
		if (!s) return;
		const text = await s.stop();
		if (session.current === s) session.current = null;
		if (text.trim()) live.current.onText(text);
	}, []);

	const cancel = useCallback(() => {
		session.current?.cancel();
		session.current = null;
	}, []);

	useEffect(() => {
		const toggle = () => {
			if (stateRef.current === "idle") void start();
			else if (stateRef.current === "listening") void stop();
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape" && stateRef.current !== "idle") {
				e.preventDefault();
				cancel();
			}
		};
		window.addEventListener(keyEventName("toggle-dictation"), toggle);
		document.addEventListener("keydown", onKey);
		return () => {
			window.removeEventListener(keyEventName("toggle-dictation"), toggle);
			document.removeEventListener("keydown", onKey);
		};
	}, [start, stop, cancel]);

	// Leaving the page ends dictation and turns the microphone off.
	useEffect(() => () => session.current?.cancel(), []);

	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
			{state === "idle" ? (
				<Button variant="ghost" size="sm" disabled={disabled} onClick={() => void start()}>
					<Mic aria-hidden="true" />
					Dictate
				</Button>
			) : state === "connecting" ? (
				<Button variant="ghost" size="sm" disabled>
					<Mic aria-hidden="true" />
					Connecting
				</Button>
			) : state === "listening" ? (
				<>
					<Button variant="secondary" size="sm" onClick={() => void stop()}>
						<Mic aria-hidden="true" className="text-primary" />
						Stop and keep the words
					</Button>
					<span role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
						<Meter read={() => session.current?.level ?? 0} />
						Listening. Press Esc to throw the words away.
					</span>
				</>
			) : (
				<Button variant="ghost" size="sm" disabled>
					<Mic aria-hidden="true" />
					Finishing
				</Button>
			)}
			{error ? (
				<p role="alert" className="text-sm text-destructive">
					{error === DICTATION_KEYLESS ? (
						<>
							Dictation needs a Deepgram key. Add one in{" "}
							<Link href="/settings/dictation" className="underline underline-offset-2">
								Settings, Dictation
							</Link>
							.
						</>
					) : (
						error
					)}
				</p>
			) : null}
		</div>
	);
}
