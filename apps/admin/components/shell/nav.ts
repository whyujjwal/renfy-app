export const NAV = [
	{ href: "/", label: "Overview", title: "Overview" },
	{ href: "/retention", label: "Retention", title: "Retention" },
	{ href: "/learning", label: "Learning", title: "Learning" },
	{ href: "/costs", label: "AI costs", title: "AI costs" },
	{ href: "/learners", label: "Learners", title: "Learners" },
	{ href: "/community", label: "Community tracks", title: "Community tracks" },
	{ href: "/invites", label: "Invite requests", title: "Invite requests" },
] as const;

export function isActive(pathname: string, href: string): boolean {
	return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function titleFor(pathname: string): string {
	const hit = NAV.find((n) => isActive(pathname, n.href));
	return hit?.title ?? "Admin";
}
