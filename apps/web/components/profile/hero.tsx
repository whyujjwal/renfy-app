import type { ReactNode } from "react";
import type { ProfileBackdrop, PublicNow, PublicProfile } from "@renfy/core/profile";
import { linkLabel } from "@renfy/core/profile";
import { Avatar, TrackCover } from "@/components/ui/art";
import { Glass } from "@/components/ui/glass";
import { Ticks } from "@/components/ui/ticks";
import { cn } from "@/lib/cn";
import { relativeDay, safeHref, scaledTicks, sinceWords } from "./model";

/** The gutters of the whole page: 18px on a phone, 56px on a wide screen. Sections use the same. */
export const GUTTER = "px-[18px] @min-[640px]:px-8 @min-[1024px]:px-14";

/**
 * What the header sits on, which each learner picks in their profile settings. "plain" is nothing
 * at all: the page itself. "paper" is a pale sky tint. "sky" is flat brand blue. "glass" is the
 * ribbed glass field of the landing page. The plain page is what a learner has until they choose.
 */
export type HeroBackdrop = ProfileBackdrop;
export const HERO_BACKDROP: HeroBackdrop = "plain";
/** The background this profile's header sits on: the learner's choice, or the plain page. */
export const backdropOf = (data: Pick<PublicProfile, "backdrop">): HeroBackdrop => data.backdrop ?? HERO_BACKDROP;
/** True when the backdrop is dark enough to want white text. */
export const heroIsDark = (backdrop: HeroBackdrop): boolean => backdrop === "sky" || backdrop === "glass";

/** The few classes that differ between a dark field (white text, frosted parts) and the page (ink, hairlines). */
const TONE = {
	dark: {
		soft: "text-[color-mix(in_srgb,var(--rf-on-glass)_90%,transparent)]",
		strong: "text-[var(--rf-on-glass)]",
		ring: "shadow-[0_0_0_4px_color-mix(in_srgb,var(--rf-on-glass)_28%,transparent)]",
		name: "[text-shadow:0_2px_30px_rgb(3_70_120/.35)]",
		pill: "rf-frost !rounded-full hover:bg-[color-mix(in_srgb,var(--rf-on-glass)_20%,transparent)]",
		card: "rf-frost",
		row: "bg-[color-mix(in_srgb,var(--rf-on-glass)_14%,transparent)]",
		dot: "shadow-[0_0_0_3px_color-mix(in_srgb,var(--rf-on-glass)_35%,transparent)]",
	},
	page: {
		soft: "text-muted-foreground",
		strong: "text-foreground",
		ring: "shadow-[0_0_0_1px_var(--rf-border)]",
		name: "",
		pill: "rounded-full border border-border bg-card hover:bg-secondary",
		card: "rounded-[22px] border border-border bg-card",
		row: "bg-secondary",
		dot: "shadow-[0_0_0_3px_var(--rf-now-soft)]",
	},
} as const;
type Tone = (typeof TONE)[keyof typeof TONE];

/** "studied today", "studied 3 days ago": only a day is known, never a time. */
function studied(on: string | null, today: string): string {
	return on ? `studied ${relativeDay(on, today)}` : "";
}

/** The one card of the hero: what they are on now, and the other track they have been in lately. */
function NowCard({ now, today, tone, dark }: { now: PublicNow; today: string; tone: Tone; dark: boolean }) {
	const when = studied(now.lastStudiedOn, today);
	const bar = scaledTicks(now.done, now.total, 14);
	return (
		<div className={cn(tone.card, "w-full p-4 @min-[640px]:max-w-[420px] @min-[1024px]:w-[352px] @min-[1024px]:max-w-none", dark ? "@min-[1024px]:mt-8 @min-[1024px]:self-start" : "@min-[1024px]:self-center")}>
			<div className="flex items-center justify-between gap-3 px-1.5 pb-3 pt-0.5 text-[15px] font-medium">
				<span className="inline-flex items-center gap-[9px]">
					<i aria-hidden="true" className={cn("inline-block size-2 rounded-full bg-now", tone.dot)} />
					Learning now
				</span>
				{when ? <span className={cn("font-mono text-sm", !dark && tone.soft)}>{when}</span> : null}
			</div>
			<div className={cn("grid grid-cols-[62px_1fr] items-center gap-3.5 rounded-[13px] p-3.5", tone.row)}>
				<span className="relative block h-[82px] w-[62px] overflow-hidden rounded-[3px_6px_6px_3px] after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_4px_0_0_rgb(6_44_64/.14)]">
					<TrackCover id={now.cover} variant="shelf" />
				</span>
				<div className="min-w-0">
					<p className="text-[15.5px] font-semibold leading-tight tracking-[-0.012em]">{now.title}</p>
					{now.at ? <p className={cn("mt-[3px] text-[13.5px]", tone.soft)}>{now.at}</p> : null}
					<div className="mt-[9px] flex flex-wrap items-center gap-x-2.5 gap-y-1">
						<Ticks tone={dark ? "glass" : "page"} decorative total={bar.total} done={bar.done} label={`${now.done} of ${now.total}`} />
						<span className={cn("font-mono text-sm", !dark && tone.soft)}>{`${now.done} of ${now.total}`}</span>
					</div>
				</div>
			</div>
			{now.also ? (
				<div className={cn("flex items-baseline justify-between gap-3 px-1.5 pb-0.5 pt-3 text-[13.5px]", tone.soft)}>
					<span className="min-w-0">{`Also on: ${now.also.title}`}</span>
					<span className={cn("shrink-0 font-mono text-sm", dark && tone.strong)}>{`${now.also.done} of ${now.also.total}`}</span>
				</div>
			) : null}
		</div>
	);
}

