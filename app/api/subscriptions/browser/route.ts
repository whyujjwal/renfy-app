import { hostedRefusal, subscriptionBrowserResponse } from "@/src/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = (request: Request) => hostedRefusal() ?? subscriptionBrowserResponse(request);
export const POST = (request: Request) => hostedRefusal() ?? subscriptionBrowserResponse(request);
