import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { PublicProfile } from "@renfy/core/profile";
import { cleanHandle, headline, HANDLE_PATTERN, sinceLine } from "@/components/profile/model";
import { ProfileSections } from "@/components/profile/sections";
import { PublicShell } from "@/components/profile/public-shell";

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
				<section className="rounded-2xl border border-border bg-card p-6">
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
			<section className="flex items-start gap-4 rounded-2xl border border-border bg-card p-5">
				<span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary font-display text-2xl font-bold text-primary-foreground">
					{Array.from(name)[0]?.toUpperCase() ?? "R"}
				</span>
				<div className="min-w-0">
					<h1 className="text-[28px] leading-tight">{name}</h1>
					<p className="text-sm text-muted-foreground">{`@${handle}`}</p>
					{p.bio ? <p className="mt-2 text-base">{p.bio}</p> : null}
					{since ? <p className="mt-1 text-base text-muted-foreground">{since}</p> : null}
					{line ? <p className="text-base text-muted-foreground">{line}</p> : null}
				</div>
			</section>
			<ProfileSections data={p} today={today} />
		</PublicShell>
	);
}
