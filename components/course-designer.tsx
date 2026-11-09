"use client";

/**
 * THE COURSE DESIGNER (Renfy): say what you want to learn, watch Renfy look
 * for the best material, review the plan, ask for changes, then start it.
 * The page is four views of one flow: the form, the working view (polls the
 * design every 1.5 seconds), the plan to review, and a failed design.
 * CourseDesignerBody is pure props in, markup out (the render-test seam);
 * CourseDesigner holds the state and talks to /api/courses/designs.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLinkIcon } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { readingLeft } from "@/components/course-view";
import { planMinutes, planWeeks, type CourseDefinition, type CourseSection } from "@/src/core";

export type DesignerPhase = "form" | "working" | "review" | "failed";

export interface FormValues {
	goal: string;
	why: string;
	background: string;
	hours: number;
	haveMaterials: string;
	preferences: string;
}

export const EMPTY_FORM: FormValues = { goal: "", why: "", background: "", hours: 4, haveMaterials: "", preferences: "" };

const HOURS = [2, 4, 6, 10];

/** The slice of a design record the page shows (mirrors src/store/course-designs.ts). */
export interface DesignView {
	id: string;
	status: "running" | "ready" | "error" | "cancelled" | "accepted";
	activity: { at: string; text: string }[];
	plan?: CourseDefinition;
	error?: string;
	/** What the learner asked for, so a resumed page can refill the form. */
	input?: { goal?: string; why?: string; background?: string; hoursPerWeek?: number; haveMaterials?: string; preferences?: string };
	reviseCourseId?: string;
}

/** The view a design in this state belongs on. */
export function phaseForDesign(design: DesignView | null, existing: CourseDefinition | null): DesignerPhase {
	if (design?.status === "running") return "working";
	if (design?.status === "ready") return "review";
	if (design?.status === "error") return "failed";
	return existing ? "review" : "form";
}

/** The page address that holds a design (and the course being changed), so a reload comes back to it. */
export function designUrl(designId: string | null, reviseCourseId: string | null): string {
	const query = [reviseCourseId ? `revise=${encodeURIComponent(reviseCourseId)}` : "", designId ? `design=${encodeURIComponent(designId)}` : ""].filter(Boolean).join("&");
	return query ? `/tracks/new?${query}` : "/tracks/new";
}

export interface DesignerBodyProps {
	phase: DesignerPhase;
	form: FormValues;
	onForm: (patch: Partial<FormValues>) => void;
	onDesign: () => void;
	design: DesignView | null;
	/** The saved course being changed (the ?revise link). */
	existing: CourseDefinition | null;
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
}

function minutesText(minutes: number): string {
	if (minutes < 60) return `${minutes} min`;
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return m === 0 ? `${h} ${h === 1 ? "hour" : "hours"}` : `${h} ${h === 1 ? "hour" : "hours"} ${m} min`;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
	return (
		<label className="block space-y-1.5">
			<span className="block text-sm font-medium">{label}</span>
			{hint && <span className="block text-[13px] text-muted-foreground">{hint}</span>}
			{children}
		</label>
	);
}

function ErrorLine({ error }: { error: string | null }) {
	return error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null;
}

