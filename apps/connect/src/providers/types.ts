import type { ConnectEvent, ConnectModelRequest, ConnectProvider } from "@renfy/core/connect";

export interface ProviderStatus {
	signedIn: boolean;
	/** A plain sentence for `status`: what is ready or what to do next. */
	detail: string;
}

/**
 * A model source on this computer. It turns one model request into events. It never runs anything the
 * model asks for: a tool request comes out as a `tool_call` event and goes back to Renfy.
 */
export interface Provider {
	id: ConnectProvider;
	label: string;
	status(): Promise<ProviderStatus>;
	/** Empty when not ready. */
	models(): Promise<Array<{ id: string; name: string }>>;
	stream(request: ConnectModelRequest, signal: AbortSignal): AsyncIterable<ConnectEvent>;
	/** Secrets to keep out of anything sent to Renfy. */
	secrets?(): string[];
}

export interface Fetchish {
	(input: string, init?: RequestInit): Promise<Response>;
}
