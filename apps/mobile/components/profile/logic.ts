import type { ProfileBlock, ProfileSettings } from "@renfy/core/profile";
import type { ProfileBody } from "@renfy/core/contract";

export const BLOCKS: { value: ProfileBlock; label: string }[] = [
	{ value: "topics", label: "Topics" },
	{ value: "calibration", label: "How well you know what you know" },
	{ value: "tracks", label: "Tracks" },
	{ value: "map", label: "Map" },
	{ value: "takeaways", label: "Takeaways you chose to share" },
	{ value: "calendar", label: "Days you showed up" },
];

export interface ProfileForm {
	handle: string;
	name: string;
	bio: string;
	isPublic: boolean;
	hide: ProfileBlock[];
}

export function formFrom(s: ProfileSettings & { handle: string | null }): ProfileForm {
	return { handle: s.handle ?? "", name: s.name, bio: s.bio, isPublic: s.public, hide: [...s.hide] };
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
	return patch;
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
