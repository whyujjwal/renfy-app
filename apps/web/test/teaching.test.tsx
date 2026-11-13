import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiProvider } from "@renfy/client/react";
import type { ApiClient } from "@renfy/client";
import type { TranscriptItem } from "@renfy/core/contract";
import type { BackgroundJob, FileView } from "@renfy/core/teaching";
import { AttachComposer } from "@/components/chat/attachments";
import { ImageCard, WorkCard } from "@/components/chat/teaching-cards";
import { BackgroundPage } from "@/components/background/background-view";
import { BACKGROUND_NAV, navFor, SETTINGS_NAV } from "@/components/shell/nav";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/background" }));

afterEach(cleanup);
const at = "2026-11-12T10:00:00.000Z";

function stored(name: string, over: Partial<FileView> = {}): FileView {
	return { id: `f-${name}`, name, kind: "image", mime: "image/png", size: 10, width: 4, height: 3, pageCount: null, createdAt: at, ...over };
}

function withApi(client: Partial<ApiClient>, ui: React.ReactNode) {
	const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	return render(
		<QueryClientProvider client={qc}>
			<ApiProvider client={client as ApiClient}>{ui}</ApiProvider>
		</QueryClientProvider>,
	);
}

const pick = (name: string, type: string, size = 100) => {
	const file = new File([new Uint8Array(1)], name, { type });
	Object.defineProperty(file, "size", { value: size });
	return file;
};
const chooser = () => screen.getByLabelText("Choose files to attach") as HTMLInputElement;

describe("the composer's paperclip", () => {
	it("uploads a picture with progress, then sends the message with its id", async () => {
		let finish!: (f: FileView) => void;
		let progress!: (n: number) => void;
		const uploadFile = vi.fn((_f: File, o: { onProgress?: (n: number) => void }) => {
			progress = o.onProgress!;
			return new Promise<FileView>((r) => (finish = r));
		});
		const onSend = vi.fn();
		withApi({ uploadFile } as never, <AttachComposer disabled={false} onSend={onSend} />);
		fireEvent.change(chooser(), { target: { files: [pick("graph.png", "image/png")] } });
		expect(await screen.findByText("graph.png")).toBeTruthy();
		progress(0.4);
		expect((await screen.findByRole("progressbar", { name: "Uploading graph.png" })).getAttribute("aria-valuenow")).toBe("40");
		fireEvent.change(screen.getByLabelText("Message the tutor"), { target: { value: "What is this?" } });
		// Not while it is still uploading.
		expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(true);
		finish(stored("graph.png"));
		await waitFor(() => expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(false));
		fireEvent.click(screen.getByRole("button", { name: "Send" }));
		expect(onSend).toHaveBeenCalledWith("What is this?", ["f-graph.png"]);
		expect(screen.queryByText("graph.png")).toBeNull();
	});

	it("sends a message of only a file", async () => {
		const uploadFile = vi.fn(async () => stored("a.png"));
		const onSend = vi.fn();
		withApi({ uploadFile } as never, <AttachComposer disabled={false} onSend={onSend} />);
		fireEvent.change(chooser(), { target: { files: [pick("a.png", "image/png")] } });
		await waitFor(() => expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(false));
		fireEvent.click(screen.getByRole("button", { name: "Send" }));
		expect(onSend).toHaveBeenCalledWith("", ["f-a.png"]);
	});

	it("accepts files dropped on the composer", async () => {
		const uploadFile = vi.fn(async () => stored("doc.pdf", { kind: "pdf", mime: "application/pdf" }));
		withApi({ uploadFile } as never, <AttachComposer disabled={false} onSend={vi.fn()} />);
		const form = screen.getByLabelText("Message the tutor").closest("form")!;
		fireEvent.drop(form, { dataTransfer: { files: [pick("doc.pdf", "application/pdf")], types: ["Files"] } });
		await waitFor(() => expect(uploadFile).toHaveBeenCalledTimes(1));
		expect(await screen.findByText("doc.pdf")).toBeTruthy();
	});

	it("says what to do about a file that is too big or the wrong kind, and uploads neither", () => {
		const uploadFile = vi.fn();
		withApi({ uploadFile } as never, <AttachComposer disabled={false} onSend={vi.fn()} />);
		fireEvent.change(chooser(), { target: { files: [pick("huge.png", "image/png", 6 * 1024 * 1024)] } });
		expect(screen.getByRole("alert").textContent).toBe("huge.png is over 5 MB. Choose a smaller one.");
		fireEvent.change(chooser(), { target: { files: [pick("notes.txt", "text/plain")] } });
		expect(screen.getByRole("alert").textContent).toContain("Choose a PNG, JPEG, GIF, WebP or PDF file.");
		expect(uploadFile).not.toHaveBeenCalled();
	});

	it("shows an upload that failed with what to do, and lets it be removed", async () => {
		const uploadFile = vi.fn(async () => {
			throw new Error("That picture could not be read. Choose another file.");
		});
		withApi({ uploadFile } as never, <AttachComposer disabled={false} onSend={vi.fn()} />);
		fireEvent.change(chooser(), { target: { files: [pick("bad.png", "image/png")] } });
		expect((await screen.findByRole("alert")).textContent).toBe("That picture could not be read. Choose another file.");
		fireEvent.change(screen.getByLabelText("Message the tutor"), { target: { value: "hi" } });
		expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(true);
		fireEvent.click(screen.getByRole("button", { name: "Remove bad.png" }));
		expect(screen.queryByText("bad.png")).toBeNull();
		expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(false);
	});

	it("deletes an uploaded file from the server when it is taken off", async () => {
		const uploadFile = vi.fn(async () => stored("a.png"));
		const call = vi.fn(async () => ({ ok: true }));
		withApi({ uploadFile, call } as never, <AttachComposer disabled={false} onSend={vi.fn()} />);
		fireEvent.change(chooser(), { target: { files: [pick("a.png", "image/png")] } });
		await waitFor(() => expect(uploadFile).toHaveBeenCalled());
		await waitFor(() => expect(screen.queryByRole("progressbar")).toBeNull());
		fireEvent.click(screen.getByRole("button", { name: "Remove a.png" }));
		expect(call).toHaveBeenCalledWith("deleteFile", { params: { id: "f-a.png" } });
	});

	it("has a labelled paperclip", () => {
		withApi({} as never, <AttachComposer disabled={false} onSend={vi.fn()} />);
		expect(screen.getByRole("button", { name: "Attach a picture or PDF" })).toBeTruthy();
	});
});

