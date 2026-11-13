import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { CommunityTrack, CommunityTrackDetail, OwnShare, TrackShareInfo } from "@renfy/core/community";
import { SHARE_DISCLOSURE } from "@renfy/core/community";
import { CommunityBody, CommunityCard, CommunityEmpty, PreviewBody, ReportForm, SharedRow } from "@/components/tracks/community";
import { ShareBody, ShareDialog, WithdrawDialog } from "@/components/tracks/share-panel";
import { TracksBody } from "@/components/tracks/tracks-page";

afterEach(cleanup);

const DESC = "A plan for nurses who want data skills: statistics first, then a little code, all from free books and videos.";
const own = (o: Partial<OwnShare> = {}): OwnShare => ({ id: "s1", trackId: "t1", title: "Data skills", description: DESC, sections: 6, hours: 2, version: 1, status: "pending", reason: null, sentAt: "2026-11-01T00:00:00Z", learners: 0, live: false, ...o });
const info = (o: Partial<TrackShareInfo> = {}): TrackShareInfo => ({ canShare: { ok: true }, share: null, from: null, ...o });
const card = (o: Partial<CommunityTrack> = {}): CommunityTrack => ({ id: "c1", title: "Data skills for nurses", description: DESC, sections: 6, hours: 2, unit: "section", materials: ["Seeing the data", "Open stats"], by: "Maya", learners: 3, approvedAt: "2026-11-02T00:00:00Z", added: null, ...o });
const detail = (o: Partial<CommunityTrackDetail> = {}): CommunityTrackDetail => ({
	...card(),
	sectionList: [
		{ id: "1.1", chapter: 1, chapterTitle: "Start", title: "Part 1", url: "https://example.org/p1" },
		{ id: "1.2", chapter: 1, chapterTitle: "Start", title: "Part 2", url: "javascript:alert(1)" },
		{ id: "2.1", chapter: 2, chapterTitle: "Go on", title: "Part 3", url: null },
	],
	materialList: [{ title: "Seeing the data", url: "https://example.org/book", kind: "book" }],
	reported: false,
	...o,
});

describe("the track page's share panel", () => {
	const props = { explain: true, sent: false, onShare: vi.fn(), onWithdraw: vi.fn() };

	it("offers to share a track that can be shared", () => {
		const onShare = vi.fn();
		render(<ShareBody {...props} onShare={onShare} info={info()} />);
		fireEvent.click(screen.getByRole("button", { name: "Share with the community" }));
		expect(onShare).toHaveBeenCalled();
	});

	it("says why a track cannot be shared, but stays quiet for a curated track", () => {
		const no = info({ canShare: { ok: false, reason: "A shared track needs at least 5 sections. This one has 3." } });
		const { container, rerender } = render(<ShareBody {...props} info={no} />);
		expect(screen.getByText(/at least 5 sections/)).toBeTruthy();
		rerender(<ShareBody {...props} explain={false} info={no} />);
		expect(container.textContent).toBe("");
	});

	it("shows each state in plain words", () => {
		const text = (s: OwnShare) => {
			const { container, unmount } = render(<ShareBody {...props} info={info({ share: s })} />);
			const t = container.textContent ?? "";
			unmount();
			return t;
		};
		expect(text(own())).toContain("Waiting for review");
		expect(text(own({ status: "approved", live: true, learners: 4 }))).toContain("4 learners added it.");
		const rejected = text(own({ status: "rejected", reason: "Several links go to a login page." }));
		expect(rejected).toContain("Not approved");
		expect(rejected).toContain("Several links go to a login page.");
		const down = text(own({ status: "taken_down", reason: "It copies a paid course." }));
		expect(down).toContain("Taken down");
		expect(down).toContain("It copies a paid course.");
	});

	it("lets the learner withdraw what is waiting or shared, not what was turned down", () => {
		const onWithdraw = vi.fn();
		const { rerender } = render(<ShareBody {...props} onWithdraw={onWithdraw} info={info({ share: own() })} />);
		fireEvent.click(screen.getByRole("button", { name: "Withdraw" }));
		expect(onWithdraw).toHaveBeenCalled();
		rerender(<ShareBody {...props} info={info({ share: own({ status: "rejected", reason: "No." }) })} />);
		expect(screen.queryByRole("button", { name: "Withdraw" })).toBeNull();
		expect(screen.getByRole("button", { name: "Share again" })).toBeTruthy();
	});

	it("says Sent for review after sharing", () => {
		render(<ShareBody {...props} sent info={info({ share: own() })} />);
		expect(screen.getByRole("status").textContent).toBe("Sent for review.");
	});

	it("says where a copy came from and does not offer to share it", () => {
		render(<ShareBody {...props} info={info({ from: { id: "c1", by: "Maya" }, canShare: { ok: false, reason: "x" } })} />);
		expect(screen.getByText(/From the community, by Maya/)).toBeTruthy();
		expect(screen.queryByRole("button", { name: /Share/ })).toBeNull();
	});

	it("shows what the learner wrote as text, never as HTML or Markdown", () => {
		const nasty = "<img src=x onerror=alert(1)> **bold** [link](http://x.test)";
		const { container } = render(<ShareBody {...props} info={info({ share: own({ title: nasty, description: nasty }) })} />);
		expect(container.querySelector("img")).toBeNull();
		render(<SharedRow share={own({ title: nasty })} onWithdraw={() => {}} />);
		expect(screen.getByText(nasty)).toBeTruthy();
		expect(document.querySelector("img[src='x']")).toBeNull();
		expect(document.querySelector("strong")).toBeNull();
	});
});

