/**
 * Mounts every route module under /api/v1.
 *
 * Sign-in is enforced here, once, from the contract: every endpoint whose
 * `auth` is "learner" or "admin" gets requireLearner / requireAdmin in front
 * of it, so a route module can use c.get("user") without checking.
 */
import { Hono } from "hono";
import { endpoints } from "@renfy/core/contract";
import { requireAdmin, requireLearner, type AppEnv } from "../http.ts";
import admin from "./admin.ts";
import background from "./background.ts";
import billing from "./billing.ts";
import chats from "./chats.ts";
import community from "./community.ts";
import connections from "./connections.ts";
import connect from "./connect.ts";
import designs from "./designs.ts";
import graph from "./graph.ts";
import files from "./files.ts";
import flashcards from "./flashcards.ts";
import log from "./log.ts";
import me from "./me.ts";
import notebook from "./notebook.ts";
import onboarding from "./onboarding.ts";
import plugins from "./plugins.ts";
import profile from "./profile.ts";
import progress from "./progress.ts";
import publicRoutes from "./public.ts";
import recall from "./recall.ts";
import today from "./today.ts";
import tracks from "./tracks.ts";
import week from "./week.ts";
import workspace from "./workspace.ts";

export function createApiRoutes(): Hono<AppEnv> {
	const api = new Hono<AppEnv>();

	for (const def of Object.values(endpoints)) {
		if (def.auth === "public") continue;
		api.on(def.method, def.path.replace(/^\/api\/v1/, ""), def.auth === "admin" ? requireAdmin : requireLearner);
	}

	api.route("/", publicRoutes);
	api.route("/", me);
	api.route("/", onboarding);
	api.route("/", tracks);
	api.route("/", community);
	api.route("/", today);
	api.route("/", designs);
	api.route("/", chats);
	api.route("/", recall);
	api.route("/", notebook);
	api.route("/", progress);
	api.route("/", week);
	api.route("/", log);
	api.route("/", profile);
	api.route("/", billing);
	api.route("/", connections);
	api.route("/", graph);
	api.route("/", connect);
	api.route("/", admin);
	api.route("/", files);
	api.route("/", background);
	api.route("/", plugins);
	api.route("/", flashcards);
	api.route("/", workspace);
	return api;
}
