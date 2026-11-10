/** The gateway runs as plain `node hosting/gateway.ts`: every hosting file must load with Node's strip-only TypeScript. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dir = path.join(process.cwd(), "hosting");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".ts")).sort();
const SCRIPT = `for (const f of process.argv.slice(1)) await import(f); console.log("ok");`;
const run = (flags: string[]) => spawnSync(process.execPath, [...flags, "--input-type=module", "-e", SCRIPT, ...files.map((f) => path.join(dir, f))], { encoding: "utf8", env: { ...process.env, NODE_ENV: "test" } });

// Does this Node strip types at all (by default or with the flag)?
const probeDir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-strip-"));
const probeFile = path.join(probeDir, "probe.ts");
fs.writeFileSync(probeFile, "const x: number = 1;\nconsole.log(x);\n");
const probe = (flags: string[]) => spawnSync(process.execPath, [...flags, probeFile], { encoding: "utf8" });
const flags = probe([]).status === 0 ? [] : probe(["--experimental-strip-types"]).status === 0 ? ["--experimental-strip-types"] : null;

after(() => fs.rmSync(probeDir, { recursive: true, force: true }));

describe("hosting/*.ts under plain Node type stripping", () => {
	it("finds the hosting files", () => assert.ok(files.includes("gateway.ts")));
	it("loads every file without starting a server", { skip: flags === null ? "this Node cannot strip TypeScript types" : false }, () => {
		const r = run(flags ?? []);
		assert.equal(r.status, 0, r.stderr);
		assert.match(r.stdout, /ok/);
	});
});
