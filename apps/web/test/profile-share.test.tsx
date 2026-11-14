import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import type { PublicProfile } from "@renfy/core/profile";
import { OwnerBar } from "@/components/profile/owner-bar";
import { SAMPLE_PROFILE, SPARSE_SAMPLE } from "@/components/profile/sample";
import { ProfileSections } from "@/components/profile/sections";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

const loaded = vi.hoisted(() => ({ value: { kind: "missing" } as { kind: string; profile?: unknown } }));
vi.mock("@/lib/public-profile", async (orig) => ({ ...(await orig<typeof import("@/lib/public-profile")>()), loadProfile: async () => loaded.value }));

import { badgeSvg, firstName, linkedInUrl, shareDescription, shareFigures } from "@/lib/profile-share";
import { profileCardElement } from "@/lib/profile-og";
import { GET as badgeGET } from "@/app/(public)/u/[handle]/badge.svg/route";
import FinishedPage, { generateMetadata as finishedMeta } from "@/app/(public)/u/[handle]/finished/[slug]/page";
import { generateMetadata as profileMeta } from "@/app/(public)/u/[handle]/page";

afterEach(cleanup);
beforeEach(() => {
	loaded.value = { kind: "ok", profile: SAMPLE_PROFILE };
});

const TODAY = SAMPLE_PROFILE.builtOn;
const HOSTILE = `<script>alert("x")</script> & 'q' ${"W".repeat(200)}`;
const hostile: PublicProfile = { ...SAMPLE_PROFILE, name: HOSTILE, now: { ...SAMPLE_PROFILE.now!, title: `</text><svg onload="alert(1)"> & ${"T".repeat(200)}` } };

const ctx = (handle: string) => ({ params: Promise.resolve({ handle }) });
const fctx = (handle: string, slug: string) => ({ params: Promise.resolve({ handle, slug }) });
const body = async (r: Response) => await r.text();

describe("the badge", () => {
	it("is one self-contained svg for a public profile", async () => {
		const res = await badgeGET(new Request("http://x/u/maya/badge.svg"), ctx("maya"));
		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toBe("image/svg+xml; charset=utf-8");
		expect(res.headers.get("cache-control")).toBe("public, max-age=300");
		const svg = await body(res);
		expect(svg).toContain('width="480"');
		expect(svg).toContain('height="120"');
		expect(svg).toContain("Learning on Renfy");
		expect(svg).toContain("Operating Systems");
		expect(svg).toMatch(/\d+ of \d+ · [\d,]+ ideas · [\d,]+ hours/);
		expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org)|<image|@import|font-face/);
		expect(svg.match(/<rect /g)!.length).toBeGreaterThan(40);
	});

	it("escapes and clips a hostile name and title, and never lets a tag through", () => {
		for (const theme of ["light", "dark"] as const) {
			const svg = badgeSvg({ ...hostile, now: undefined }, theme);
			expect(svg).not.toContain("<script");
			expect(svg).toContain("&lt;script&gt;");
			expect(svg).not.toContain("W".repeat(40));
		}
		const svg = badgeSvg(hostile, "light");
		expect(svg).not.toContain("</text><svg");
		expect(svg).not.toContain("onload=\"");
		expect(svg).not.toContain("T".repeat(40));
		// Every angle bracket in the file belongs to our own tags.
		expect([...svg.matchAll(/<(\/?)([a-zA-Z]+)/g)].map((m) => m[2]).every((t) => ["svg", "title", "rect", "text", "path", "circle", "g", "defs", "clipPath", "tspan"].includes(t!))).toBe(true);
		expect(new DOMParser().parseFromString(svg, "image/svg+xml").querySelector("parsererror")).toBeNull();
	});

	it("takes ?theme=dark, and leaves zeros out of the facts", async () => {
		const light = await body(await badgeGET(new Request("http://x/b?theme=light"), ctx("maya")));
		const dark = await body(await badgeGET(new Request("http://x/b?theme=dark"), ctx("maya")));
		expect(dark).not.toBe(light);
		expect(light).toContain("#ffffff");
		const none = badgeSvg({ ...SAMPLE_PROFILE, now: { ...SAMPLE_PROFILE.now!, done: 0, total: 0 }, numbers: { ...SAMPLE_PROFILE.numbers!, ideas: 0, hours: 2 } }, "light");
		expect(none).toContain("2 hours");
		expect(none).not.toMatch(/0 ideas|\b0 hours|0 of 0/);
	});

	it("is a small neutral 404 for a private or missing profile", async () => {
		loaded.value = { kind: "missing" };
		const res = await badgeGET(new Request("http://x/u/nobody-here/badge.svg"), ctx("nobody-here"));
		expect(res.status).toBe(404);
		expect(res.headers.get("content-type")).toBe("image/svg+xml; charset=utf-8");
		const svg = await body(res);
		expect(svg).toContain("Learning on Renfy");
		expect(svg).not.toContain("nobody-here");
		expect(svg).not.toContain("Maya");
	});
});

