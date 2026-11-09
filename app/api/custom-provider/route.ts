/** PR #62's single custom endpoint: discover/manual connect, offline pins,
 * and disconnect. Host boundaries and mutations live behind the server barrel.
 * Hosted Renfy: a custom base URL could aim the server at private addresses,
 * so every write is refused; GET answers an empty, unconfigured status. */
import { customProviderGet, customProviderMutation, hostedRefusal } from "@/src/server";

export const dynamic = "force-dynamic";
export const GET = (request: Request): Response =>
	hostedRefusal()
		? Response.json(
				{ baseUrl: "", authMode: "keyless", models: [], overrides: {}, manualModels: [], keyPresent: false, keySource: "none", keyReuseRequired: false },
				{ headers: { "Cache-Control": "no-store" } },
			)
		: customProviderGet(request);
export const POST = async (request: Request) => hostedRefusal() ?? customProviderMutation(request);
export const PATCH = async (request: Request) => hostedRefusal() ?? customProviderMutation(request);
export const DELETE = async (request: Request) => hostedRefusal() ?? customProviderMutation(request);