function FormView({ form, onForm, onDesign, busy, error }: Pick<DesignerBodyProps, "form" | "onForm" | "onDesign" | "busy" | "error">) {
	const ready = form.goal.trim().length >= 3;
	return (
		<div className="space-y-6">
			<header className="space-y-1">
				<h1 className="font-title text-[34px]">Add a track</h1>
				<p className="text-sm text-muted-foreground">
					Tell Renfy what you want to learn. It looks for the best free books, courses and videos, checks the links, and plans the track around your time.
				</p>
				<p className="text-sm text-muted-foreground">
					Already have a list?{" "}
					<Link href="/tracks/import" className="font-medium text-primary hover:underline">Import it</Link>
				</p>
			</header>
			<ErrorLine error={error} />
			<form
				className="space-y-5 rounded-2xl border border-border bg-card p-6"
				onSubmit={(e) => {
					e.preventDefault();
					if (ready && !busy) onDesign();
				}}
			>
				<Field label="What do you want to learn?">
					<Input data-testid="goal" value={form.goal} maxLength={300} placeholder="For example: linear algebra for machine learning" onChange={(e) => onForm({ goal: e.target.value })} />
				</Field>
				<Field label="Why? What do you want to be able to do?">
					<Textarea data-testid="why" value={form.why} maxLength={1000} rows={2} onChange={(e) => onForm({ why: e.target.value })} />
				</Field>
				<Field label="What do you already know?">
					<Textarea data-testid="background" value={form.background} maxLength={1000} rows={2} onChange={(e) => onForm({ background: e.target.value })} />
				</Field>
				<div className="space-y-1.5">
					<span id="hours-label" className="block text-sm font-medium">Hours a week</span>
					<div role="radiogroup" aria-labelledby="hours-label" className="flex flex-wrap gap-2">
						{HOURS.map((h) => (
							<Button
								key={h}
								type="button"
								role="radio"
								aria-checked={form.hours === h}
								data-testid={`hours-${h}`}
								size="sm"
								variant={form.hours === h ? "default" : "secondary"}
								onClick={() => onForm({ hours: h })}
							>
								{h}
							</Button>
						))}
					</div>
				</div>
				<Field label="Links or books you already have (optional)">
					<Textarea data-testid="have" value={form.haveMaterials} maxLength={1000} rows={2} onChange={(e) => onForm({ haveMaterials: e.target.value })} />
				</Field>
				<Field label="What kind of material do you like? (optional)" hint="Videos, books, hands-on exercises, short lessons.">
					<Input data-testid="preferences" value={form.preferences} maxLength={1000} onChange={(e) => onForm({ preferences: e.target.value })} />
				</Field>
				<Button type="submit" disabled={!ready || busy}>
					{busy ? "Starting…" : "Design my track"}
				</Button>
			</form>
		</div>
	);
}

function WorkingView({ design, onCancel, busy, error }: Pick<DesignerBodyProps, "design" | "onCancel" | "busy" | "error">) {
	const lines = (design?.activity ?? []).slice(-6);
	return (
		<div className="space-y-6">
			<header className="space-y-1">
				<h1 className="font-title text-[34px]">Designing your track</h1>
				<p className="text-sm text-muted-foreground">This takes a few minutes. You can leave this page and come back. Renfy keeps working.</p>
			</header>
			<ErrorLine error={error} />
			<div className="rounded-2xl border border-border bg-card p-6">
				<ul aria-live="polite" aria-label="What Renfy is doing" className="space-y-2 text-sm">
					{lines.length === 0 && <li className="text-muted-foreground">Getting started…</li>}
					{lines.map((line, i) => (
						<li key={`${line.at}-${i}`} className={i === lines.length - 1 ? "font-medium" : "text-muted-foreground"}>
							{line.text}
						</li>
					))}
				</ul>
				<Button className="mt-5" variant="secondary" size="sm" disabled={busy} onClick={onCancel}>
					Cancel
				</Button>
			</div>
		</div>
	);
}

function sectionsByUnit(course: CourseDefinition): { chapter: number; title: string; sections: CourseSection[] }[] {
	const units = new Map<number, { chapter: number; title: string; sections: CourseSection[] }>();
	for (const s of course.sections) {
		const unit = units.get(s.chapter) ?? { chapter: s.chapter, title: s.chapterTitle, sections: [] };
		unit.sections.push(s);
		units.set(s.chapter, unit);
	}
	return [...units.values()];
}

