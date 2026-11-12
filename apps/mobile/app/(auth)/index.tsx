import { Redirect } from "expo-router";

/** Signed out, the router lands on this group; send the visitor to sign in. */
export default function AuthIndex() {
	return <Redirect href="/sign-in" />;
}
