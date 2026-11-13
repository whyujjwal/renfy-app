import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { PublicProfile } from "@renfy/core/profile";
import { cleanHandle, headline, HANDLE_PATTERN, sinceLine } from "@/components/profile/model";
import { ProfileSections } from "@/components/profile/sections";
import { ProfileBand, PublicShell } from "@/components/profile/public-shell";

// The page is rendered from fresh data on every visit, so a profile switched to private disappears at once.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
	title: "Profile",
	robots: { index: false, follow: false },
	referrer: "no-referrer",
};

type Loaded = { kind: "ok"; profile: PublicProfile } | { kind: "missing" } | { kind: "busy" };

async function load(handle: string): Promise<Loaded> {
	if (!HANDLE_PATTERN.test(handle)) return { kind: "missing" };
	const api = process.env.API_URL ?? "http://localhost:4000";
	try {
		const res = await fetch(`${api}/api/v1/public/profiles/${encodeURIComponent(handle)}`, { cache: "no-store" });
		if (res.status === 404) return { kind: "missing" };
		if (!res.ok) return { kind: "busy" };
		return { kind: "ok", profile: (await res.json()) as PublicProfile };
	} catch {
		return { kind: "busy" };
	}
}

export default async function Page({ params }: { params: Promise<{ handle: string }> }) {
	const { handle: raw } = await params;
	const handle = cleanHandle(decodeURIComponent(raw));
	const loaded = await load(handle);
	if (loaded.kind === "missing") notFound();
	if (loaded.kind === "busy") {
		return (
			<PublicShell>
				<section className="rounded-[16px] border border-border bg-card p-6">
					<h1 className="text-3xl">Please try again in a minute</h1>
					<p className="mt-2 text-base text-muted-foreground">This page could not load right now.</p>
				</section>
			</PublicShell>
		);
	}

	const p = loaded.profile;
	const today = new Date().toISOString().slice(0, 10);
	const name = p.name || handle;
	const since = sinceLine(p.since);
	const line = headline(p, today);
	return (
		<PublicShell>
			<ProfileBand name={name} handle={handle} bio={p.bio} since={since} line={line} />
			<ProfileSections data={p} today={today} />
		</PublicShell>
	);
}
