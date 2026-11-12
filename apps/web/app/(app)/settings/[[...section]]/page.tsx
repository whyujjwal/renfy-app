import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SettingsPage } from "@/components/settings/settings-page";
import { sectionOf } from "@/components/settings/helpers";
import { fetchPublicConfig } from "@/components/marketing/config";

export const metadata: Metadata = { title: "Settings" };

export default async function Page({ params }: { params: Promise<{ section?: string[] }> }) {
	const { section } = await params;
	// With pricing off, Renfy is free and /settings/billing is not a page.
	const { pricing } = await fetchPublicConfig();
	const id = sectionOf(section, pricing);
	if (!id) notFound();
	return <SettingsPage section={id} pricing={pricing} />;
}
