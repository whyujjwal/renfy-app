import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ProfilePage } from "@renfy/core/contract";
import type { PublicProfile } from "@renfy/core/profile";
import { NoteSection } from "@/components/profile/note";
import { EMPTY_SAMPLE, SAMPLE_PROFILE, SPARSE_SAMPLE } from "@/components/profile/sample";
import { isEmptyProfile } from "@/components/profile/model";
import { ProfileSections } from "@/components/profile/sections";
import { ProfileSection } from "@/components/settings/profile-section";
import { renderWithApi } from "./workspace-helpers";

afterEach(cleanup);

const TODAY = SAMPLE_PROFILE.builtOn;
const withNote = (note: PublicProfile["note"]): PublicProfile => ({ ...SPARSE_SAMPLE, note });
const NOTE = { paragraphs: ["Maya can explain how a scheduler shares one processor.", "Still building: lock-free structures."], sessions: 96, on: "2026-11-12" };

describe("the tutor's note on the page", () => {
	it("is a heading, who wrote it and when, and the paragraphs", () => {
		const h = renderToStaticMarkup(<NoteSection data={{ ...SAMPLE_PROFILE, note: NOTE }} />);
		expect(h).toContain("The tutor&#x27;s note");
		expect(h).toContain("Written by Renfy&#x27;s tutor from Maya&#x27;s 96 sessions, and shown by Maya&#x27;s choice. Updated 12 November 2026.");
		expect(h).toContain("Maya can explain how a scheduler shares one processor.");
		expect(h).not.toContain("<script");
		expect(h).not.toMatch(/streak|in a row|showed up|weekly goal/i);
	});

	it("mutes the paragraph that starts with Still building, and only that one", () => {
		const h = renderToStaticMarkup(<NoteSection data={{ ...SAMPLE_PROFILE, note: NOTE }} />);
		const paragraphs = [...h.matchAll(/<p class="([^"]*)">([^<]*)<\/p>/g)].filter((m) => /^(Maya can|Still building)/.test(m[2]!));
		expect(paragraphs).toHaveLength(2);
		expect(paragraphs[0]![1]).not.toContain("text-muted-foreground");
		expect(paragraphs[1]![1]).toContain("text-muted-foreground");
		expect(h).not.toMatch(/border-l-|border-l /);
	});

	it("draws the text as text: markup in it is escaped", () => {
		const hostile = { paragraphs: ['<img src=x onerror="alert(1)"> Maya can <b>explain</b> it.', "Still building: <script>alert(1)</script>"], sessions: 3, on: "2026-11-12" };
		const h = renderToStaticMarkup(<NoteSection data={{ ...SAMPLE_PROFILE, note: hostile }} />);
		expect(h).not.toContain("<img");
		expect(h).not.toContain("<script");
		expect(h).not.toContain("<b>");
		expect(h).toContain("&lt;img src=x onerror=");
		expect(h).toContain("&lt;script&gt;");
	});

	it("says one session in the singular, leaves out an unknown date, and copes with no name", () => {
		const h = renderToStaticMarkup(<NoteSection data={{ ...SAMPLE_PROFILE, name: "", note: { ...NOTE, sessions: 1, on: null } }} />);
		expect(h).toContain("from the learner&#x27;s 1 session,");
		expect(h).not.toContain("Updated");
	});

	it("draws nothing without a note, or with an empty one", () => {
		expect(renderToStaticMarkup(<NoteSection data={SPARSE_SAMPLE} />)).toBe("");
		expect(renderToStaticMarkup(<NoteSection data={{ ...SAMPLE_PROFILE, note: { ...NOTE, paragraphs: [] } }} />)).toBe("");
		expect(renderToStaticMarkup(<NoteSection data={{ ...SAMPLE_PROFILE, note: { ...NOTE, paragraphs: ["", "  "] } }} />)).toBe("");
	});

	it("sits between Work and Lately, and the sample has one; the sparse and empty ones do not", () => {
		const h = renderToStaticMarkup(<ProfileSections data={SAMPLE_PROFILE} today={TODAY} handle="maya" />);
		const at = (s: string) => h.indexOf(s);
		expect(at("The tutor&#x27;s note")).toBeGreaterThan(at(">Work<"));
		expect(at("The tutor&#x27;s note")).toBeLessThan(at(">Lately<"));
		expect(SAMPLE_PROFILE.note).toMatchObject({ sessions: 96, on: "2026-11-12" });
		expect(SAMPLE_PROFILE.note!.paragraphs).toHaveLength(2);
		expect(SPARSE_SAMPLE.note).toBeUndefined();
		expect(EMPTY_SAMPLE.note).toBeUndefined();
	});

	it("counts as content", () => {
		const { lately: _l, ...bare } = SPARSE_SAMPLE;
		void _l;
		const base = { version: 2, builtOn: TODAY, name: "Maya", bio: "", avatar: "", links: [], since: null, hoursPerWeek: null } as PublicProfile;
		expect(isEmptyProfile(base)).toBe(true);
		expect(isEmptyProfile({ ...base, note: NOTE })).toBe(false);
		expect(isEmptyProfile({ ...base, note: { ...NOTE, paragraphs: [] } })).toBe(true);
		expect(isEmptyProfile(withNote(NOTE))).toBe(false);
		void bare;
		expect(renderToStaticMarkup(<ProfileSections data={{ ...base, note: NOTE }} today={TODAY} />)).toContain("Maya can explain");
	});
});

