import { describe, expect, it } from "vitest";
import { parseScope, readRemembered, resolveScope, SCOPE_KEY, trackIdOfPath, writeRemembered, type Scope } from "@/lib/current-track";

const ids = ["os", "la"];
const track = (id: string): Scope => ({ kind: "track", id });

function memory() {
	const map = new Map<string, string>();
	return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), map };
}
const blocked = {
	getItem: () => {
		throw new Error("blocked");
	},
	setItem: () => {
		throw new Error("blocked");
	},
};

describe("which track is current", () => {
	it("is the track the page belongs to, on its Overview, Curriculum and Library", () => {
		for (const pathname of ["/tracks/la", "/tracks/la/curriculum", "/tracks/la/library"]) {
			expect(resolveScope({ pathname, remembered: track("os"), trackIds: ids })).toEqual(track("la"));
		}
	});

	it("ignores the tracks pages that are not a track", () => {
		for (const pathname of ["/tracks/new", "/tracks/import", "/tracks/community", "/tracks/curated/js", "/tracks"]) {
			expect(trackIdOfPath(pathname)).toBeNull();
			expect(resolveScope({ pathname, remembered: track("la"), trackIds: ids })).toEqual(track("la"));
		}
	});

	it("follows the open session: its track, or Other topics when it has none", () => {
		expect(resolveScope({ pathname: "/chat/c1", chatTrackId: "la", remembered: track("os"), trackIds: ids })).toEqual(track("la"));
		expect(resolveScope({ pathname: "/chat/c1", chatTrackId: null, remembered: track("os"), trackIds: ids })).toEqual({ kind: "free" });
		// While the session's track is not known yet, the remembered scope holds.
		expect(resolveScope({ pathname: "/chat/c1", remembered: track("os"), trackIds: ids })).toEqual(track("os"));
	});

	it("puts a session on a track the learner no longer has with the free ones", () => {
		expect(resolveScope({ pathname: "/chat/c1", chatTrackId: "gone", remembered: track("os"), trackIds: ids })).toEqual({ kind: "free" });
		// An archived track is still the learner's.
		expect(resolveScope({ pathname: "/chat/c1", chatTrackId: "old", remembered: null, trackIds: ids, knownTrackIds: [...ids, "old"] })).toEqual(track("old"));
		// While the tracks are loading, the session's track is trusted.
		expect(resolveScope({ pathname: "/chat/c1", chatTrackId: "la", remembered: null, trackIds: null })).toEqual(track("la"));
	});

	it("keeps the remembered track elsewhere, Browse all tracks and Plan a track included", () => {
		for (const pathname of ["/graph", "/tracks", "/tracks/new", "/tracks/import"]) {
			expect(resolveScope({ pathname, remembered: track("la"), trackIds: ids })).toEqual(track("la"));
		}
	});

	it("never remembers Other topics: away from a session outside a track, the first track shows", () => {
		expect(parseScope("free")).toBeNull();
		expect(resolveScope({ pathname: "/tracks", remembered: parseScope("free"), trackIds: ids })).toEqual(track("os"));
	});

	it("drops a remembered track the learner no longer has, for their first track", () => {
		expect(resolveScope({ pathname: "/graph", remembered: track("gone"), trackIds: ids })).toEqual(track("os"));
	});

	it("trusts a remembered track while the tracks are loading", () => {
		expect(resolveScope({ pathname: "/graph", remembered: track("la"), trackIds: null })).toEqual(track("la"));
	});

	it("falls back to the first track, then to none", () => {
		expect(resolveScope({ pathname: "/tracks", remembered: null, trackIds: ids })).toEqual(track("os"));
		expect(resolveScope({ pathname: "/tracks", remembered: null, trackIds: [] })).toEqual({ kind: "none" });
		expect(resolveScope({ pathname: "/tracks", remembered: track("gone"), trackIds: [] })).toEqual({ kind: "none" });
	});
});

describe("remembering the scope", () => {
	it("keeps the last scope under renfy.scope", () => {
		const store = memory();
		writeRemembered(track("la"), store);
		expect(store.map.get(SCOPE_KEY)).toBe("track:la");
		expect(readRemembered(store)).toEqual(track("la"));
		// Other topics and "none" are never remembered: the last track stays.
		writeRemembered({ kind: "free" }, store);
		expect(readRemembered(store)).toEqual(track("la"));
		writeRemembered({ kind: "none" }, store);
		expect(readRemembered(store)).toEqual(track("la"));
	});

	it("works when storage throws", () => {
		expect(() => writeRemembered(track("la"), blocked)).not.toThrow();
		expect(readRemembered(blocked)).toBeNull();
	});

	it("ignores anything else stored there", () => {
		expect(parseScope("rubbish")).toBeNull();
		expect(parseScope("track:")).toBeNull();
		expect(parseScope(null)).toBeNull();
	});
});
