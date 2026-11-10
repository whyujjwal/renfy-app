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
import { BookOpenIcon, ExternalLinkIcon } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Equipment } from "@/components/gym/equipment-img";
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

/** The stage every phase opens with: where things stand, in a title and one sentence. */
function DesignStage({ title, children, art = "book" }: { title: string; children?: React.ReactNode; art?: "book" | "none" }) {
	return (
		<section className="rf-stage rf-lanes">
			<div className="relative flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end sm:gap-6 sm:p-8 lg:p-10">
				<div className="relative z-10 min-w-0 max-w-[34rem]">
					<h1 className="font-display text-[40px] font-bold leading-[1.02] sm:text-[46px]">{title}</h1>
					{children}
				</div>
				{art === "book" && (
					<div className="relative z-10 flex shrink-0 items-end gap-1 self-end" aria-hidden="true">
						<Equipment kind="bookClosed" color="violet" size={150} className="rf-float h-auto w-[96px] sm:w-[130px] lg:w-[150px]" />
						<Equipment kind="pencil" size={96} className="h-auto w-[50px] sm:w-[70px] lg:w-[84px]" />
					</div>
				)}
			</div>
		</section>
	);
}

const fieldBox = "bg-card";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
	return (
		<label className="block space-y-1.5">
			<span className="block text-[15px] font-semibold">{label}</span>
			{hint && <span className="block text-[13px] text-muted-foreground">{hint}</span>}
			{children}
		</label>
	);
}

function ErrorLine({ error }: { error: string | null }) {
	return error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null;
}

const COLUMN = "mx-auto mt-9 max-w-[42rem] space-y-6";

function FormView({ form, onForm, onDesign, busy, error }: Pick<DesignerBodyProps, "form" | "onForm" | "onDesign" | "busy" | "error">) {
	const ready = form.goal.trim().length >= 3;
	return (
		<>
			<DesignStage title="Add a track">
				<p className="mt-3 text-base text-muted-foreground">
					Tell Renfy what you want to learn. It looks for the best free books, courses and videos, checks the links, and plans the track around your time.
				</p>
				<p className="mt-2 text-sm text-muted-foreground">
					Already have a list?{" "}
					<Link href="/tracks/import" className="font-semibold text-[var(--gym-cobalt-text)] hover:underline">Import it</Link>
				</p>
				<p className="mt-2 text-sm text-muted-foreground">
					<Link href="/tracks" data-testid="ready-made-link" className="font-semibold text-[var(--gym-cobalt-text)] hover:underline">Or start from a ready-made track</Link>
				</p>
			</DesignStage>
			<div className={COLUMN}>
				<ErrorLine error={error} />
				<form
					className="space-y-6"
					onSubmit={(e) => {
						e.preventDefault();
						if (ready && !busy) onDesign();
					}}
				>
					<Field label="What do you want to learn?">
						<Input data-testid="goal" className={`h-10 ${fieldBox}`} value={form.goal} maxLength={300} placeholder="For example: linear algebra for machine learning" onChange={(e) => onForm({ goal: e.target.value })} />
					</Field>
					<Field label="Why? What do you want to be able to do?">
						<Textarea data-testid="why" className={fieldBox} value={form.why} maxLength={1000} rows={3} onChange={(e) => onForm({ why: e.target.value })} />
					</Field>
					<Field label="What do you already know?">
						<Textarea data-testid="background" className={fieldBox} value={form.background} maxLength={1000} rows={3} onChange={(e) => onForm({ background: e.target.value })} />
					</Field>
					<div className="space-y-2">
						<span id="hours-label" className="block text-[15px] font-semibold">Hours a week</span>
						<div role="radiogroup" aria-labelledby="hours-label" className="flex flex-wrap gap-2">
							{HOURS.map((h) => (
								<Button
									key={h}
									type="button"
									role="radio"
									aria-checked={form.hours === h}
									data-testid={`hours-${h}`}
									size="lg"
									className="min-w-12 rounded-full"
									variant={form.hours === h ? "default" : "secondary"}
									onClick={() => onForm({ hours: h })}
								>
									{h}
								</Button>
							))}
						</div>
					</div>
					<Field label="Links or books you already have (optional)">
						<Textarea data-testid="have" className={fieldBox} value={form.haveMaterials} maxLength={1000} rows={3} onChange={(e) => onForm({ haveMaterials: e.target.value })} />
					</Field>
					<Field label="What kind of material do you like? (optional)" hint="Videos, books, hands-on exercises, short lessons.">
						<Input data-testid="preferences" className={`h-10 ${fieldBox}`} value={form.preferences} maxLength={1000} onChange={(e) => onForm({ preferences: e.target.value })} />
					</Field>
					<Button type="submit" size="xl" disabled={!ready || busy}>
						{busy ? "Starting…" : "Design my track"}
					</Button>
				</form>
			</div>
		</>
	);
}

