/**
 * A learner's files: what they are (judged from the bytes, never from the name or the type the
 * browser claims), how big, and what is inside a PDF. Every read and write is scoped to the learner,
 * so another learner's id is simply "no such file".
 */
import { and, desc, eq, sql } from "drizzle-orm";
import { FILE_LIMITS, IMAGE_TYPES, PDF_TYPE, type FileKind, type FileView } from "@renfy/core/teaching";
import { learnerFiles, type Db, type LearnerFile } from "@renfy/db";

export interface Sniffed {
	mime: (typeof IMAGE_TYPES)[number] | typeof PDF_TYPE;
	kind: FileKind;
	width: number | null;
	height: number | null;
}

const u16be = (b: Uint8Array, at: number) => ((b[at] ?? 0) << 8) | (b[at + 1] ?? 0);
const u32be = (b: Uint8Array, at: number) => (((b[at] ?? 0) * 2 ** 24) + ((b[at + 1] ?? 0) << 16) + ((b[at + 2] ?? 0) << 8) + (b[at + 3] ?? 0)) >>> 0;
const u16le = (b: Uint8Array, at: number) => (b[at] ?? 0) | ((b[at + 1] ?? 0) << 8);
const u24le = (b: Uint8Array, at: number) => (b[at] ?? 0) | ((b[at + 1] ?? 0) << 8) | ((b[at + 2] ?? 0) << 16);
const ascii = (b: Uint8Array, at: number, len: number) => String.fromCharCode(...b.subarray(at, at + len));

/** What these bytes are, if they are a picture or a PDF we accept. Reads only the header. */
export function sniff(bytes: Uint8Array): Sniffed | null {
	if (bytes.length >= 24 && bytes[0] === 0x89 && ascii(bytes, 1, 3) === "PNG" && ascii(bytes, 12, 4) === "IHDR") {
		return { mime: "image/png", kind: "image", width: u32be(bytes, 16), height: u32be(bytes, 20) };
	}
	if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
		// Walk the segments until a start-of-frame marker, which holds the size.
		let at = 2;
		while (at + 9 < bytes.length) {
			if (bytes[at] !== 0xff) {
				at += 1;
				continue;
			}
			const marker = bytes[at + 1] ?? 0;
			if (marker === 0xff) {
				at += 1;
				continue;
			}
			if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
				return { mime: "image/jpeg", kind: "image", height: u16be(bytes, at + 5), width: u16be(bytes, at + 7) };
			}
			if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
				at += 2;
				continue;
			}
			at += 2 + u16be(bytes, at + 2);
		}
		return null;
	}
	if (bytes.length >= 10 && (ascii(bytes, 0, 6) === "GIF87a" || ascii(bytes, 0, 6) === "GIF89a")) {
		return { mime: "image/gif", kind: "image", width: u16le(bytes, 6), height: u16le(bytes, 8) };
	}
	if (bytes.length >= 30 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
		const form = ascii(bytes, 12, 4);
		if (form === "VP8X") return { mime: "image/webp", kind: "image", width: u24le(bytes, 24) + 1, height: u24le(bytes, 27) + 1 };
		if (form === "VP8L") {
			const bits = (bytes[21] ?? 0) | ((bytes[22] ?? 0) << 8) | ((bytes[23] ?? 0) << 16) | ((bytes[24] ?? 0) * 2 ** 24);
			return { mime: "image/webp", kind: "image", width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
		}
		if (form === "VP8 ") return { mime: "image/webp", kind: "image", width: u16le(bytes, 26) & 0x3fff, height: u16le(bytes, 28) & 0x3fff };
		return null;
	}
	const head = ascii(bytes, 0, Math.min(1024, bytes.length));
	if (head.includes("%PDF-")) return { mime: PDF_TYPE, kind: "pdf", width: null, height: null };
	return null;
}