describe("Settings > Profile > The tutor's note", () => {
	const page = (note: ProfilePage["note"], settings: Partial<ProfilePage["settings"]> = {}): ProfilePage => ({
		view: { builtOn: TODAY, since: "2026-01", topics: [], calibration: null, calibrationHint: null, tracks: [], takeaways: [], days: [], hoursPerWeek: 4 },
		settings: { name: "Maya", bio: "", public: true, hide: [], hiddenTracks: [], sharedTakeaways: [], handle: "maya", avatar: "m4y4ok4f0r", links: [], argumentId: null, backdrop: "plain", showNote: false, ...settings },
		show: SAMPLE_PROFILE,
		arguments: [],
		note,
		preview: null,
		url: null,
	});
	const mine = { paragraphs: NOTE.paragraphs, at: "2026-11-12T12:00:00.000Z", sessions: 96 };
	const answer = (p: ProfilePage, onWrite?: () => unknown) => (name: string) => (name === "writeProfileNote" && onWrite ? onWrite() : name === "profile" || name === "updateProfile" || name === "writeProfileNote" || name === "removeProfileNote" ? p : {});
	const panel = async () => (await screen.findByRole("heading", { name: "The tutor's note" })).closest("section") as HTMLElement;

	it("is the last part of Profile settings, and with no note says what it is and offers to write one", async () => {
		const { container, client } = renderWithApi(<ProfileSection site="http://localhost:3040" />, answer(page(null)));
		const p = await panel();
		const heads = [...container.querySelectorAll("h2")].map((h) => h.textContent);
		expect(heads.at(-1)).toBe("The tutor's note");
		expect(within(p).getByText(/short reference about what you can do/i)).toBeTruthy();
		expect(within(p).queryByRole("switch")).toBeNull();
		expect(within(p).queryByRole("button", { name: "Remove" })).toBeNull();
		fireEvent.click(within(p).getByRole("button", { name: "Write my note" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("writeProfileNote", expect.anything()));
		expect(container.textContent).not.toMatch(/streak|in a row|showed up|weekly goal|—/i);
	});

	it("says Writing and disables the button while the tutor writes", async () => {
		let release: (v: unknown) => void = () => {};
		const slow = new Promise((r) => (release = r));
		renderWithApi(<ProfileSection site="http://localhost:3040" />, answer(page(null), () => slow));
		const p = await panel();
		fireEvent.click(within(p).getByRole("button", { name: "Write my note" }));
		const busy = await within(p).findByRole("button", { name: "Writing" });
		expect((busy as HTMLButtonElement).disabled).toBe(true);
		release(page(mine));
	});

	it("with a note shows it as it will appear, when it was written, the switch and two quiet buttons", async () => {
		const { client } = renderWithApi(<ProfileSection site="http://localhost:3040" />, answer(page(mine)));
		const p = await panel();
		for (const t of NOTE.paragraphs) expect(within(p).getByText(t)).toBeTruthy();
		expect(within(p).getByText("Written from 96 sessions on 12 November 2026.")).toBeTruthy();
		const sw = within(p).getByRole("switch", { name: /Show it on my page/ });
		expect(sw.getAttribute("aria-checked")).toBe("false");
		expect(within(p).getByRole("button", { name: "Write it again" })).toBeTruthy();
		expect(within(p).queryByRole("button", { name: "Write my note" })).toBeNull();

		fireEvent.click(sw);
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("updateProfile", expect.objectContaining({ body: { showNote: true } })));
		fireEvent.click(within(p).getByRole("button", { name: "Write it again" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("writeProfileNote", expect.anything()));
		fireEvent.click(within(p).getByRole("button", { name: "Remove" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("removeProfileNote", expect.anything()));
	});

	it("shows the switch on when the learner turned it on, and turns it off with one press", async () => {
		const { client } = renderWithApi(<ProfileSection site="http://localhost:3040" />, answer(page(mine, { showNote: true })));
		const sw = within(await panel()).getByRole("switch", { name: /Show it on my page/ });
		expect(sw.getAttribute("aria-checked")).toBe("true");
		fireEvent.click(sw);
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("updateProfile", expect.objectContaining({ body: { showNote: false } })));
	});

	it("shows the paragraphs as text, not markup", async () => {
		renderWithApi(<ProfileSection site="http://localhost:3040" />, answer(page({ ...mine, paragraphs: ["<img src=x onerror=alert(1)> Maya can explain it, with care."] })));
		const p = await panel();
		expect(p.querySelector("img")).toBeNull();
		expect(within(p).getByText(/<img src=x/)).toBeTruthy();
	});

	it("shows what the server says when it cannot write, in the panel", async () => {
		for (const message of [
			"Study a little more first: the tutor needs a few sessions to write from.",
			"You have rewritten your note several times today. Try again tomorrow.",
			"The tutor's note needs the AI tutor, which is not available right now.",
		]) {
			cleanup();
			renderWithApi(<ProfileSection site="http://localhost:3040" />, (name) => {
				if (name === "writeProfileNote") throw new Error(message);
				return name === "profile" ? page(null) : {};
			});
			const p = await panel();
			fireEvent.click(within(p).getByRole("button", { name: "Write my note" }));
			const alert = await within(p).findByRole("alert");
			expect(alert.textContent).toBe(message);
			expect((within(p).getByRole("button", { name: "Write my note" }) as HTMLButtonElement).disabled).toBe(false);
		}
	});

	it("falls back to plain words when the error has none of its own", async () => {
		renderWithApi(<ProfileSection site="http://localhost:3040" />, (name) => {
			if (name === "writeProfileNote") throw new Error("Request failed (500)");
			return name === "profile" ? page(null) : {};
		});
		const p = await panel();
		fireEvent.click(within(p).getByRole("button", { name: "Write my note" }));
		expect((await within(p).findByRole("alert")).textContent).toBe("The tutor could not write your note. Please try again.");
	});
});