describe("a picture in the lesson", () => {
	const image = (over: Partial<Extract<TranscriptItem, { type: "image" }>> = {}): Extract<TranscriptItem, { type: "image" }> => ({
		type: "image", id: "i1", fileId: "f1", name: "slope.png", caption: "The slope", width: 400, height: 300, marks: [], at, ...over,
	});
	it("shows the picture with its caption as alt text and draws each mark", () => {
		const { container } = render(
			<ImageCard item={image({ marks: [{ type: "arrow", x1: 0.1, y1: 0.1, x2: 0.5, y2: 0.5, label: "Here" }, { type: "box", x: 0.2, y: 0.2, w: 0.3, h: 0.2 }, { type: "circle", x: 0.5, y: 0.5, r: 0.1 }, { type: "label", x: 0.7, y: 0.7, text: "End" }] })} />,
		);
		const img = screen.getByRole("img", { name: /The slope/ }) as HTMLImageElement;
		expect(img.getAttribute("src")).toBe("/api/v1/files/f1/content");
		expect(screen.getByText("The slope")).toBeTruthy();
		for (const kind of ["arrow", "box", "circle", "label"]) expect(container.querySelector(`[data-mark="${kind}"]`)).not.toBeNull();
		expect(container.querySelector("svg")!.getAttribute("viewBox")).toBe("0 0 400 300");
		expect(screen.getByText("Here")).toBeTruthy();
		// Colours come from tokens only.
		expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}\b/i);
	});
	it("says so when the file was removed", () => {
		render(<ImageCard item={image({ gone: true })} />);
		expect(screen.getByText("This picture was removed.")).toBeTruthy();
	});
});

