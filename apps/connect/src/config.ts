/** Where Renfy Connect keeps things, and the pairing record. */
import * as os from "node:os";
import * as path from "node:path";
import { readPrivateJson, removeFile, writePrivateJson } from "./files.ts";

export function configDir(env: NodeJS.ProcessEnv = process.env): string {
	if (env.RENFY_CONNECT_HOME) return env.RENFY_CONNECT_HOME;
	if (process.platform === "win32") return path.join(env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming"), "renfy-connect");
	return path.join(env.XDG_CONFIG_HOME ?? path.join(os.homedir(), ".config"), "renfy-connect");
}

export interface Pairing {
	server: string;
	token: string;
}

/** The address must be https, except for a server on this same computer (development). */
export function checkServerUrl(raw: string): string {
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		throw new Error(`"${raw}" is not an address. Use the one shown in Renfy settings, for example https://renfy.app.`);
	}
	const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
	if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) {
		throw new Error("Renfy Connect only talks to Renfy over https. Check the address and try again.");
	}
	if (url.username || url.password) throw new Error("Leave the user name and password out of the address.");
	return url.origin;
}

const pairingFile = (dir: string) => path.join(dir, "pairing.json");

export async function loadPairing(dir: string): Promise<Pairing | null> {
	const p = await readPrivateJson<Pairing>(pairingFile(dir));
	return p && typeof p.server === "string" && typeof p.token === "string" ? p : null;
}
export const savePairing = (dir: string, p: Pairing) => writePrivateJson(pairingFile(dir), p);
export const forgetPairing = (dir: string) => removeFile(pairingFile(dir));

/** Settings the learner may change: where their local model servers are. */
export interface LocalConfig {
	localUrls: string[];
}
export const DEFAULT_LOCAL_URLS = ["http://127.0.0.1:11434/v1", "http://127.0.0.1:1234/v1"];
const localFile = (dir: string) => path.join(dir, "local.json");
export async function loadLocalConfig(dir: string): Promise<LocalConfig> {
	const c = await readPrivateJson<LocalConfig>(localFile(dir));
	return { localUrls: Array.isArray(c?.localUrls) && c.localUrls.length ? c.localUrls : DEFAULT_LOCAL_URLS };
}
export const saveLocalConfig = (dir: string, c: LocalConfig) => writePrivateJson(localFile(dir), c);
