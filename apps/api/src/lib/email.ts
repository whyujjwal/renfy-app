import { env as defaultEnv, type Env } from "../env.ts";

export interface EmailMessage {
	to: string;
	subject: string;
	text: string;
}

/**
 * Send an email with Resend. With no RESEND_API_KEY the message is printed to
 * the server log instead (so a password reset link still reaches a developer).
 * Never throws: a failed email is logged, not shown to the learner.
 */
export async function sendEmail(msg: EmailMessage, config: Pick<Env, "RESEND_API_KEY" | "EMAIL_FROM"> = defaultEnv): Promise<void> {
	if (!config.RESEND_API_KEY) {
		console.log(`[email] to ${msg.to}\n[email] subject: ${msg.subject}\n${msg.text}`);
		return;
	}
	try {
		const res = await fetch("https://api.resend.com/emails", {
			method: "POST",
			headers: { authorization: `Bearer ${config.RESEND_API_KEY}`, "content-type": "application/json" },
			body: JSON.stringify({ from: config.EMAIL_FROM, to: msg.to, subject: msg.subject, text: msg.text }),
		});
		if (!res.ok) console.error(`[email] Resend answered ${res.status} for "${msg.subject}"`);
	} catch (err) {
		console.error("[email] could not send:", err instanceof Error ? err.message : err);
	}
}
