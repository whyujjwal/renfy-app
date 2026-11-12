/** Opens a sign-in page in the browser. Only https addresses; never through a shell. Not a model path: sign-in only. */
import { spawn } from "node:child_process";

export function openUrl(raw: string): boolean {
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		return false;
	}
	if (url.protocol !== "https:" || url.username || url.password) return false;
	const [cmd, args] = process.platform === "darwin" ? ["open", [url.href]] : process.platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url.href]] : ["xdg-open", [url.href]];
	try {
		const child = spawn(cmd!, args as string[], { stdio: "ignore", detached: true, windowsHide: true });
		child.on("error", () => {});
		child.unref();
		return true;
	} catch {
		return false;
	}
}