describe("the share dialog", () => {
	it("says plainly what becomes visible", () => {
		render(<ShareDialog open busy={false} error={null} onShare={() => {}} onCancel={() => {}} />);
		expect(SHARE_DISCLOSURE).toBe("Other learners will see this track's title, sections and links, your description and your name, once it is approved. Your progress, takeaways and sessions are never shared.");
		expect(screen.getByText(SHARE_DISCLOSURE)).toBeTruthy();
	});

	it("needs 40 characters, sends the trimmed text, and says Sharing while it works", () => {
		const onShare = vi.fn();
		const { rerender } = render(<ShareDialog open busy={false} error={null} onShare={onShare} onCancel={() => {}} />);
		const send = screen.getByRole("button", { name: "Share with the community" }) as HTMLButtonElement;
		const box = screen.getByLabelText("Describe this track");
		fireEvent.change(box, { target: { value: "Too short" } });
		expect(send.disabled).toBe(true);
		expect(screen.getByText(/at least 40/)).toBeTruthy();
		fireEvent.change(box, { target: { value: `  ${DESC}  ` } });
		expect(send.disabled).toBe(false);
		fireEvent.click(send);
		expect(onShare).toHaveBeenCalledWith(DESC);
		rerender(<ShareDialog open busy error={null} onShare={onShare} onCancel={() => {}} />);
		expect((screen.getByRole("button", { name: "Sharing" }) as HTMLButtonElement).disabled).toBe(true);
	});

	it("shows an error and says what to do", () => {
		render(<ShareDialog open busy={false} error="You can share 5 tracks a day. Try again tomorrow." onShare={() => {}} onCancel={() => {}} />);
		expect(screen.getByRole("alert").textContent).toContain("Try again tomorrow");
	});
});

describe("withdrawing", () => {
	it("asks first, says copies stay, and says Withdrawing while it works", () => {
		const onConfirm = vi.fn();
		const { rerender } = render(<WithdrawDialog open title="Data skills" busy={false} onConfirm={onConfirm} onCancel={() => {}} />);
		expect(screen.getByText(/keep their copy/)).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Withdraw" }));
		expect(onConfirm).toHaveBeenCalled();
		rerender(<WithdrawDialog open title="Data skills" busy onConfirm={onConfirm} onCancel={() => {}} />);
		expect(screen.getByRole("button", { name: "Withdrawing" })).toBeTruthy();
	});
});

