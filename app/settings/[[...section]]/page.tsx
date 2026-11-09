import { SettingsPage } from "@/components/settings/settings-page";
import { platformInfo } from "@/src/server";

// Re-read on every visit: the mode and the settings can change between visits.
export const dynamic = "force-dynamic";

/** /settings, /settings/ai, /settings/study ... ?row=<key id> unfolds one key row. */
export default async function SettingsRoute({
	params,
	searchParams,
}: {
	params: Promise<{ section?: string[] }>;
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const { section } = await params;
	const query = await searchParams;
	const row = typeof query.row === "string" ? query.row : undefined;
	return <SettingsPage section={section?.[0]} initialRow={row} platform={platformInfo()} />;
}
