import { Redirect, useLocalSearchParams } from "expo-router";

/** A web-shaped track link ("/tracks/abc") opens the phone's track screen ("/track/abc"). */
export default function TrackLink() {
	const { id } = useLocalSearchParams<{ id: string }>();
	return <Redirect href={{ pathname: "/track/[id]", params: { id: String(id) } }} />;
}
