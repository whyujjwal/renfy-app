import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";
import { appendLedger, readLedger, sumLedger } from "../hosting/ledger.ts";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-ledger-"));
const file = path.join(dir, "u", "usage.jsonl");
const line = (id: string, at: string, usd: number) => ({ id, at, kind: "turn", model: "anthropic:m", usd });

describe("spend ledger", () => {
	it("sums only the period asked for and counts a repeated id once", () => {
		appendLedger(file, line("a", "2026-11-05T00:00:00Z", 1.5));
		appendLedger(file, line("b", "2026-11-12T00:00:00Z", 2));
		appendLedger(file, line("b", "2026-11-12T00:00:00Z", 2));
		appendLedger(file, line("c", "2026-12-12T00:00:00Z", 4));
		const lines = readLedger(file);
		assert.equal(lines.length, 3);
		assert.equal(sumLedger(lines, Date.parse("2026-11-12T00:00:00Z"), Date.parse("2026-12-12T00:00:00Z")), 2);
		assert.equal(sumLedger(lines, 0), 7.5);
	});
	it("skips a torn last line and nonsense lines, and reads a missing file as empty", () => {
		fs.appendFileSync(file, '{"id":"d","at":"2026-11-13T00:00:00Z","usd":');
		fs.appendFileSync(file, '\n{"id":"e","at":"nope","usd":1}\n{"id":"f","at":"2026-11-13T00:00:00Z","usd":-5}\n');
		assert.equal(readLedger(file).length, 3);
		assert.deepEqual(readLedger(path.join(dir, "none.jsonl")), []);
	});
});
