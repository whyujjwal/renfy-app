/**
 * TODAY'S SETS (Renfy mind gym): the day's workout as three pieces of
 * equipment on the rack. Pure: the Today view in, what each set is, what it
 * says and which one to pick up now out.
 *
 *   warm-up  → the flashcards (reviews that are due)
 *   main set → the book for a lesson, the cube for a problem
 *   practice → the dumbbell
 *
 * A set is "now" when it is the first thing left to do, "next" when it is
 * still to do after that, "done" when it happened today, and "rest" when
 * there is nothing in it today (no reviews due, no track to learn from).
 */
import type { TodayView } from "./today.ts";

export type SetKey = "warmup" | "main" | "cooldown";
export type SetState = "done" | "now" | "next" | "rest";
export type SetEquipment = "cards" | "book" | "cube" | "dumbbell";

export interface TodaySet {
	key: SetKey;
	equipment: SetEquipment;
	/** "Warm up", "Learn", "Solve" or "Practise". */
	title: string;
	/** One short line under the title. */
	line: string;
	state: SetState;
}

export interface TodaySets {
	/** Empty when the learner has no tracks yet. */
	sets: TodaySet[];
	/** The set to pick up now, or null when nothing is left today. */
	current: SetKey | null;
	/** Something was done today and nothing is left. */
	allDone: boolean;
}

const minutes = (n: number) => `about ${n} ${n === 1 ? "minute" : "minutes"}`;

export function todaySets(view: Pick<TodayView, "workout" | "courses" | "study">): TodaySets {
	if (view.courses.length === 0) return { sets: [], current: null, allDone: false };
	const { warmup, main, cooldown } = view.workout;

	// "todo" marks a set that still has something to do; the first becomes "now".
	const draft: (Omit<TodaySet, "state"> & { state: SetState | "todo" })[] = [];

	const due = warmup.items.length;
	draft.push({
		key: "warmup",
		equipment: "cards",
		title: "Warm up",
		line:
			due > 0
				? `${due === 1 ? "one review" : `${due} reviews`}, ${minutes(warmup.minutes)}`
				: warmup.done
					? "done today"
					: view.study.reviews
						? "nothing due today"
						: "reviews are off",
		state: due > 0 ? "todo" : warmup.done ? "done" : "rest",
	});

	draft.push({
		key: "main",
		equipment: main?.kind === "problem" ? "cube" : "book",
		title: main?.kind === "problem" ? "Solve" : "Learn",
		line: !main ? "every track is finished" : main.done ? "done today" : minutes(main.minutes),
		state: !main ? "rest" : main.done ? "done" : "todo",
	});

	draft.push({
		key: "cooldown",
		equipment: "dumbbell",
		title: "Practise",
		line: !cooldown ? "after your first lesson" : cooldown.done ? "done today" : minutes(cooldown.minutes),
		state: !cooldown ? "rest" : cooldown.done ? "done" : "todo",
	});

	let current: SetKey | null = null;
	const sets = draft.map((s): TodaySet => {
		if (s.state !== "todo") return { ...s, state: s.state };
		if (current === null) {
			current = s.key;
			return { ...s, state: "now" };
		}
		return { ...s, state: "next" };
	});
	return { sets, current, allDone: current === null && sets.some((s) => s.state === "done") };
}

/** The set a learner lands on: what to do now, else the main set (for a bonus), else the first. */
export function defaultSet(sets: TodaySets): SetKey | null {
	if (sets.sets.length === 0) return null;
	if (sets.current) return sets.current;
	return sets.sets.find((s) => s.key === "main" && s.state !== "rest")?.key ?? sets.sets[0]!.key;
}
