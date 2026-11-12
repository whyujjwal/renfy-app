/** Tiny real files for the upload tests, built in code so no binary sits in the repo. */
import { deflateSync } from "node:zlib";

function crc32(buf: Buffer): number {
	let c = ~0;
	for (const b of buf) {
		c ^= b;
		for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
	}
	return ~c >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
	const len = Buffer.alloc(4);
	len.writeUInt32BE(data.length);
	const body = Buffer.concat([Buffer.from(type), data]);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(body));
	return Buffer.concat([len, body, crc]);
}

/** A solid-colour PNG of the given size. */
export function png(width = 4, height = 3): Buffer {
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0);
	ihdr.writeUInt32BE(height, 4);
	ihdr[8] = 8;
	ihdr[9] = 2;
	const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x80)]);
	const raw = Buffer.concat(Array.from({ length: height }, () => row));
	return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

/** Just enough of a JPEG for its size to be read. */
export function jpeg(width = 6, height = 5): Buffer {
	const sof = Buffer.from([0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0]);
	return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0]), sof, Buffer.from([0xff, 0xd9])]);
}

export function gif(width = 7, height = 2): Buffer {
	const head = Buffer.from("GIF89a");
	const dims = Buffer.alloc(4);
	dims.writeUInt16LE(width, 0);
	dims.writeUInt16LE(height, 2);
	return Buffer.concat([head, dims, Buffer.from([0, 0, 0, 0x3b])]);
}

/** A one-pixel-ish lossy WebP header (VP8X) with a size. */
export function webp(width = 8, height = 8): Buffer {
	const vp8x = Buffer.alloc(10);
	vp8x.writeUIntLE(width - 1, 4, 3);
	vp8x.writeUIntLE(height - 1, 7, 3);
	const body = Buffer.concat([Buffer.from("WEBP"), Buffer.from("VP8X"), Buffer.from([10, 0, 0, 0]), vp8x]);
	const size = Buffer.alloc(4);
	size.writeUInt32LE(body.length);
	return Buffer.concat([Buffer.from("RIFF"), size, body]);
}

/** A real PDF, one page per string, each holding that text. */
export function pdf(pages: string[]): Buffer {
	const objs: string[] = [];
	const kids: number[] = [];
	// 1 catalog, 2 pages, 3 font, then a page and a content stream per page.
	objs.push("<< /Type /Catalog /Pages 2 0 R >>");
	objs.push("PLACEHOLDER");
	objs.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
	pages.forEach((text, i) => {
		const pageNo = 4 + i * 2;
		kids.push(pageNo);
		objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageNo + 1} 0 R >>`);
		const stream = `BT /F1 14 Tf 20 100 Td (${text.replace(/[()\\]/g, "")}) Tj ET`;
		objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
	});
	objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${pages.length} >>`;
	let out = "%PDF-1.4\n";
	const offsets: number[] = [];
	objs.forEach((o, i) => {
		offsets.push(out.length);
		out += `${i + 1} 0 obj\n${o}\nendobj\n`;
	});
	const xref = out.length;
	out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
	out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
	return Buffer.from(out, "latin1");
}

/** A multipart upload body for the test app. */
export function upload(name: string, bytes: Buffer, type = "application/octet-stream"): { body: FormData } {
	const form = new FormData();
	form.set("file", new File([new Uint8Array(bytes)], name, { type }));
	return { body: form };
}
