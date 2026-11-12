import { loadLocalConfig } from "./config.ts";
import { chatgptProvider } from "./providers/chatgpt.ts";
import { claudeCodeProvider } from "./providers/claude-code.ts";
import { localProvider } from "./providers/local.ts";
import { piSubscriptionProvider } from "./providers/pi-subscription.ts";

export async function buildProviders(dir: string) {
	const local = await loadLocalConfig(dir);
	const chatgpt = chatgptProvider({ dir });
	const copilot = piSubscriptionProvider({ id: "copilot", dir });
	const grok = piSubscriptionProvider({ id: "grok", dir });
	return { chatgpt, copilot, grok, claudeCode: claudeCodeProvider(), local: localProvider({ urls: local.localUrls }), all: [chatgpt, copilot, grok, claudeCodeProvider(), localProvider({ urls: local.localUrls })] };
}
