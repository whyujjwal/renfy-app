import { badgeSvg, neutralBadgeSvg, type BadgeTheme } from "@/lib/profile-share";
import { handleOf, loadProfile } from "@/lib/public-profile";

export const dynamic = "force-dynamic";

/**
 * The picture carries a learner's own words and is served from the app's own address, so it is locked
 * down as well as escaped: opened on its own it may run no script and load nothing.
 */
const headers = (cache: string) => ({
	"content-type": "image/svg+xml; charset=utf-8",
	"cache-control": cache,
	"content-security-policy": "default-src 'none'; style-src 'unsafe-inline'",
	"x-content-type-options": "nosniff",
});

/** The learner's badge for a README or a site. A private or unknown profile gets a neutral 404 picture, so nothing leaks. */
export async function GET(req: Request, { params }: { params: Promise<{ handle: string }> }): Promise<Response> {
	const theme: BadgeTheme = new URL(req.url).searchParams.get("theme") === "dark" ? "dark" : "light";
	const handle = await handleOf(params);
	const loaded = await loadProfile(handle);
	if (loaded.kind === "ok") return new Response(badgeSvg(loaded.profile, theme, handle), { status: 200, headers: headers("public, max-age=300") });
	// "busy" is a hiccup, not an answer: it must not be kept.
	return new Response(neutralBadgeSvg(theme), { status: loaded.kind === "missing" ? 404 : 503, headers: headers(loaded.kind === "missing" ? "public, max-age=60" : "no-store") });
}