describe("the link-preview picture", () => {
	const text = (p: PublicProfile) => JSON.stringify(profileCardElement(p, "maya"));
	it("shows the name, what they are learning, up to three figures and the address", () => {
		const t = text(SAMPLE_PROFILE);
		expect(t).toContain("Maya Okafor");
		expect(t).toContain("Learning Operating Systems");
		expect(t).toContain("renfy.org/u/maya");
		expect(t).toContain("ideas");
		expect(t).toContain("hours");
		expect(t).toContain("problems");
		expect(t).not.toContain("sessions");
	});
	it("falls back to the bio, then to a plain line, and leaves out zero figures", () => {
		const { now: _n, ...noNow } = SAMPLE_PROFILE;
		void _n;
		expect(text({ ...noNow, bio: "I read systems papers." } as PublicProfile)).toContain("I read systems papers.");
		const t = text({ ...noNow, bio: "", numbers: { ...SAMPLE_PROFILE.numbers!, ideas: 0, hours: 0, problems: 0, sessions: 5 } } as PublicProfile);
		expect(t).toContain("Learning on Renfy");
		expect(t).toContain("sessions");
		expect(t).not.toContain("0 ideas");
		expect(shareFigures({ ...SAMPLE_PROFILE.numbers!, ideas: 0 }).map((f) => f.label)).toEqual(["hours this year", "problems solved", "sessions"]);
	});
	it("clips hostile text", () => {
		expect(text(hostile)).not.toContain("W".repeat(60));
	});
});

describe("link metadata", () => {
	it("gives the profile page a share title, a description and a large picture card, and keeps it out of search", async () => {
		const m = await profileMeta(ctx("maya"));
		expect(m.title).toEqual({ absolute: "Maya Okafor is learning on Renfy" });
		expect(String(m.description)).toContain("Operating Systems");
		expect(m.openGraph).toMatchObject({ title: "Maya Okafor is learning on Renfy", type: "profile" });
		expect(m.twitter).toMatchObject({ card: "summary_large_image", title: "Maya Okafor is learning on Renfy" });
		expect(m.robots).toEqual({ index: false, follow: false });
		expect(m.referrer).toBe("no-referrer");
		expect(shareDescription(SAMPLE_PROFILE).split(". ").length).toBe(1);
	});
	it("leaves a missing profile with no facts", async () => {
		loaded.value = { kind: "missing" };
		const m = await profileMeta(ctx("nobody-here"));
		expect(JSON.stringify(m)).not.toContain("Maya");
		expect(m.robots).toEqual({ index: false, follow: false });
	});
});

describe("the finished-track page", () => {
	const html = async (handle = "maya", slug = "fcla") => renderToStaticMarkup(await FinishedPage(fctx(handle, slug)));

	it("shows the record for a finished track with a public page", async () => {
		const h = await html();
		expect(h).toContain("A First Course in Linear Algebra");
		expect(h).toContain("Finished 9 November 2026");
		expect(h).toContain("Maya Okafor · 22 sections · about 31 hours");
		expect(h).toContain("A record from Renfy: every section of this track was finished with the tutor.");
		expect(h).toContain("Start this track");
		expect(h).toContain('href="/learn/fcla"');
		expect(h).toContain("See Maya&#x27;s page");
		expect(h).toContain('href="/u/maya"');
		expect(h).not.toContain("<script");
		expect(h).not.toMatch(/certificate/i);
	});

	it("links to LinkedIn with every value encoded", async () => {
		const h = await html();
		const href = h.match(/href="(https:\/\/www\.linkedin\.com[^"]+)"/)![1]!.replaceAll("&amp;", "&");
		const u = new URL(href);
		expect(u.searchParams.get("startTask")).toBe("CERTIFICATION_NAME");
		expect(u.searchParams.get("name")).toBe("A First Course in Linear Algebra");
		expect(u.searchParams.get("organizationName")).toBe("Renfy");
		expect(u.searchParams.get("issueYear")).toBe("2026");
		expect(u.searchParams.get("issueMonth")).toBe("11");
		expect(u.searchParams.get("certUrl")).toBe("http://localhost:3000/u/maya/finished/fcla");
		const tag = h.match(/<a [^>]*linkedin\.com[^>]*>/)![0];
		expect(tag).toContain('target="_blank"');
		expect(tag).toContain('rel="noopener noreferrer"');
		expect(h).toContain("Add to LinkedIn");
		const hard = linkedInUrl({ title: "A&B=C #1 é", finishedOn: "2026-03-05", certUrl: "https://renfy.org/u/x/finished/y" });
		expect(hard).toContain("name=A%26B%3DC%20%231%20%C3%A9");
		expect(hard).toContain("issueMonth=3");
	});

	it("is a 404 for a track that is not finished, has no slug, or is not on the shelf", async () => {
		await expect(html("maya", "ostep")).rejects.toThrow();
		await expect(html("maya", "nothing")).rejects.toThrow();
		loaded.value = { kind: "ok", profile: { ...SAMPLE_PROFILE, shelf: [{ ...SAMPLE_PROFILE.shelf![3]!, slug: undefined }] } };
		await expect(html("maya", "undefined")).rejects.toThrow();
		loaded.value = { kind: "missing" };
		await expect(html("maya", "fcla")).rejects.toThrow();
		loaded.value = { kind: "ok", profile: { ...SAMPLE_PROFILE, shelf: undefined } };
		await expect(html("maya", "fcla")).rejects.toThrow();
	});

	it("has its own title, and stays out of search and referrers", async () => {
		const m = await finishedMeta(fctx("maya", "fcla"));
		expect(m.title).toEqual({ absolute: "Maya Okafor finished A First Course in Linear Algebra" });
		expect(m.robots).toEqual({ index: false, follow: false });
		expect(m.referrer).toBe("no-referrer");
	});

	it("says problems for a problems track", async () => {
		loaded.value = { kind: "ok", profile: { ...SAMPLE_PROFILE, shelf: [{ ...SAMPLE_PROFILE.shelf![3]!, unit: "problem", total: 1, done: 1, hours: 1 }] } };
		expect(await html()).toContain("Maya Okafor · 1 problem · about 1 hour");
	});
});

