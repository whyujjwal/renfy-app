import type { Metadata } from "next";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";

export const metadata: Metadata = { title: "Create an account" };

export default function Page() {
	return (
		<>
			<RedirectIfSignedIn to="/welcome" />
			<SignUpForm />
		</>
	);
}
