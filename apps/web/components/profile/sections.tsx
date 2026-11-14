import type { PublicProfile } from "@renfy/core/profile";
import { cn } from "@/lib/cn";
import { DaysSection } from "./days";
import { GUTTER } from "./hero";
import { KnowSection } from "./know";
import { InviteCard } from "./invite";
import { isEmptyProfile, num } from "./model";
import { NoteSection } from "./note";
import { ShelfSection } from "./shelf";
import { LatelySection, TakeawaysSection, WorkSection } from "./work";

export { isEmptyProfile };

/**
 * The number row's figures, in the words under each. A figure that is still nothing is left out:
 * "0 papers read" says nothing good about anyone.
 */
export function figures(n: NonNullable<PublicProfile["numbers"]>): { value: number; label: string }[] {
	const word = (v: number, one: string, many: string) => (v === 1 ? one : many);
	const all = [
		{ value: n.ideas, label: word(n.ideas, "idea in the graph", "ideas in the graph") },
		{ value: n.sessions, label: word(n.sessions, "session with the tutor", "sessions with the tutor") },
		{ value: n.hours, label: word(n.hours, "hour this year", "hours this year") },
		{ value: n.problems, label: word(n.problems, "problem solved", "problems solved") },
		{ value: n.papers, label: word(n.papers, "paper read", "papers read") },
		{ value: n.finished, label: word(n.finished, "track finished", "tracks finished") },
	];
	return all.filter((f) => Number.isFinite(f.value) && f.value > 0);
}

/** Up to six big figures between hairlines: three across on a phone, six on a wide screen. */
export function NumbersRow({ numbers }: { numbers: NonNullable<PublicProfile["numbers"]> }) {
	const shown = figures(numbers);
	if (shown.length === 0) return null;
	return (
		<section aria-label="The numbers" className={cn("border-b border-border", GUTTER)}>
			<dl className="grid grid-cols-3 @min-[900px]:grid-cols-6">
				{shown.map((f, i) => (
					<div
						key={i}
						className={cn(
							"flex min-w-0 flex-col-reverse justify-end border-border py-4 @min-[900px]:py-[26px]",
							i % 3 === 0 ? "pl-0" : "border-l pl-3.5",
							i >= 3 && "border-t @min-[900px]:border-t-0",
							i === 0 ? "@min-[900px]:pl-0" : "@min-[900px]:border-l @min-[900px]:pl-6",
						)}
					>
						<dt className="mt-[5px] text-[12.5px] text-muted-foreground @min-[900px]:mt-2 @min-[900px]:text-[13.5px]">{f.label}</dt>
						<dd className="text-[30px] font-medium leading-none tracking-[-0.045em] [font-variant-numeric:tabular-nums] @min-[900px]:text-[42px]">{num(f.value)}</dd>
					</div>
				))}
			</dl>
		</section>
	);
}

/** Shown on the public page when the file holds only the header: one friendly line instead of empty sections. */
export function NothingYet({ className }: { className?: string }) {
	return <p className={cn("py-16 text-center text-[15px] text-muted-foreground", className)}>Nothing to show yet.</p>;
}

/**
 * Everything under the hero, in the order a visitor wants it: the numbers, days studied, the shelf,
 * what I know, my own words, work, lately. A block that is off or empty is simply not in the file, so
 * it is not drawn. `handle` lets a finished book link to its record. `invite` is the visitor's card
 * ("Learn what Maya is learning"): the public page sets it, the learner's own page does not.
 * Server-safe: no hooks, no event handlers, so the public page ships no script of its own.
 */
export function ProfileSections({ data, today, handle, invite = false }: { data: PublicProfile; today: string; handle?: string | null; invite?: boolean }) {
	if (isEmptyProfile(data)) return null;
	const card = invite && data.now ? <InviteCard data={data} handle={handle} level={data.lately && data.lately.length > 0 ? 3 : 2} /> : null;
	const hasLately = !!data.lately && data.lately.length > 0;
	return (
		<div className="@container [overflow-wrap:anywhere]">
			{data.numbers ? <NumbersRow numbers={data.numbers} /> : null}
			<DaysSection data={data} />
			<ShelfSection data={data} today={today} handle={handle} />
			<KnowSection data={data} />
			<TakeawaysSection data={data} today={today} />
			<WorkSection data={data} today={today} />
			<NoteSection data={data} />
			<LatelySection data={data} today={today} aside={card} />
			{card && !hasLately ? <div className={cn("pt-[30px] @min-[640px]:pt-[60px]", GUTTER)}><div className="max-w-[520px]">{card}</div></div> : null}
		</div>
	);
}
