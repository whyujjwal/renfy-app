"use client";

/**
 * PROFILE (Renfy mind gym), the learner's own private page: what they know and
 * how well it has stuck, what they are working on, a map of their topics, the
 * lines they wrote and when they showed up. It shows everything, as a visitor
 * to a published profile would see it, plus the private hint lines.
 *
 * `ProfileViewPage` is pure props in, markup out (the render-test seam).
 */
import Link from "next/link";
import { User } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Equipment } from "@/components/gym/equipment-img";
import { addDays, hoursLine, showedUp, TOPIC_LABELS, type ProfileSettings, type ProfileTopic, type ProfileView, type TopicLabel } from "@/src/core";

const sectionTitle = "font-display text-[19px] font-bold leading-tight";
const card = "rounded-xl border border-border bg-card p-5 sm:p-6";
const TOPICS_SHOWN = 12;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT_MONTHS = MONTHS.map((m) => m.slice(0, 3));

function sinceLine(since: string): string {
	const [y, m] = since.split("-");
	return `Training here since ${MONTHS[Number(m) - 1] ?? ""} ${y}`.replace("  ", " ");
}
function shortDay(day: string | null): string | null {
	if (!day) return null;
	const [, m, d] = day.split("-");
	return `${Number(d)} ${SHORT_MONTHS[Number(m) - 1] ?? ""}`;
}

function Stage() {
	return (
		<section className="rf-stage rf-lanes">
			<div className="relative flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end sm:gap-6 sm:p-8 lg:p-10">
				<div className="relative z-10 min-w-0 max-w-[34rem]">
					<h1 className="font-display pr-24 text-[40px] font-bold leading-[1.02] sm:pr-0 sm:text-[46px]">Profile</h1>
					<p className="mt-3 pr-24 text-base text-balance text-muted-foreground sm:pr-0">What you know, and how well it has stuck.</p>
				</div>
				<div className="absolute right-4 top-4 z-10 shrink-0 sm:static sm:self-end" aria-hidden="true">
					<Equipment kind="cards" size={170} className="rf-float h-auto w-[92px] sm:w-[140px] lg:w-[170px]" />
				</div>
			</div>
		</section>
	);
}

function Header({ view, settings, hosted, today, name, fresh }: { view: ProfileView; settings: ProfileSettings; hosted: boolean; today: string; name: string; fresh: boolean }) {
	return (
		<section data-testid="profile-header" className={card}>
			<div className="flex items-start gap-4">
				<div data-testid="profile-initial" aria-hidden="true" className="font-display flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-2xl font-bold text-primary-foreground">
					{name ? [...name][0]!.toUpperCase() : <User className="size-7" strokeWidth={1.75} />}
				</div>
				<div className="min-w-0 flex-1">
					{name ? (
						<h2 className="font-display break-words text-[26px] font-bold leading-tight">{name}</h2>
					) : (
						<p className="text-base font-semibold">
							Add your name in <Link href="/settings/profile" className="text-primary underline-offset-2 hover:underline">Settings → Profile</Link>
						</p>
					)}
					{settings.bio && <p className="mt-1 break-words text-base text-muted-foreground">{settings.bio}</p>}
					{view.since && <p className="mt-2 text-sm text-muted-foreground">{sinceLine(view.since)}</p>}
					{!fresh && (
						<p className="mt-1 text-sm text-muted-foreground">
							{showedUp(view.days, today)} {hoursLine(view.hoursPerWeek)}
						</p>
					)}
					{!hosted && <p data-testid="profile-desktop-note" className="mt-3 text-sm text-muted-foreground">Publishing your profile needs hosted Renfy.</p>}
				</div>
			</div>
		</section>
	);
}

const LABEL_TEXT: Record<TopicLabel, string> = { solid: "text-primary", building: "text-foreground", fading: "text-warning", "just-started": "text-muted-foreground" };

