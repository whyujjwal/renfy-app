/** The checks that decide whether the demo script may run at all, and the one error it throws. Nothing else is imported here. */

/** A reason the script will not run. Its message is written for the person at the keyboard. */
export class SeedRefusal extends Error {
	constructor(
		message: string,
		readonly reason: "environment" | "no-learner" | "already-seeded",
	) {
		super(message);
		this.name = "SeedRefusal";
	}
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/** Throws a SeedRefusal unless this looks like a development machine talking to its own database. */
export function checkSafety(nodeEnv: string | undefined, databaseUrl: string | undefined): void {
	if ((nodeEnv ?? "").trim().toLowerCase() === "production") {
		throw new SeedRefusal("Refusing to run: NODE_ENV is production. This script writes made-up data and is for a development machine only.", "environment");
	}
	const url = databaseUrl?.trim();
	if (!url) return;
	let host: string;
	try {
		host = new URL(url).hostname.toLowerCase();
	} catch {
		throw new SeedRefusal("Refusing to run: DATABASE_URL could not be read as an address, so it cannot be shown to be on this computer.", "environment");
	}
	if (!LOCAL_HOSTS.has(host)) {
		throw new SeedRefusal(
			`Refusing to run: DATABASE_URL points at ${host || "an unknown host"}, which is not this computer. Only localhost, 127.0.0.1 and ::1 are allowed. Unset DATABASE_URL to use the embedded database in PGLITE_DIR.`,
			"environment",
		);
	}
}
