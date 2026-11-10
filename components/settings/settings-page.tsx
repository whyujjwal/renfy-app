"use client";
/**
 * THE SETTINGS PAGE (Renfy): a left nav on a wide screen, a section menu on
 * a phone, and one section at a time. SettingsPageBody is pure (props in,
 * markup out, no router hooks) and is what the render tests draw;
 * SettingsPage loads the settings record, saves sections and navigates.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TopBar } from "@/components/top-bar";
import { notifySettingsSaved } from "@/components/settings-signal";
import {
	CURRENT_SETTINGS_VERSION,
	type AgentSettings,
	type AppearanceSettings,
	type CompactionSettings,
	type GraphSettings,
	type ModelsSettings,
	type PlatformInfo,
	type UserSettings,
} from "@/src/core";
import { AboutSection } from "./about-section.tsx";
import { AccountSection } from "./account-section.tsx";
import { AiSection } from "./ai-section.tsx";
import { useAppearance } from "./appearance.tsx";
import { AppearanceSection, GraphSection } from "./appearance-section.tsx";
import { DataSection } from "./data-section.tsx";
import { SettingsGroup, SettingsSection } from "./controls.tsx";
import { hostingCall, type HostingMe } from "./hosting-api.ts";
import { KeyboardSection } from "./keyboard-section.tsx";
import { PeopleSection } from "./people-section.tsx";
import { ProfileSection } from "./profile-section.tsx";
import { settingsNav, resolveSectionId, type SettingsRole, type SettingsSectionId } from "./settings-nav.ts";
import { putSettingsSection, type SettingsWriteSection } from "./settings-write.ts";
import { StudySection, type StudyBody } from "./study-section.tsx";
import { TutorSection } from "./tutor-section.tsx";

export { settingsNav, type SettingsSectionId } from "./settings-nav.ts";

export interface SettingsPageBodyProps {
	platform: PlatformInfo;
	role: SettingsRole;
	active: SettingsSectionId;
	/** undefined: still loading. null: could not be loaded. */
	record: UserSettings | null | undefined;
	error: string | null;
	fileAccessError: string | null;
	initialRow?: string;
	onWrite: (section: SettingsWriteSection, body: object) => void;
	onNavigate: (id: SettingsSectionId) => void;
}

export function SettingsPageBody({
	platform,
	role,
	active,
	record,
	error,
	fileAccessError,
	initialRow,
	onWrite,
	onNavigate,
}: SettingsPageBodyProps) {
	const nav = settingsNav(platform.mode, role);
	const hostedRoleLoading = platform.mode === "hosted" && role === null && active === "people";
	// A section this person does not have falls back to the first one.
	const shown: SettingsSectionId = nav.some((s) => s.id === active) ? active : nav[0]!.id;

	let content: React.ReactNode;
	if (hostedRoleLoading) {
		content = <p className="text-sm text-muted-foreground">Loading…</p>;
	} else if (shown === "account") {
		content = <AccountSection />;
	} else if (shown === "people") {
		content = <PeopleSection />;
	} else if (shown === "profile") {
		content = <ProfileSection hosted={platform.mode === "hosted"} />;
	} else if (shown === "data") {
		content = <DataSection />;
	} else if (shown === "keyboard") {
		content = (
			<SettingsSection title="Keyboard" hint="Shortcuts are saved on this device." testid="section-keyboard">
				<SettingsGroup label="Shortcuts"><KeyboardSection /></SettingsGroup>
			</SettingsSection>
		);
	} else if (record === undefined) {
		content = <p className="text-sm text-muted-foreground">Loading your settings…</p>;
	} else if (record === null) {
		content = <p role="alert" className="text-sm text-destructive">Your settings couldn’t be loaded. Refresh the page to try again.</p>;
	} else if (shown === "ai") {
		content = (
			<AiSection
				platform={platform}
				agent={record.agent}
				models={record.models}
				graph={record.graph}
				compaction={record.compaction}
				initialRow={initialRow}
				onAgentChange={(next: AgentSettings) => onWrite("agent", next)}
				onModelsChange={(next: ModelsSettings) => onWrite("models", next)}
			/>
		);
	} else if (shown === "study") {
		content = <StudySection study={record.study} onSave={(next: StudyBody) => onWrite("study", next)} />;
	} else if (shown === "tutor") {
		content = (
			<TutorSection
				platform={platform}
				agent={record.agent}
				models={record.models}
				graph={record.graph}
				compaction={record.compaction}
				fileAccessError={fileAccessError}
				onAgentChange={(next: AgentSettings) => onWrite("agent", next)}
				onCompactionChange={(next: CompactionSettings) => onWrite("compaction", next)}
			/>
		);
	} else if (shown === "appearance") {
		content = (
			<SettingsSection title="Appearance" hint="How Renfy looks and reads." testid="section-appearance">
				<SettingsGroup label="Look and reading">
					<AppearanceSection appearance={record.appearance} onSectionChange={(next: AppearanceSettings) => onWrite("appearance", next)} />
				</SettingsGroup>
			</SettingsSection>
		);
	} else if (shown === "graph") {
		content = (
			<SettingsSection title="Knowledge graph" hint="Renfy keeps a map of what you know and uses it to teach you." testid="section-graph">
				<SettingsGroup label="Your map">
					<GraphSection graph={record.graph} onSectionChange={(next: GraphSettings) => onWrite("graph", next)} />
				</SettingsGroup>
			</SettingsSection>
		);
	} else {
		content = (
			<AboutSection
				platform={platform}
				autoUpdate={record.general?.autoUpdate ?? true}
				onAutoUpdateChange={(on) => onWrite("general", { ...record.general, autoUpdate: on })}
			/>
		);
	}

	return (
		<div className="flex h-dvh flex-col" data-testid="settings-page">
			<TopBar>
				<span className="text-sm font-semibold">Settings</span>
			</TopBar>
			<div className="flex min-h-0 flex-1 flex-col md:flex-row">
				<div data-testid="settings-section-menu" className="shrink-0 border-b border-border md:hidden">
					<div className="flex gap-2 overflow-x-auto px-4 py-3">
						{nav.map((s) => (
							<Link
								key={s.id}
								href={`/settings/${s.id}`}
								aria-current={shown === s.id ? "page" : undefined}
								className={`shrink-0 rounded-full px-3.5 py-1.5 max-md:inline-flex max-md:min-h-10 max-md:items-center text-sm font-semibold transition-colors ${shown === s.id ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:bg-accent"}`}
							>
								{s.label}
							</Link>
						))}
					</div>
				</div>
				<nav aria-label="Settings sections" data-testid="settings-nav" className="hidden w-56 shrink-0 flex-col gap-1 overflow-y-auto p-3 md:flex">
					{nav.map((s) => (
						<Link
							key={s.id}
							href={`/settings/${s.id}`}
							data-testid={`settings-nav-${s.id}`}
							aria-current={shown === s.id ? "page" : undefined}
							className={`rounded-xl px-2.5 py-2 text-base transition-colors ${shown === s.id ? "bg-card font-semibold text-foreground ring-1 ring-border" : "text-muted-foreground hover:bg-accent/70"}`}
						>
							{s.label}
						</Link>
					))}
				</nav>
				<main className="min-h-0 min-w-0 flex-1 overflow-y-auto">
					<div className="mx-auto max-w-[46rem] px-4 pb-12 pt-6 md:px-8 md:pt-8">
						{error && (
							<p role="alert" data-testid="settings-error" className="mb-4 rounded-xl border border-destructive/40 px-4 py-3 text-sm text-destructive">
								{error}
							</p>
						)}
						{content}
					</div>
				</main>
			</div>
		</div>
	);
}