describe("background work in the lesson", () => {
	const work = (over: Partial<Extract<TranscriptItem, { type: "work" }>>): Extract<TranscriptItem, { type: "work" }> => ({
		type: "work", id: "w1", jobId: "j1", kind: "research", title: "Slope of a line", status: "done", at, ...over,
	});

	it("runs a demonstration only in a sandboxed frame with no same-origin access and a strict policy", () => {
		const { container } = render(<WorkCard item={work({ kind: "demo", html: "<!doctype html><html><head></head><body><script>1</script></body></html>" })} />);
		const frame = container.querySelector("iframe")!;
		expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
		expect(frame.getAttribute("sandbox")).not.toContain("allow-same-origin");
		const doc = frame.getAttribute("srcdoc")!;
		expect(doc).toContain("Content-Security-Policy");
		expect(doc).toContain("connect-src 'none'");
		expect(doc.indexOf("Content-Security-Policy")).toBeLessThan(doc.indexOf("<script>"));
		expect(frame.getAttribute("src")).toBeNull();
		expect(frame.getAttribute("title")).toBe("Slope of a line");
	});

	it("shows a figure as an image and refuses one that is not safe", () => {
		const good = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><line x1="0" y1="0" x2="10" y2="10" stroke="#333"/></svg>';
		const { container, rerender } = render(<WorkCard item={work({ kind: "visual", svg: good, notes: "A diagonal line." })} />);
		expect(container.querySelector("img")!.getAttribute("src")).toMatch(/^data:image\/svg\+xml/);
		expect(container.querySelector("img")!.getAttribute("alt")).toContain("A diagonal line.");
		rerender(<WorkCard item={work({ kind: "visual", svg: '<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>' })} />);
		expect(container.querySelector("img")).toBeNull();
		expect(screen.getByText("This figure could not be shown safely.")).toBeTruthy();
	});

	it("keeps research notes folded, and shows running and stopped states calmly", () => {
		const { rerender } = render(<WorkCard item={work({ text: "The slope is **2**." })} />);
		expect(screen.getByText("Read the notes")).toBeTruthy();
		rerender(<WorkCard item={work({ status: "running", activity: "Searching for slope" })} />);
		expect(screen.getByRole("status").textContent).toContain("Searching for slope");
		rerender(<WorkCard item={work({ status: "error", error: "You stopped this." })} />);
		expect(screen.getByText(/The lesson carries on without it/)).toBeTruthy();
	});
});

describe("Background agents", () => {
	const job = (over: Partial<BackgroundJob>): BackgroundJob => ({
		id: "j1", kind: "research", label: "Research", title: "What is the slope of y = 2x", status: "done", activity: null, summary: "The slope is 2.", text: "The slope is 2.",
		error: null, chatId: "c1", trackId: null, designId: null, createdAt: at, updatedAt: at, ...over,
	});
	const mount = (jobs: BackgroundJob[] | Error) => {
		const call = vi.fn(async (name: string) => {
			if (name === "background") {
				if (jobs instanceof Error) throw jobs;
				return { jobs };
			}
			if (name === "stopBackground") return { ok: true };
			throw new Error(name);
		});
		withApi({ call } as never, <BackgroundPage />);
		return call;
	};

	it("is in the sidebar above Settings", () => {
		expect(BACKGROUND_NAV).toMatchObject({ href: "/background", label: "Background agents" });
		expect(navFor({ kind: "track", id: "t1" }).some((n) => n.href === BACKGROUND_NAV.href)).toBe(false);
		expect(navFor({ kind: "none" }).some((n) => n.href === BACKGROUND_NAV.href)).toBe(false);
		expect(SETTINGS_NAV.href).toBe("/settings");
	});

	it("opens with a stage and one action, and lists each job with its state", async () => {
		mount([
			job({}),
			job({ id: "j2", kind: "demo", label: "Demonstration", title: "A slider", status: "running", activity: "Building the demonstration", text: null, summary: null }),
			job({ id: "j3", kind: "visual", label: "Visual", title: "A figure", status: "error", error: "It could not be finished.", text: null, summary: null, chatId: null }),
			job({ id: "d1", kind: "design", label: "Track design", title: "Linear algebra", status: "done", chatId: null, designId: "d1", trackId: "t1", text: null, summary: "Added to your tracks." }),
		]);
		expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe("Background agents");
		const list = await screen.findByRole("list", { name: "Background work" });
		expect(within(list).getAllByRole("listitem")).toHaveLength(4);
		expect(screen.getByText("Building the demonstration")).toBeTruthy();
		expect(screen.getByText("It could not be finished.")).toBeTruthy();
		expect(screen.getByText("Read the notes")).toBeTruthy();
		expect(screen.getByRole("link", { name: "Open the track" }).getAttribute("href")).toBe("/tracks/new?design=d1");
		expect(screen.getAllByRole("link", { name: "Open the session" })[0]!.getAttribute("href")).toBe("/chat/c1");
	});

	it("stops running work only after a confirmation", async () => {
		const call = mount([job({ status: "running", text: null, summary: null, activity: "Searching" })]);
		fireEvent.click(await screen.findByRole("button", { name: /Stop What is the slope/ }));
		expect(call).not.toHaveBeenCalledWith("stopBackground", expect.anything());
		fireEvent.click(screen.getByRole("button", { name: "Stop it" }));
		await waitFor(() => expect(call).toHaveBeenCalledWith("stopBackground", { params: { id: "j1" } }));
	});

	it("has an empty state with one action, and says what to do when loading fails", async () => {
		mount([]);
		expect(await screen.findByText("Nothing is running")).toBeTruthy();
		expect(screen.getByRole("link", { name: "Go to your tracks" }).getAttribute("href")).toBe("/tracks");
		cleanup();
		mount(new Error("down"));
		expect((await screen.findByRole("alert")).textContent).toContain("Reload the page");
	});
});
