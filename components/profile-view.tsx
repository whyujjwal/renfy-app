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

function Header({ view, settings, hosted, today }: { view: ProfileView; settings: ProfileSettings; hosted: boolean; today: string }) {
	const name = settings.name.trim();
	return (
		<section data-testid="profile-header" className={card}>
			<div className="flex items-start gap-4">
				<div data-testid="profile-initial" aria-hidden="true" className="font-display flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-2xl font-bold text-primary-foreground">
					{name ? [...name][0]!.toUpperCase() : "?"}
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
					<p className="mt-1 text-sm text-muted-foreground">
						{showedUp(view.days, today)} {hoursLine(view.hoursPerWeek)}
					</p>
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
			<p className="mt-1 text-[13px] text-muted-foreground">{t.finished} of {t.sections} sections finished</p>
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

const DOT_FILL: Record<TopicLabel, { fill: string; opacity: number }> = {
	solid: { fill: "var(--primary)", opacity: 1 },
	building: { fill: "var(--primary)", opacity: 0.55 },
	fading: { fill: "var(--warning)", opacity: 1 },
	"just-started": { fill: "var(--muted-foreground)", opacity: 0.45 },
};
const radius = (sections: number) => Math.min(14, 5 + 2 * Math.sqrt(Math.max(0, sections)));
const chapterOf = (t: ProfileTopic) => Number(t.id.slice(t.trackId.length + 1)) || 0;

function TopicMap({ view }: { view: ProfileView }) {
	const titles = new Map(view.tracks.map((t) => [t.id, t.title]));
	const order = [...new Set(view.topics.map((t) => t.trackId))];
	const STEP = 44;
	const GAP = 36;
	let x = 20;
	const groups = order.map((id) => {
		const topics = view.topics.filter((t) => t.trackId === id).sort((a, b) => chapterOf(a) - chapterOf(b));
		const dots = topics.map((t, i) => ({ t, cx: x + i * STEP }));
		const start = x;
		x += Math.max(0, topics.length - 1) * STEP + GAP;
		return { id, dots, start };
	});
	const width = Math.max(120, x - GAP + 20);
	return (
		<section data-testid="profile-map" className={card}>
			<h2 className={sectionTitle}>My map</h2>
			<p className="mt-1 text-sm text-muted-foreground">One dot for each topic. Bigger means more sections.</p>
			<div className="mt-4 overflow-x-auto">
				<svg width={width} height={92} viewBox={`0 0 ${width} 92`} role="img" aria-label="A map of my topics, grouped by track" className="max-w-none">
					{groups.map((g) => (
						<g key={g.id}>
							{g.dots.length > 1 && (
								<polyline points={g.dots.map((d) => `${d.cx},34`).join(" ")} fill="none" stroke="var(--border)" strokeWidth={2} />
							)}
							{g.dots.map(({ t, cx }) => (
								<circle key={t.id} cx={cx} cy={34} r={radius(t.sections)} fill={DOT_FILL[t.label].fill} fillOpacity={DOT_FILL[t.label].opacity}>
									<title>{`${t.name}: ${TOPIC_LABELS[t.label]}`}</title>
								</circle>
							))}
							<text x={g.start - 12} y={80} fontSize={12} fill="var(--muted-foreground)">{(titles.get(g.id) ?? "").slice(0, 28)}</text>
						</g>
					))}
				</svg>
			</div>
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
function Calendar({ view, today }: { view: ProfileView; today: string }) {
	// Monday of the week 25 weeks back, then one cell a day up to today.
	const dow = (new Date(`${today}T12:00:00`).getDay() + 6) % 7;
	const start = addDays(today, -dow - (WEEKS - 1) * 7);
	const level = new Map(view.days.map((d) => [d.day, d.level]));
	const cells: { day: string; level: number }[] = [];
	for (let i = 0; i < WEEKS * 7; i++) {
		const day = addDays(start, i);
		if (day > today) break;
		cells.push({ day, level: level.get(day) ?? 0 });
	}
	const shade = ["bg-secondary", "bg-primary/45", "bg-primary"];
	return (
		<section data-testid="profile-calendar" className={card}>
			<h2 className={sectionTitle}>Showing up</h2>
			<div className="mt-4 overflow-x-auto">
				<div className="grid grid-flow-col grid-rows-7 gap-1" style={{ gridTemplateColumns: `repeat(${WEEKS}, 14px)`, gridAutoColumns: "14px" }}>
					{cells.map((c) => (
						<span key={c.day} data-level={c.level} title={c.day} className={`size-3.5 rounded-[3px] ${shade[c.level]}`} />
					))}
				</div>
			</div>
		</section>
	);
}

/** The page body: pure props in, markup out. */
export function ProfileViewPage({ view, settings, hosted, today }: { view: ProfileView; settings: ProfileSettings; hosted: boolean; today: string }) {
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
							<Header view={view} settings={settings} hosted={hosted} today={today} />
							{view.topics.length === 0 ? <Empty /> : <Topics view={view} />}
							<Tracks view={view} today={today} />
							{view.topics.length > 0 && <TopicMap view={view} />}
							<Takeaways view={view} settings={settings} />
							<Calendar view={view} today={today} />
						</div>
					</div>
				</div>
			</main>
		</div>
	);
}
