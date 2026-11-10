/**
 * The per-person spend ledger: one JSON line per model call, appended by the
 * person's Renfy and read by the gateway. It lives beside (not inside) the
 * person's data and home folders, so deleting chats or jobs cannot erase it.
 * Dollars are frozen at write time. Node built-ins only.
 */
import * as fs from "node:fs";
import * as path from "node:path";

export interface LedgerLine {
	/** One id per model call; a repeated id is counted once. */
	id: string;
	at: string;
	kind: string;
	model: string;
	usd: number;
	/** The call could not be priced, so a fixed charge was used. */
	estimated?: boolean;
	tokens?: Record<string, number | undefined>;
}

export function appendLedger(file: string, line: LedgerLine): void {
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.appendFileSync(file, `${JSON.stringify(line)}\n`, { mode: 0o600 });
}

/** Every readable line, once per id. A torn or garbled line is skipped. */
export function readLedger(file: string): LedgerLine[] {
	let text: string;
	try {
		text = fs.readFileSync(file, "utf8");
	} catch {
		return [];
	}
	const seen = new Set<string>();
	const lines: LedgerLine[] = [];
	for (const raw of text.split("\n")) {
		if (!raw.trim()) continue;
		try {
			const line = JSON.parse(raw) as LedgerLine;
			if (typeof line.id !== "string" || typeof line.usd !== "number" || !Number.isFinite(line.usd) || line.usd < 0 || Number.isNaN(Date.parse(line.at))) continue;
			if (seen.has(line.id)) continue;
			seen.add(line.id);
			lines.push(line);
		} catch {
			// a half-written last line
		}
	}
	return lines;
}

/** Dollars spent in [startMs, endMs). */
export function sumLedger(lines: readonly LedgerLine[], startMs: number, endMs = Number.POSITIVE_INFINITY): number {
	let total = 0;
	for (const l of lines) {
		const t = Date.parse(l.at);
		if (t >= startMs && t < endMs) total += l.usd;
	}
	return total;
}
