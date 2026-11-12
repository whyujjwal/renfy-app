#!/usr/bin/env node
/** renfy-connect: lets Renfy use the models on this computer. See docs/connect.md. */
import * as readline from "node:readline/promises";
import { checkServerUrl, configDir, forgetPairing, loadLocalConfig, loadPairing, savePairing, saveLocalConfig } from "./config.ts";
import { renfyClient, Unpaired } from "./client.ts";
import { checkLocalUrl } from "./providers/local.ts";
import { openUrl } from "./open-url.ts";
import { buildProviders } from "./registry.ts";
import { Runner } from "./runner.ts";

const HELP = `Renfy Connect lets Renfy use the AI models on this computer.
It only relays model calls. It never runs commands or reads files for Renfy, and your sign-ins stay on this computer.

Commands
  pair --server <address> [--token <token>]   Save the address and token from Renfy settings.
  unpair                                      Forget the saved address and token.
  login <chatgpt|copilot|grok>                Sign in to a subscription in your browser.
  login local --url <address>                 Add a local model server, for example http://127.0.0.1:11434/v1.
  logout <chatgpt|copilot|grok>               Sign out and delete the saved sign-in.
  status                                      Show what is ready and which models each offers.
  run [--server <address>] [--token <token>]  Connect to Renfy and answer model requests. Stop with Ctrl+C.
  help                                        Show this text.
`;

type Out = { out(line: string): void; err(line: string): void };
const stdio: Out = { out: (l) => process.stdout.write(`${l}\n`), err: (l) => process.stderr.write(`${l}\n`) };

export function parseArgs(argv: string[]): { cmd: string; rest: string[]; flags: Record<string, string> } {
	const flags: Record<string, string> = {};
	const rest: string[] = [];
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i]!;
		if (a.startsWith("--")) {
			const eq = a.indexOf("=");
			if (eq > 0) flags[a.slice(2, eq)] = a.slice(eq + 1);
			else if (argv[i + 1] !== undefined && !argv[i + 1]!.startsWith("--")) flags[a.slice(2)] = argv[++i]!;
			else flags[a.slice(2)] = "";
		} else rest.push(a);
	}
	return { cmd: rest[0] ?? "help", rest: rest.slice(1), flags };
}

async function ask(question: string): Promise<string> {
	const rl = readline.createInterface({ input: process.stdin, output: process.stderr });
	try {
		return (await rl.question(question)).trim();
	} finally {
		rl.close();
	}
}

export async function main(argv: string[], io: Out = stdio, env: NodeJS.ProcessEnv = process.env): Promise<number> {
	const { cmd, rest, flags } = parseArgs(argv);
	const dir = configDir(env);
	try {
		switch (cmd) {
			case "help":
			case "--help":
				io.out(HELP);
				return 0;
			case "pair": {
				const server = checkServerUrl(flags.server ?? env.RENFY_CONNECT_SERVER ?? (await ask("Renfy address: ")));
				const token = flags.token || env.RENFY_CONNECT_TOKEN || (await ask("Pairing token: "));
				if (!token.startsWith("rcn_")) throw new Error("That does not look like a pairing token. Copy it again from Renfy settings, under My computer.");
				await savePairing(dir, { server, token });
				io.out(`Saved. Run "renfy-connect run" to connect.`);
				return 0;
			}
			case "unpair":
				await forgetPairing(dir);
				io.out("Forgot the saved address and token. Your provider sign-ins were not changed.");
				return 0;
			case "login": {
				const which = rest[0];
				const p = await buildProviders(dir);
				if (which === "local") {
					if (!flags.url) throw new Error('Say where the server is: renfy-connect login local --url http://127.0.0.1:11434/v1');
					const url = checkLocalUrl(flags.url);
					const cfg = await loadLocalConfig(dir);
					await saveLocalConfig(dir, { localUrls: [...new Set([...cfg.localUrls, url])] });
					io.out(`Added ${url}. Run "renfy-connect status" to see its models.`);
					return 0;
				}
				if (which === "claude-code") {
					io.out('Claude Code signs in on its own. Run the claude command and sign in there, then run "renfy-connect status".');
					return 0;
				}
				const show = ({ url, code }: { url: string; code?: string }) => {
					io.out("Open this address in your browser to sign in:");
					io.out(url);
					if (code) io.out(`Enter this code when asked: ${code}`);
					openUrl(url);
				};
				const ac = new AbortController();
				process.once("SIGINT", () => ac.abort());
				if (which === "chatgpt") await p.chatgpt.login({ show }, ac.signal);
				else if (which === "copilot") await p.copilot.login({ show, ask: (q) => ask(`${q.message} `) }, ac.signal);
				else if (which === "grok") await p.grok.login({ show, ask: (q) => ask(`${q.message} `) }, ac.signal);
				else throw new Error("Choose one: chatgpt, copilot, grok, local, or claude-code.");
				io.out(`Signed in. The sign-in is saved on this computer only.`);
				return 0;
			}
			case "logout": {
				const which = rest[0];
				const p = await buildProviders(dir);
				if (which === "chatgpt") await p.chatgpt.logout();
				else if (which === "copilot") await p.copilot.logout();
				else if (which === "grok") await p.grok.logout();
				else throw new Error("Choose one: chatgpt, copilot or grok.");
				io.out("Signed out. The saved sign-in was deleted from this computer.");
				return 0;
			}
			case "status": {
				const pairing = await loadPairing(dir);
				io.out(pairing ? `Paired with ${pairing.server}.` : 'Not paired. Run "renfy-connect pair" first.');
				const p = await buildProviders(dir);
				for (const prov of p.all) {
					const s = await prov.status();
					io.out(`${prov.label}: ${s.detail}`);
					if (s.signedIn) {
						const models = await prov.models();
						if (models.length) io.out(`  Models: ${models.map((m) => m.id).slice(0, 12).join(", ")}${models.length > 12 ? `, and ${models.length - 12} more` : ""}`);
					}
				}
				return 0;
			}
			case "run": {
				const saved = await loadPairing(dir);
				const server = checkServerUrl(flags.server ?? env.RENFY_CONNECT_SERVER ?? saved?.server ?? "");
				const token = flags.token || env.RENFY_CONNECT_TOKEN || saved?.token;
				if (!token) throw new Error('No pairing token. Run "renfy-connect pair" first.');
				if (flags.token && !saved) await savePairing(dir, { server, token });
				const p = await buildProviders(dir);
				const runner = new Runner({ client: renfyClient(server, token), providers: p.all, log: (l) => io.out(l) });
				const bye = () => runner.stopAll();
				process.once("SIGINT", bye);
				process.once("SIGTERM", bye);
				const report = await runner.providerReport(true);
				io.out(report.length ? `Connected to ${server}. Offering: ${report.map((r) => r.label).join(", ")}.` : `Connected to ${server}. No models are ready yet. Run "renfy-connect status" to see why.`);
				io.out("Leave this running while you use Renfy. Press Ctrl+C to stop.");
				await runner.run();
				io.out("Stopped.");
				return 0;
			}
			default:
				io.err(`Unknown command "${cmd}". Run "renfy-connect help".`);
				return 2;
		}
	} catch (e) {
		if (e instanceof Unpaired) io.err(e.message);
		else io.err(e instanceof Error ? e.message : "Something went wrong. Try again.");
		return 1;
	}
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("cli.ts")) {
	main(process.argv.slice(2)).then((code) => process.exit(code));
}
