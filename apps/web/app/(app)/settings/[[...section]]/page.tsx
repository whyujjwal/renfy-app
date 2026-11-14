import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { SettingsPage } from "@/components/settings/settings-page";
import { sectionOf } from "@/components/settings/helpers";
import { fetchPublicConfig } from "@/components/marketing/config";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = { title: "Settings" };

export default async function Page({ params }: { params: Promise<{ section?: string[] }> }) {
	const { section } = await params;
	const { pricing } = await fetchPublicConfig();
	const id = sectionOf(section, pricing);
	// With pricing off, Renfy is free and there is no billing page; old links to it land on Settings instead of a dead end.
	if (!id && !pricing && section?.length === 1 && section[0] === "billing") redirect("/settings");
	// The Study section is gone; an old link lands on Settings.
	if (!id && section?.length === 1 && section[0] === "study") redirect("/settings");
	if (!id) notFound();
	return <SettingsPage section={id} pricing={pricing} site={siteUrl()} />;
}
