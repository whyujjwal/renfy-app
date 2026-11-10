/** Runs once when the server starts (Next.js). Brings the public profile file in step with the settings. */
export async function register(): Promise<void> {
	if (process.env.NEXT_RUNTIME !== "nodejs") return;
	const { republishProfile } = await import("@/src/server");
	republishProfile();
}
