import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SettingsPage } from "@/components/settings/settings-page";
import { sectionOf } from "@/components/settings/helpers";

export const metadata: Metadata = { title: "Settings" };

export default async function Page({ params }: { params: Promise<{ section?: string[] }> }) {
	const { section } = await params;
	const id = sectionOf(section);
	if (!id) notFound();
	return <SettingsPage section={id} />;
}
