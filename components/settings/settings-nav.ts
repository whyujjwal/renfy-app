/**
 * The Settings page's sections: which ones exist for this Renfy (personal or
 * hosted) and this person (hosted owner or member), their order, and the
 * old dialog's section names mapped to the new ones. Pure, so the server
 * route, the page and the openers share it.
 */
import type { PlatformMode } from "@/src/core";

export type SettingsSectionId = "account" | "ai" | "study" | "profile" | "tutor" | "appearance" | "graph" | "data" | "keyboard" | "about" | "people";

export const SECTION_LABELS: Record<SettingsSectionId, string> = {
	account: "Account",
	ai: "AI",
	study: "Study",
	profile: "Profile",
	tutor: "Tutor",
	appearance: "Appearance",
	graph: "Knowledge graph",
	data: "Your data",
	keyboard: "Keyboard",
	about: "About",
	people: "People",
};

export type SettingsRole = "owner" | "member" | null;

/** Personal: 9 sections. Hosted member: 10 (Account first). Hosted owner: 11
 *  (People last). A hosted person whose role is still loading gets the
 *  member list. */
export function settingsNav(mode: PlatformMode, role: SettingsRole): { id: SettingsSectionId; label: string }[] {
	const ids: SettingsSectionId[] = ["ai", "study", "profile", "tutor", "appearance", "graph", "data", "keyboard", "about"];
	if (mode === "hosted") ids.unshift("account");
	if (mode === "hosted" && role === "owner") ids.push("people");
	return ids.map((id) => ({ id, label: SECTION_LABELS[id] }));
}

/** Names the old settings dialog used, and where they live now. */
const LEGACY: Record<string, SettingsSectionId> = {
	keys: "ai",
	agent: "tutor",
	general: "about",
	"knowledge-graph": "graph",
};

/** A URL segment or old dialog name to a section id (undefined if unknown). */
export function resolveSectionId(raw: string | undefined | null): SettingsSectionId | undefined {
	if (!raw) return undefined;
	if (raw in SECTION_LABELS) return raw as SettingsSectionId;
	return LEGACY[raw];
}

export function settingsHref(section?: string, row?: string): string {
	const id = resolveSectionId(section);
	const path = id ? `/settings/${id}` : "/settings";
	return row ? `${path}?row=${encodeURIComponent(row)}` : path;
}
