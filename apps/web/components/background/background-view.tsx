"use client";

/**
 * Background agents: what the tutor and the track designer are doing for this learner, and what they found.
 * A stage, then one calm list. Running work updates on its own.
 */
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BookOpenText, Hammer, LayoutTemplate, PencilRuler, Search } from "lucide-react";
import { useApi, useEndpoint } from "@renfy/client/react";
import { agoLabel } from "@renfy/core/sessions";
import type { BackgroundJob } from "@renfy/core/teaching";
import { Button, Chip, Dialog, EmptyState, Equipment, LinkButton, Markdown, Spinner, Stage } from "@/components/ui";

const KIND_ICON = { research: Search, visual: PencilRuler, demo: Hammer, design: LayoutTemplate } as const;
const STATUS = { queued: "Waiting to start", running: "Working", done: "Done", error: "Stopped" } as const;

function Status({ job }: { job: BackgroundJob }) {
	if (job.status === "done") return <Chip tone="success">{STATUS.done}</Chip>;
	if (job.status === "error") return <Chip tone="warning">{STATUS.error}</Chip>;
	return (
		<span role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
			<Spinner className="size-3.5" label={STATUS[job.status]} />
			{STATUS[job.status]}
		</span>
	);
}

function JobRow({ job, now, onStop }: { job: BackgroundJob; now: Date; onStop: (job: BackgroundJob) => void }) {
	const Icon = KIND_ICON[job.kind as keyof typeof KIND_ICON] ?? BookOpenText;
	const open = job.chatId ? `/chat/${encodeURIComponent(job.chatId)}` : job.designId ? `/tracks/new?design=${encodeURIComponent(job.designId)}` : null;
	const openLabel = job.chatId ? "Open the session" : job.trackId ? "Open the track" : "Open the plan";
	const stoppable = !!job.chatId && (job.status === "queued" || job.status === "running");
	return (
		<li className="space-y-2 px-1 py-4">
			<div className="flex items-start gap-3">
				<span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary">
					<Icon className="size-[18px] text-muted-foreground" aria-hidden="true" />
				</span>
				<div className="min-w-0 flex-1">
					<h3 className="line-clamp-2 text-base font-medium">{job.title}</h3>
					<p className="text-sm text-muted-foreground">
						{job.label}, started {agoLabel(job.createdAt, now)}
					</p>
				</div>
				<Status job={job} />
			</div>
			<div className="space-y-2 pl-[3.25rem]">
				{job.activity && (job.status === "running" || job.status === "queued") ? <p className="text-base text-muted-foreground">{job.activity}</p> : null}
				{job.error ? <p className="text-base text-muted-foreground">{job.error}</p> : null}
				{job.status === "done" && job.text ? (
					<details>
						<summary className="flex min-h-10 cursor-pointer items-center text-base font-medium text-primary">Read the notes</summary>
						<Markdown className="max-w-[70ch] pt-1">{job.text}</Markdown>
					</details>
				) : job.status === "done" && job.summary ? (
					<p className="max-w-[70ch] text-base text-muted-foreground">{job.summary}</p>
				) : null}
				{open || stoppable ? (
					<div className="flex flex-wrap items-center gap-2">
						{open ? (
							<LinkButton href={open} variant="secondary" size="sm">
								{openLabel}
							</LinkButton>
						) : null}
						{stoppable ? (
							<Button variant="ghost" size="sm" onClick={() => onStop(job)} aria-label={`Stop ${job.title}`}>
								Stop
							</Button>
						) : null}
					</div>
				) : null}
			</div>
		</li>
	);
}

export function BackgroundPage() {
	const api = useApi();
	const qc = useQueryClient();
	const [stopping, setStopping] = useState<BackgroundJob | null>(null);
	const q = useEndpoint("background", {}, { staleTime: 0, refetchInterval: (s) => (s.state.data?.jobs.some((j) => j.status === "queued" || j.status === "running") ? 3000 : false) });
	const stop = useMutation({
		mutationFn: (id: string) => api.call("stopBackground", { params: { id } }),
		onSuccess: () => qc.invalidateQueries({ queryKey: ["background"] }),
	});
	const jobs = q.data?.jobs ?? [];
	const now = new Date();

	return (
		<div className="space-y-9">
			<Stage
				title="Background agents"
				action={
					<LinkButton href="/tracks/new" size="lg">
						Plan a track
					</LinkButton>
				}
				equipment={<Equipment kind="stopwatch" size={120} float />}
			>
				Research, figures and demonstrations the tutor makes while you learn, and tracks being planned for you.
			</Stage>

			<div className="mx-auto w-full max-w-3xl">
				{q.isLoading ? (
					<div className="flex min-h-48 items-center justify-center">
						<Spinner className="size-6" label="Loading background work" />
					</div>
				) : q.error ? (
					<p role="alert" className="text-base text-destructive">
						We could not load this list. Reload the page to try again.
					</p>
				) : jobs.length === 0 ? (
					<EmptyState
						title="Nothing is running"
						equipment={<Equipment kind="notebook" size={72} />}
						action={
							<LinkButton href="/today" variant="secondary">
								Go to Today
							</LinkButton>
						}
					>
						When the tutor looks something up, draws a figure or builds a demonstration during a session, it shows here.
					</EmptyState>
				) : (
					<ul aria-label="Background work" className="divide-y divide-border rounded-2xl border border-border bg-card px-4">
						{jobs.map((job) => (
							<JobRow key={job.id} job={job} now={now} onStop={setStopping} />
						))}
					</ul>
				)}
				{stop.isError ? (
					<p role="alert" className="mt-3 text-base text-destructive">
						That could not be stopped. Try again.
					</p>
				) : null}
			</div>

			<Dialog open={!!stopping} onClose={() => setStopping(null)} title="Stop this work?" description="The tutor carries on without it. You cannot undo this.">
				<div className="mt-4 flex flex-wrap justify-end gap-2">
					<Button variant="secondary" onClick={() => setStopping(null)}>
						Keep it running
					</Button>
					<Button
						variant="destructive"
						onClick={() => {
							if (stopping) stop.mutate(stopping.id);
							setStopping(null);
						}}
					>
						Stop it
					</Button>
				</div>
			</Dialog>
		</div>
	);
}
