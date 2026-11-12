/** The shortest password the API accepts (minPasswordLength in apps/api/src/auth.ts). */
export const MIN_PASSWORD = 10;

/** Plain words for what Better Auth reports. Never shows a code or a stack. */
export function authMessage(error: { code?: string; message?: string; status?: number } | null | undefined, fallback = "Something went wrong. Please try again."): string {
	if (!error) return fallback;
	const code = (error.code ?? "").toUpperCase();
	if (code.includes("INVALID_EMAIL_OR_PASSWORD") || code.includes("INVALID_PASSWORD")) return "That email and password do not match. Check them and try again.";
	if (code.includes("USER_ALREADY_EXISTS") || code.includes("ALREADY_EXISTS")) return "There is already an account with that email. Try signing in instead.";
	if (code.includes("PASSWORD_TOO_SHORT")) return `Use a password with at least ${MIN_PASSWORD} characters.`;
	if (code.includes("PASSWORD_TOO_LONG")) return "That password is too long. Use 128 characters or fewer.";
	if (code.includes("INVALID_EMAIL")) return "That email address does not look right.";
	if (code.includes("INVALID_TOKEN") || code.includes("TOKEN")) return "This link has expired or was already used. Ask for a new one.";
	if (code.includes("BANNED") || code.includes("DISABLED")) return "This account is turned off. Please contact support.";
	// The API emails a new link whenever an unconfirmed account tries to sign in.
	if (code.includes("EMAIL_NOT_VERIFIED")) return "Confirm your email first. We have just sent a fresh link to your inbox.";
	if (code.includes("SIGNUP") || code.includes("DISABLED_SIGN")) return "Sign-ups are closed right now.";
	if (error.status === 429) return "Too many tries. Wait a minute and try again.";
	if (error.status === 0 || error.status === undefined) return "Renfy could not be reached. Check your connection and try again.";
	if (error.status && error.status >= 500) return "Something went wrong on our side. Please try again in a moment.";
	return fallback;
}
