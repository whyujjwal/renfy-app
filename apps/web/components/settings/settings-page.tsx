"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Spinner, EmptyState, Button } from "@/components/ui";
import { PageTitle } from "@/components/shell/top-bar";
import { useMe } from "@/lib/use-me";
import { cn } from "@/lib/cn";
import { AccountSection } from "./account-section";
import { MyComputerSection } from "@/components/connect/my-computer-section";
import { AppearanceSection } from "./appearance-section";
import { BillingSection } from "./billing-section";
import { ConnectionsSection } from "./connections-section";
import { DataSection } from "./data-section";
import { DictationSection } from "./dictation-section";
import { KeyboardSection } from "./keyboard-section";
import { TutorSection } from "./tutor-section";
import { groupedSections, SECTIONS, type SectionId } from "./helpers";
import { ProfileSection } from "./profile-section";

const INTRO: Record<SectionId, string> = {
	account: "Your name, your password and your account.",
	profile: "Decide what a public page shows, if you want one.",
	appearance: "Light, dark, or whatever your device uses.",
	billing: "Your plan, your tutoring, and your own AI.",
	data: "Download a copy of what you have written.",
	connections: "Bring your own AI: keys, models and web search.",
	computer: "Use the AI models on your own computer.",
	dictation: "Speak instead of type, with your own speech key.",
	keyboard: "See the shortcuts and change them.",
	tutor: "Read the tutor's instructions, and change the wording for your own sessions.",
};

/**
 * Settings: a plain title, the sections grouped in a list beside the page (one row that scrolls
 * sideways on a phone), and the chosen section. `site` is this site's own address, for the
 * addresses Settings shows (the public page, the command that pairs a computer).
 */
export function SettingsPage({ section, pricing = true, site }: { section: SectionId; pricing?: boolean; site: string }) {
	const me = useMe();
	const label = SECTIONS.find((s) => s.id === section)?.label ?? "Settings";
	const current = useRef<HTMLAnchorElement>(null);
	// On a phone the list is one row: bring the open section into view, without moving the page.
	useEffect(() => {
		const link = current.current;
		const row = link?.closest("ul[data-row]");
		if (!link || !(row instanceof HTMLElement) || row.scrollWidth <= row.clientWidth) return;
		row.scrollLeft = link.offsetLeft - (row.clientWidth - link.offsetWidth) / 2;
	}, [section]);
	return (
		<div className="space-y-5">
			<PageTitle title={section === "account" ? null : label} />
			<header className="px-1 pt-1">
				<h1 className="text-[28px] font-medium leading-tight tracking-[-0.03em] md:text-[32px]">{label}</h1>
				<p className="mt-1 text-base text-muted-foreground">{INTRO[section]}</p>
			</header>
			<div className="grid gap-4 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-6">
				<nav aria-label="Settings sections" className="min-w-0 max-md:-mx-4 md:sticky md:top-0 md:self-start">
					<ul data-row className="flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] max-md:[mask-image:linear-gradient(to_right,transparent,#000_16px,#000_calc(100%-16px),transparent)] md:flex-col md:gap-5 md:overflow-visible md:px-0 md:pb-0 [&::-webkit-scrollbar]:hidden">
						{groupedSections(pricing).map((g) => (
							<li key={g.label} className="contents md:block">
								<p className="mb-1.5 px-3.5 text-sm font-medium text-muted-foreground max-md:sr-only">{g.label}</p>
								<ul className="contents md:flex md:flex-col md:gap-1">
									{g.sections.map((s) => {
										const on = s.id === section;
										return (
											<li key={s.id} className="shrink-0">
												<Link
													ref={on ? current : undefined}
													href={s.id === "account" ? "/settings" : `/settings/${s.id}`}
													aria-current={on ? "page" : undefined}
													className={cn(
														"flex min-h-10 items-center whitespace-nowrap rounded-[10px] px-3.5 text-base font-medium transition-colors",
														on ? "bg-brand-soft text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
													)}
												>
													{s.label}
												</Link>
											</li>
										);
									})}
								</ul>
							</li>
						))}
					</ul>
				</nav>
				<div className="min-w-0">
					{me.isPending ? (
						<div className="flex justify-center py-16">
							<Spinner className="size-6" />
						</div>
					) : me.isError || !me.data ? (
						<EmptyState title="Settings could not load" action={<Button onClick={() => void me.refetch()}>Try again</Button>}>
							Check your connection, then try again. Nothing you have done is lost.
						</EmptyState>
					) : section === "account" ? (
						<AccountSection me={me.data} />
					) : section === "profile" ? (
						<ProfileSection site={site} />
					) : section === "appearance" ? (
						<AppearanceSection me={me.data} />
					) : section === "billing" ? (
						<BillingSection />
					) : section === "connections" ? (
						<ConnectionsSection />
					) : section === "computer" ? (
						<MyComputerSection site={site} />
					) : section === "dictation" ? (
						<DictationSection />
					) : section === "keyboard" ? (
						<KeyboardSection />
					) : section === "tutor" ? (
						<TutorSection />
					) : (
						<DataSection />
					)}
				</div>
			</div>
		</div>
	);
}
