"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createApiClient } from "@renfy/client";
import { ApiProvider } from "@renfy/client/react";

export function Providers({ children }: { children: ReactNode }) {
	const [queryClient] = useState(
		() =>
			new QueryClient({
				defaultOptions: {
					queries: { staleTime: 15_000, refetchOnWindowFocus: false, retry: 1 },
				},
			}),
	);
	const [api] = useState(() => createApiClient({ baseUrl: "", platform: "web" }));
	return (
		<QueryClientProvider client={queryClient}>
			<ApiProvider client={api}>{children}</ApiProvider>
		</QueryClientProvider>
	);
}