export function viewOf(row: Pick<LearnerFile, "id" | "name" | "kind" | "mime" | "size" | "width" | "height" | "pageCount" | "createdAt">): FileView {
	return {
		id: row.id,
		name: row.name,
		kind: row.kind as FileKind,
		mime: row.mime,
		size: row.size,
		width: row.width,
		height: row.height,
		pageCount: row.pageCount,
		createdAt: row.createdAt.toISOString(),
	};
}

// ------------------------------------------------------------------ PDFs

type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let pdfjs: Promise<PdfJs> | null = null;
const loadPdfJs = () => (pdfjs ??= import("pdfjs-dist/legacy/build/pdf.mjs"));

const PDF_TIMEOUT_MS = 20_000;
/** The most text one read of a PDF hands the tutor. */
export const PDF_READ_CHARS = 24_000;

async function withPdf<T>(bytes: Uint8Array, use: (doc: Awaited<ReturnType<PdfJs["getDocument"]>["promise"]>) => Promise<T>): Promise<T> {
	const lib = await loadPdfJs();
	const task = lib.getDocument({
		data: new Uint8Array(bytes),
		isEvalSupported: false,
		useSystemFonts: false,
		disableFontFace: true,
		verbosity: 0,
	});
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		return await Promise.race([
			(async () => use(await task.promise))(),
			new Promise<never>((_, reject) => {
				timer = setTimeout(() => reject(new Error("The PDF took too long to read.")), PDF_TIMEOUT_MS);
			}),
		]);
	} finally {
		clearTimeout(timer);
		void task.destroy().catch(() => undefined);
	}
}

/** The number of pages, or null when the file is not a PDF we can open. */
export async function pdfPageCount(bytes: Uint8Array): Promise<number | null> {
	try {
		return await withPdf(bytes, async (doc) => doc.numPages);
	} catch {
		return null;
	}
}

export interface PdfRead {
	pageCount: number;
	from: number;
	to: number;
	text: string;
	/** True when the pages asked for had more text than one read returns. */
	truncated: boolean;
	/** Pages in the range with no text at all (scans, pictures). */
	emptyPages: number[];
}

/** The text of pages `from`..`to` (1-based, inclusive), page by page, up to PDF_READ_CHARS. */
export async function readPdfText(bytes: Uint8Array, from = 1, to?: number): Promise<PdfRead> {
	return withPdf(bytes, async (doc) => {
		const last = Math.min(doc.numPages, Math.max(1, Math.trunc(to ?? doc.numPages)));
		const first = Math.min(last, Math.max(1, Math.trunc(from)));
		let text = "";
		let truncated = false;
		let reached = first - 1;
		const emptyPages: number[] = [];
		for (let n = first; n <= last; n++) {
			const page = await doc.getPage(n);
			const content = await page.getTextContent();
			let line = "";
			const lines: string[] = [];
			for (const item of content.items) {
				if (!("str" in item)) continue;
				line += item.str;
				if (item.hasEOL) {
					lines.push(line);
					line = "";
				} else if (item.str && !line.endsWith(" ")) line += " ";
			}
			if (line) lines.push(line);
			const body = lines.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
			page.cleanup();
			if (!body) emptyPages.push(n);
			const block = `--- Page ${n} ---\n${body || "(no text on this page)"}\n`;
			if (text.length + block.length > PDF_READ_CHARS && reached >= first) {
				truncated = true;
				break;
			}
			text += block.length > PDF_READ_CHARS ? `${block.slice(0, PDF_READ_CHARS)}\n` : block;
			reached = n;
			if (block.length > PDF_READ_CHARS) {
				truncated = true;
				break;
			}
		}
		return { pageCount: doc.numPages, from: first, to: reached, text: text.trimEnd(), truncated, emptyPages };
	});
}

// ------------------------------------------------------------------ storing

export type Stored = { ok: true; file: LearnerFile } | { ok: false; status: 400 | 413; error: string };

const MB = (n: number) => `${Math.round(n / (1024 * 1024))} MB`;

