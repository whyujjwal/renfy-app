"use client";

/**
 * Plan a track: say what you want to learn, watch Renfy work, read the plan,
 * ask for changes, start it. Four views of one flow: the form, the working
 * view (polls the design every 1.5 seconds), the plan to review, and a failed
 * design. The design id lives in the address, so a reload resumes it.
 * DesignerBody is props in, markup out.
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BookOpen, ExternalLink } from "lucide-react";
import { endpointKey, useEndpoint, useMutate } from "@renfy/client/react";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import type { DesignView } from "@renfy/core/contract";
import type { CourseView } from "@renfy/core/course";
import { BudgetNotice, Button, Card, Equipment, Field, Input, LinkButton, Spinner, Stage, Textarea } from "@/components/ui";
import { PageTitle } from "@/components/shell/top-bar";
import { cn } from "@/lib/cn";
import { HOURS, designBody, designUrl, formFromInput, formReady, messageOf, minutesText, noticeOf, phaseForDesign, safeUrl, timeLeft, type DesignForm, type DesignerPhase, EMPTY_FORM } from "./track-utils";

const COLUMN = "mx-auto mt-9 max-w-2xl space-y-6";
const sectionTitle = "font-display text-xl font-bold leading-tight";

function ErrorLine({ error }: { error: string | null }) {
	return error ? (
		<p role="alert" className="text-base text-destructive">
			{error}
		</p>
	) : null;
}

function FormView({ form, onForm, onStart, busy, error, notice }: { form: DesignForm; onForm: (patch: Partial<DesignForm>) => void; onStart: () => void; busy: boolean; error: string | null; notice: Notice | null }) {
	return (
		<>
			<Stage title="Plan a track" equipment={<Equipment kind="pencil" size={112} float className="max-sm:size-20!" />}>
				Tell Renfy what you want to learn. It looks for the best free books, courses and videos, checks the links, and plans the track around your time.
			</Stage>
			<div className={COLUMN}>
				<p className="text-base text-muted-foreground">
					Already have a list?{" "}
					<Link href="/tracks/import" className="font-medium text-primary underline-offset-4 hover:underline">
						Import it
					</Link>
					. Or{" "}
					<Link href="/tracks" className="font-medium text-primary underline-offset-4 hover:underline">
						start from a ready-made track
					</Link>
					.
				</p>
				{notice ? <BudgetNotice notice={notice} /> : <ErrorLine error={error} />}
				<form
					className="space-y-6"
					onSubmit={(e) => {
						e.preventDefault();
						if (formReady(form) && !busy) onStart();
					}}
				>
					<Field label="What do you want to learn?">
						{(p) => <Input {...p} value={form.goal} maxLength={300} placeholder="For example: linear algebra for machine learning" onChange={(e) => onForm({ goal: e.target.value })} />}
					</Field>
					<Field label="Why? What do you want to be able to do?">
						{(p) => <Textarea {...p} value={form.why} maxLength={1000} rows={3} onChange={(e) => onForm({ why: e.target.value })} />}
					</Field>
					<Field label="What do you already know?">
						{(p) => <Textarea {...p} value={form.background} maxLength={1000} rows={3} onChange={(e) => onForm({ background: e.target.value })} />}
					</Field>
					<div className="space-y-2">
						<span id="hours-label" className="block text-base font-medium">
							Hours a week
						</span>
						<div role="radiogroup" aria-labelledby="hours-label" className="flex flex-wrap gap-2">
							{HOURS.map((h) => (
								<Button key={h} role="radio" aria-checked={form.hours === h} size="lg" className="min-w-12 rounded-full" variant={form.hours === h ? "default" : "secondary"} onClick={() => onForm({ hours: h })}>
									{h}
								</Button>
							))}
						</div>
					</div>
					<Field label="Links or books you already have (optional)">
						{(p) => <Textarea {...p} value={form.haveMaterials} maxLength={2000} rows={3} onChange={(e) => onForm({ haveMaterials: e.target.value })} />}
					</Field>
					<Field label="What kind of material do you like? (optional)" hint="Videos, books, hands-on exercises, short lessons.">
						{(p) => <Input {...p} value={form.preferences} maxLength={1000} onChange={(e) => onForm({ preferences: e.target.value })} />}
					</Field>
					<Button type="submit" size="xl" disabled={!formReady(form) || busy}>
						{busy ? "Starting" : "Plan my track"}
					</Button>
				</form>
			</div>
		</>
	);
}

function ReviseFormView({ title, form, onForm, onStart, busy, error, notice }: { title: string; form: DesignForm; onForm: (patch: Partial<DesignForm>) => void; onStart: () => void; busy: boolean; error: string | null; notice: Notice | null }) {
	return (
		<>
			<Stage title="Change the plan" equipment={<Equipment kind="pencil" size={112} float className="max-sm:size-20!" />}>
				{title ? `Say what should be different in "${title}". ` : "Say what should be different. "}
				Renfy keeps what works and updates the rest. Your progress on sections that stay is kept.
			</Stage>
			<div className={COLUMN}>
				{notice ? <BudgetNotice notice={notice} /> : <ErrorLine error={error} />}
				<form
					className="space-y-6"
					onSubmit={(e) => {
						e.preventDefault();
						if (formReady(form) && !busy) onStart();
					}}
				>
					<Field label="What should change?" hint="For example: fewer videos, and add a unit on probability.">
						{(p) => <Textarea {...p} value={form.goal} maxLength={300} rows={4} onChange={(e) => onForm({ goal: e.target.value })} />}
					</Field>
					<Button type="submit" size="xl" disabled={!formReady(form) || busy}>
						{busy ? "Starting" : "Update the plan"}
					</Button>
				</form>
			</div>
		</>
	);
}

function WorkingView({ design, onCancel, busy, error }: { design: DesignView | null; onCancel: () => void; busy: boolean; error: string | null }) {
	const lines = (design?.activity ?? []).slice(-6);
	return (
		<>
			<Stage title="Planning your track" equipment={<Equipment kind="stopwatch" size={112} float className="max-sm:size-20!" />}>
				This takes a few minutes. You can leave this page and come back. Renfy keeps working.
			</Stage>
			<div className={COLUMN}>
				<ErrorLine error={error} />
				<ul aria-live="polite" aria-label="What Renfy is doing" className="space-y-3 text-base">
					{lines.length === 0 ? (
						<li className="flex items-center gap-2.5 text-muted-foreground">
							<Spinner className="size-4" label="Getting started" />
							Getting started
						</li>
					) : null}
					{lines.map((line, i) => {
						const last = i === lines.length - 1;
						return (
							<li key={`${line.at}-${i}`} className={cn("flex items-start gap-2.5", last ? "font-medium" : "text-muted-foreground")}>
								<span className={cn("mt-2 size-2 shrink-0 rounded-full", last ? "bg-primary" : "bg-border")} aria-hidden="true" />
								<span className="min-w-0 break-words">{line.text}</span>
							</li>
						);
					})}
				</ul>
				<Button variant="secondary" disabled={busy} onClick={onCancel}>
					Cancel
				</Button>
			</div>
		</>
	);
}

function PlanView({ plan, minutes, weeks, hours }: { plan: CourseView; minutes: number | null; weeks: number | null; hours: number | undefined }) {
	const total = minutes ?? plan.minutesLeft;
	return (
		<div className="space-y-9">
			<section>
				<h2 className="text-2xl leading-tight">{plan.title}</h2>
				{plan.summary ? <p className="mt-2 text-base text-muted-foreground">{plan.summary}</p> : null}
				<p className="mt-3 text-base">
					{timeLeft(total).replace(/^a/, "A")} of study
					{weeks !== null && hours ? `, about ${weeks} ${weeks === 1 ? "week" : "weeks"} at ${hours} hours a week` : ""}.
				</p>
			</section>

			{plan.materials.length > 0 ? (
				<section aria-label="Materials" className="space-y-3">
					<h2 className={sectionTitle}>What you will use</h2>
					<ul className="space-y-1">
						{plan.materials.map((m) => {
							const href = safeUrl(m.url);
							return (
								<li key={m.id} className="flex items-start gap-3 px-2 py-2">
									<span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary" aria-hidden="true">
										<BookOpen className="size-4 text-muted-foreground" />
									</span>
									<span className="min-w-0 flex-1">
										{href ? (
											<a href={href} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 text-base font-medium hover:text-primary">
												{m.title}
												<ExternalLink className="size-3.5" aria-hidden="true" />
											</a>
										) : (
											<span className="text-base font-medium">{m.title}</span>
										)}
										<span className="mt-0.5 block text-sm text-muted-foreground">{[m.author, m.kind, m.free ? "free" : "may cost money"].filter(Boolean).join(", ")}</span>
										{m.why ? <span className="mt-1 block text-base">{m.why}</span> : null}
									</span>
								</li>
							);
						})}
					</ul>
				</section>
			) : null}

			<section aria-label="The plan" className="space-y-4">
				<h2 className={sectionTitle}>The plan</h2>
				{plan.chapters.map((unit) => (
					<Card key={unit.chapter} className="overflow-hidden p-0">
						<h3 className="font-display border-b border-border px-5 py-3 text-lg font-bold">
							Unit {unit.chapter}: {unit.title}
						</h3>
						<ul className="divide-y divide-border">
							{unit.sections.map((s) => (
								<li key={s.id} className="px-5 py-3">
									<span className="flex items-baseline justify-between gap-4">
										<span className="text-base font-medium">{s.title}</span>
										<span className="shrink-0 text-sm tabular-nums text-muted-foreground">{minutesText(s.minutes)}</span>
									</span>
									{s.where ? <span className="mt-0.5 block text-sm text-muted-foreground">{s.where}</span> : null}
									{s.objectives && s.objectives.length > 0 ? (
										<ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-sm">
											{s.objectives.map((o, i) => (
												<li key={i}>{o}</li>
											))}
										</ul>
									) : null}
								</li>
							))}
						</ul>
					</Card>
				))}
			</section>
		</div>
	);
}

export interface ReviewViewProps {
	design: DesignView;
	revising: boolean;
	feedback: string;
	showFeedback: boolean;
	busy: boolean;
	error: string | null;
	notice: Notice | null;
	onFeedback: (text: string) => void;
	onShowFeedback: () => void;
	onRevise: () => void;
	onAccept: () => void;
	onStartOver: () => void;
}

function ReviewView(p: ReviewViewProps) {
	const { design, revising, feedback, showFeedback, busy } = p;
	const plan = design.plan;
	if (!plan) return null;
	const accepted = design.status === "accepted";
	return (
		<>
			<Stage title={revising ? "Your new plan is ready" : "Your track is ready"} equipment={<Equipment kind="book" size={112} float className="max-sm:size-20!" />}>
				{plan.materials.some((m) => m.id === "sample")
					? "This is a sample plan, made without research, so you can see how a track looks."
					: "Check the plan. Every link was opened and checked while it was made."}
			</Stage>
			<div className="mx-auto mt-9 max-w-2xl space-y-9">
				{p.notice ? <BudgetNotice notice={p.notice} /> : <ErrorLine error={p.error} />}
				<PlanView plan={plan} minutes={design.minutes} weeks={design.weeks} hours={design.input.hoursPerWeek} />
				{showFeedback && !accepted ? (
					<section className="space-y-3">
						<Field label="What should change?">
							{(f) => <Textarea {...f} value={feedback} maxLength={2000} rows={3} placeholder="For example: fewer videos, and add a unit on probability." onChange={(e) => p.onFeedback(e.target.value)} />}
						</Field>
						<Button disabled={busy || feedback.trim() === ""} onClick={p.onRevise}>
							{busy ? "Starting" : "Update the plan"}
						</Button>
					</section>
				) : null}
				<div className="flex flex-wrap items-center gap-2">
					{accepted && design.trackId ? (
						<LinkButton size="xl" href={`/tracks/${encodeURIComponent(design.trackId)}`}>
							Open the track
						</LinkButton>
					) : (
						<>
							<Button size="xl" disabled={busy} onClick={p.onAccept}>
								{revising ? "Save these changes" : "Start this track"}
							</Button>
							{!showFeedback ? (
								<Button variant="secondary" size="xl" disabled={busy} onClick={p.onShowFeedback}>
									Change something
								</Button>
							) : null}
							<Button variant="ghost" size="xl" disabled={busy} onClick={p.onStartOver}>
								Start over
							</Button>
						</>
					)}
				</div>
			</div>
		</>
	);
}

function FailedView({ design, onStartOver, error }: { design: DesignView | null; onStartOver: () => void; error: string | null }) {
	return (
		<Stage title="That did not work" action={<Button size="xl" onClick={onStartOver}>Try again</Button>}>
			<span role="alert">{error ?? design?.error ?? "Renfy could not build a plan for this. Try again."}</span>
		</Stage>
	);
}

export interface DesignerBodyProps {
	phase: DesignerPhase;
	revise: { trackId: string; title: string } | null;
	form: DesignForm;
	onForm: (patch: Partial<DesignForm>) => void;
	onStart: () => void;
	design: DesignView | null;
	feedback: string;
	onFeedback: (text: string) => void;
	showFeedback: boolean;
	onShowFeedback: () => void;
	onRevise: () => void;
	onAccept: () => void;
	onCancel: () => void;
	onStartOver: () => void;
	busy: boolean;
	error: string | null;
	notice: Notice | null;
}

export function DesignerBody(p: DesignerBodyProps): ReactNode {
	switch (p.phase) {
		case "form":
			return p.revise ? (
				<ReviseFormView title={p.revise.title} form={p.form} onForm={p.onForm} onStart={p.onStart} busy={p.busy} error={p.error} notice={p.notice} />
			) : (
				<FormView form={p.form} onForm={p.onForm} onStart={p.onStart} busy={p.busy} error={p.error} notice={p.notice} />
			);
		case "working":
			return <WorkingView design={p.design} onCancel={p.onCancel} busy={p.busy} error={p.error} />;
		case "review":
			return p.design ? (
				<ReviewView
					design={p.design}
					revising={p.revise !== null || Boolean(p.design.input.reviseTrackId)}
					feedback={p.feedback}
					showFeedback={p.showFeedback}
					busy={p.busy}
					error={p.error}
					notice={p.notice}
					onFeedback={p.onFeedback}
					onShowFeedback={p.onShowFeedback}
					onRevise={p.onRevise}
					onAccept={p.onAccept}
					onStartOver={p.onStartOver}
				/>
			) : null;
		case "failed":
			return <FailedView design={p.design} onStartOver={p.onStartOver} error={p.error} />;
	}
}

export function Designer() {
	const router = useRouter();
	const qc = useQueryClient();
	const params = useSearchParams();
	const reviseId = params.get("revise");
	const designId = params.get("design");

	const designQuery = useEndpoint(
		"design",
		{ params: { id: designId ?? "none" } },
		{
			enabled: designId !== null,
			// Poll while Renfy works; a reload comes back to the same design.
			refetchInterval: (q) => (q.state.data?.status === "running" ? 1500 : false),
			retry: (count, err) => (err as { status?: number }).status !== 404 && count < 2,
		},
	);
	const reviseTrack = useEndpoint("track", { params: { id: reviseId ?? "none" } }, { enabled: reviseId !== null });

	const start = useMutation(useMutate("startDesign"));
	const reviseDesign = useMutation(useMutate("reviseDesign"));
	const accept = useMutation(useMutate("acceptDesign", { invalidates: ["tracks", "today", "track"] }));
	const cancel = useMutation(useMutate("cancelDesign"));

	const [form, setForm] = useState<DesignForm>(EMPTY_FORM);
	const [seeded, setSeeded] = useState(false);
	const [feedback, setFeedback] = useState("");
	const [showFeedback, setShowFeedback] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<Notice | null>(null);

	const design = designId ? (designQuery.data ?? null) : null;
	// A resumed page fills the form from what was asked for, once.
	if (!seeded && design) {
		setSeeded(true);
		setForm(formFromInput(design.input));
	}

	const gone = designId !== null && (designQuery.error as { status?: number } | null)?.status === 404;
	const phase: DesignerPhase = designId === null || gone ? "form" : design ? phaseForDesign(design, reviseId !== null) : "working";
	const reviseTarget = reviseId ? { trackId: reviseId, title: reviseTrack.data?.title ?? "" } : design?.input.reviseTrackId ? { trackId: design.input.reviseTrackId, title: "" } : null;

	const fail = (err: unknown, fallback: string) => {
		const n = noticeOf(err);
		setNotice(n);
		setError(n ? null : messageOf(err, fallback));
	};
	const clear = () => {
		setError(null);
		setNotice(null);
	};
	const hold = (v: DesignView) => {
		qc.setQueryData(endpointKey("design", { id: v.id }), v);
		router.replace(designUrl(v.id, reviseId));
	};

	const onStart = async () => {
		setBusy(true);
		clear();
		try {
			const body = reviseId ? { goal: form.goal.trim(), reviseTrackId: reviseId } : designBody(form);
			hold(await start.mutateAsync({ body }));
		} catch (err) {
			fail(err, "Renfy could not start. Try again.");
		} finally {
			setBusy(false);
		}
	};

	const onRevise = async () => {
		if (!design) return;
		setBusy(true);
		clear();
		try {
			const next = await reviseDesign.mutateAsync({ params: { id: design.id }, body: { feedback: feedback.trim() } });
			setFeedback("");
			setShowFeedback(false);
			hold(next);
		} catch (err) {
			fail(err, "Renfy could not start. Try again.");
		} finally {
			setBusy(false);
		}
	};

	const onAccept = async () => {
		if (!design) return;
		setBusy(true);
		clear();
		try {
			const { trackId } = await accept.mutateAsync({ params: { id: design.id } });
			router.push(`/tracks/${encodeURIComponent(trackId)}`);
		} catch (err) {
			fail(err, "The track was not saved. Try again.");
			setBusy(false);
		}
	};

	const startOver = () => {
		clear();
		setFeedback("");
		setShowFeedback(false);
		setSeeded(false);
		router.replace(designUrl(null, reviseId));
	};

	const onCancel = async () => {
		if (!design) return;
		setBusy(true);
		try {
			await cancel.mutateAsync({ params: { id: design.id } });
		} catch {
			// Already gone is fine; go back to the form either way.
		} finally {
			setBusy(false);
		}
		startOver();
	};

	return (
		<>
			<PageTitle title={reviseId ? "Change the plan" : "Plan a track"} />
			{designId !== null && !design && !gone && !designQuery.isError ? (
				<div className="flex justify-center py-24">
					<Spinner className="size-6" label="Loading the plan" />
				</div>
			) : (
				<DesignerBody
					phase={designQuery.isError && !gone ? "failed" : phase}
					revise={reviseTarget}
					form={form}
					onForm={(patch) => setForm((f) => ({ ...f, ...patch }))}
					onStart={() => void onStart()}
					design={design}
					feedback={feedback}
					onFeedback={setFeedback}
					showFeedback={showFeedback}
					onShowFeedback={() => setShowFeedback(true)}
					onRevise={() => void onRevise()}
					onAccept={() => void onAccept()}
					onCancel={() => void onCancel()}
					onStartOver={startOver}
					busy={busy}
					error={error ?? (gone ? "Renfy could not find that plan. Start again." : null)}
					notice={notice}
				/>
			)}
		</>
	);
}
