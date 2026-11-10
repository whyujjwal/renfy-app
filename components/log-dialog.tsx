"use client";

/**
 * LOG LEARNING (Renfy learning centre): a small modal form for anything the
 * learner studied that Renfy did not see. Used to add an entry (Today and
 * Progress) and to edit one (the Progress timeline). `LogFormBody` is the
 * pure markup (the render-test seam); `LogDialog` adds fetching and focus.
 */
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Equipment } from "@/components/gym/equipment-img";
import { Input } from "@/components/ui/input";
import {
	LOG_KINDS,
	LOG_KIND_LABELS,
	LOG_MINUTE_CHOICES,
	LOG_MINUTES_MAX,
	LOG_TAKEAWAY_MAX,
	LOG_WHAT_MAX,
	type LogEntry,
	type LogKind,
} from "@/src/core";

export interface TrackChoice {
	id: string;
	title: string;
}

export interface LogDraft {
	what: string;
	kind: LogKind;
	/** The minutes field as typed ("" for none). */
	minutes: string;
	trackId: string;
	takeaway: string;
}

export const EMPTY_LOG_DRAFT: LogDraft = { what: "", kind: "read", minutes: "", trackId: "", takeaway: "" };

export function draftOf(entry: LogEntry | undefined): LogDraft {
	if (!entry) return EMPTY_LOG_DRAFT;
	return { what: entry.what, kind: entry.kind, minutes: entry.minutes ? String(entry.minutes) : "", trackId: entry.trackId ?? "", takeaway: entry.takeaway ?? "" };
}

/** The request body for a draft: empty fields are sent as null so an edit can clear them. */
export function bodyOf(d: LogDraft): Record<string, unknown> {
	const minutes = d.minutes.trim() === "" ? null : Number(d.minutes);
	return { what: d.what, kind: d.kind, minutes, trackId: d.trackId || null, takeaway: d.takeaway.trim() || null };
}

const chip = (on: boolean) =>
	`h-9 max-md:h-10 rounded-full border px-4 text-sm font-semibold transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"}`;

