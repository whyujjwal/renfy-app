import { BookOpen, Bot, LayoutDashboard, Library, ListTree, Settings, Waypoints, type LucideIcon } from "lucide-react";
import { trackIdOfPath, type Scope } from "@/lib/current-track";

export interface NavItem {
	href: string;
	label: string;
	icon: LucideIcon;
	/** Active only on this exact path (a track's Overview, which its other pages sit under). */
	exact?: boolean;
}

/**
 * The main menu belongs to the current track, as in fanout's learning spaces: a track's Overview,
 * Curriculum and Library; in Free study (or with no track) one way to the tracks. Today, Progress,
 * Notebook, Recall and Cards are hidden (their routes redirect to Tracks); Profile is the avatar in
 * the top bar; the knowledge graph sits in the footer.
 */
export function navFor(scope: Scope): NavItem[] {
	// Active on the catalogue itself, not on a track's own pages under it.
	if (scope.kind !== "track") return [{ href: "/tracks", label: "Browse tracks", icon: Library, exact: true }];
	const base = `/tracks/${encodeURIComponent(scope.id)}`;
	return [
		{ href: base, label: "Overview", icon: LayoutDashboard, exact: true },
		{ href: `${base}/curriculum`, label: "Curriculum", icon: ListTree },
		{ href: `${base}/library`, label: "Library", icon: BookOpen },
	];
}

export const GRAPH_NAV: NavItem = { href: "/graph", label: "Knowledge graph", icon: Waypoints };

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

const TRACK_PAGES: Record<string, string> = { curriculum: "Curriculum", library: "Library" };

/** The breadcrumb for a path: the section, then a page title set by the page when it has one. */
export function crumbsFor(pathname: string, pageTitle?: string | null): Array<{ label: string; href?: string }> {
	const parts = pathname.split("/").filter(Boolean);
	const first = parts[0] ?? "";
	const section = TITLES[first] ?? "Renfy";
	if (parts.length <= 1) return [{ label: section }];
	if (first === "tracks") {
		const sub = parts[1]!;
		// A track's own pages (Overview, Curriculum, Library): its name, then the page.
		if (trackIdOfPath(pathname)) {
			const name = pageTitle ?? "Track";
			const page = parts[2] ? TRACK_PAGES[parts[2]]! : "Overview";
			return [page === "Overview" ? { label: name } : { label: name, href: `/tracks/${sub}` }, { label: page }];
		}
		const label = pageTitle ?? (sub === "new" ? "Plan a track" : sub === "import" ? "Import a list" : "Track");
		return [{ label: section, href: "/tracks" }, { label }];
	}
	if (first === "chat") return [{ label: section }, ...(pageTitle ? [{ label: pageTitle }] : [])];
	if (first === "settings") return [{ label: section, href: "/settings" }, ...(pageTitle ? [{ label: pageTitle }] : [])];
	return [{ label: section }];
}

export function isActive(pathname: string, href: string, exact = false): boolean {
	if (exact) return pathname === href;
	return pathname === href || pathname.startsWith(`${href}/`);
}
