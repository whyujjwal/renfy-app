import type { ReactNode } from "react";
import type { PublicProfile } from "@renfy/core/profile";
import { TrackCover } from "@/components/ui/art";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/lib/cn";
import { count, dayShort, feedDay, whenWords } from "./model";
import { Section, Sub } from "./section";

const ROW = "grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-1 border-b border-border py-[13px]";

function Problems({ problems, today }: { problems: NonNullable<PublicProfile["problems"]>; today: string }) {
	const more = problems.solved > problems.items.length || problems.again > 0;
	return (
		<div className="min-w-0">
			<Sub>Problems solved</Sub>
			<div className="border-t border-border">
				{problems.items.map((p, i) => (
					<div key={`${p.title}-${i}`} className={ROW}>
						<b className="min-w-0 text-[15px] font-medium tracking-[-0.008em]">{p.title}</b>
						{p.track ? (
							<Chip title={p.track} className="h-6 max-w-[11rem] border border-border py-0 text-foreground">
								<span className="truncate">{p.track}</span>
							</Chip>
						) : null}
						<span className="col-span-2 -mt-0.5 text-[13px] text-muted-foreground">{p.again ? "Solved, then solved again from memory" : p.on ? `Solved ${whenWords(p.on, today)}` : "Solved"}</span>
					</div>
				))}
				{more ? (
					<p className="pt-3 text-[13.5px] text-muted-foreground">{`${problems.solved} solved${problems.again > 0 ? `, ${problems.again} of them solved again later from memory` : ""}.`}</p>
				) : null}
			</div>
		</div>
	);
}

function Papers({ papers, today }: { papers: NonNullable<PublicProfile["papers"]>; today: string }) {
	const left = papers.total - papers.items.length;
	return (
		<div className="min-w-0">
			<Sub>Papers read</Sub>
			<div className="border-t border-border">
				{papers.items.map((p, i) => (
					<div key={`${p.title}-${i}`} className={ROW}>
						<b className="min-w-0 text-[15px] font-medium tracking-[-0.008em]">{p.title}</b>
						{p.on ? <span className="font-mono text-[12px] text-muted-foreground">{dayShort(p.on, today)}</span> : null}
						{p.by ? <span className="col-span-2 -mt-0.5 text-[13px] text-muted-foreground">{p.by}</span> : null}
					</div>
				))}
				{left > 0 ? <p className="pt-3 text-[13.5px] text-muted-foreground">{`and ${left} more`}</p> : null}
			</div>
		</div>
	);
}

/** A track the learner wrote and published to the community catalogue. */
function Wrote({ track }: { track: NonNullable<PublicProfile["authored"]>[number] }) {
	const facts = [count(track.sections, "section"), track.hours > 0 ? `about ${count(track.hours, "hour")}` : ""].filter(Boolean).join(" · ");
	return (
		<div className="grid gap-4 rounded-2xl border border-border p-[18px] @min-[640px]:grid-cols-[148px_1fr] @min-[640px]:items-center @min-[640px]:gap-6">
			<TrackCover id={track.cover} variant="shelf" className="!h-[120px] rounded-[10px] @min-[640px]:!h-[104px]" />
			<div className="min-w-0">
				<h3 className="mb-1 font-ui text-[13px] font-semibold tracking-[-0.005em] text-muted-foreground">A track I wrote</h3>
				<h4 className="font-display text-[18px] font-semibold tracking-[-0.02em]">{track.title}</h4>
				{track.description ? <p className="mt-0.5 max-w-[62ch] text-muted-foreground">{track.description}</p> : null}
				<div className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-2">
					<span className="font-mono text-[12px] text-muted-foreground">{facts}</span>
					{track.learners > 0 ? <Chip tone="brand">{`${count(track.learners, "learner")} added it`}</Chip> : null}
				</div>
			</div>
		</div>
	);
}

/** Work: problems solved and papers read side by side, then any tracks the learner wrote. */
export function WorkSection({ data, today }: { data: PublicProfile; today: string }) {
	const problems = data.problems && data.problems.items.length > 0 ? data.problems : null;
	const papers = data.papers && data.papers.items.length > 0 ? data.papers : null;
	const authored = data.authored ?? [];
	if (!problems && !papers && authored.length === 0) return null;
	return (
		<Section title="Work" note="What came out of the practice sessions and the reading.">
			{problems || papers ? (
				<div className={cn("grid gap-10", problems && papers && "@min-[900px]:grid-cols-2 @min-[900px]:gap-11")}>
					{problems ? <Problems problems={problems} today={today} /> : null}
					{papers ? <Papers papers={papers} today={today} /> : null}
				</div>
			) : null}
			{authored.length > 0 ? (
				<div className={cn("space-y-4", (problems || papers) && "mt-9")}>
					{authored.map((t, i) => (
						<Wrote key={`${t.title}-${i}`} track={t} />
					))}
				</div>
			) : null}
		</Section>
	);
}

/** In my own words: the notes the learner chose to pin, three across on a wide screen. */
export function TakeawaysSection({ data, today }: { data: PublicProfile; today: string }) {
	const notes = data.takeaways ?? [];
	if (notes.length === 0) return null;
	return (
		<Section title="In my own words" note="Notes written at the end of a section and chosen to be shown here.">
			<div className="grid gap-[18px] @min-[640px]:grid-cols-2 @min-[1024px]:grid-cols-3">
				{notes.map((t, i) => (
					<figure key={i} className="flex flex-col rounded-[14px] border border-border p-[22px] pb-[18px]">
						<blockquote className="text-[15px] leading-[1.5] tracking-[-0.006em] @min-[640px]:text-[16px]">{t.text}</blockquote>
						<figcaption className="mt-auto pt-[18px] text-[13px] text-muted-foreground">
							{t.section ? <b className="block font-medium text-foreground">{t.section}</b> : null}
							{[t.track, t.on ? whenWords(t.on, today) : ""].filter(Boolean).join(" · ")}
						</figcaption>
					</figure>
				))}
			</div>
		</Section>
	);
}

/** Lately: the last month as a list, the big moments in a heavier weight. */
export function LatelySection({ data, today, aside }: { data: PublicProfile; today: string; aside?: ReactNode }) {
	const rows = data.lately ?? [];
	if (rows.length === 0) return null;
	return (
		<Section title="Lately">
			<div className={cn(aside && "@min-[1024px]:grid @min-[1024px]:grid-cols-[minmax(0,1fr)_340px] @min-[1024px]:items-start @min-[1024px]:gap-12")}>
				<div className="max-w-[820px] border-t border-border">
					{rows.map((r, i) => (
						<div key={i} className="grid grid-cols-[72px_1fr] items-baseline gap-4 border-b border-border py-[13px] @min-[640px]:grid-cols-[92px_1fr]">
							<span className="font-mono text-[12px] text-muted-foreground">{feedDay(r.day, today)}</span>
							<div className="min-w-0">
								<b className={cn("text-[15px] tracking-[-0.008em]", r.big ? "font-semibold" : "font-medium")}>{r.title}</b>
								{r.sub ? <span className="block text-[13px] text-muted-foreground">{r.sub}</span> : null}
							</div>
						</div>
					))}
				</div>
				{aside ? <div className="mt-8 @min-[1024px]:mt-0">{aside}</div> : null}
			</div>
		</Section>
	);
}
