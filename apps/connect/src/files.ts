/** Owner-only files. Sign-ins and the pairing token live here and nowhere else. */
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { randomUUID } from "node:crypto";

export async function writePrivateJson(file: string, value: unknown): Promise<void> {
	const dir = path.dirname(file);
	await fs.mkdir(dir, { recursive: true, mode: 0o700 });
	if (process.platform !== "win32") await fs.chmod(dir, 0o700).catch(() => {});
	const temp = `${file}.${randomUUID()}.tmp`;
	const handle = await fs.open(temp, "wx", 0o600);
	try {
		await handle.writeFile(`${JSON.stringify(value)}\n`);
		await handle.sync();
	} finally {
		await handle.close();
	}
	try {
		await fs.rename(temp, file);
	} catch (e) {
		await fs.unlink(temp).catch(() => {});
		throw e;
	}
	if (process.platform !== "win32") await fs.chmod(file, 0o600);
}

/** Null when the file is not there. A file others can read is tightened to owner-only first. */
export async function readPrivateJson<T = unknown>(file: string): Promise<T | null> {
	try {
		if (process.platform !== "win32") {
			const st = await fs.stat(file);
			if ((st.mode & 0o077) !== 0) await fs.chmod(file, 0o600);
		}
		return JSON.parse(await fs.readFile(file, "utf8")) as T;
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
		throw new Error(`Could not read ${file}. Delete it and sign in again.`);
	}
}

export async function removeFile(file: string): Promise<void> {
	await fs.unlink(file).catch((e: NodeJS.ErrnoException) => {
		if (e.code !== "ENOENT") throw e;
	});
}
