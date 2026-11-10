"use client";

/**
 * THE WELCOME (Renfy coach, Part A): one panel, three steps. Hello (a name),
 * pick a first track off the shelf, choose how long a workout is. The last
 * step adds the track, saves the choices and opens the first lesson (or, with
 * no AI connected, Settings → AI). The Renfy R stays in view the whole way.
 *
 * WelcomePanel is pure props in, markup out (the render-test seam);
 * WelcomeFlow holds the state and does the saving.
 */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StartError } from "@/components/budget-notice";
import { shelfColor, TrackShelfCard } from "@/components/track-shelf-card";
import { Equipment } from "@/components/gym/equipment-img";
import { trackEquipment, type GymColor } from "@/components/gym/palette";
import { startCourseLesson, START_FAILURE } from "@/components/course-actions";
import {
	buildCourseView,
	EMPTY_COURSE_PROGRESS,
	LEARNER_NAME_MAX,
	shelfSize,
	welcomeTitle,
	WORKOUT_MINUTES,
	type CourseDefinition,
	type ShelfEntry,
	type WelcomeData,
} from "@/src/core";

export type WelcomeStep = 1 | 2 | 3;

/** What a workout of each length holds, true to how Today builds it (reviews take at most a third). */
export const LENGTH_LINE: Record<number, string> = {
	15: "A quick warm up and one short lesson.",
	30: "A short warm up, one lesson and a little practice.",
	45: "A longer warm up, a full lesson and some practice.",
	60: "Plenty of time to warm up, learn something new and practise it.",
};

/** How big the step 3 kettlebell is for each length (a fraction of its full size). */
const BELL_SCALE: Record<number, number> = { 15: 0.5, 30: 0.65, 45: 0.82, 60: 1 };

/** "Step 2 of 3" with three marks: a place in a short path, not a number to look at. */
function StepMarks({ step }: { step: WelcomeStep }) {
	return (
		<div data-testid="welcome-steps" role="img" aria-label={`Step ${step} of 3`} className="flex items-center gap-1.5">
			{([1, 2, 3] as const).map((n) => (
				<span key={n} className={`h-1.5 w-8 rounded-full ${n <= step ? "bg-primary" : "bg-border"}`} />
			))}
		</div>
	);
}

/** The clay hero beside the words: it pictures the step and follows what the learner has chosen. */
function Piece({ step, picked, minutes, pickedColor }: { step: WelcomeStep; picked: ShelfEntry | null; minutes: number; pickedColor?: GymColor }) {
	if (step === 1) {
		// The three sets of a workout, in order: warm up, learn, practise.
		return (
			<div data-testid="welcome-workout-pieces" className="flex items-end gap-2 sm:gap-4 xl:relative xl:block xl:aspect-[10/9] xl:w-full xl:max-w-[34rem]">
				<span data-rise className="inline-block xl:absolute xl:bottom-0 xl:left-0 xl:z-10 xl:w-[40%]"><Equipment kind="cards" size={220} className="h-auto w-20 sm:w-28 xl:w-full" /></span>
				<span data-rise className="inline-block xl:absolute xl:left-[18%] xl:top-0 xl:w-[64%]"><Equipment kind="book" size={330} className="h-auto w-28 sm:w-40 xl:w-full" /></span>
				<span data-rise className="inline-block xl:absolute xl:bottom-0 xl:right-0 xl:z-10 xl:w-[40%]"><Equipment kind="dumbbell" size={220} className="h-auto w-20 sm:w-28 xl:w-full" /></span>
			</div>
		);
	}
	if (step === 2) {
		if (!picked) {
			return (
				<div data-testid="welcome-books" className="flex items-end gap-1 sm:gap-2">
					<Equipment kind="bookClosed" color="cobalt" size={120} className="h-auto w-14 sm:w-20 xl:w-[120px]" />
					<Equipment kind="bookClosed" color="coral" size={120} className="h-auto w-14 sm:w-20 xl:w-[120px]" />
					<Equipment kind="bookClosed" color="mint" size={120} className="h-auto w-14 sm:w-20 xl:w-[120px]" />
				</div>
			);
		}
		const gear = trackEquipment({ id: picked.id, unit: picked.unit });
		if (pickedColor) gear.color = pickedColor;
		return <Equipment kind={gear.kind} color={gear.color} size={230} className="h-auto w-24 sm:w-32 xl:w-[230px]" />;
	}
	return (
		<span
			data-testid="welcome-bell"
			className="inline-block origin-bottom transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none"
			style={{ transform: `scale(${BELL_SCALE[minutes] ?? 0.65})` }}
		>
			<Equipment kind="kettlebell" color="cobalt" size={220} className="h-auto w-28 sm:w-40 xl:w-[220px]" />
		</span>
	);
}