/** The loading container: reads the record once, saves sections, follows the URL. */
export function SettingsPage({
	section,
	initialRow,
	platform,
}: {
	section?: string;
	initialRow?: string;
	platform: PlatformInfo;
}) {
	const router = useRouter();
	const { onAppearanceChange } = useAppearance();
	const [record, setRecord] = useState<UserSettings | null | undefined>(undefined);
	const [error, setError] = useState<string | null>(null);
	const [fileAccessError, setFileAccessError] = useState<string | null>(null);
	const [role, setRole] = useState<SettingsRole>(null);

	useEffect(() => {
		fetch("/api/settings")
			.then((r) => (r.ok ? r.json() : Promise.reject(new Error(`status ${r.status}`))))
			.then((body: { settings: UserSettings | null; fileAccessError?: string }) => {
				setRecord(body.settings ?? { version: CURRENT_SETTINGS_VERSION });
				setFileAccessError(body.fileAccessError ?? null);
			})
			.catch(() => setRecord(null));
	}, []);

	useEffect(() => {
		if (platform.mode !== "hosted") return;
		let live = true;
		void hostingCall<HostingMe>("/me").then((r) => {
			if (live && r.ok) setRole(r.data.role);
		});
		return () => {
			live = false;
		};
	}, [platform.mode]);

	const write = useCallback(
		async (name: SettingsWriteSection, body: object) => {
			setError(null);
			const result = await putSettingsSection(name, body);
			if (!result.ok) {
				setError(result.error);
				return;
			}
			setFileAccessError(result.fileAccessError);
			setRecord((prev) => result.settings ?? ({ ...(prev ?? { version: CURRENT_SETTINGS_VERSION }), [name]: body } as UserSettings));
			if (name !== "study") notifySettingsSaved(name);
			if (name === "appearance") onAppearanceChange(body as AppearanceSettings);
		},
		[onAppearanceChange],
	);

	return (
		<SettingsPageBody
			platform={platform}
			role={role}
			active={resolveSectionId(section) ?? "ai"}
			record={record}
			error={error}
			fileAccessError={fileAccessError}
			initialRow={initialRow}
			onWrite={(name, body) => void write(name, body)}
			onNavigate={(id) => router.push(`/settings/${id}`)}
		/>
	);
}
