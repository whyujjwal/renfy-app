import { redirect } from "next/navigation";

/**
 * Notebook is gone: the app centres on tracks and sessions. Its screen is gone; an old link or bookmark lands on Tracks instead.
 */
export default function Page(): never {
	redirect("/tracks");
}