function WorkingView({ design, onCancel, busy, error }: Pick<DesignerBodyProps, "design" | "onCancel" | "busy" | "error">) {
	const lines = (design?.activity ?? []).slice(-6);
	return (
		<>
			<DesignStage title="Designing your track">
				<p className="mt-3 text-base text-muted-foreground">This takes a few minutes. You can leave this page and come back. Renfy keeps working.</p>
			</DesignStage>
			<div className={COLUMN}>
				<ErrorLine error={error} />
				<div>
					<ul aria-live="polite" aria-label="What Renfy is doing" className="space-y-2.5 text-[15px]">
						{lines.length === 0 && <li className="text-muted-foreground">Getting started…</li>}
						{lines.map((line, i) => (
							<li key={`${line.at}-${i}`} className={i === lines.length - 1 ? "flex items-center gap-2.5 font-semibold" : "flex items-center gap-2.5 text-muted-foreground"}>
								<span className={`size-2 shrink-0 rounded-full ${i === lines.length - 1 ? "bg-primary" : "bg-border"}`} aria-hidden="true" />
								<span className="min-w-0 break-words">{line.text}</span>
							</li>
						))}
					</ul>
					<Button className="mt-6" variant="secondary" disabled={busy} onClick={onCancel}>
						Cancel
					</Button>
				</div>
			</div>
		</>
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
		<div className="space-y-9">
			<section>
				<h2 className="font-display text-[26px] font-bold leading-tight">{course.title}</h2>
				{course.summary && <p className="mt-2 text-base text-muted-foreground">{course.summary}</p>}
				<p className="mt-3 text-[15px]">
					{readingLeft(total)} of study{weeks !== null && hours ? `, about ${weeks} ${weeks === 1 ? "week" : "weeks"} at ${hours} hours a week` : ""}.
				</p>
			</section>

			<section aria-label="Materials" className="space-y-3">
				<h2 className="font-display text-[19px] font-bold leading-tight">What you will use</h2>
				<ul className="space-y-1">
					{course.materials.map((m) => (
						<li key={m.id} data-testid={`material-${m.id}`} className="flex items-start gap-3 rounded-2xl px-2 py-2">
							<span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary" aria-hidden="true">
								<BookOpenIcon className="size-4 text-muted-foreground" />
							</span>
							<span className="min-w-0 flex-1">
								<a href={m.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 text-[15px] font-semibold hover:text-primary">
									{m.title}
									<ExternalLinkIcon className="size-3.5" aria-hidden="true" />
								</a>
								<span className="mt-0.5 block text-[13px] text-muted-foreground">
									{[m.author, m.kind, m.free ? "free" : "may cost money"].filter(Boolean).join(", ")}
								</span>
								{m.why && <span className="mt-1 block text-sm">{m.why}</span>}
							</span>
						</li>
					))}
				</ul>
			</section>

			<section aria-label="The plan" className="space-y-4">
				<h2 className="font-display text-[19px] font-bold leading-tight">The plan</h2>
				{sectionsByUnit(course).map((unit) => (
					<div key={unit.chapter} className="overflow-hidden rounded-2xl border border-border bg-card">
						<h3 className="font-display border-b border-border px-5 py-3 text-base font-bold">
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
	const changing = revising && !plan;
	return (
		<>
			<DesignStage title={changing ? "Change the plan" : "Your track is ready"}>
				<p className="mt-3 text-base text-muted-foreground">
					{changing
						? "Say what should be different. Renfy keeps what works and updates the rest. Your progress on sections that stay is kept."
						: "Check the plan. Every link was opened and checked while it was made."}
				</p>
			</DesignStage>
			<div className="mx-auto mt-9 max-w-[42rem] space-y-9">
				<ErrorLine error={error} />
				<PlanView course={shown} hours={hours} />
				{showFeedback && (
					<section className="space-y-3">
						<Field label="What should change?">
							<Textarea data-testid="feedback" className={fieldBox} value={feedback} maxLength={1000} rows={3} placeholder="For example: fewer videos, and add a unit on probability." onChange={(e) => p.onFeedback(e.target.value)} />
						</Field>
						<Button disabled={busy || feedback.trim() === ""} onClick={p.onRevise}>
							{busy ? "Starting…" : "Update the plan"}
						</Button>
					</section>
				)}
				<div className="flex flex-wrap items-center gap-2">
					{plan && (
						<Button size="xl" disabled={busy} onClick={p.onAccept}>
							{revising ? "Save these changes" : "Start this track"}
						</Button>
					)}
					{!showFeedback && (
						<Button variant="secondary" size="xl" disabled={busy} onClick={p.onShowFeedback}>
							Change something
						</Button>
					)}
					{plan && (
						<Button variant="ghost" size="xl" disabled={busy} onClick={p.onStartOver}>
							Start over
						</Button>
					)}
				</div>
			</div>
		</>
	);
}

function FailedView({ design, onStartOver, error }: Pick<DesignerBodyProps, "design" | "onStartOver" | "error">) {
	return (
		<>
			<DesignStage title="That didn’t work">
				<p role="alert" className="mt-3 text-base text-muted-foreground">{error ?? design?.error ?? "Renfy couldn't build a plan for this. Try again."}</p>
				<div className="mt-6">
					<Button size="xl" onClick={onStartOver}>Try again</Button>
				</div>
			</DesignStage>
		</>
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
				<Link href="/tracks" className="max-md:-mx-2 max-md:inline-flex max-md:min-h-10 max-md:items-center max-md:px-2 text-sm font-semibold text-muted-foreground hover:text-foreground">Tracks</Link>
				<span className="text-sm text-muted-foreground" aria-hidden="true">/</span>
				<span className="text-sm font-semibold">Add a track</span>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="rf-page mx-auto max-w-[72rem] px-4 pb-12 sm:px-6">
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
