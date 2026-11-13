"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { safeNext, useSession } from "@/lib/auth-client";

/** Signed-in visitors do not need the landing page or the sign-in forms. */
export function RedirectIfSignedIn({ to = "/tracks" }: { to?: string }) {
	const router = useRouter();
	const { data } = useSession();
	const signedIn = !!data?.user;
	useEffect(() => {
		if (signedIn) router.replace(safeNext(new URLSearchParams(window.location.search).get("next"), to));
	}, [signedIn, router, to]);
	return null;
}
