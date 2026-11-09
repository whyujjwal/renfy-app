/**
 * Hosted file access fails closed (Renfy final review, finding 8): before
 * any composition root installs a policy, a hosted process may read only
 * inside its own HOME. A personal machine stays open as before.
 */
import assert from "node:assert/strict";
import * as os from "node:os";
import { describe, it } from "node:test";

const { fileAccessPolicy, guardSourcePath, resolvePolicy } = await import("../src/agent/tools/file-access.ts");

describe("file access default", () => {
	it("is open on a personal machine until a policy is installed", () => {
		delete process.env.RENFY_HOSTED;
		assert.deepEqual(fileAccessPolicy(), { restricted: false, folders: [] });
	});

	it("is the person's own HOME when hosted, even if no policy was installed", () => {
		process.env.RENFY_HOSTED = "1";
		try {
			assert.deepEqual(fileAccessPolicy(), { restricted: true, folders: [os.homedir()] });
			assert.throws(() => guardSourcePath("/etc/hosts", resolvePolicy()), /outside the allowed folders/);
		} finally {
			delete process.env.RENFY_HOSTED;
		}
	});
});
