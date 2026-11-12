"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@renfy/client";
import { useMe } from "@/lib/use-me";
import { applyTheme } from "@/lib/theme";
import { Button, Spinner } from "@/components/ui";
import { AppShell } from "./app-shell";

/**
 * Everything under (app) goes through here: signed-out visitors are sent to
 * sign-in (and back afterwards), new learners are sent to the welcome page.
 */
export function AppGate({ children }: { children: ReactNode }) {
	const router = useRouter();
	const pathname = usePathname();
	const qc = useQueryClient();
	const me = useMe();
	const signedOut = me.error instanceof ApiError && me.error.status === 401;
	const needsWelcome = !!me.data && !me.data.onboarded && pathname !== "/welcome";

	useEffect(() => {
		if (signedOut) {
			const here = pathname + window.location.search;
			router.replace(`/sign-in?next=${encodeURIComponent(here)}`);
		}
	}, [signedOut, pathname, router]);

	useEffect(() => {
		if (needsWelcome) router.replace("/welcome");
	}, [needsWelcome, router]);

	const theme = me.data?.settings.theme;
	useEffect(() => {
		if (theme) applyTheme(theme);
	}, [theme]);

	if (me.data && !needsWelcome) return <AppShell name={me.data.user.name}>{children}</AppShell>;

	if (me.isError && !signedOut) {
		return (
			<div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center">
				<h1 className="text-2xl">Renfy could not load</h1>
				<p className="max-w-sm text-base text-muted-foreground">Check your connection, then try again. Nothing you have done is lost.</p>
				<Button onClick={() => qc.invalidateQueries({ queryKey: ["me"] })}>Try again</Button>
			</div>
		);
	}
	return (
		<div className="flex min-h-dvh items-center justify-center bg-background">
			<Spinner className="size-6" />
		</div>
	);
}
