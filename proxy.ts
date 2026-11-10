import { NextResponse, type NextRequest } from "next/server";
import { desktopAPIAuthorized } from "./src/server/desktop-access.ts";

/** Which paths need the private capability header. Every API path always;
 * every page too on a hosted Renfy (RENFY_HOSTED=1), where the sign-in
 * gateway is the only door. Personal mode leaves pages open as before. */
export function requiresCapability(
	pathname: string,
	env: Record<string, string | undefined> = process.env,
): boolean {
	return pathname === "/api" || pathname.startsWith("/api/") || env.RENFY_HOSTED === "1";
}

/** Applies to every API method, including SSE and spending/settings routes,
 * and (hosted only) every page. No public callback or worker bypass:
 * internal jobs call server functions, and any legitimate self-HTTP request
 * must carry the private capability. */
export function proxy(request: NextRequest) {
	const env = process.env;
	if (requiresCapability(request.nextUrl.pathname, env)) {
		// Hosted fails closed: without a valid secret nothing is let through.
		const effective = env.RENFY_HOSTED === "1" ? { ...env, LH_DESKTOP_SERVER: "1" } : env;
		if (!desktopAPIAuthorized(request.headers, effective)) {
			return NextResponse.json(
				{ error: "Desktop API access requires the trusted LearnHarness window." },
				{ status: 403, headers: { "Cache-Control": "no-store" } },
			);
		}
	}
	return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|icon.png).*)"] };
