"use client";

import Link from "next/link";
import { Spinner, Stage, EmptyState, Button } from "@/components/ui";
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
import { SECTIONS, sectionsFor, type SectionId } from "./helpers";
import { ProfileSection } from "./profile-section";
import { StudySection } from "./study-section";

const INTRO: Record<SectionId, string> = {
	account: "Your name, your password and your account.",
	study: "How long a workout is, and how much time you have.",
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

export function SettingsPage({ section, pricing = true }: { section: SectionId; pricing?: boolean }) {
	const me = useMe();
	const label = SECTIONS.find((s) => s.id === section)?.label ?? "Settings";
	return (
		<div className="space-y-4">
			<PageTitle title={section === "account" ? null : label} />
			<Stage title={label}>{INTRO[section]}</Stage>
			<div className="grid gap-4 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-6">
				<nav aria-label="Settings sections" className="md:sticky md:top-0 md:self-start">
					<ul className="flex flex-wrap gap-2 md:flex-col md:gap-1">
						{sectionsFor(pricing).map((s) => {
							const on = s.id === section;
							return (
								<li key={s.id}>
									<Link
										href={s.id === "account" ? "/settings" : `/settings/${s.id}`}
										aria-current={on ? "page" : undefined}
										className={cn(
											"flex min-h-10 items-center rounded-[10px] px-3.5 text-base font-medium transition-colors",
											on ? "bg-brand-soft text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground max-md:border max-md:border-input",
										)}
									>
										{s.label}
									</Link>
								</li>
							);
						})}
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
					) : section === "study" ? (
						<StudySection me={me.data} />
					) : section === "profile" ? (
						<ProfileSection />
					) : section === "appearance" ? (
						<AppearanceSection me={me.data} />
					) : section === "billing" ? (
						<BillingSection />
					) : section === "connections" ? (
						<ConnectionsSection />
					) : section === "computer" ? (
						<MyComputerSection />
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
