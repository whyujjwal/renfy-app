/**
 * "My computer" as a saved connection. One row per learner stands for all their paired computers, so the
 * Strong and Cheap slots, a chat's own model, the foreign keys and deleting a learner all work as they do
 * for a keyed provider. The row has no key and no address. Its `models` are `<connectProvider>/<modelId>`,
 * the union of what the learner's computers reported. A model on a computer that is offline stays listed,
 * so it can still be picked; the pickers say the computer is offline.
 */
import { and, asc, eq, isNull } from "drizzle-orm";
import { COMPUTER_LABEL, COMPUTER_PROVIDER, computerConnectionId } from "@renfy/core/connections";
import type { ConnectProviderReport } from "@renfy/core/connect";
import { connectDevices, modelConnections, type Db } from "@renfy/db";

/** The model ids a set of reports offers, in a fixed order. */
export function computerModelIds(reports: ConnectProviderReport[][]): string[] {
	const ids = new Set<string>();
	for (const providers of reports) for (const p of providers) for (const m of p.models) ids.add(`${p.id}/${m.id}`);
	return [...ids].sort();
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Makes the learner's My computer row match their paired computers: created with the first computer,
 * written only when its set of models changes, emptied when the last one is removed.
 */
export async function syncComputerConnection(db: Db, userId: string, now: Date): Promise<void> {
	const devices = await db
		.select({ providers: connectDevices.providers })
		.from(connectDevices)
		.where(and(eq(connectDevices.userId, userId), isNull(connectDevices.revokedAt)))
		.orderBy(asc(connectDevices.createdAt));
	const id = computerConnectionId(userId);
	const [row] = await db.select({ models: modelConnections.models }).from(modelConnections).where(eq(modelConnections.id, id)).limit(1);
	if (!row && devices.length === 0) return;
	const models = computerModelIds(devices.map((d) => d.providers as ConnectProviderReport[]));
	if (!row) {
		await db
			.insert(modelConnections)
			.values({ id, userId, provider: COMPUTER_PROVIDER, label: COMPUTER_LABEL, baseUrl: "", ciphertext: "", iv: "", tag: "", last4: "", models, createdAt: now, updatedAt: now })
			.onConflictDoNothing();
		return;
	}
	if (!same(row.models, models)) await db.update(modelConnections).set({ models, updatedAt: now }).where(eq(modelConnections.id, id));
}
