/** Settings → Profile and the Notebook share toggle, drawn on the server (Renfy). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { NotebookBody } from "../components/notebook-view.tsx";
import { ProfileSectionBody, toggled } from "../components/settings/profile-section.tsx";
import { EMPTY_PROFILE_SETTINGS, type ProfileSettings } from "../src/core/profile.ts";

const noop = () => {};
const draw = (over: Partial<{ settings: ProfileSettings; hosted: boolean; handle: string | null; blocked: boolean; publicOn: boolean }> = {}) =>
	renderToStaticMarkup(
		<ProfileSectionBody
			settings={over.settings ?? EMPTY_PROFILE_SETTINGS}
			tracks={[{ id: "python", title: "Python" }]}
			hosted={over.hosted ?? false}
			handle={over.handle ?? null}
			blocked={over.blocked ?? false}
			publicOn={over.publicOn ?? false}
			error={null}
			onSave={noop}
			onAddress={noop}
			onPublic={noop}
		/>,
	);

describe("ProfileSectionBody", () => {
	it("on the desktop says a public page needs hosted Renfy, with no switch or address", () => {
		const html = draw();
		assert.match(html, /data-testid="profile-needs-hosted"/);
		assert.doesNotMatch(html, /input-profile-address|Public profile/);
	});
	it("shows the bio counter, one switch per block and one per track", () => {
		const html = draw({ settings: { ...EMPTY_PROFILE_SETTINGS, bio: "hello" } });
		assert.match(html, /5 \/ 140/);
		for (const b of ["topics", "calibration", "tracks", "map", "takeaways", "calendar"]) assert.match(html, new RegExp(`row-profile-block-${b}`));
		assert.match(html, /row-profile-track-python/);
		assert.match(html, /Show on my profile/);
	});
	it("hosted: the public switch is disabled until a name and an address exist", () => {
		const html = draw({ hosted: true });
		assert.match(html, /Set a display name and an address first\./);
		assert.match(html, /<button[^>]*aria-label="Public profile"[^>]*disabled/);
		assert.doesNotMatch(html, /View my public page/);
	});
	it("hosted: with name and address the switch is live; on shows the link", () => {
		const s = { ...EMPTY_PROFILE_SETTINGS, name: "Maya", public: true };
		const ready = draw({ hosted: true, handle: "maya", settings: { ...s, public: false } });
		assert.doesNotMatch(ready, /aria-label="Public profile"[^>]*disabled/);
		const on = draw({ hosted: true, handle: "maya", settings: s, publicOn: true });
		assert.match(on, /View my public page/);
		assert.match(on, /href="\/@maya"/);
		const withOrigin = renderToStaticMarkup(
			<ProfileSectionBody settings={s} tracks={[]} hosted handle="maya" blocked={false} publicOn origin="https://renfy.example" error={null} onSave={noop} onAddress={noop} onPublic={noop} />,
		);
		assert.match(withOrigin, /data-testid="profile-public-address"[^>]*>https:\/\/renfy\.example\/@maya</);
	});
	it("hosted and switched off by the owner: says so and the switch is disabled even when on", () => {
		const s = { ...EMPTY_PROFILE_SETTINGS, name: "Maya", public: true };
		const html = draw({ hosted: true, handle: "maya", blocked: true, settings: s, publicOn: true });
		assert.match(html, /Your public profile has been switched off by the person who runs this Renfy\./);
		assert.match(html, /<button[^>]*aria-label="Public profile"[^>]*disabled/);
		const sw = html.match(/<button[^>]*aria-label="Public profile"[^>]*>/)?.[0] ?? "";
		assert.match(sw, /aria-checked="false"/);
		assert.doesNotMatch(sw, /aria-checked="true"/);
		assert.doesNotMatch(html, /View my public page/);
		assert.doesNotMatch(draw({ hosted: true, handle: "maya", settings: s, publicOn: true }), /switched off by the person/);
	});
	it("blocked but still on underneath: offers Keep it off; once off, only the notice", () => {
		const s = { ...EMPTY_PROFILE_SETTINGS, name: "Maya", public: true };
		const on = draw({ hosted: true, handle: "maya", blocked: true, settings: s, publicOn: true });
		assert.match(on, /data-testid="profile-keep-off"[^>]*>Keep it off</);
		assert.match(on, /If they allow it again it will come back on, unless you keep it off\./);
		const off = draw({ hosted: true, handle: "maya", blocked: true, settings: { ...s, public: false }, publicOn: false });
		assert.doesNotMatch(off, /profile-keep-off/);
		assert.match(off, /switched off by the person who runs this Renfy/);
	});
	it("shows an address refusal by the field", () => {
		const html = renderToStaticMarkup(
			<ProfileSectionBody settings={EMPTY_PROFILE_SETTINGS} tracks={[]} hosted handle={null} blocked={false} publicOn={false} error={null} addressError="That address isn't available." onSave={noop} onAddress={noop} onPublic={noop} />,
		);
		assert.match(html, /data-testid="profile-address-error"[^>]*>That address isn(&#x27;|')t available\./);
	});
	it("uses no side bars, all caps or wide tracking", () => {
		assert.doesNotMatch(draw({ hosted: true }), /border-l-|uppercase|tracking-/);
	});
});

describe("toggled", () => {
	it("adds once and removes", () => {
		assert.deepEqual(toggled(["a"], "b", true), ["a", "b"]);
		assert.deepEqual(toggled(["a", "b"], "b", true), ["a", "b"]);
		assert.deepEqual(toggled(["a", "b"], "a", false), ["b"]);
	});
});

describe("Notebook share toggle", () => {
	const item = (id: string, kind: "section" | "log") => ({ id, text: `t ${id}`, at: null, trackId: null, trackTitle: null, unit: null, source: "s", kind, href: null });
	const view = { items: [item("python:1.1", "section"), item("log:9", "log")], tracks: [] };
	it("is on section takeaways only, and checked when shared", () => {
		const html = renderToStaticMarkup(<NotebookBody view={view} query="" trackId={null} onQuery={noop} onTrack={noop} shared={new Set(["python:1.1"])} onShare={noop} />);
		assert.equal((html.match(/data-testid="notebook-share"/g) ?? []).length, 1);
		assert.match(html, /checked/);
		assert.match(html, /Share on my profile/);
	});
	it("is absent without onShare", () => {
		const html = renderToStaticMarkup(<NotebookBody view={view} query="" trackId={null} onQuery={noop} onTrack={noop} />);
		assert.doesNotMatch(html, /notebook-share/);
	});
});
