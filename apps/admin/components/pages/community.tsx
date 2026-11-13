"use client";

/**
 * Community tracks: the owner's review. What learners shared waits here until it is approved; nothing is shown
 * to other learners before that. Reject and Take down need a reason, which the learner reads. Everything a
 * learner wrote is shown as plain text.
 */
import { useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import { COMMUNITY_LIMITS } from "@renfy/core/contract";
import { checkDecision, type AdminShare } from "@renfy/core/community";
import { Button, Card, CardTitle, Chip, EmptyState, ErrorNote, PageHeader, Query } from "@/components/ui";
import { dateTime, int } from "@/lib/format";
import { fieldClass } from "./shared";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A link that is a web link opens in a new tab; anything else is plain text. */
function webHref(url: string | null): string | null {
	if (!url) return null;
	try {
		const u = new URL(url);
		return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
	} catch {
		return null;
	}
}

/** A reason is typed in a dialog: the learner reads it. */
export function ReasonDialog({
	title,
	help,
	action,
	busy,
	error,
	onConfirm,
	onCancel,
}: {
	title: string;
	help: string;
	action: string;
	busy: boolean;
	error: string | null;
	onConfirm: (reason: string) => void;
	onCancel: () => void;
}) {
	const [text, setText] = useState("");
	const checked = checkDecision(text);
	return (
		<div className="fixed inset-0 z-50 grid place-items-center px-4">
			<button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={onCancel} />
			<form
				role="dialog"
				aria-modal="true"
				aria-label={title}
				className="relative w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-xl"
				onSubmit={(e) => {
					e.preventDefault();
					if (checked.ok && !busy) onConfirm(checked.text);
				}}
			>
				<h2 className="font-display text-lg font-semibold">{title}</h2>
				<p className="mt-2 text-base text-muted-foreground">{help}</p>
				<label htmlFor="reason" className="mt-4 block text-base font-medium">
					Reason
				</label>
				<textarea
					id="reason"
					autoFocus
					rows={4}
					value={text}
					maxLength={COMMUNITY_LIMITS.reasonMax * 2}
					disabled={busy}
					onChange={(e) => setText(e.target.value)}
					className={`${fieldClass} mt-1.5 h-auto w-full py-2`}
				/>
				<p className="mt-1.5 text-sm text-muted-foreground">
					{COMMUNITY_LIMITS.reasonMin} to {COMMUNITY_LIMITS.reasonMax} characters. {text.trim().length > 0 ? `${text.trim().length} so far.` : ""}
				</p>
				{error ? (
					<p role="alert" className="mt-3 text-sm text-destructive">
						{error}
					</p>
				) : null}
				<div className="mt-5 flex justify-end gap-2">
					<Button variant="secondary" onClick={onCancel} disabled={busy}>
						Cancel
					</Button>
					<Button type="submit" variant="destructive" disabled={busy || !checked.ok}>
						{busy ? "Working" : action}
					</Button>
				</div>
			</form>
		</div>
	);
}

/** One shared track in full, so the owner can judge it without leaving the page. */
export function ShareItem({ share, children }: { share: AdminShare; children?: ReactNode }) {
	return (
		<li aria-label={share.title} className="py-4 first:pt-0 last:pb-0">
			<div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
				<div className="min-w-0 flex-1 basis-72">
					<h3 className="break-words font-display text-base font-semibold">{share.title}</h3>
					<p className="mt-0.5 text-sm text-muted-foreground">
						<span className="font-medium text-foreground">{share.author.name}</span>
						<span className="mx-1.5" aria-hidden="true">
							,
						</span>
						<span className="break-all">{share.author.email}</span>
					</p>
					<p className="mt-0.5 text-sm text-muted-foreground">
						Sent {dateTime(share.sentAt)}, version {share.version}, {plural(share.sections, "section")}, about {plural(share.hours, "hour")}
						{share.learners > 0 ? `, ${plural(share.learners, "learner")} added it` : ""}
					</p>
				</div>
				{children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
			</div>
			<p className="mt-2 max-w-[70ch] whitespace-pre-line break-words text-base">{share.description}</p>
			{share.materialList.length > 0 ? (
				<p className="mt-2 max-w-[70ch] break-words text-sm text-muted-foreground">
					Built on{" "}
					{share.materialList.map((m, i) => {
						const href = webHref(m.url);
						return (
							<span key={`${m.title}-${i}`}>
								{i > 0 ? ", " : ""}
								{href ? (
									<a href={href} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
										{m.title}
									</a>
								) : (
									m.title
								)}
							</span>
						);
					})}
				</p>
			) : null}
			<details className="mt-2">
				<summary className="flex min-h-10 w-fit cursor-pointer items-center rounded-lg text-base font-medium text-primary">Preview all {plural(share.sections, "section")}</summary>
				<ol className="mt-1 max-w-[70ch] divide-y divide-border rounded-xl border border-border">
					{share.sectionList.map((s) => {
						const href = webHref(s.url);
						return (
							<li key={s.id} className="flex min-h-10 items-center justify-between gap-3 px-3 py-1.5">
								<span className="min-w-0 break-words text-base">{s.title}</span>
								{href ? (
									<a href={href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${s.title} in a new tab`} className="inline-flex min-h-10 shrink-0 items-center text-sm font-medium text-primary hover:underline">
										Open
									</a>
								) : (
									<span className="shrink-0 text-sm text-muted-foreground">No link</span>
								)}
							</li>
						);
					})}
				</ol>
			</details>
			{share.reports.length > 0 ? (
				<ul aria-label="Reports" className="mt-3 space-y-2">
					{share.reports.map((r) => (
						<li key={r.id} className="rounded-xl bg-secondary/60 px-3 py-2 text-sm">
							<span className="font-medium">{r.by}</span>, {dateTime(r.at)}
							<p className="mt-0.5 break-words text-base">{r.reason}</p>
						</li>
					))}
				</ul>
			) : null}
		</li>
	);
}

type Pending = { kind: "reject" | "takedown"; share: AdminShare };

export function CommunityPage() {
	const q = useEndpoint("adminCommunity");
	const done = { invalidates: ["adminCommunity", "adminOverview"] as const };
	const approve = useMutation(useMutate("adminApproveShare", { invalidates: [...done.invalidates] }));
	const reject = useMutation(useMutate("adminRejectShare", { invalidates: [...done.invalidates] }));
	const takeDown = useMutation(useMutate("adminTakeDownShare", { invalidates: [...done.invalidates] }));
	const [pending, setPending] = useState<Pending | null>(null);
	const [error, setError] = useState<string | null>(null);
	const d = q.data;
	const message = (err: unknown) => (err instanceof Error && err.message ? err.message : "That did not save. Try again.");
	const reported = d?.approved.filter((s) => s.reports.length > 0) ?? [];
	const rest = d?.approved.filter((s) => s.reports.length === 0) ?? [];
	const busy = approve.isPending || reject.isPending || takeDown.isPending;
	return (
		<>
			<PageHeader title="Community tracks">Tracks learners shared. Nothing is shown to other learners until you approve it.</PageHeader>
			<Query query={q}>
				{d ? (
					<div className="space-y-4">
						{approve.isError ? <ErrorNote>{message(approve.error)}</ErrorNote> : null}
						<Card aria-label="Waiting for review">
							<CardTitle hint={d.queue.length > 0 ? `${int(d.queue.length)} waiting, oldest first` : undefined}>Waiting for review</CardTitle>
							{d.queue.length === 0 ? (
								<EmptyState title="Nothing is waiting">New shares show here, oldest first.</EmptyState>
							) : (
								<ul className="divide-y divide-border">
									{d.queue.map((s) => (
										<ShareItem key={s.id} share={s}>
											<Button size="sm" disabled={busy} aria-label={`Approve ${s.title}`} onClick={() => approve.mutate({ params: { id: s.id } })}>
												Approve
											</Button>
											<Button
												size="sm"
												variant="secondary"
												disabled={busy}
												aria-label={`Reject ${s.title}`}
												onClick={() => {
													setError(null);
													setPending({ kind: "reject", share: s });
												}}
											>
												Reject
											</Button>
										</ShareItem>
									))}
								</ul>
							)}
						</Card>
						{reported.length > 0 ? (
							<Card aria-label="Reported">
								<CardTitle hint={`${int(reported.length)} with reports`}>Reported</CardTitle>
								<ul className="divide-y divide-border">
									{reported.map((s) => (
										<ShareItem key={s.id} share={s}>
											<TakeDownButton share={s} disabled={busy} onPick={() => (setError(null), setPending({ kind: "takedown", share: s }))} />
										</ShareItem>
									))}
								</ul>
							</Card>
						) : null}
						<Card aria-label="Shared now">
							<CardTitle hint={d.approved.length > 0 ? `${int(d.approved.length)} shared, most added first` : undefined}>Shared now</CardTitle>
							{rest.length === 0 && reported.length === 0 ? (
								<EmptyState title="Nothing is shared yet">Approved tracks show here.</EmptyState>
							) : rest.length === 0 ? (
								<p className="text-base text-muted-foreground">Every shared track has a report. They are listed above.</p>
							) : (
								<ul className="divide-y divide-border">
									{rest.map((s) => (
										<ShareItem key={s.id} share={s}>
											<TakeDownButton share={s} disabled={busy} onPick={() => (setError(null), setPending({ kind: "takedown", share: s }))} />
										</ShareItem>
									))}
								</ul>
							)}
						</Card>
					</div>
				) : null}
			</Query>
			{pending ? (
				<ReasonDialog
					title={pending.kind === "reject" ? "Reject this track" : "Take down this track"}
					help={
						pending.kind === "reject"
							? `The learner will read this. Say what to change so they can share "${pending.share.title}" again.`
							: `The learner will read this. "${pending.share.title}" stops showing to other learners. Learners who added it keep their copy.`
					}
					action={pending.kind === "reject" ? "Reject" : "Take down"}
					busy={reject.isPending || takeDown.isPending}
					error={error}
					onCancel={() => setPending(null)}
					onConfirm={(reason) => {
						setError(null);
						const run = pending.kind === "reject" ? reject : takeDown;
						run.mutate({ params: { id: pending.share.id }, body: { reason } }, { onSuccess: () => setPending(null), onError: (err) => setError(message(err)) });
					}}
				/>
			) : null}
		</>
	);
}

function TakeDownButton({ share, disabled, onPick }: { share: AdminShare; disabled: boolean; onPick: () => void }) {
	return (
		<>
			{share.reports.length > 0 ? <Chip tone="warn">{plural(share.reports.length, "report")}</Chip> : null}
			<Button size="sm" variant="secondary" disabled={disabled} aria-label={`Take down ${share.title}`} onClick={onPick}>
				Take down
			</Button>
		</>
	);
}
