import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { BlockedAddressError, guardedFetch, isPublicAddress, assertPublicUrl } from "../src/services/models/outbound.ts";

describe("isPublicAddress", () => {
	it("refuses private, loopback, link-local and metadata addresses", () => {
		for (const a of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fe80::1", "fc00::1", "::ffff:127.0.0.1", "::ffff:169.254.169.254"]) {
			expect(isPublicAddress(a), a).toBe(false);
		}
	});
	it("allows public addresses", () => {
		for (const a of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"]) expect(isPublicAddress(a), a).toBe(true);
	});
});

describe("assertPublicUrl", () => {
	it("refuses address literals, localhost names and odd schemes before any request", async () => {
		await expect(assertPublicUrl("http://127.0.0.1:8080/v1")).rejects.toBeInstanceOf(BlockedAddressError);
		await expect(assertPublicUrl("http://169.254.169.254/latest/meta-data")).rejects.toBeInstanceOf(BlockedAddressError);
		await expect(assertPublicUrl("http://[::1]/")).rejects.toBeInstanceOf(BlockedAddressError);
		await expect(assertPublicUrl("http://2130706433/")).rejects.toBeInstanceOf(BlockedAddressError);
		await expect(assertPublicUrl("http://localhost:11434/v1")).rejects.toBeInstanceOf(BlockedAddressError);
		await expect(assertPublicUrl("file:///etc/passwd")).rejects.toThrow(/http/i);
		await expect(assertPublicUrl("https://user:pw@example.com/v1")).rejects.toThrow(/sign-in details/i);
	});
	it("refuses a name that resolves to a private address", async () => {
		await expect(assertPublicUrl("https://rebind.example/v1", { lookup: async () => ["10.0.0.5"] })).rejects.toBeInstanceOf(BlockedAddressError);
		await expect(assertPublicUrl("https://mixed.example/v1", { lookup: async () => ["8.8.8.8", "192.168.0.9"] })).rejects.toBeInstanceOf(BlockedAddressError);
		await expect(assertPublicUrl("https://ok.example/v1", { lookup: async () => ["8.8.8.8"] })).resolves.toBeInstanceOf(URL);
	});
});

describe("guardedFetch", () => {
	let server: Server | undefined;
	afterEach(() => new Promise<void>((r) => (server ? server.close(() => r()) : r())));

	async function listen(handler: Parameters<typeof createServer>[1]): Promise<string> {
		server = createServer(handler);
		await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
		return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	}

	it("refuses to connect to loopback with the real rule", async () => {
		const base = await listen((_req, res) => res.end("secret"));
		await expect(guardedFetch(`${base}/x`)).rejects.toBeInstanceOf(BlockedAddressError);
	});

	it("fetches when the rule lets the address through, and returns the body", async () => {
		const base = await listen((_req, res) => res.end("hello"));
		const res = await guardedFetch(`${base}/x`, {}, { isAllowed: (a) => a === "127.0.0.1" });
		expect(res.status).toBe(200);
		expect(await res.text()).toBe("hello");
	});

	it("checks the address again after a redirect", async () => {
		const base = await listen((req, res) => {
			if (req.url === "/start") {
				res.writeHead(302, { location: "http://169.254.169.254/latest/meta-data" });
				res.end();
			} else res.end("never");
		});
		await expect(guardedFetch(`${base}/start`, {}, { isAllowed: (a) => a === "127.0.0.1", followRedirects: true })).rejects.toBeInstanceOf(BlockedAddressError);
	});

	it("follows a redirect to an allowed address when asked, and refuses redirects otherwise", async () => {
		const base = await listen((req, res) => {
			if (req.url === "/start") {
				res.writeHead(302, { location: "/end" });
				res.end();
			} else res.end("landed");
		});
		const opts = { isAllowed: (a: string) => a === "127.0.0.1" };
		const followed = await guardedFetch(`${base}/start`, {}, { ...opts, followRedirects: true });
		expect(await followed.text()).toBe("landed");
		await expect(guardedFetch(`${base}/start`, {}, opts)).rejects.toThrow(/redirect/i);
	});

	it("streams a response body", async () => {
		const base = await listen((_req, res) => {
			res.write("a");
			setTimeout(() => res.end("b"), 10);
		});
		const res = await guardedFetch(base, {}, { isAllowed: () => true });
		const reader = res.body!.getReader();
		const parts: string[] = [];
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			parts.push(Buffer.from(value).toString());
		}
		expect(parts.join("")).toBe("ab");
	});
});