describe("a community track card", () => {
	it("shows the cover, title, author, learners, size and description, like a curated card", () => {
		const { container } = render(<CommunityCard item={card()} adding={false} onPreview={() => {}} onAdd={() => {}} />);
		expect(container.querySelectorAll(".rf-grain svg")).toHaveLength(1);
		expect(screen.getByRole("heading", { name: "Data skills for nurses" })).toBeTruthy();
		expect(screen.getByText(/by Maya/)).toBeTruthy();
		expect(screen.getByText(/3 learners added it/)).toBeTruthy();
		expect(screen.getByText("6 sections, about 2 hours")).toBeTruthy();
		expect(screen.getByText("6 sections")).toBeTruthy();
		expect(screen.getByText("about 2 h")).toBeTruthy();
		expect(screen.getByText(DESC)).toBeTruthy();
		// What it is built on is in the preview, which lists every material with its link.
		expect(screen.queryByText(/Built on/)).toBeNull();
	});

	it("adds, previews, and opens the copy the learner already has", () => {
		const onAdd = vi.fn();
		const onPreview = vi.fn();
		const { rerender } = render(<CommunityCard item={card()} adding={false} onPreview={onPreview} onAdd={onAdd} />);
		fireEvent.click(screen.getByRole("button", { name: "Preview Data skills for nurses" }));
		fireEvent.click(screen.getByRole("button", { name: "Add Data skills for nurses" }));
		expect(onPreview).toHaveBeenCalled();
		expect(onAdd).toHaveBeenCalled();
		rerender(<CommunityCard item={card()} adding onPreview={onPreview} onAdd={onAdd} />);
		expect(screen.getByRole("button", { name: "Add Data skills for nurses" }).textContent).toBe("Adding");
		rerender(<CommunityCard item={card({ added: "community-ab12" })} adding={false} onPreview={onPreview} onAdd={onAdd} />);
		expect(screen.getByRole("link", { name: /Open your copy/ }).getAttribute("href")).toBe("/tracks/community-ab12");
		expect(screen.queryByRole("button", { name: /^Add/ })).toBeNull();
	});

	it("does not open the preview from the card while the track is being added", () => {
		const onAdd = vi.fn();
		const onPreview = vi.fn();
		render(<CommunityCard item={card()} adding onPreview={onPreview} onAdd={onAdd} />);
		const add = screen.getByRole("button", { name: "Add Data skills for nurses" }) as HTMLButtonElement;
		expect(add.disabled).toBe(true);
		// A disabled button lets clicks through to the Preview that covers the card; this one keeps them.
		expect(add.className).toContain("disabled:pointer-events-auto");
		expect(add.className).not.toContain("disabled:pointer-events-none");
		fireEvent.click(add);
		fireEvent.click(screen.getByRole("button", { name: "Preview Data skills for nurses" }));
		expect(onAdd).not.toHaveBeenCalled();
		expect(onPreview).not.toHaveBeenCalled();
	});

	it("says a learner when the author has no name, and nobody yet when no one added it", () => {
		render(<CommunityCard item={card({ by: null, learners: 0 })} adding={false} onPreview={() => {}} onAdd={() => {}} />);
		expect(screen.getByText(/by a Renfy learner/)).toBeTruthy();
		expect(screen.getByText(/nobody has added it yet/i)).toBeTruthy();
	});

	it("shows a title with markup as text", () => {
		const { container } = render(<CommunityCard item={card({ title: "<b>Bold</b> plan", description: "# Heading\n**strong**" })} adding={false} onPreview={() => {}} onAdd={() => {}} />);
		expect(container.querySelector("b")).toBeNull();
		expect(screen.getByText("<b>Bold</b> plan")).toBeTruthy();
		expect(container.querySelector("h1, strong")).toBeNull();
	});
});