export function WelcomePanel({
	step,
	name,
	knownName = false,
	onName,
	shelf,
	pickedId,
	onPick,
	minutes,
	onMinutes,
	configured,
	busy,
	error,
	canGoBack,
	onBack,
	onNext,
	onFinish,
	titleRef,
	bodyRef,
}: {
	step: WelcomeStep;
	name: string;
	/** A name was already saved: step 1 says "Welcome back". */
	knownName?: boolean;
	onName: (name: string) => void;
	shelf: readonly ShelfEntry[];
	pickedId: string | null;
	onPick: (id: string) => void;
	minutes: number;
	onMinutes: (minutes: number) => void;
	configured: boolean;
	busy: boolean;
	error: string | null;
	canGoBack: boolean;
	onBack: () => void;
	onNext: () => void;
	onFinish: () => void;
	titleRef?: React.Ref<HTMLHeadingElement>;
	bodyRef?: React.Ref<HTMLDivElement>;
}) {
	const picked = shelf.find((e) => e.id === pickedId) ?? null;
	const pickedColor = picked ? shelfColor(shelf.indexOf(picked)) : undefined;
	const who = name.trim();
	const title =
		step === 1
			? knownName
				? who ? `Welcome back, ${who}` : "Welcome back"
				: welcomeTitle(who)
			: step === 2
				? "Pick your first track"
				: "How long is a good workout?";
	const lead = (
		<div className="min-w-0 max-w-[34rem]">
			<StepMarks step={step} />
			<h1 ref={titleRef} tabIndex={-1} data-testid="welcome-title" className="font-display mt-5 text-[40px] font-bold leading-[1.02] outline-none sm:text-[46px] lg:text-[52px]">
				{title}
			</h1>
			<p className="mt-3 max-w-[30rem] text-base text-muted-foreground">
				{step === 1 && "A gym for your mind. A short workout every day: warm up what you know, learn one new thing, then practise it."}
				{step === 2 && "Start with one. You can add more later. Nothing is added until you start."}
				{step === 3 && "Renfy fits each day to this. You can change this in Settings → Study."}
			</p>
		</div>
	);
	const back = canGoBack && (
		<Button size="xl" variant="ghost" disabled={busy} onClick={onBack}>
			<ArrowLeftIcon className="size-4" />
			Back
		</Button>
	);
	const controls = (
		<>
			{step === 1 && (
				<form
					className="mt-8 max-w-[26rem] space-y-5"
					onSubmit={(e) => {
						e.preventDefault();
						onNext();
					}}
				>
					<label className="block text-sm font-semibold">
						What should I call you? <span className="font-normal text-muted-foreground">(optional)</span>
						<Input
							data-testid="welcome-name"
							className="mt-1.5 h-11 bg-card font-normal"
							value={name}
							maxLength={LEARNER_NAME_MAX}
							autoComplete="given-name"
							placeholder="Your first name"
							onChange={(e) => onName(e.target.value)}
						/>
					</label>
					<Button type="submit" size="xl" data-testid="welcome-continue">
						Continue
						<ArrowRightIcon className="size-4" />
					</Button>
				</form>
			)}
			{step === 3 && (
				<div className="mt-8 max-w-[34rem]">
					{/* Equal cells: two by two on a phone, one row of four from there up, whatever the column's width. */}
					<div role="radiogroup" aria-label="Workout length" className="grid max-w-[30rem] grid-cols-2 gap-2 sm:grid-cols-4">
						{WORKOUT_MINUTES.map((m) => {
							const active = minutes === m;
							return (
								<button
									key={m}
									type="button"
									role="radio"
									aria-checked={active}
									data-testid={`welcome-minutes-${m}`}
									onClick={() => onMinutes(m)}
									className={`h-11 whitespace-nowrap rounded-full border px-3 text-base font-semibold ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-accent"}`}
								>
									{m} minutes
								</button>
							);
						})}
					</div>
					<p data-testid="welcome-length-line" className="mt-4 text-base text-foreground">{LENGTH_LINE[minutes] ?? LENGTH_LINE[30]}</p>
					{picked && <p className="mt-2 text-sm text-muted-foreground">Your first track: <span className="font-semibold text-foreground">{picked.title}</span>.</p>}
					{!configured && picked && (
						<p data-testid="welcome-needs-ai" className="mt-2 text-sm text-muted-foreground">
							The tutor needs an AI to teach you. Your track is added first, then Settings → AI opens.
						</p>
					)}
					{/* A first lesson the budget refused shows as the plain notice (hosted Renfy), anything else as the red line. */}
					{error && <div className="mt-4"><StartError message={error} /></div>}
					<div className="mt-6 flex flex-wrap items-center gap-2">
						<Button size="xl" data-testid="welcome-finish" disabled={busy} onClick={onFinish}>
							{busy ? "Setting up…" : !picked ? "Plan my first track" : configured ? "Start my first lesson" : "Connect an AI"}
							{!busy && <ArrowRightIcon className="size-4" />}
						</Button>
						{back}
					</div>
				</div>
			)}
		</>
	);
	return (
		<section data-testid="welcome" className="rf-stage rf-lanes flex min-h-[calc(100dvh-7.5rem)] flex-col">
			<div ref={bodyRef} className="relative z-10 flex flex-1 flex-col p-6 sm:p-8 lg:p-12">
				{step === 2 ? (
					<>
						<div className="flex flex-col-reverse items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
							{lead}
							<div className="flex shrink-0 items-end gap-2 xl:gap-4">
								<Piece step={step} picked={picked} minutes={minutes} pickedColor={pickedColor} />
							</div>
						</div>
						<div className="mt-8">
							{shelf.length > 0 ? (
								<ul aria-label="Ready-made tracks" data-testid="welcome-shelf" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
									{shelf.map((e, i) => (
										<li key={e.id}>
											<TrackShelfCard entry={e} color={shelfColor(i)} selected={e.id === pickedId} onSelect={() => onPick(e.id)} />
										</li>
									))}
								</ul>
							) : (
								<p className="text-sm text-muted-foreground">You already have every ready-made track. Plan one or import a list instead.</p>
							)}
							<p className="mt-6 text-sm text-muted-foreground">
								Want something else?{" "}
								<Link href="/tracks/new" className="font-semibold text-[var(--gym-cobalt-text)] hover:underline max-md:inline-flex max-md:min-h-10 max-md:items-center">Plan a track for me</Link>
								{" or "}
								<Link href="/tracks/import" className="font-semibold text-[var(--gym-cobalt-text)] hover:underline max-md:inline-flex max-md:min-h-10 max-md:items-center">Import a list</Link>
							</p>
							<div className="mt-5 flex flex-wrap items-center gap-2">
								<Button size="xl" data-testid="welcome-continue" disabled={shelf.length > 0 && !picked} onClick={onNext}>
									Continue
									<ArrowRightIcon className="size-4" />
								</Button>
								{back}
							</div>
						</div>
					</>
				) : (
					<div className="grid flex-1 items-center gap-6 xl:grid-cols-[minmax(0,30rem)_minmax(0,1fr)]">
						<div className="order-2 xl:order-1">
							{lead}
							{controls}
						</div>
						<div className="order-1 flex h-[8.5rem] items-end justify-center gap-3 sm:h-60 xl:order-2 xl:h-full xl:min-h-[22rem] xl:items-end xl:gap-5 xl:pb-[8%]">
							<Piece step={step} picked={picked} minutes={minutes} />
						</div>
					</div>
				)}
			</div>
		</section>
	);
}