/** Check a upload and keep it. The name is only a label: it is cleaned and never decides what the file is. */
export async function storeFile(db: Db, userId: string, name: string, bytes: Uint8Array, now: Date): Promise<Stored> {
	if (bytes.length === 0) return { ok: false, status: 400, error: "That file is empty. Choose another file." };
	const found = sniff(bytes);
	if (!found) return { ok: false, status: 400, error: "Renfy can read a picture (PNG, JPEG, GIF or WebP) or a PDF. Choose one of those." };
	const limit = found.kind === "pdf" ? FILE_LIMITS.pdfBytes : FILE_LIMITS.imageBytes;
	if (bytes.length > limit) return { ok: false, status: 413, error: `That ${found.kind === "pdf" ? "PDF" : "picture"} is larger than ${MB(limit)}. Choose a smaller one.` };
	let pageCount: number | null = null;
	if (found.kind === "image") {
		if (!found.width || !found.height) return { ok: false, status: 400, error: "That picture could not be read. Choose another file." };
		if (found.width > FILE_LIMITS.maxSide || found.height > FILE_LIMITS.maxSide) {
			return { ok: false, status: 400, error: "That picture is too large in pixels. Choose a smaller one." };
		}
	} else {
		pageCount = await pdfPageCount(bytes);
		if (!pageCount) return { ok: false, status: 400, error: "That PDF could not be opened. Choose another file." };
		if (pageCount > FILE_LIMITS.maxPages) return { ok: false, status: 400, error: `That PDF has more than ${FILE_LIMITS.maxPages} pages. Choose a shorter one.` };
	}
	const [used] = await db
		.select({ total: sql<string>`coalesce(sum(${learnerFiles.size}), 0)` })
		.from(learnerFiles)
		.where(eq(learnerFiles.userId, userId));
	if (Number(used?.total ?? 0) + bytes.length > FILE_LIMITS.perLearnerBytes) {
		return { ok: false, status: 413, error: `You have used the ${MB(FILE_LIMITS.perLearnerBytes)} of space for files. Delete some files, then try again.` };
	}
	const label = name.replace(/[\u0000-\u001f\u007f/\\]/g, " ").replace(/\s+/g, " ").trim().slice(-120) || (found.kind === "pdf" ? "document.pdf" : "picture");
	const [row] = await db
		.insert(learnerFiles)
		.values({
			id: crypto.randomUUID(),
			userId,
			name: label,
			mime: found.mime,
			kind: found.kind,
			size: bytes.length,
			width: found.width,
			height: found.height,
			pageCount,
			bytes: Buffer.from(bytes),
			createdAt: now,
		})
		.returning();
	return { ok: true, file: row! };
}

export async function getFile(db: Db, userId: string, id: string): Promise<LearnerFile | null> {
	const [row] = await db
		.select()
		.from(learnerFiles)
		.where(and(eq(learnerFiles.id, id), eq(learnerFiles.userId, userId)))
		.limit(1);
	return row ?? null;
}

/** The learner's files without their bytes. */
export async function listFiles(db: Db, userId: string, limit = 100): Promise<FileView[]> {
	const rows = await db
		.select({
			id: learnerFiles.id,
			name: learnerFiles.name,
			kind: learnerFiles.kind,
			mime: learnerFiles.mime,
			size: learnerFiles.size,
			width: learnerFiles.width,
			height: learnerFiles.height,
			pageCount: learnerFiles.pageCount,
			createdAt: learnerFiles.createdAt,
		})
		.from(learnerFiles)
		.where(eq(learnerFiles.userId, userId))
		.orderBy(desc(learnerFiles.createdAt))
		.limit(limit);
	return rows.map(viewOf);
}

export async function deleteFile(db: Db, userId: string, id: string): Promise<boolean> {
	const gone = await db
		.delete(learnerFiles)
		.where(and(eq(learnerFiles.id, id), eq(learnerFiles.userId, userId)))
		.returning({ id: learnerFiles.id });
	return gone.length > 0;
}
