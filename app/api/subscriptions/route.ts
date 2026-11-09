import { hostedRefusal, subscriptionControlsResponse } from "@/src/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = (request: Request) => hostedRefusal() ?? subscriptionControlsResponse(request);
export const POST = (request: Request) => hostedRefusal() ?? subscriptionControlsResponse(request);
