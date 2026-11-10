/**
 * The learner's profile settings (Renfy): <data>/profile/settings.json,
 * written atomically. The data root comes last so tests can use a temp folder.
 */
import fs from "node:fs";
import path from "node:path";
import { PATHS } from "../../config.ts";
import { parseProfileSettings, type ProfileSettings, type PublicProfile } from "../core/profile.ts";
import { removeLeftoverTemps, writeFileAtomicSync } from "./atomic-write.ts";

export function profileDir(root: string = PATHS.data): string {
	return path.join(root, "profile");
}

/** A missing or damaged file reads as the empty settings. */
export function readProfileSettings(root: string = PATHS.data): ProfileSettings {
	try {
		return parseProfileSettings(JSON.parse(fs.readFileSync(path.join(profileDir(root), "settings.json"), "utf-8")));
	} catch {
		return parseProfileSettings(null);
	}
}

export function writeProfileSettings(s: ProfileSettings, root: string = PATHS.data): void {
	const dir = profileDir(root);
	fs.mkdirSync(dir, { recursive: true });
	writeFileAtomicSync(path.join(dir, "settings.json"), `${JSON.stringify(parseProfileSettings(s), null, "\t")}\n`);
}

/** The one file the gateway publishes: <data>/profile/public.json. Written atomically. */
export function writePublicProfile(p: PublicProfile, root: string = PATHS.data): void {
	const dir = profileDir(root);
	fs.mkdirSync(dir, { recursive: true });
	writeFileAtomicSync(path.join(dir, "public.json"), `${JSON.stringify(p, null, "\t")}\n`);
}

/** Switching off removes the file; a missing one is fine. */
export function removePublicProfile(root: string = PATHS.data): void {
	const file = path.join(profileDir(root), "public.json");
	fs.rmSync(file, { force: true });
	removeLeftoverTemps(file);
}
