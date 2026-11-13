import { redirect } from "next/navigation";

/**
 * Week in review is hidden while the app centres on tracks and sessions. Its API, tables and data stay, and so do
 * its components on disk; an old link or bookmark lands on Tracks instead.
 */
export default function Page(): never {
	redirect("/tracks");
}
