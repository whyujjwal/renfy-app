import { Redirect } from "expo-router";

/** Tracks is the home tab, at "/". An old "/tracks" link lands there. */
export default function TracksLink() {
	return <Redirect href="/" />;
}
