/**
 * Passwords for the hosting gateway: scrypt, compared in constant time.
 * Node built-ins only, and erasable TypeScript only (this file runs under
 * Node's native type stripping).
 */
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const N = 16384;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
export const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_LENGTH = 200;

function derive(password: string, salt: Buffer, n: number, r: number, p: number, length: number): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		scrypt(password.normalize("NFKC"), salt, length, { N: n, r, p, maxmem: 128 * n * r * 2 }, (err, key) => {
			if (err) reject(err);
			else resolve(key);
		});
	});
}

/** `scrypt$16384$8$1$<salt base64>$<hash base64>` */
export async function hashPassword(password: string): Promise<string> {
	const salt = randomBytes(SALT_LENGTH);
	const hash = await derive(password, salt, N, R, P, KEY_LENGTH);
	return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPasswordHash(password: string, stored: string): Promise<boolean> {
	const parts = stored.split("$");
	if (parts.length !== 6 || parts[0] !== "scrypt") return false;
	const [, nText, rText, pText, saltText, hashText] = parts;
	const n = Number(nText);
	const r = Number(rText);
	const p = Number(pText);
	if (![n, r, p].every((v) => Number.isInteger(v) && v > 0) || n > 1 << 20 || r > 32 || p > 16) return false;
	const salt = Buffer.from(saltText ?? "", "base64");
	const expected = Buffer.from(hashText ?? "", "base64");
	if (salt.length === 0 || expected.length === 0) return false;
	try {
		const actual = await derive(password, salt, n, r, p, expected.length);
		return actual.length === expected.length && timingSafeEqual(actual, expected);
	} catch {
		return false;
	}
}

/** A plain sentence saying what is wrong, or null when the password is fine. */
export function passwordProblem(password: string): string | null {
	if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
	if (password.length > MAX_PASSWORD_LENGTH) return `Use at most ${MAX_PASSWORD_LENGTH} characters.`;
	return null;
}
