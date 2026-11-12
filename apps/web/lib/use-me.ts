"use client";

import { useEndpoint } from "@renfy/client/react";

/** The signed-in learner. Does not retry a 401, so the gate can redirect straight away. */
export function useMe() {
	return useEndpoint("me", {}, {
		retry: (count, error) => !(error as { status?: number }).status && count < 2,
		staleTime: 30_000,
	});
}
