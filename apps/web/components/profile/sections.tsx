import type { ReactNode } from "react";
import { ProgressBar } from "@/components/ui/progress-bar";
import { cn } from "@/lib/cn";
import { activeTracks, calendarCells, dotSize, labelOn, relativeDay, TOPIC_LABELS, type ProfileData } from "./model";

const pct = (n: number): number => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 10;

function Section({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="rounded-[16px] border border-border bg-card p-5">
			<h2 className="mb-3 text-xl font-medium">{title}</h2>
			{children}
		</section>
	);
}

/** Server-safe: no hooks, so the public page can render it without any script. */
export function ProfileSections({ data, today }: { data: ProfileData; today: string }) {
	return (
		<>
			<TopicsSection data={data} today={today} />
			<MapSection data={data} today={today} />
			<TracksSection data={data} today={today} />
			<TakeawaysSection data={data} today={today} />
			<CalendarSection data={data} today={today} />
		</>
	);
}

export function TopicsSection({ data, today }: { data: ProfileData; today: string }) {
	const topics = data.topics;
	if (!topics || topics.length === 0) return null;
	return (
		<Section title="What I know, and how well it has stuck">
			<ul>
				{topics.map((t, i) => {
					const label = labelOn(t, today);
					return (
						<li key={`${t.name}-${i}`} className="border-t border-border py-3 first:border-t-0 first:pt-0 last:pb-0">
							<div className="flex items-baseline justify-between gap-3">
								<span className="min-w-0 text-base">{t.name}</span>
								<span className="shrink-0 text-sm text-muted-foreground">{TOPIC_LABELS[label]}</span>
							</div>
							<div className="relative mt-2">
								<ProgressBar value={pct(t.strength)} label={`${t.name}: ${TOPIC_LABELS[label]}`} size="md" />
								{t.marker !== null ? <span className="absolute -top-[3px] h-3.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground" style={{ left: `${pct(t.marker)}%` }} title="How sure I felt" /> : null}
							</div>
						</li>
					);
				})}
			</ul>
			{data.moreTopics ? <p className="mt-2 text-sm text-muted-foreground">{`and ${data.moreTopics} more`}</p> : null}
			{topics.some((t) => t.marker !== null) ? <p className="mt-2 text-sm text-muted-foreground">The thin dark tick is how sure I felt.</p> : null}
			{data.calibration ? <p className="mt-3 text-base">{data.calibration}</p> : null}
		</Section>
	);
}

const DOT: Record<string, string> = {
	solid: "bg-brand",
	building: "bg-brand/50",
	fading: "bg-warning",
	"just-started": "bg-muted-foreground/60",
};
const DOT_SIZE = { s1: "size-2.5", s2: "size-4", s3: "size-6" } as const;

export function MapSection({ data, today }: { data: ProfileData; today: string }) {
	if (!data.map || !data.topics || data.topics.length === 0) return null;
	const groups = new Map<number, NonNullable<ProfileData["topics"]>>();
	for (const t of data.topics) groups.set(t.track, [...(groups.get(t.track) ?? []), t]);
	return (
		<Section title="My map">
			<div className="space-y-3">
				{[...groups.entries()]
					.sort((a, b) => a[0] - b[0])
					.map(([track, list]) => {
						const name = list.find((t) => t.trackName)?.trackName;
						return (
							<div key={track}>
								{name ? <p className="mb-1.5 text-sm text-muted-foreground">{name}</p> : null}
								<div className="flex flex-wrap items-center gap-1.5">
									{list.map((t, i) => {
										const label = labelOn(t, today);
										const tip = `${t.name}: ${TOPIC_LABELS[label]}`;
										return <span key={`${t.name}-${i}`} role="img" title={tip} aria-label={tip} className={cn("block shrink-0 rounded-full", DOT_SIZE[dotSize(t.sections)], DOT[label])} />;
									})}
								</div>
							</div>
						);
					})}
			</div>
			<p className="mt-3 text-sm text-muted-foreground">Bigger dots are bigger topics. Paler dots are still building. Amber dots are fading.</p>
		</Section>
	);
}

export function TracksSection({ data, today }: { data: ProfileData; today: string }) {
	const live = activeTracks(data, today);
	if (live.length === 0) return null;
	return (
		<Section title="In the gym right now">
			<ul>
				{live.map((t, i) => (
					<li key={`${t.title}-${i}`} className="border-t border-border py-3 first:border-t-0 first:pt-0 last:pb-0">
						<div className="flex items-baseline justify-between gap-3">
							<span className="min-w-0 text-base">{t.title}</span>
							<span className="shrink-0 font-mono text-xs text-muted-foreground">{`${t.done} of ${t.total}`}</span>
						</div>
						<ProgressBar className="mt-2" size="md" value={t.total > 0 ? (100 * t.done) / t.total : 0} label={`${t.title}: ${t.done} of ${t.total}`} />
						{t.line ? <p className="mt-1.5 text-sm text-muted-foreground">{t.line}</p> : null}
					</li>
				))}
			</ul>
		</Section>
	);
}

export function TakeawaysSection({ data, today }: { data: ProfileData; today: string }) {
	if (!data.takeaways || data.takeaways.length === 0) return null;
	return (
		<Section title="In my own words">
			<ul>
				{data.takeaways.map((t, i) => {
					const meta = [t.section, t.on ? relativeDay(t.on, today) : ""].filter(Boolean).join(", ");
					return (
						<li key={i} className="border-t border-border py-3 first:border-t-0 first:pt-0 last:pb-0">
							<p className="text-base">{t.text}</p>
							{meta ? <p className="mt-1 text-sm text-muted-foreground">{meta}</p> : null}
						</li>
					);
				})}
			</ul>
		</Section>
	);
}

const CELL = ["bg-border", "bg-brand/45", "bg-brand"] as const;

export function CalendarSection({ data, today }: { data: ProfileData; today: string }) {
	if (!data.days) return null;
	const cells = calendarCells(data.days, today);
	return (
		<Section title="Showing up">
			<div role="img" aria-label="Calendar of the last 26 weeks" className="grid grid-flow-col grid-rows-7 gap-[3px]" style={{ gridTemplateColumns: "repeat(26, minmax(0, 1fr))" }}>
				{cells.map((c) => (
					<i key={c.day} title={c.level === null ? undefined : c.day} className={cn("block aspect-square rounded-[3px]", c.level === null ? "bg-transparent" : CELL[c.level])} />
				))}
			</div>
		</Section>
	);
}
