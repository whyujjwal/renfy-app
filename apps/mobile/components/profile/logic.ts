import type { ProfileBackdrop, ProfileBlock, ProfileSettings } from "@renfy/core/profile";
import type { ProfileBody } from "@renfy/core/contract";

export const BLOCKS: { value: ProfileBlock; label: string }[] = [
	{ value: "numbers", label: "The numbers" },
	{ value: "days", label: "Days studied" },
	{ value: "shelf", label: "The shelf" },
	{ value: "graph", label: "Knowledge graph" },
	{ value: "topics", label: "Areas and topics" },
	{ value: "takeaways", label: "In my own words" },
	{ value: "problems", label: "Problems solved" },
	{ value: "papers", label: "Papers read" },
	{ value: "authored", label: "Tracks I wrote" },
	{ value: "lately", label: "Lately" },
];

/** What each header background is called, and a line on what it is (the web's words). */
export const BACKDROPS: { value: ProfileBackdrop; label: string; hint: string }[] = [
	{ value: "plain", label: "Nothing", hint: "Just the page." },
	{ value: "paper", label: "Sky paper", hint: "A pale sky tint." },
	{ value: "sky", label: "Blue", hint: "Flat blue, white type." },
	{ value: "glass", label: "Glass", hint: "Ribbed glass with a pink glow." },
];

export interface ProfileForm {
	handle: string;
	name: string;
	bio: string;
	isPublic: boolean;
	hide: ProfileBlock[];
	backdrop: ProfileBackdrop;
	/** Ids of the tracks kept off the page. */
	hiddenTracks: string[];
}

export function formFrom(s: ProfileSettings & { handle: string | null }): ProfileForm {
	return { handle: s.handle ?? "", name: s.name, bio: s.bio, isPublic: s.public, hide: [...s.hide], backdrop: s.backdrop, hiddenTracks: [...s.hiddenTracks] };
}

const HANDLE = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/;

export function handleError(raw: string): string | null {
	const h = raw.trim().toLowerCase();
	if (!h) return null;
	return HANDLE.test(h) ? null : "Use 3 to 30 letters, numbers or hyphens. Start and end with a letter or number.";
}

/** Only what changed, ready for PATCH /profile. */
export function profilePatch(before: ProfileForm, after: ProfileForm): ProfileBody {
	const patch: ProfileBody = {};
	const handle = after.handle.trim().toLowerCase();
	if (handle !== before.handle.trim().toLowerCase()) patch.handle = handle === "" ? null : handle;
	if (after.name.trim() !== before.name.trim()) patch.displayName = after.name.trim();
	if (after.bio.trim() !== before.bio.trim()) patch.bio = after.bio.trim();
	if (after.isPublic !== before.isPublic) patch.isPublic = after.isPublic;
	if ([...after.hide].sort().join() !== [...before.hide].sort().join()) patch.hiddenBlocks = after.hide;
	if (after.backdrop !== before.backdrop) patch.backdrop = after.backdrop;
	if ([...after.hiddenTracks].sort().join() !== [...before.hiddenTracks].sort().join()) patch.hiddenTrackIds = after.hiddenTracks;
	return patch;
}

export function toggleTrack(hidden: readonly string[], id: string, shown: boolean): string[] {
	const rest = hidden.filter((t) => t !== id);
	return shown ? rest : [...rest, id];
}

export function toggleBlock(hide: readonly ProfileBlock[], block: ProfileBlock, shown: boolean): ProfileBlock[] {
	const rest = hide.filter((b) => b !== block);
	return shown ? rest : [...rest, block];
}

export function sinceLine(since: string | null): string {
	if (!since) return "";
	const [y, m] = since.split("-").map(Number) as [number, number];
	const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
	return `Learning since ${names[m - 1] ?? ""} ${y}`;
}
