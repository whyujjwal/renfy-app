import type { Metadata } from "next";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";
import { legalFacts } from "@/lib/legal";

export const metadata: Metadata = { title: "Create an account" };

// Whether the terms and privacy pages exist is read when the page is asked for, not when it is built.
export const dynamic = "force-dynamic";

export default function Page() {
	return (
		<>
			<RedirectIfSignedIn to="/welcome" />
			<SignUpForm legal={legalFacts() !== null} />
		</>
	);
}
