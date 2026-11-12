import type { Metadata } from "next";
import { SignInForm } from "@/components/auth/sign-in-form";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
	return (
		<>
			<RedirectIfSignedIn />
			<SignInForm />
		</>
	);
}
