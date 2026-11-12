"use client";

import Link from "next/link";
import { useSession } from "@/lib/auth-client";
import type { Cta } from "./config";

/** A plan's button. Signed-in visitors go to billing; everyone else follows the way people can join. */
export function PlanButton({ planId, cta, className }: { planId: string; cta: Cta; className?: string }) {
	const { data } = useSession();
	const signedIn = !!data?.user;
	if (signedIn) {
		return (
			<Link className={className} href="/settings/billing">
				Go to billing
			</Link>
		);
	}
	const href = cta.href === "/sign-up" ? `/sign-up?plan=${encodeURIComponent(planId)}` : cta.href;
	return (
		<Link className={className} href={href}>
			{cta.label}
		</Link>
	);
}
