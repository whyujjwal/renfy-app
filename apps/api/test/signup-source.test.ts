import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { SOURCE_COOKIE, encodeSource } from "@renfy/core/source";
import { events } from "@renfy/db";
import { makeTestApp, type TestApp } from "./helpers.ts";

const signedUp = async (t: TestApp, userId: string) => {
	const [row] = await t.db.select().from(events).where(and(eq(events.userId, userId), eq(events.name, "signed_up")));
	return row;
};

describe("where a sign-up came from", () => {
	it("is kept on the sign-up event when the web app noted it", async () => {
		const t = await makeTestApp();
		const cookie = `theme=dark; ${SOURCE_COOKIE}=${encodeURIComponent(encodeSource({ source: "chatgpt.com", medium: "ai", campaign: "", landing: "/learn/sql" }))}`;
		const me = await t.signUp(undefined, "From an assistant", { headers: { cookie } });
		expect((await signedUp(t, me.userId))?.props).toEqual({ source: "chatgpt.com", medium: "ai", campaign: "", landing: "/learn/sql" });
		await t.close();
	});

	it("is left empty without the cookie, and a forged cookie is cleaned", async () => {
		const t = await makeTestApp();
		const plain = await t.signUp();
		expect((await signedUp(t, plain.userId))?.props).toEqual({});

		const forged = `${SOURCE_COOKIE}=${encodeURIComponent("s=<b>Evil</b>&m=anything&l=//evil.example")}`;
		const other = await t.signUp(undefined, "Forged", { headers: { cookie: forged } });
		expect((await signedUp(t, other.userId))?.props).toEqual({ source: "bevilb", medium: "referral", campaign: "", landing: "/evil.example" });
		await t.close();
	});
});