/** The field the header sits on. Only the glass has ribs; the others are a flat colour or the page itself. */
function Backdrop({ backdrop, className, children }: { backdrop: HeroBackdrop; className?: string; children: ReactNode }) {
	if (backdrop === "glass") return <Glass field="hero" className={className}>{children}</Glass>;
	if (backdrop === "sky") return <div className={cn("rf-glass", className)}>{children}</div>;
	return <div className={cn("border-b border-border text-foreground", backdrop === "paper" ? "bg-[var(--pf-graph)]" : "bg-background", className)}>{children}</div>;
}

/**
 * Who this is: the picture, name, handle, bio and links, and, when they are learning something, the
 * card for it. It sits on the background the learner chose (`backdrop` overrides that). `nav` is
 * the page's top bar on the public page (leave it out inside the app). Server-safe: no hooks, no
 * script. `avatarAction` sits under the picture (the app puts "Change picture" there).
 */
export function ProfileHero({
	data,
	handle,
	today,
	nav,
	avatarAction,
	backdrop = backdropOf(data),
	className,
}: {
	data: PublicProfile;
	handle: string | null;
	today: string;
	nav?: ReactNode;
	avatarAction?: ReactNode;
	backdrop?: HeroBackdrop;
	className?: string;
}) {
	const dark = heroIsDark(backdrop);
	const tone: Tone = dark ? TONE.dark : TONE.page;
	const meta = [handle ? `@${handle}` : "", sinceWords(data.since)].filter(Boolean).join(" · ");
	const links = data.links.flatMap((url) => {
		const href = safeHref(url);
		return href ? [{ href, label: linkLabel(url) }] : [];
	});
	return (
		<div className="@container [overflow-wrap:anywhere]">
			<Backdrop backdrop={backdrop} className={className}>
				<div className={cn("mx-auto flex w-full max-w-[1280px] flex-col", dark && "@min-[1024px]:min-h-[400px]")}>
					{nav ? <div className={cn("flex h-[60px] items-center @min-[640px]:h-[72px]", GUTTER)}>{nav}</div> : <div className="h-6 @min-[640px]:h-8" />}
					<div className={cn("flex flex-1 flex-col gap-5 pt-2 @min-[1024px]:flex-row @min-[1024px]:justify-between @min-[1024px]:gap-10", dark ? "pb-6 @min-[1024px]:pb-0 @min-[1024px]:pt-0" : "pb-8 @min-[640px]:pb-10 @min-[1024px]:pb-12 @min-[1024px]:pt-4", GUTTER)}>
						<div className={cn("flex min-w-0 flex-col gap-3 @min-[640px]:flex-row @min-[640px]:items-start @min-[640px]:gap-6 @min-[1024px]:max-w-[700px]", dark ? "@min-[1024px]:self-end @min-[1024px]:pb-11" : "@min-[1024px]:self-center")}>
							<div className="shrink-0 @min-[640px]:mt-1.5">
								<span className={cn("flex size-14 rounded-full @min-[640px]:size-[84px]", tone.ring)}>
									<Avatar avatar={data.avatar} size={84} className="!h-full !w-full" title={`${data.name || handle || "Profile"}'s picture`} />
								</span>
								{avatarAction ? <div className="mt-3">{avatarAction}</div> : null}
							</div>
							<div className="min-w-0">
								<h1 className={cn("text-balance text-[38px] font-medium leading-[1.02] tracking-[-0.045em] @min-[640px]:text-[52px] @min-[1024px]:text-[60px]", tone.name)}>{data.name || handle || "Learner"}</h1>
								{meta ? <p className={cn("mt-2 text-[14.5px]", tone.soft)}>{meta}</p> : null}
								{data.bio ? <p className="mt-3 max-w-[520px] text-[15.5px] leading-[1.45] @min-[640px]:text-[17.5px]">{data.bio}</p> : null}
								{links.length > 0 ? (
									<ul className="mt-4 flex flex-wrap gap-2">
										{links.map((l) => (
											<li key={l.href}>
												<a href={l.href} target="_blank" rel="noopener noreferrer nofollow ugc" className={cn("inline-flex h-[30px] items-center px-[13px] text-[13px]", tone.pill)}>
													{l.label}
												</a>
											</li>
										))}
									</ul>
								) : null}
							</div>
						</div>
						{data.now ? <NowCard now={data.now} today={today} tone={tone} dark={dark} /> : null}
					</div>
				</div>
			</Backdrop>
		</div>
	);
}