describe("the shelf's record link", () => {
	const shelf = (handle?: string | null) => renderToStaticMarkup(<ProfileSections data={SAMPLE_PROFILE} today={TODAY} handle={handle} />);
	it("is on a finished book with a page, and only when the handle is known", () => {
		const h = shelf("maya");
		expect(h).toContain('href="/u/maya/finished/fcla"');
		expect(h).toContain('href="/u/maya/finished/sicp"');
		expect(h.match(/See the record/g)).toHaveLength(2);
		expect(shelf()).not.toContain("See the record");
		expect(shelf(null)).not.toContain("See the record");
	});
	it("is not on a book still in progress", () => {
		expect(shelf("maya")).not.toContain("/finished/ostep");
	});
});

describe("the invite card", () => {
	const draw = (p: PublicProfile, invite?: boolean) => renderToStaticMarkup(<ProfileSections data={p} today={TODAY} handle="maya" invite={invite} />);
	it("is there when asked for, with the track's own page", () => {
		const h = draw(SAMPLE_PROFILE, true);
		expect(h).toContain("Learn what Maya is learning.");
		expect(h).toContain("Start Operating Systems: Three Easy Pieces with your own tutor. Free.");
		expect(h).toContain('href="/learn/ostep"');
		expect(h).toContain("Make your own page");
		expect(h).toContain('href="/sign-up"');
		expect(h).not.toContain("<script");
	});
	it("goes to sign-up when the track has no public page", () => {
		const p = { ...SAMPLE_PROFILE, shelf: SAMPLE_PROFILE.shelf!.map((b) => ({ ...b, slug: undefined })) };
		const h = draw(p, true);
		expect(h).not.toContain('href="/learn/ostep"');
		expect(h.match(/href="\/sign-up"/g)!.length).toBe(2);
	});
	it("is not there unless asked for, or without a current track", () => {
		expect(draw(SAMPLE_PROFILE)).not.toContain("Learn what");
		const { now: _n, ...noNow } = SAMPLE_PROFILE;
		void _n;
		expect(draw(noNow as PublicProfile, true)).not.toContain("Learn what");
		expect(draw(SPARSE_SAMPLE, true)).toContain("Learn what");
	});
	it("takes the first name only", () => {
		expect(firstName("Maya Okafor")).toBe("Maya");
		expect(firstName("  ")).toBe("");
	});
});

describe("the badge dialog in the owner bar", () => {
	const bar = (live = true) => render(<OwnerBar live={live} url={live ? "https://renfy.org/u/maya" : null} name={'Maya [x] "O"'} hidden={[]} busy={false} onToggle={() => {}} />);
	it("opens a dialog with the badge, the Markdown line and a Copy button", () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		Object.assign(navigator, { clipboard: { writeText } });
		bar();
		fireEvent.click(screen.getByRole("button", { name: "Get the badge" }));
		const dialog = screen.getByRole("dialog");
		expect(dialog.querySelector("img")!.getAttribute("src")).toBe("/u/maya/badge.svg");
		const field = screen.getByLabelText("Markdown") as HTMLInputElement | HTMLTextAreaElement;
		expect(field.readOnly).toBe(true);
		expect(field.value).toBe("[![Maya \\[x\\] \"O\" on Renfy](https://renfy.org/u/maya/badge.svg)](https://renfy.org/u/maya)");
		fireEvent.click(screen.getAllByRole("button", { name: "Copy" }).at(-1)!);
		expect(writeText).toHaveBeenCalledWith(field.value);
	});
	it("is not there while the page is private", () => {
		bar(false);
		expect(screen.queryByRole("button", { name: "Get the badge" })).toBeNull();
	});
});
