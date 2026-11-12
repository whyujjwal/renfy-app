/**
 * What the sign-up and sign-in screens decide from the server's answer.
 * Kept apart from the screens so it can be tested without a phone.
 */

/** Where a new learner lands when the emailed link has been opened in a browser. */
export const AFTER_CONFIRMING = "/welcome";

/**
 * After sign-up: "in" when the server signed the account in, "confirm" when it
 * sent a link instead and is waiting for the email to be confirmed.
 */
export function afterSignUp(data: { token?: string | null } | null | undefined): "in" | "confirm" {
	return data?.token ? "in" : "confirm";
}

/** Words for a sign-in or sign-up problem. The API emails a new link whenever an unconfirmed account tries to sign in. */
export function authProblem(error: { code?: string; message?: string; status?: number }, fallback: string): string {
	if ((error.code ?? "").toUpperCase().includes("EMAIL_NOT_VERIFIED")) return "Confirm your email first. We have just sent a fresh link to your inbox.";
	return error.message ?? fallback;
}