function TopicRow({ t }: { t: ProfileTopic }) {
	return (
		<li data-testid="profile-topic" className="py-3 first:pt-0 last:pb-0">
			<div className="flex items-baseline justify-between gap-3">
				<span className="min-w-0 break-words text-[15px] font-semibold">{t.name}</span>
				<span className={`shrink-0 text-sm font-semibold ${LABEL_TEXT[t.label]}`}>{TOPIC_LABELS[t.label]}</span>
			</div>
			<div className="relative mt-2 h-2 rounded-full bg-secondary" role="img" aria-label={`${Math.round(t.strength * 100)} percent from reviews${t.marker !== null ? `, you felt about ${Math.round(t.marker * 100)} percent sure` : ""}`}>
				<div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(3, Math.round(t.strength * 100))}%` }} />
				{t.marker !== null && (
					<span data-testid="profile-marker" className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 rounded-full bg-foreground" style={{ left: `${Math.round(t.marker * 100)}%` }} />
				)}
			</div>
			<p className="mt-1 text-[13px] text-muted-foreground">{t.finished} of {t.sections} {t.sections === 1 ? "section" : "sections"} finished</p>
		</li>
	);
}

function Topics({ view }: { view: ProfileView }) {
	const shown = view.topics.slice(0, TOPICS_SHOWN);
	const more = view.topics.length - shown.length;
	return (
		<section data-testid="profile-topics" className={card}>
			<h2 className={sectionTitle}>What I know, and how well it has stuck</h2>
			<p className="mt-1 text-sm text-muted-foreground">Blue is what my reviews show. The dark line is how sure I said I felt.</p>
			<ul className="mt-4 divide-y divide-border">{shown.map((t) => <TopicRow key={t.id} t={t} />)}</ul>
			{more > 0 && <p className="mt-3 text-sm text-muted-foreground">and {more} more</p>}
			{view.calibration ? (
				<p data-testid="profile-calibration" className="mt-5 text-[15px] font-semibold">{view.calibration.sentence}</p>
			) : view.calibrationHint ? (
				<p data-testid="profile-calibration-hint" className="mt-5 text-sm text-muted-foreground">{view.calibrationHint}</p>
			) : null}
		</section>
	);
}

function Empty() {
	return (
		<section data-testid="profile-empty" className={card}>
			<p className="text-base font-semibold">Nothing here yet.</p>
			<p className="mt-1 text-base text-muted-foreground">Finish a section and its first review, and your profile starts here.</p>
		</section>
	);
}

function Invite() {
	return (
		<section data-testid="profile-empty" className={card}>
			<p className="text-base text-muted-foreground">Your profile fills in as you train. Finish a section and it shows up here.</p>
			<Link href="/" className="mt-3 inline-block text-base font-semibold text-primary underline-offset-2 hover:underline">Go to Today</Link>
		</section>
	);
}

function Tracks({ view, today }: { view: ProfileView; today: string }) {
	const from = addDays(today, -30);
	const live = view.tracks.filter((t) => t.lastActiveOn !== null && t.lastActiveOn >= from);
	if (live.length === 0) return null;
	return (
		<section data-testid="profile-tracks" className={card}>
			<h2 className={sectionTitle}>In the gym right now</h2>
			<ul className="mt-4 space-y-4">
				{live.map((t) => (
					<li key={t.id}>
						<div className="flex items-baseline justify-between gap-3">
							<span className="min-w-0 break-words text-[15px] font-semibold">{t.title}</span>
							<span className="shrink-0 text-sm tabular-nums text-muted-foreground">{t.done} of {t.total}</span>
						</div>
						<div className="mt-2 h-2 rounded-full bg-secondary">
							<div className="h-full rounded-full bg-primary" style={{ width: `${t.total ? Math.round((100 * t.done) / t.total) : 0}%` }} />
						</div>
						<p className="mt-1 text-[13px] text-muted-foreground">{t.line}</p>
					</li>
				))}
			</ul>
		</section>
	);
}

const DOT_CLASS: Record<TopicLabel, string> = {
	solid: "bg-primary",
	building: "bg-primary/55",
	fading: "bg-warning",
	"just-started": "bg-muted-foreground/45",
};
/** Diameter in px: more sections, a bigger dot. */
const diameter = (sections: number) => Math.round(2 * Math.min(14, 5 + 2 * Math.sqrt(Math.max(0, sections))));
const chapterOf = (t: ProfileTopic) => Number(t.id.slice(t.trackId.length + 1)) || 0;

function TopicMap({ view }: { view: ProfileView }) {
	const titles = new Map(view.tracks.map((t) => [t.id, t.title]));
	const order = [...new Set(view.topics.map((t) => t.trackId))];
	const groups = order.map((id) => ({
		id,
		topics: view.topics.filter((t) => t.trackId === id).sort((a, b) => chapterOf(a) - chapterOf(b)),
	}));
	return (
		<section data-testid="profile-map" className={card}>
			<h2 className={sectionTitle}>My map</h2>
			<p className="mt-1 text-sm text-muted-foreground">One dot for each topic. Bigger means more sections.</p>
			<ul className="mt-4 space-y-4">
				{groups.map((g) => (
					<li key={g.id} data-testid="profile-map-track">
						<p className="break-words text-[15px] font-semibold">{titles.get(g.id) ?? g.id}</p>
						<div className="mt-2 flex flex-wrap items-center gap-2">
							{g.topics.map((t) => {
								const d = diameter(t.sections);
								const text = `${t.name}: ${TOPIC_LABELS[t.label]}`;
								return (
									<span key={t.id} role="img" aria-label={text} title={text} className={`inline-block shrink-0 rounded-full ${DOT_CLASS[t.label]}`} style={{ width: d, height: d }} />
								);
							})}
						</div>
					</li>
				))}
			</ul>
		</section>
	);
}

function Takeaways({ view, settings }: { view: ProfileView; settings: ProfileSettings }) {
	if (view.takeaways.length === 0) return null;
	const shared = new Set(settings.sharedTakeaways);
	return (
		<section data-testid="profile-takeaways" className={card}>
			<h2 className={sectionTitle}>In my own words</h2>
			<ul className="mt-4 divide-y divide-border">
				{view.takeaways.map((t) => (
					<li key={t.id} data-testid="profile-takeaway" className="py-3 first:pt-0 last:pb-0">
						<p className="break-words text-[16px] leading-[1.5]">{t.text}</p>
						<p className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
							<span className="break-words">{t.section}</span>
							{t.on && <span className="tabular-nums">{shortDay(t.on)}</span>}
							{shared.has(t.id) && <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-primary">Shared</span>}
						</p>
					</li>
				))}
			</ul>
		</section>
	);
}

const WEEKS = 26;
const LEVEL_WORDS = ["did not study", "studied a little", "studied"];
export interface CalendarLayout {
	cells: { day: string; level: number; week: number; row: number }[];
	months: { week: number; label: string }[];
	/** Number of columns, counted from the cells themselves (never from milliseconds, which drift across daylight saving). */
	weeks: number;
}
/** The calendar grid for the last 26 weeks. Pure: `today` and `since` are "YYYY-MM-DD" / "YYYY-MM" strings. */
export function calendarLayout(view: Pick<ProfileView, "since" | "days">, today: string): CalendarLayout {
	// Monday of the week 25 weeks back; weeks before the learner started are left out.
	const dow = (new Date(`${today}T12:00:00`).getDay() + 6) % 7;
	let start = addDays(today, -dow - (WEEKS - 1) * 7);
	// A start month after today is the same as no start month.
	const since = view.since && `${view.since}-01` <= today ? view.since : "";
	if (since) {
		const first = `${since}-01`;
		const firstDow = (new Date(`${first}T12:00:00`).getDay() + 6) % 7;
		const firstMonday = addDays(first, -firstDow);
		if (firstMonday > start) start = firstMonday;
	}
	const level = new Map(view.days.map((d) => [d.day, d.level]));
	const cells: CalendarLayout["cells"] = [];
	const months: CalendarLayout["months"] = [];
	let seen = "";
	let weeks = 1;
	for (let i = 0; ; i++) {
		const day = addDays(start, i);
		if (day > today) break;
		const week = Math.floor(i / 7);
		weeks = Math.max(weeks, week + 1);
		if (!since || day >= `${since}-01`) cells.push({ day, level: level.get(day) ?? 0, week, row: i % 7 });
		const month = day.slice(0, 7);
		if (month !== seen && i % 7 === 0 && (day.slice(8) <= "07" || months.length === 0)) {
			months.push({ week, label: SHORT_MONTHS[Number(day.slice(5, 7)) - 1] ?? "" });
			seen = month;
		}
	}
	if (months.length > 1 && months[1]!.week - months[0]!.week < 3) months.shift();
	return { cells, months, weeks };
}
function Calendar({ view, today }: { view: ProfileView; today: string }) {
	const { cells, months, weeks } = calendarLayout(view, today);
	const cols = { gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` };
	const shade = ["bg-secondary", "bg-primary/45", "bg-primary"];
	return (
		<section data-testid="profile-calendar" className={card}>
			<h2 className={sectionTitle}>Showing up</h2>
			<div className="mt-4">
				<div className="grid h-5 gap-x-[3px] text-xs text-muted-foreground sm:gap-x-1" style={cols}>
					{months.map((m) => (
						<span key={`${m.week}-${m.label}`} style={{ gridColumnStart: m.week + 1 }} className={`whitespace-nowrap ${m.week >= weeks - 2 ? "justify-self-end" : ""}`}>{m.label}</span>
					))}
				</div>
				<div role="group" aria-label={`Study in the last ${weeks} weeks`} className="grid gap-[3px] sm:gap-1" style={cols}>
					{cells.map((c) => {
						const text = `${c.day}: ${LEVEL_WORDS[c.level] ?? LEVEL_WORDS[0]}`;
						return (
							<span key={c.day} role="img" aria-label={text} title={text} data-level={c.level} style={{ gridColumn: c.week + 1, gridRow: c.row + 1 }} className={`aspect-square rounded-[3px] ${shade[c.level]}`} />
						);
					})}
				</div>
			</div>
		</section>
	);
}

/** The page body: pure props in, markup out. */
export function ProfileViewPage({ view, settings, hosted, today, fallbackName = "" }: { view: ProfileView; settings: ProfileSettings; hosted: boolean; today: string; fallbackName?: string }) {
	const name = settings.name.trim() || fallbackName.trim();
	const fresh = view.topics.length === 0 && view.days.length === 0 && view.takeaways.length === 0;
	return (
		<div className="flex h-dvh flex-col">
			<TopBar>
				<span className="text-sm font-semibold">Profile</span>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="rf-page mx-auto max-w-[72rem] px-4 pb-12 sm:px-6">
					<div className="space-y-6">
						<Stage />
						<div className="mx-auto max-w-[48rem] space-y-6">
							<Header view={view} settings={settings} hosted={hosted} today={today} name={name} fresh={fresh} />
							{fresh ? (
								<Invite />
							) : (
								<>
									{view.topics.length === 0 ? <Empty /> : <Topics view={view} />}
									<Tracks view={view} today={today} />
									{view.topics.length > 0 && <TopicMap view={view} />}
									<Takeaways view={view} settings={settings} />
									<Calendar view={view} today={today} />
								</>
							)}
						</div>
					</div>
				</div>
			</main>
		</div>
	);
}
