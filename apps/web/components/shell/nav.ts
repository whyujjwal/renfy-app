import { Bot, Library, Settings, Waypoints, type LucideIcon } from "lucide-react";

export interface NavItem {
	href: string;
	label: string;
	icon: LucideIcon;
}

/**
 * The main menu, shaped like LearnHarness: tracks and the knowledge graph, then the sessions. Today,
 * Progress, Notebook, Recall and Cards are hidden (their routes redirect to Tracks); Profile is the
 * avatar in the top bar.
 */
export const NAV: NavItem[] = [
	{ href: "/tracks", label: "Tracks", icon: Library },
	{ href: "/graph", label: "Knowledge graph", icon: Waypoints },
];

export const BACKGROUND_NAV: NavItem = { href: "/background", label: "Background agents", icon: Bot };

export const SETTINGS_NAV: NavItem = { href: "/settings", label: "Settings", icon: Settings };

/** Page titles for the top bar, by first path segment. */
const TITLES: Record<string, string> = {
	today: "Today",
	welcome: "Welcome",
	tracks: "Tracks",
	chat: "Session",
	recall: "Recall",
	cards: "Cards",
	notebook: "Notebook",
	progress: "Progress",
	week: "This week in review",
	profile: "Profile",
	graph: "Knowledge graph",
	settings: "Settings",
	background: "Background agents",
};

/** The breadcrumb for a path: the section, then a page title set by the page when it has one. */
export function crumbsFor(pathname: string, pageTitle?: string | null): Array<{ label: string; href?: string }> {
	const parts = pathname.split("/").filter(Boolean);
	const first = parts[0] ?? "";
	const section = TITLES[first] ?? "Renfy";
	if (parts.length <= 1) return [{ label: section }];
	if (first === "tracks") {
		const sub = parts[1];
		const label = pageTitle ?? (sub === "new" ? "Plan a track" : sub === "import" ? "Import a list" : "Track");
		return [{ label: section, href: "/tracks" }, { label }];
	}
	if (first === "chat") return [{ label: section }, ...(pageTitle ? [{ label: pageTitle }] : [])];
	if (first === "settings") return [{ label: section, href: "/settings" }, ...(pageTitle ? [{ label: pageTitle }] : [])];
	return [{ label: section }];
}

export function isActive(pathname: string, href: string): boolean {
	return pathname === href || pathname.startsWith(`${href}/`);
}