function PlanView({ course, hours }: { course: CourseDefinition; hours: number | undefined }) {
	const total = planMinutes(course);
	const weeks = planWeeks(course, hours);
	return (
		<div className="space-y-6">
			<section className="rounded-2xl border border-border bg-card p-6">
				<h2 className="font-title text-[26px]">{course.title}</h2>
				{course.summary && <p className="mt-2 text-sm text-muted-foreground">{course.summary}</p>}
				<p className="mt-3 text-sm">
					{readingLeft(total)} of study{weeks !== null && hours ? `, about ${weeks} ${weeks === 1 ? "week" : "weeks"} at ${hours} hours a week` : ""}.
				</p>
			</section>

			<section aria-label="Materials" className="space-y-3">
				<h2 className="text-base font-semibold">What you will use</h2>
				<ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
					{course.materials.map((m) => (
						<li key={m.id} data-testid={`material-${m.id}`} className="px-5 py-4">
							<a href={m.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 text-[15px] font-semibold hover:text-primary">
								{m.title}
								<ExternalLinkIcon className="size-3.5" aria-hidden="true" />
							</a>
							<span className="mt-0.5 block text-[13px] text-muted-foreground">
								{[m.author, m.kind, m.free ? "free" : "may cost money"].filter(Boolean).join(", ")}
							</span>
							{m.why && <span className="mt-1 block text-sm">{m.why}</span>}
						</li>
					))}
				</ul>
			</section>

			<section aria-label="The plan" className="space-y-3">
				<h2 className="text-base font-semibold">The plan</h2>
				{sectionsByUnit(course).map((unit) => (
					<div key={unit.chapter} className="overflow-hidden rounded-2xl border border-border bg-card">
						<h3 className="border-b border-border px-5 py-3 text-sm font-semibold">
							Unit {unit.chapter}: {unit.title}
						</h3>
						<ul className="divide-y divide-border">
							{unit.sections.map((s) => (
								<li key={s.id} className="px-5 py-3">
									<span className="flex items-baseline justify-between gap-4">
										<span className="text-[15px] font-medium">{s.title}</span>
										<span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">{minutesText(s.minutes ?? 0)}</span>
									</span>
									{s.where && <span className="mt-0.5 block text-[13px] text-muted-foreground">{s.where}</span>}
									{s.objectives && s.objectives.length > 0 && (
										<ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[13px]">
											{s.objectives.map((o, i) => <li key={i}>{o}</li>)}
										</ul>
									)}
								</li>
							))}
						</ul>
					</div>
				))}
			</section>
		</div>
	);
}

function ReviewView(p: DesignerBodyProps) {
	const { design, existing, form, feedback, showFeedback, busy, error } = p;
	const plan = design?.status === "ready" || design?.status === "accepted" ? design.plan : undefined;
	const shown = plan ?? existing;
	if (!shown) return null;
	const revising = existing !== null;
	const hours = shown.hoursPerWeek ?? form.hours;
	return (
		<div className="space-y-6">
			<header className="space-y-1">
				<h1 className="font-title text-[34px]">{revising && !plan ? "Change the plan" : "Your track plan"}</h1>
				<p className="text-sm text-muted-foreground">
					{revising && !plan
						? "Say what should be different. Renfy keeps what works and updates the rest. Your progress on sections that stay is kept."
						: "Check the plan. Every link was opened and checked while it was made."}
				</p>
			</header>
			<ErrorLine error={error} />
			<PlanView course={shown} hours={hours} />
			{showFeedback && (
				<section className="space-y-3 rounded-2xl border border-border bg-card p-6">
					<Field label="What should change?">
						<Textarea data-testid="feedback" value={feedback} maxLength={1000} rows={3} placeholder="For example: fewer videos, and add a unit on probability." onChange={(e) => p.onFeedback(e.target.value)} />
					</Field>
					<Button disabled={busy || feedback.trim() === ""} onClick={p.onRevise}>
						{busy ? "Starting…" : "Update the plan"}
					</Button>
				</section>
			)}
			<div className="flex flex-wrap items-center gap-2">
				{plan && (
					<Button disabled={busy} onClick={p.onAccept}>
						{revising ? "Save these changes" : "Start this track"}
					</Button>
				)}
				{!showFeedback && (
					<Button variant="secondary" disabled={busy} onClick={p.onShowFeedback}>
						Change something
					</Button>
				)}
				{plan && (
					<Button variant="ghost" disabled={busy} onClick={p.onStartOver}>
						Start over
					</Button>
				)}
			</div>
		</div>
	);
}

function FailedView({ design, onStartOver, error }: Pick<DesignerBodyProps, "design" | "onStartOver" | "error">) {
	return (
		<div className="space-y-6">
			<header className="space-y-1">
				<h1 className="font-title text-[34px]">That didn’t work</h1>
			</header>
			<div className="space-y-4 rounded-2xl border border-border bg-card p-6">
				<p role="alert" className="text-sm">{error ?? design?.error ?? "Renfy couldn't build a plan for this. Try again."}</p>
				<Button onClick={onStartOver}>Try again</Button>
			</div>
		</div>
	);
}

/** The whole page body: pure props in, markup out. */
export function CourseDesignerBody(p: DesignerBodyProps) {
	switch (p.phase) {
		case "form":
			return <FormView form={p.form} onForm={p.onForm} onDesign={p.onDesign} busy={p.busy} error={p.error} />;
		case "working":
			return <WorkingView design={p.design} onCancel={p.onCancel} busy={p.busy} error={p.error} />;
		case "review":
			return <ReviewView {...p} />;
		case "failed":
			return <FailedView design={p.design} onStartOver={p.onStartOver} error={p.error} />;
	}
}

const JSON_HEADERS = { "Content-Type": "application/json" };

function formFor(course: CourseDefinition | null, design: DesignView | null = null): FormValues {
	const i = design?.input;
	if (i?.goal) {
		return {
			goal: i.goal,
			why: i.why ?? "",
			background: i.background ?? "",
			hours: i.hoursPerWeek ?? EMPTY_FORM.hours,
			haveMaterials: i.haveMaterials ?? "",
			preferences: i.preferences ?? "",
		};
	}
	if (!course) return EMPTY_FORM;
	return {
		...EMPTY_FORM,
		goal: course.goal ?? course.title,
		background: course.background ?? "",
		hours: course.hoursPerWeek ?? EMPTY_FORM.hours,
	};
}

async function messageOf(res: Response, fallback: string): Promise<string> {
	const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
	return typeof body?.error === "string" ? body.error : fallback;
}

/** The page: state, polling, and the calls to /api/courses/designs. */
export function CourseDesigner({ revise, initialDesign }: { revise?: CourseDefinition | null; initialDesign?: DesignView | null }) {
	const router = useRouter();
	const existing = revise ?? null;
	const [phase, setPhase] = useState<DesignerPhase>(phaseForDesign(initialDesign ?? null, existing));
	const [form, setForm] = useState<FormValues>(formFor(existing, initialDesign ?? null));
	const [design, setDesign] = useState<DesignView | null>(initialDesign ?? null);
	const [feedback, setFeedback] = useState("");
	const [showFeedback, setShowFeedback] = useState(existing !== null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const inputOf = () => ({
		goal: form.goal.trim(),
		...(form.why.trim() ? { why: form.why.trim() } : {}),
		...(form.background.trim() ? { background: form.background.trim() } : {}),
		hoursPerWeek: form.hours,
		...(form.haveMaterials.trim() ? { haveMaterials: form.haveMaterials.trim() } : {}),
		...(form.preferences.trim() ? { preferences: form.preferences.trim() } : {}),
	});

	const begin = useCallback(async (body: Record<string, unknown>) => {
		setBusy(true);
		setError(null);
		try {
			const res = await fetch("/api/courses/designs", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(body) });
			if (!res.ok) {
				setError(await messageOf(res, "Renfy couldn’t start. Try again."));
				return;
			}
			const record = (await res.json()) as DesignView;
			setDesign(record);
			setPhase("working");
			// The address holds the design, so leaving or reloading comes back to it.
			router.replace(designUrl(record.id, existing?.id ?? record.reviseCourseId ?? null));
		} catch {
			setError("Renfy couldn’t start. Try again.");
		} finally {
			setBusy(false);
		}
	}, [router, existing]);

	// Poll the design every 1.5 seconds while it works.
	const workingId = phase === "working" ? design?.id : undefined;
	useEffect(() => {
		if (!workingId) return;
		const id = workingId;
		let stopped = false;
		const tick = async () => {
			try {
				const res = await fetch(`/api/courses/designs/${encodeURIComponent(id)}`, { cache: "no-store" });
				if (stopped) return;
				if (!res.ok) {
					setError("Renfy lost track of this design. Start over.");
					setPhase("failed");
					return;
				}
				const next = (await res.json()) as DesignView;
				setDesign(next);
				if (next.status === "ready") setPhase("review");
				else if (next.status === "error") setPhase("failed");
				else if (next.status === "cancelled") setPhase(existing ? "review" : "form");
			} catch {
				// A missed poll is fine; the next one tries again.
			}
		};
		const timer = setInterval(() => void tick(), 1500);
		return () => {
			stopped = true;
			clearInterval(timer);
		};
	}, [workingId, existing]);

	const accept = async () => {
		if (!design) return;
		setBusy(true);
		setError(null);
		try {
			const res = await fetch(`/api/courses/designs/${encodeURIComponent(design.id)}/accept`, { method: "POST" });
			if (!res.ok) {
				setError(await messageOf(res, "The track wasn’t saved. Try again."));
				setBusy(false);
				return;
			}
			const course = (await res.json()) as { id: string };
			router.push(`/tracks/${encodeURIComponent(course.id)}`);
		} catch {
			setError("The track wasn’t saved. Try again.");
			setBusy(false);
		}
	};

	const cancel = async () => {
		if (!design) return;
		setBusy(true);
		try {
			await fetch(`/api/courses/designs/${encodeURIComponent(design.id)}`, { method: "DELETE" });
		} finally {
			setBusy(false);
		}
		setPhase(existing ? "review" : "form");
		router.replace(designUrl(null, existing?.id ?? null));
	};

	const revisePlan = () => {
		const body: Record<string, unknown> = { input: inputOf(), feedback: feedback.trim() };
		// A plan not yet started as a course is changed from its design; a saved one from the course.
		if (design?.status === "ready") body.reviseDesignId = design.id;
		// Always say which saved course this changes, so a second change still updates it.
		const courseId = existing?.id ?? design?.reviseCourseId;
		if (courseId) body.reviseCourseId = courseId;
		setFeedback("");
		void begin(body);
	};

	const startOver = () => {
		setDesign(null);
		setError(null);
		setFeedback("");
		setShowFeedback(false);
		setPhase(existing ? "review" : "form");
		router.replace(designUrl(null, existing?.id ?? null));
	};

	return (
		<div className="flex h-dvh flex-col">
			<TopBar>
				<span className="text-sm font-medium text-muted-foreground">Tracks</span>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="mx-auto max-w-[48rem] px-6 py-10">
					<CourseDesignerBody
						phase={phase}
						form={form}
						onForm={(patch) => setForm((f) => ({ ...f, ...patch }))}
						onDesign={() => void begin({ input: inputOf() })}
						design={design}
						existing={existing}
						feedback={feedback}
						onFeedback={setFeedback}
						showFeedback={showFeedback}
						onShowFeedback={() => setShowFeedback(true)}
						onRevise={revisePlan}
						onAccept={() => void accept()}
						onCancel={() => void cancel()}
						onStartOver={startOver}
						busy={busy}
						error={error}
					/>
				</div>
			</main>
		</div>
	);
}