/** The first section a learner would be taught on a brand-new copy of a track. */
export function firstLessonOf(course: CourseDefinition) {
	const view = buildCourseView(course, EMPTY_COURSE_PROGRESS, []);
	return view.next ? { view, section: view.next } : null;
}

async function readStudy(fetchLike: typeof fetch): Promise<Record<string, unknown>> {
	const res = await fetchLike("/api/settings", { cache: "no-store" });
	if (!res.ok) return {};
	const body = (await res.json().catch(() => null)) as { settings?: { study?: Record<string, unknown> } | null } | null;
	return body?.settings?.study ?? {};
}

/** A track a try already added, and which shelf entry it came from. */
export type AddedTrack = { libraryId: string; course: CourseDefinition };

/**
 * The last button: add the chosen track (unless this very entry was added by
 * an earlier failed try), save the choices, then say where to go. `added`
 * remembers a track a failed try left in the list, so retrying the same pick
 * never adds it twice, and a different pick never reuses it. Returns the page
 * to open.
 */
export async function finishWelcome(input: {
	picked: ShelfEntry | null;
	added: { current: AddedTrack | null };
	minutes: number;
	name: string;
	configured: boolean;
	fetchLike?: typeof fetch;
	start?: (view: Parameters<typeof startCourseLesson>[0], section: Parameters<typeof startCourseLesson>[1]) => Promise<string>;
}): Promise<string> {
	const fetchLike = input.fetchLike ?? fetch;
	const start = input.start ?? ((view, section) => startCourseLesson(view, section, fetchLike));
	let course: CourseDefinition | null = null;
	if (input.picked) {
		if (input.added.current?.libraryId === input.picked.id) {
			course = input.added.current.course;
		} else {
			const res = await fetchLike("/api/courses", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ libraryId: input.picked.id }),
			});
			if (!res.ok) throw new Error("Couldn’t add that track. Try again.");
			course = (await res.json()) as CourseDefinition;
			input.added.current = { libraryId: input.picked.id, course };
		}
	}
	const typed = input.name.trim();
	const study = await readStudy(fetchLike);
	const res = await fetchLike("/api/settings/study", {
		method: "PUT",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			...study,
			workoutMinutes: input.minutes,
			...(course ? { focusCourseId: course.id } : {}),
			...(typed ? { learnerName: typed } : {}),
		}),
	});
	if (!res.ok) throw new Error("Couldn’t save your choices. Try again.");
	if (!course) return "/tracks/new";
	if (!input.configured) return "/settings/ai";
	const first = firstLessonOf(course);
	if (!first) return `/tracks/${encodeURIComponent(course.id)}`;
	return start(first.view, first.section);
}

