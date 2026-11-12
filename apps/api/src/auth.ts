/**
 * Better Auth on the existing tables (user, session, account, verification).
 * Web uses cookies; the phone uses the bearer token from the Expo plugin.
 */
import { expo } from "@better-auth/expo";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { admin, bearer } from "better-auth/plugins";
import { and, eq } from "drizzle-orm";
import { PLATFORM_HEADER, Platforms, type Platform } from "@renfy/core/contract";
import { account, inviteRequests, session, user, verification } from "@renfy/db";
import { nowOf, type AppDeps } from "./lib/deps.ts";
import { sendEmail } from "./lib/email.ts";
import { track } from "./lib/events.ts";
import { isValidTimeZone } from "./lib/time.ts";
import { ensureLearnerRows } from "./services/learner.ts";

export function createAuth(deps: AppDeps) {
	const { db, env } = deps;
	const google =
		env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
			? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } }
			: undefined;

	return betterAuth({
		appName: "Renfy",
		baseURL: env.BETTER_AUTH_URL,
		secret: env.BETTER_AUTH_SECRET,
		database: drizzleAdapter(db as never, { provider: "pg", schema: { user, session, account, verification } }),
		trustedOrigins: [env.WEB_ORIGIN, env.ADMIN_ORIGIN, "renfy://"],
		emailAndPassword: {
			enabled: true,
			minPasswordLength: 10,
			revokeSessionsOnPasswordReset: true,
			sendResetPassword: async ({ user: u, url }) => {
				await sendEmail(
					{
						to: u.email,
						subject: "Reset your Renfy password",
						text: `Hello ${u.name},\n\nUse this link to choose a new password:\n${url}\n\nIt works for one hour. If you did not ask for this, you can ignore this email.`,
					},
					env,
				);
			},
		},
		...(google ? { socialProviders: google } : {}),
		user: {
			additionalFields: {
				timeZone: { type: "string", required: false, defaultValue: "UTC", input: true },
			},
		},
		plugins: [admin({ defaultRole: "learner", adminRoles: ["admin"] }), bearer(), expo()],
		databaseHooks: {
			user: {
				create: {
					before: async (u) => {
						const email = String(u.email ?? "").toLowerCase();
						if (!env.ADMIN_EMAILS.includes(email)) {
							if (env.SIGNUPS === "closed") throw new APIError("FORBIDDEN", { message: "Sign-ups are closed right now." });
							if (env.SIGNUPS === "invite") {
								const [invite] = await db
									.select({ id: inviteRequests.id })
									.from(inviteRequests)
									.where(and(eq(inviteRequests.email, email), eq(inviteRequests.status, "invited")))
									.limit(1);
								if (!invite) throw new APIError("FORBIDDEN", { message: "Renfy is open by invitation. Request an invite to join." });
							}
						}
						const timeZone = isValidTimeZone(u.timeZone) ? u.timeZone : "UTC";
						return { data: { ...u, timeZone } };
					},
					after: async (u, ctx) => {
						const now = nowOf(deps);
						await ensureLearnerRows(db, u.id, now);
						if (env.ADMIN_EMAILS.includes(String(u.email).toLowerCase())) {
							await db.update(user).set({ role: "admin" }).where(eq(user.id, u.id));
						}
						const header = ctx?.request?.headers.get(PLATFORM_HEADER);
						const platform: Platform | "server" = (Platforms as readonly string[]).includes(header ?? "") ? (header as Platform) : "server";
						await track(db, { userId: u.id, name: "signed_up", platform });
					},
				},
			},
		},
	});
}

export type BetterAuthInstance = ReturnType<typeof createAuth>;