describe("the preview", () => {
	const base = { busy: false, error: null, reporting: false, onAdd: vi.fn(), onReport: vi.fn() };

	it("lists every section, and its link opens in a new tab without giving the page away", () => {
		render(<PreviewBody {...base} detail={detail()} />);
		const links = screen.getAllByRole("link", { name: /Open Part 1 in a new tab/ });
		expect(links[0]!.getAttribute("href")).toBe("https://example.org/p1");
		expect(links[0]!.getAttribute("target")).toBe("_blank");
		expect(links[0]!.getAttribute("rel")).toBe("noopener noreferrer");
		// A link that is not a web link is not a link; a section with no link is only a title.
		expect(screen.queryByRole("link", { name: /Part 2/ })).toBeNull();
		expect(screen.getByText("Part 2")).toBeTruthy();
		expect(screen.getByText("Part 3")).toBeTruthy();
		const material = screen.getByRole("link", { name: "Seeing the data" });
		expect(material.getAttribute("target")).toBe("_blank");
		expect(material.getAttribute("rel")).toBe("noopener noreferrer");
	});

	it("adds, opens the copy the learner has, reports, and says Adding", () => {
		const onAdd = vi.fn();
		const onReport = vi.fn();
		const { rerender } = render(<PreviewBody {...base} onAdd={onAdd} onReport={onReport} detail={detail()} />);
		fireEvent.click(screen.getByRole("button", { name: "Add to my tracks" }));
		fireEvent.click(screen.getByRole("button", { name: "Report this track" }));
		expect(onAdd).toHaveBeenCalled();
		expect(onReport).toHaveBeenCalled();
		rerender(<PreviewBody {...base} busy detail={detail()} />);
		expect(screen.getByRole("button", { name: "Adding" })).toBeTruthy();
		rerender(<PreviewBody {...base} detail={detail({ added: "community-ab12", reported: true })} />);
		expect(screen.getByRole("link", { name: "Open your copy" }).getAttribute("href")).toBe("/tracks/community-ab12");
		expect(screen.getByText("You reported this track.")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Report this track" })).toBeNull();
	});

	it("shows an error", () => {
		render(<PreviewBody {...base} error="That track was not added. Try again." detail={detail()} />);
		expect(screen.getByRole("alert").textContent).toBe("That track was not added. Try again.");
	});
});

describe("the report form", () => {
	it("needs 10 characters and says Sending while it works", () => {
		const onSend = vi.fn();
		const { rerender } = render(<ReportForm busy={false} error={null} onSend={onSend} onCancel={() => {}} />);
		const send = screen.getByRole("button", { name: "Send report" }) as HTMLButtonElement;
		fireEvent.change(screen.getByLabelText("What is wrong with it?"), { target: { value: "Too short" } });
		expect(send.disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("What is wrong with it?"), { target: { value: " These links go to a paid course. " } });
		fireEvent.click(send);
		expect(onSend).toHaveBeenCalledWith("These links go to a paid course.");
		rerender(<ReportForm busy error={null} onSend={onSend} onCancel={() => {}} />);
		expect(screen.getByRole("button", { name: "Sending" })).toBeTruthy();
	});
});

describe("the community page", () => {
	const body = { query: "", onQuery: vi.fn(), loadingMore: false, onMore: vi.fn(), busyId: null, error: null, onPreview: vi.fn(), onAdd: vi.fn() };

	it("says what to do when there are no community tracks yet", () => {
		render(<CommunityBody {...body} page={{ items: [], total: 0 }} />);
		expect(screen.getByText("No community tracks yet")).toBeTruthy();
		expect(screen.getByRole("link", { name: "Plan a track" }).getAttribute("href")).toBe("/tracks/new");
	});

	it("says when nothing matches a search, and clears it", () => {
		const onQuery = vi.fn();
		render(<CommunityBody {...body} query="zzz" onQuery={onQuery} page={{ items: [], total: 0 }} />);
		expect(screen.getByText("Nothing matches that")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Clear the search" }));
		expect(onQuery).toHaveBeenCalledWith("");
	});

	it("lists tracks with a search and a way to see more", () => {
		const onQuery = vi.fn();
		const onMore = vi.fn();
		render(<CommunityBody {...body} onQuery={onQuery} onMore={onMore} page={{ items: [card(), card({ id: "c2", title: "Proofs" })], total: 30 }} />);
		fireEvent.change(screen.getByLabelText("Search by title or description"), { target: { value: "proofs" } });
		expect(onQuery).toHaveBeenCalledWith("proofs");
		expect(screen.getByText("30 tracks")).toBeTruthy();
		expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(2);
		fireEvent.click(screen.getByRole("button", { name: "Show more" }));
		expect(onMore).toHaveBeenCalled();
	});

	it("has no more button when everything is shown", () => {
		render(<CommunityBody {...body} page={{ items: [card()], total: 1 }} />);
		expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
		expect(screen.getByText("1 track")).toBeTruthy();
	});

	it("empty state words are plain", () => {
		const { container } = render(<CommunityEmpty />);
		expect(container.textContent).not.toMatch(/[!→]/);
	});
});

describe("the Tracks page", () => {
	it("shows the community section where the page puts it", () => {
		render(<TracksBody active={[]} archived={[]} library={[]} busyId={null} error={null} onAdd={() => {}} onRestore={() => {}} community={<p>community here</p>} />);
		expect(screen.getByText("community here")).toBeTruthy();
	});
});

// ---- the containers, with the client mocked

const calls: Record<string, unknown> = {};
vi.mock("@renfy/client/react", () => ({
	useEndpoint: (name: string) => calls[name] ?? { isPending: true, isError: false, data: undefined, refetch: vi.fn() },
	useMutate: () => ({ mutationFn: async () => ({}) }),
}));

describe("the Tracks page's community section", () => {
	const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

	it("loading, error with a way to retry, empty, and a few tracks with See all", async () => {
		const { CommunitySection } = await import("@/components/tracks/community");
		calls.mySharedTracks = { isPending: false, isError: false, data: [] };
		calls.community = { isPending: true, isError: false, data: undefined, refetch: vi.fn() };
		const view = wrap(<CommunitySection onOpen={() => {}} />);
		expect(screen.getByRole("status", { name: "Loading community tracks" })).toBeTruthy();
		const refetch = vi.fn();
		calls.community = { isPending: false, isError: true, data: undefined, refetch };
		view.rerender(<QueryClientProvider client={new QueryClient()}><CommunitySection onOpen={() => {}} /></QueryClientProvider>);
		fireEvent.click(screen.getByRole("button", { name: "Try again" }));
		expect(refetch).toHaveBeenCalled();
		calls.community = { isPending: false, isError: false, data: { items: [], total: 0 }, refetch };
		view.rerender(<QueryClientProvider client={new QueryClient()}><CommunitySection onOpen={() => {}} /></QueryClientProvider>);
		expect(screen.getByText("No community tracks yet")).toBeTruthy();
		calls.community = { isPending: false, isError: false, data: { items: [card()], total: 12 }, refetch };
		view.rerender(<QueryClientProvider client={new QueryClient()}><CommunitySection onOpen={() => {}} /></QueryClientProvider>);
		expect(screen.getByRole("link", { name: "See all 12" }).getAttribute("href")).toBe("/tracks/community");
		expect(within(screen.getByRole("region", { name: "Community tracks" })).getAllByRole("heading", { level: 3 })).toHaveLength(1);
	});

	it("lists the tracks the learner shared above the community's", async () => {
		const { CommunitySection } = await import("@/components/tracks/community");
		calls.mySharedTracks = { isPending: false, isError: false, data: [own({ status: "rejected", reason: "Several links go to a login page." })] };
		calls.community = { isPending: false, isError: false, data: { items: [], total: 0 }, refetch: vi.fn() };
		wrap(<CommunitySection onOpen={() => {}} />);
		const shared = screen.getByRole("region", { name: "Tracks you shared" });
		expect(within(shared).getByText("Not approved")).toBeTruthy();
		expect(within(shared).getByText(/Several links go to a login page\./)).toBeTruthy();
	});
});
