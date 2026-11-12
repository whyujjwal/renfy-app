/**
 * React bindings for the API client (web, admin and phone).
 *
 *   <ApiProvider client={api}> ... </ApiProvider>   (inside a QueryClientProvider)
 *   const today = useEndpoint("today")
 *   const track = useEndpoint("track", { params: { id } })
 *   const tick = useMutation(useMutate("updateSection", { invalidates: ["today", "track", "tracks"] }))
 */
import { createContext, createElement, useContext, type ReactNode } from "react";
import { useQuery, useQueryClient, type UseQueryOptions } from "@tanstack/react-query";
import type { BodyOf, EndpointName, QueryOf, ResOf } from "@renfy/core/contract";
import type { ApiClient } from "./index.ts";

const ApiContext = createContext<ApiClient | null>(null);

export function ApiProvider({ client, children }: { client: ApiClient; children: ReactNode }) {
	return createElement(ApiContext.Provider, { value: client }, children);
}

export function useApi(): ApiClient {
	const api = useContext(ApiContext);
	if (!api) throw new Error("useApi needs <ApiProvider>");
	return api;
}

/** The query key of an endpoint read: [name, params, query]. Invalidate by name. */
export function endpointKey<N extends EndpointName>(name: N, params?: Record<string, string>, query?: QueryOf<N>) {
	return [name, params ?? {}, query ?? {}] as const;
}

export function useEndpoint<N extends EndpointName>(
	name: N,
	o: { params?: Record<string, string>; query?: QueryOf<N> } = {},
	options: Omit<UseQueryOptions<ResOf<N>>, "queryKey" | "queryFn"> = {},
) {
	const api = useApi();
	return useQuery<ResOf<N>>({
		queryKey: endpointKey(name, o.params, o.query),
		queryFn: ({ signal }) => api.call(name, { params: o.params, query: o.query, signal }),
		...options,
	});
}

/**
 * Options for useMutation() that call one endpoint and then invalidate the
 * named reads. Variables: { params?, body? }.
 */
export function useMutate<N extends EndpointName>(name: N, cfg: { invalidates?: EndpointName[] } = {}) {
	const api = useApi();
	const qc = useQueryClient();
	return {
		mutationFn: (v: { params?: Record<string, string>; body?: BodyOf<N> } = {}) => api.call(name, { params: v.params, body: v.body }),
		onSuccess: async () => {
			await Promise.all((cfg.invalidates ?? []).map((n) => qc.invalidateQueries({ queryKey: [n] })));
		},
	};
}
