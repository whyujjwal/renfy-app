import { useEndpoint } from "@renfy/client/react";
import { authClient } from "./auth";

/** Who is signed in and whether they have finished the first run. */
export function useAccount() {
	const session = authClient.useSession();
	const signedIn = Boolean(session.data?.user);
	const me = useEndpoint("me", {}, { enabled: signedIn, retry: 1 });
	return {
		signedIn,
		sessionPending: session.isPending,
		me: me.data,
		meLoading: signedIn && me.isLoading,
		meError: signedIn && me.isError,
		onboarded: me.data?.onboarded ?? false,
		refetchMe: () => me.refetch(),
	};
}

export function timeZone(): string {
	try {
		return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
	} catch {
		return "UTC";
	}
}