export function WelcomeFlow({ data, skipHello = false }: { data: WelcomeData; /** Start at the shelf when a name is already known (Today's empty stage). */ skipHello?: boolean }) {
	const router = useRouter();
	const known = data.name.trim() !== "";
	const [step, setStep] = useState<WelcomeStep>(known && skipHello ? 2 : 1);
	const [name, setName] = useState(data.name);
	const [pickedId, setPickedId] = useState<string | null>(null);
	const [minutes, setMinutes] = useState(data.workoutMinutes);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	// A track added by a failed try stays in the list; a retry of the same pick carries on from it.
	const added = useRef<AddedTrack | null>(null);
	const titleRef = useRef<HTMLHeadingElement>(null);
	const bodyRef = useRef<HTMLDivElement>(null);
	const first = useRef(true);

	// Step 1: the three pieces rise and settle once, about 80ms apart.
	const rise = () => {
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		bodyRef.current?.querySelectorAll("[data-rise]").forEach((el, i) => {
			(el as HTMLElement).animate?.(
				[{ opacity: 0, transform: "translateY(28px)" }, { opacity: 1, transform: "translateY(-4px)", offset: 0.7 }, { opacity: 1, transform: "none" }],
				{ duration: 520, delay: i * 80, easing: "ease-out", fill: "backwards" },
			);
		});
	};
	useEffect(rise, []);

	// A step change fades and slides in (not with reduced motion) and puts focus on the new title.
	useEffect(() => {
		if (first.current) {
			first.current = false;
			return;
		}
		titleRef.current?.focus({ preventScroll: true });
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		rise();
		bodyRef.current?.animate?.(
			[{ opacity: 0, transform: "translateX(14px)" }, { opacity: 1, transform: "none" }],
			{ duration: 180, easing: "ease-out" },
		);
	}, [step]);

	// Hosted: the account's name stands in when none was ever typed.
	useEffect(() => {
		if (!data.hosted || known) return;
		let live = true;
		fetch("/hosting-api/me")
			.then((r) => (r.ok ? r.json() : null))
			.then((me: { name?: string } | null) => {
				const account = me?.name?.trim();
				if (!live || !account) return;
				setName((cur) => cur || account);
			})
			.catch(() => {});
		return () => {
			live = false;
		};
	}, [data.hosted, known]);

	const finish = async () => {
		setBusy(true);
		setError(null);
		try {
			const to = await finishWelcome({
				picked: data.shelf.find((e) => e.id === pickedId) ?? null,
				added,
				minutes,
				name,
				configured: data.configured,
			});
			router.push(to);
		} catch (err) {
			setError(err instanceof Error ? err.message : START_FAILURE);
			setBusy(false);
		}
	};

	return (
		<WelcomePanel
			step={step}
			name={name}
			onName={setName}
			shelf={data.shelf}
			pickedId={pickedId}
			onPick={setPickedId}
			minutes={minutes}
			onMinutes={setMinutes}
			configured={data.configured}
			busy={busy}
			error={error}
			canGoBack={step === 3 || (step === 2 && !(known && skipHello))}
			knownName={known}
			titleRef={titleRef}
			bodyRef={bodyRef}
			onBack={() => setStep((s) => (s === 3 ? 2 : 1))}
			onNext={() => setStep((s) => (s === 1 ? 2 : 3))}
			onFinish={() => void finish()}
		/>
	);
}
