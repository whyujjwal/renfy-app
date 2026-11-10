import { ProfileViewPage } from "@/components/profile-view";
import { profileView } from "@/src/server";

// Re-read on every visit: reviews and takeaways change between visits.
export const dynamic = "force-dynamic";

export default function ProfileRoute() {
	const { view, settings, hosted, learnerName } = profileView();
	return <ProfileViewPage view={view} settings={settings} hosted={hosted} today={view.builtOn} fallbackName={learnerName} />;
}
