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
import { sourceFromCookieHeader } from "@renfy/core/source";
import { account, aiUsage, inviteRequests, session, subscriptions, user, verification } from "@renfy/db";
import { nowOf, type AppDeps } from "./lib/deps.ts";
import { sendEmail } from "./lib/email.ts";
import { track } from "./lib/events.ts";
import { isValidTimeZone } from "./lib/time.ts";
import { ensureLearnerRows } from "./services/learner.ts";

/** How long a "confirm your email" link works. */
const CONFIRM_LINK_HOURS = 24;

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
			// With confirmation on, a new account gets no session until it opens the emailed link.
			requireEmailVerification: env.CONFIRM_EMAIL,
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
		emailVerification: {
			sendOnSignUp: env.CONFIRM_EMAIL,
			// Someone who lost the first email gets a fresh link just by trying to sign in.
			sendOnSignIn: env.CONFIRM_EMAIL,
			autoSignInAfterVerification: true,
			expiresIn: CONFIRM_LINK_HOURS * 60 * 60,
			sendVerificationEmail: async ({ user: u, url }) => {
				await sendEmail(
					{
						to: u.email,
						subject: "Confirm your email for Renfy",
						text: `Hello ${u.name},\n\nOpen this link to confirm your email and start your first set:\n${url}\n\nIt works for ${CONFIRM_LINK_HOURS} hours. If you did not make a Renfy account, you can ignore this email.`,
					},
					env,
				);
			},
			afterEmailVerification: async (u) => {
				const now = nowOf(deps);
				// The free trial runs from the moment they can use it, not from when the form was sent.
				// Someone who has already had tutoring keeps their dates: confirming must never buy a second trial.
				const [used] = await db.select({ id: aiUsage.id }).from(aiUsage).where(eq(aiUsage.userId, u.id)).limit(1);
				if (!used) await db.update(subscriptions).set({ startedAt: now, updatedAt: now }).where(and(eq(subscriptions.userId, u.id), eq(subscriptions.plan, "trial")));
				await track(db, { userId: u.id, name: "email_confirmed" });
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
						// Where they came from, if the web app noted it on their first visit (see @renfy/core/source).
						const from = sourceFromCookieHeader(ctx?.request?.headers.get("cookie"));
						await track(db, { userId: u.id, name: "signed_up", platform, props: from ? { source: from.source, medium: from.medium, campaign: from.campaign, landing: from.landing } : {} });
					},
				},
			},
		},
	});
}

export type BetterAuthInstance = ReturnType<typeof createAuth>;
