"use client";

import { useEffect, useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useApi, useEndpoint } from "@renfy/client/react";
import { LOG_KINDS, LOG_KIND_LABELS, LOG_MINUTE_CHOICES, LOG_MINUTES_MAX, LOG_TAKEAWAY_MAX, LOG_WHAT_MAX, type LogEntry, type LogKind } from "@renfy/core/learning-log";
import type { LogBody } from "@renfy/core/contract";
import { cn } from "@/lib/cn";
import { Button, Dialog, Equipment, Input } from "@/components/ui";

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

/**
 * The request body for a draft. Empty optional fields are left out when adding,
 * and sent as empty text when editing, so an edit can clear them (minutes cannot be cleared).
 */
export function bodyOf(d: LogDraft, editing = false): LogBody {
	const body: LogBody = { kind: d.kind, what: d.what.trim() };
	const minutes = d.minutes.trim() === "" ? null : Math.round(Number(d.minutes));
	if (minutes !== null && Number.isFinite(minutes) && minutes >= 1) body.minutes = Math.min(minutes, LOG_MINUTES_MAX);
	if (d.trackId) body.trackId = d.trackId;
	else if (editing) body.trackId = "";
	if (d.takeaway.trim()) body.takeaway = d.takeaway.trim();
	else if (editing) body.takeaway = "";
	return body;
}

const chip = (on: boolean) =>
	cn("min-h-10 rounded-full border px-4 text-base font-medium transition-colors md:min-h-9", on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground");

/** The form, as pure markup (the render-test seam). */
export function LogFormBody({
	draft,
	tracks,
	error,
	busy,
	editing,
	onChange,
	onSubmit,
	onCancel,
}: {
	draft: LogDraft;
	tracks: readonly TrackChoice[];
	error: string | null;
	busy: boolean;
	editing: boolean;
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
			<div className="space-y-1.5">
				<label htmlFor={`${id}-what`} className="block text-base font-medium">
					What did you do?
				</label>
				<Input id={`${id}-what`} data-autofocus="" value={draft.what} maxLength={LOG_WHAT_MAX} required placeholder="Read chapter 3 of the linear algebra book" onChange={(e) => set({ what: e.target.value })} />
			</div>
			<div role="radiogroup" aria-label="Kind" className="flex flex-wrap gap-2">
				{LOG_KINDS.map((k) => (
					<button key={k} type="button" role="radio" aria-checked={draft.kind === k} data-testid={`log-kind-${k}`} className={chip(draft.kind === k)} onClick={() => set({ kind: k })}>
						{LOG_KIND_LABELS[k]}
					</button>
				))}
			</div>
			<div className="space-y-1.5">
				<span id={`${id}-minutes`} className="block text-base font-medium">
					About how long? (optional)
				</span>
				<div role="group" aria-labelledby={`${id}-minutes`} className="flex flex-wrap items-center gap-2">
					{LOG_MINUTE_CHOICES.map((m) => (
						<button key={m} type="button" aria-pressed={draft.minutes === String(m)} data-testid={`log-minutes-${m}`} className={chip(draft.minutes === String(m))} onClick={() => set({ minutes: draft.minutes === String(m) ? "" : String(m) })}>
							{m}
						</button>
					))}
					<Input type="number" inputMode="numeric" min={1} max={LOG_MINUTES_MAX} aria-label="Minutes" placeholder="minutes" value={draft.minutes} className="w-28 rounded-full px-3" onChange={(e) => set({ minutes: e.target.value })} />
				</div>
			</div>
			<div className="space-y-1.5">
				<label htmlFor={`${id}-track`} className="block text-base font-medium">
					Track (optional)
				</label>
				<select id={`${id}-track`} value={draft.trackId} onChange={(e) => set({ trackId: e.target.value })} className="h-11 w-full rounded-[10px] border border-input bg-card px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-primary/30 max-md:text-[16px] md:h-10">
					<option value="">No track</option>
					{draft.trackId && !tracks.some((t) => t.id === draft.trackId) ? <option value={draft.trackId}>Deleted track</option> : null}
					{tracks.map((t) => (
						<option key={t.id} value={t.id}>
							{t.title}
						</option>
					))}
				</select>
			</div>
			<div className="space-y-1.5">
				<label htmlFor={`${id}-takeaway`} className="block text-base font-medium">
					Your takeaway (optional)
				</label>
				<Input id={`${id}-takeaway`} value={draft.takeaway} maxLength={LOG_TAKEAWAY_MAX} placeholder="One line you want to remember" onChange={(e) => set({ takeaway: e.target.value })} />
			</div>
			{error ? (
				<p role="alert" className="text-base text-destructive">
					{error}
				</p>
			) : null}
			<div className="flex justify-end gap-2">
				<Button type="button" size="lg" variant="ghost" onClick={onCancel}>
					Cancel
				</Button>
				<Button type="submit" size="lg" disabled={busy || draft.what.trim() === ""} data-testid="log-save">
					{busy ? "Saving" : editing ? "Save changes" : "Save to your log"}
				</Button>
			</div>
		</form>
	);
}

/** A small modal form for anything the learner studied that Renfy did not see. Adds an entry, or edits one when `entry` is set. */
export function LogDialog({ open, entry, onClose, onSaved }: { open: boolean; entry?: LogEntry; onClose: () => void; onSaved?: () => void }) {
	const api = useApi();
	const qc = useQueryClient();
	const [draft, setDraft] = useState<LogDraft>(draftOf(entry));
	const [error, setError] = useState<string | null>(null);
	const tracks = useEndpoint("tracks", {}, { enabled: open });
	const choices: TrackChoice[] = [...(tracks.data?.active ?? []), ...(entry?.trackId ? (tracks.data?.archived ?? []).filter((t) => t.id === entry.trackId) : [])].map(({ id, title }) => ({ id, title }));

	useEffect(() => {
		if (!open) return;
		setDraft(draftOf(entry));
		setError(null);
	}, [open, entry]);

	const save = useMutation({
		mutationFn: () => (entry ? api.call("editLog", { params: { id: entry.id }, body: bodyOf(draft, true) }) : api.call("addLog", { body: bodyOf(draft) })),
		onSuccess: async () => {
			await Promise.all(["today", "progress", "notebook", "week"].map((n) => qc.invalidateQueries({ queryKey: [n] })));
			onSaved?.();
			onClose();
		},
		onError: () => setError("That was not saved. Try again."),
	});

	return (
		<Dialog open={open} onClose={onClose} title={entry ? "Edit this entry" : "Log learning"} description="Anything you studied counts, even away from Renfy." className="sm:max-w-md">
			<div className="mb-4 flex justify-center">
				<Equipment kind="pencil" size={56} />
			</div>
			<LogFormBody
				draft={draft}
				tracks={choices}
				error={error}
				busy={save.isPending}
				editing={Boolean(entry)}
				onChange={setDraft}
				onSubmit={() => {
					setError(null);
					save.mutate();
				}}
				onCancel={onClose}
			/>
		</Dialog>
	);
}