export function LogFormBody({
	draft,
	tracks,
	error,
	busy,
	editing,
	whatRef,
	onChange,
	onSubmit,
	onCancel,
}: {
	draft: LogDraft;
	tracks: readonly TrackChoice[];
	error: string | null;
	busy: boolean;
	editing: boolean;
	whatRef?: React.Ref<HTMLInputElement>;
	onChange: (next: LogDraft) => void;
	onSubmit: () => void;
	onCancel: () => void;
}) {
	const id = useId();
	const set = (patch: Partial<LogDraft>) => onChange({ ...draft, ...patch });
	return (
		<form
			data-testid="log-form"
			className="space-y-5"
			onSubmit={(e) => {
				e.preventDefault();
				onSubmit();
			}}
		>
			<div className="flex items-center gap-3">
				<Equipment kind="pencil" size={56} className="size-14" />
				<div className="min-w-0">
					<h2 id={`${id}-title`} className="font-display text-2xl font-bold leading-tight">{editing ? "Edit this entry" : "Log learning"}</h2>
					<p className="mt-0.5 text-sm text-muted-foreground">Anything you studied counts, even away from Renfy.</p>
				</div>
			</div>
			<div className="space-y-1.5">
				<label htmlFor={`${id}-what`} className="block text-[15px] font-semibold">What did you do?</label>
				<Input id={`${id}-what`} className="h-10 bg-card px-2.5" ref={whatRef} value={draft.what} maxLength={LOG_WHAT_MAX} required placeholder="Read chapter 3 of the linear algebra book" onChange={(e) => set({ what: e.target.value })} />
			</div>
			<div role="radiogroup" aria-label="Kind" className="flex flex-wrap gap-2">
				{LOG_KINDS.map((k) => (
					<button key={k} type="button" role="radio" aria-checked={draft.kind === k} data-testid={`log-kind-${k}`} className={chip(draft.kind === k)} onClick={() => set({ kind: k })}>
						{LOG_KIND_LABELS[k]}
					</button>
				))}
			</div>
			<div className="space-y-1.5">
				<span id={`${id}-minutes`} className="block text-[15px] font-semibold">About how long? (optional)</span>
				<div role="group" aria-labelledby={`${id}-minutes`} className="flex flex-wrap items-center gap-2">
					{LOG_MINUTE_CHOICES.map((m) => (
						<button key={m} type="button" aria-pressed={draft.minutes === String(m)} data-testid={`log-minutes-${m}`} className={chip(draft.minutes === String(m))} onClick={() => set({ minutes: draft.minutes === String(m) ? "" : String(m) })}>
							{m}
						</button>
					))}
					<Input type="number" inputMode="numeric" min={1} max={LOG_MINUTES_MAX} aria-label="Minutes" placeholder="minutes" value={draft.minutes} className="h-9 w-32 rounded-full bg-card px-3" onChange={(e) => set({ minutes: e.target.value })} />
				</div>
			</div>
			<div className="space-y-1.5">
				<label htmlFor={`${id}-track`} className="block text-[15px] font-semibold">Track (optional)</label>
				<select id={`${id}-track`} value={draft.trackId} onChange={(e) => set({ trackId: e.target.value })} className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
					<option value="">No track</option>
					{draft.trackId && !tracks.some((t) => t.id === draft.trackId) && (
						<option value={draft.trackId}>Deleted track</option>
					)}
					{tracks.map((t) => (
						<option key={t.id} value={t.id}>{t.title}</option>
					))}
				</select>
			</div>
			<div className="space-y-1.5">
				<label htmlFor={`${id}-takeaway`} className="block text-[15px] font-semibold">Your takeaway (optional)</label>
				<Input id={`${id}-takeaway`} className="h-10 bg-card" value={draft.takeaway} maxLength={LOG_TAKEAWAY_MAX} placeholder="One line you want to remember" onChange={(e) => set({ takeaway: e.target.value })} />
			</div>
			{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
			<div className="flex justify-end gap-2">
				<Button type="button" size="lg" variant="ghost" onClick={onCancel}>Cancel</Button>
				<Button type="submit" size="lg" disabled={busy || draft.what.trim() === ""} data-testid="log-save">
					{busy ? "Saving…" : editing ? "Save changes" : "Save to your log"}
				</Button>
			</div>
		</form>
	);
}

export function LogDialog({
	open,
	entry,
	onClose,
	onSaved,
}: {
	open: boolean;
	/** Set to edit an existing entry. */
	entry?: LogEntry;
	onClose: () => void;
	onSaved: () => void;
}) {
	const [draft, setDraft] = useState<LogDraft>(draftOf(entry));
	const [tracks, setTracks] = useState<TrackChoice[]>([]);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const whatRef = useRef<HTMLInputElement | null>(null);
	const panelRef = useRef<HTMLDivElement | null>(null);

	// Focus goes back to whatever opened the dialog when it closes.
	useEffect(() => {
		if (!open) return;
		const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		return () => opener?.focus();
	}, [open]);

	useEffect(() => {
		if (!open) return;
		setDraft(draftOf(entry));
		setError(null);
		setBusy(false);
		const t = setTimeout(() => whatRef.current?.focus(), 0);
		let live = true;
		fetch("/api/courses")
			.then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
			.then((body: { courses?: (TrackChoice & { archived?: boolean })[] }) => {
				if (live) setTracks((body.courses ?? []).filter((c) => !c.archived || c.id === entry?.trackId).map(({ id, title }) => ({ id, title })));
			})
			.catch(() => {});
		return () => {
			live = false;
			clearTimeout(t);
		};
	}, [open, entry]);

	useEffect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				e.stopPropagation();
				onClose();
			} else if (e.key === "Tab" && panelRef.current) {
				// Keep focus inside the dialog.
				const items = [...panelRef.current.querySelectorAll<HTMLElement>("input, select, button:not([disabled])")];
				if (items.length === 0) return;
				const first = items[0]!;
				const last = items[items.length - 1]!;
				if (e.shiftKey && document.activeElement === first) {
					e.preventDefault();
					last.focus();
				} else if (!e.shiftKey && document.activeElement === last) {
					e.preventDefault();
					first.focus();
				}
			}
		};
		window.addEventListener("keydown", onKey, true);
		return () => window.removeEventListener("keydown", onKey, true);
	}, [open, onClose]);

	if (!open) return null;

	const save = async () => {
		setBusy(true);
		setError(null);
		try {
			const res = await fetch(entry ? `/api/log/${encodeURIComponent(entry.id)}` : "/api/log", {
				method: entry ? "PATCH" : "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(bodyOf(draft)),
			});
			if (!res.ok) {
				const detail = (await res.json().catch(() => ({}))) as { error?: string };
				throw new Error(detail.error ?? "That wasn’t saved. Try again.");
			}
			onSaved();
			onClose();
		} catch (err) {
			setError(err instanceof Error ? err.message : "That wasn’t saved. Try again.");
			setBusy(false);
		}
	};

	return (
		<div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
			<div ref={panelRef} role="dialog" aria-modal="true" aria-label={entry ? "Edit log entry" : "Log learning"} data-testid="log-dialog" className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-renfy sm:p-7">
				<LogFormBody draft={draft} tracks={tracks} error={error} busy={busy} editing={Boolean(entry)} whatRef={whatRef} onChange={setDraft} onSubmit={() => void save()} onCancel={onClose} />
			</div>
		</div>
	);
}
