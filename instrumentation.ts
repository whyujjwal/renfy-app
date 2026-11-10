/** Runs once when the server starts (Next.js). Brings the public profile file in step with the settings. */
export async function register(): Promise<void> {
	try {
		if (process.env.NEXT_RUNTIME !== "nodejs") return;
		const { republishProfile } = await import("@/src/server/profile");
		republishProfile();
	} catch (err) {
		console.error(`[renfy] profile republish at start failed: ${err instanceof Error ? err.message : String(err)}`);
	}
}
