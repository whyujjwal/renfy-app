import { Redirect } from "expo-router";

/**
 * Any link the phone no longer has a screen for (Today, Notebook, Progress, Recall, Cards, Week and
 * the like) lands on Tracks instead of an error page.
 */
export default function NotFound() {
	return <Redirect href="/" />;
}
