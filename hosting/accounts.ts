/**
 * Accounts, invites and password-reset links for the hosting gateway, in one
 * JSON file (mode 0600, written atomically). Node built-ins only.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { anchorAfterChange, planOf, type Plan } from "./plans.ts";
import { hashPassword, verifyPasswordHash } from "./passwords.ts";

export type Role = "owner" | "member";

export interface User {
	id: string;
	/** Lowercased. */
	email: string;
	name: string;
	role: Role;
	passwordHash: string;
	createdAt: string;
	disabled?: boolean;
	epoch: number;
	lastActiveAt?: string;
	/** An IANA name such as Asia/Kolkata; the person's own Renfy runs in it so "today" is their today. */
	timeZone?: string;
	/** What the person may use. Missing on accounts from before plans existed: they become trial members (the owner unlimited) the first time this file is opened. */
	plan?: Plan;
	/** When the plan began: the trial's first day, or the monthly date the budget refills on. */
	planStartedAt?: string;
	/** The public address (`/@handle`): lowercase, unique, set by the person. */
	handle?: string;
	/** The owner has switched this person's public profile off. Only the owner can set it. */
	profileBlocked?: boolean;
}

export interface Invite {
	code: string;
	createdBy: string;
	note?: string;
	createdAt: string;
	expiresAt: string;
	usedAt?: string;
	usedBy?: string;
}

interface ResetRecord {
	/** sha256 of the token; the token itself is never stored. */
	hash: string;
	userId: string;
	expiresAt: string;
}

interface Db {
	version: 1;
	users: User[];
	invites: Invite[];
	resets: ResetRecord[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
/** A hash to compare against when the email is unknown, so timing does not reveal who has an account. */
const DUMMY_HASH_PROMISE = hashPassword("renfy-dummy-password");

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** Names the app or the gateway uses for its own pages, so nobody can take them as an address. */
export const RESERVED_HANDLES: readonly string[] = [
	"api", "auth", "hosting-api", "healthz", "settings", "admin", "renfy", "tracks", "profile", "progress", "notebook", "graph", "welcome",
	"chat", "chats", "courses", "course", "new", "import", "me", "about", "help", "support", "www", "_next", "static",
];
const HANDLE_SHAPE = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/;
const HANDLE_BAD_SHAPE = "Use 3 to 30 letters, numbers or hyphens.";
const HANDLE_UNAVAILABLE = "That address isn't available.";

/** Lowercases and trims, then checks the shape and the reserved list. A handle is never a path piece. */
export function checkHandle(raw: string): { ok: true; handle: string } | { ok: false; error: string } {
	const handle = String(raw).trim().toLowerCase();
	if (!HANDLE_SHAPE.test(handle)) return { ok: false, error: HANDLE_BAD_SHAPE };
	if (RESERVED_HANDLES.includes(handle)) return { ok: false, error: HANDLE_UNAVAILABLE };
	return { ok: true, handle };
}

export function normalizeEmail(email: string): string {
	return email.trim().toLowerCase();
}

function unreadable(file: string, why: string): Error {
	return new Error(`Renfy could not read the accounts file at ${file} (${why}). Nothing was changed. Restore the file from your backup, then start Renfy again.`);
}

export function openAccounts(file: string, options: { defaultPlan?: Plan; now?: () => Date } = {}) {
	const now = options.now ?? (() => new Date());
	const defaultPlan = options.defaultPlan ?? "trial";
	let db: Db = { version: 1, users: [], invites: [], resets: [] };
	let text: string | undefined;
	try {
		text = fs.readFileSync(file, "utf8");
	} catch (err) {
		// Only a missing file means a first run. Anything else (permissions, a folder in the way) must not look like an empty install.
		if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw unreadable(file, (err as Error).message);
	}
	if (text !== undefined) {
		let parsed: Partial<Db> | null = null;
		try {
			parsed = JSON.parse(text) as Partial<Db> | null;
		} catch (err) {
			throw unreadable(file, (err as Error).message);
		}
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw unreadable(file, "it does not hold an accounts list");
		db = {
			version: 1,
			users: Array.isArray(parsed.users) ? parsed.users : [],
			invites: Array.isArray(parsed.invites) ? parsed.invites : [],
			resets: Array.isArray(parsed.resets) ? parsed.resets : [],
		};
	}

	// Accounts from before plans: members start a trial now, the owner is unlimited.
	if (db.users.some((u) => !u.plan)) {
		for (const u of db.users) {
			if (u.plan) continue;
			u.plan = u.role === "owner" ? "unlimited" : "trial";
			u.planStartedAt = u.role === "owner" ? u.createdAt : now().toISOString();
		}
		save();
	}

	function save(): void {
		fs.mkdirSync(path.dirname(file), { recursive: true });
		const tmp = `${file}.${process.pid}.tmp`;
		fs.writeFileSync(tmp, `${JSON.stringify(db, null, 2)}\n`, { mode: 0o600 });
		fs.renameSync(tmp, file);
	}

	const byId = (id: string) => db.users.find((u) => u.id === id);
	const byEmail = (email: string) => {
		const e = normalizeEmail(email);
		return db.users.find((u) => u.email === e);
	};

	async function createUser(input: { email: string; name: string; password: string; role: Role }): Promise<User> {
		const email = normalizeEmail(input.email);
		if (byEmail(email)) throw new Error("That email already has an account.");
		const passwordHash = await hashPassword(input.password);
		// Hashing is slow; look again in case someone else got in meanwhile.
		if (byEmail(email)) throw new Error("That email already has an account.");
		const user: User = {
			id: randomUUID().replace(/-/g, ""),
			email,
			name: input.name.trim(),
			role: input.role,
			passwordHash,
			createdAt: new Date().toISOString(),
			epoch: 0,
			plan: input.role === "owner" ? "unlimited" : defaultPlan,
			planStartedAt: now().toISOString(),
		};
		db.users.push(user);
		save();
		return user;
	}

	async function authenticate(email: string, password: string): Promise<User | null> {
		const user = byEmail(email);
		if (!user) {
			await verifyPasswordHash(password, await DUMMY_HASH_PROMISE);
			return null;
		}
		const ok = await verifyPasswordHash(password, user.passwordHash);
		if (!ok || user.disabled) return null;
		return user;
	}

	function update(id: string, change: (u: User) => void): User | undefined {
		const user = byId(id);
		if (!user) return undefined;
		change(user);
		save();
		return user;
	}

	const byHandle = (handle: string) => {
		const h = handle.trim().toLowerCase();
		return h ? db.users.find((u) => u.handle === h) : undefined;
	};

	return {
		createUser,
		authenticate,
		byId,
		byEmail,
		list: (): User[] => [...db.users],
		setName: (id: string, name: string) => update(id, (u) => void (u.name = name.trim())),
		/** Changing a password also signs the person out everywhere else (epoch goes up). */
		async setPassword(id: string, password: string): Promise<User | undefined> {
			const passwordHash = await hashPassword(password);
			return update(id, (u) => {
				u.passwordHash = passwordHash;
				u.epoch += 1;
			});
		},
		/** The owner moves someone between plans. Steady and Daily keep the refill date; anything else starts a new period now. */
		setPlan: (id: string, plan: Plan) =>
			update(id, (u) => {
				const from = planOf(u.plan);
				const at = now().toISOString();
				u.planStartedAt = anchorAfterChange(from, plan, u.planStartedAt ?? at, at);
				u.plan = plan;
			}),
		/** Claims an address for this person; their old one is free again at once. */
		setHandle(id: string, raw: string): { ok: true; user: User } | { ok: false; error: string } {
			const checked = checkHandle(raw);
			if (!checked.ok) return checked;
			const user = byId(id);
			const owner = byHandle(checked.handle);
			if (!user || (owner && owner.id !== id)) return { ok: false, error: HANDLE_UNAVAILABLE };
			user.handle = checked.handle;
			save();
			return { ok: true, user };
		},
		userByHandle: (handle: string): User | null => byHandle(handle) ?? null,
		setProfileBlocked: (id: string, blocked: boolean): User | null =>
			update(id, (u) => {
				if (blocked) u.profileBlocked = true;
				else delete u.profileBlocked;
			}) ?? null,
		setTimeZone: (id: string, timeZone: string) => update(id, (u) => void (u.timeZone = timeZone)),
		bumpEpoch: (id: string) => update(id, (u) => void (u.epoch += 1)),
		setDisabled: (id: string, disabled: boolean) =>
			update(id, (u) => {
				if (disabled) u.disabled = true;
				else delete u.disabled;
				u.epoch += 1;
			}),
		remove(id: string): boolean {
			const before = db.users.length;
			db.users = db.users.filter((u) => u.id !== id);
			db.resets = db.resets.filter((r) => r.userId !== id);
			if (db.users.length === before) return false;
			save();
			return true;
		},
		touch(id: string): void {
			update(id, (u) => void (u.lastActiveAt = new Date().toISOString()));
		},

		createInvite(input: { createdBy: string; note?: string; days?: number }): Invite {
			const now = Date.now();
			const note = input.note?.trim();
			const invite: Invite = {
				code: randomBytes(18).toString("base64url"),
				createdBy: input.createdBy,
				...(note ? { note } : {}),
				createdAt: new Date(now).toISOString(),
				expiresAt: new Date(now + (input.days ?? 14) * DAY_MS).toISOString(),
			};
			db.invites.push(invite);
			save();
			return invite;
		},
		invites: (): Invite[] => [...db.invites].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
		revokeInvite(code: string): boolean {
			const before = db.invites.length;
			db.invites = db.invites.filter((i) => i.code !== code);
			if (db.invites.length === before) return false;
			save();
			return true;
		},
		inviteUsable(code: string, now: number = Date.now()): boolean {
			const invite = db.invites.find((i) => i.code === code);
			return Boolean(invite && !invite.usedAt && Date.parse(invite.expiresAt) > now);
		},
		useInvite(code: string, userId: string, now: number = Date.now()): boolean {
			const invite = db.invites.find((i) => i.code === code);
			if (!invite || invite.usedAt || Date.parse(invite.expiresAt) <= now) return false;
			invite.usedAt = new Date(now).toISOString();
			invite.usedBy = userId;
			save();
			return true;
		},

		/** Returns the link token. Only its sha256 is stored, and older links for the same person stop working. */
		createReset(userId: string, hours = 24): string {
			const token = randomBytes(32).toString("base64url");
			db.resets = db.resets.filter((r) => r.userId !== userId && Date.parse(r.expiresAt) > Date.now());
			db.resets.push({ hash: sha256(token), userId, expiresAt: new Date(Date.now() + hours * HOUR_MS).toISOString() });
			save();
			return token;
		},
		resetUsable(token: string, now: number = Date.now()): boolean {
			const hash = sha256(token);
			return db.resets.some((r) => r.hash === hash && Date.parse(r.expiresAt) > now);
		},
		consumeReset(token: string, now: number = Date.now()): string | null {
			const hash = sha256(token);
			const record = db.resets.find((r) => r.hash === hash);
			if (!record) return null;
			db.resets = db.resets.filter((r) => r !== record);
			save();
			return Date.parse(record.expiresAt) > now ? record.userId : null;
		},
	};
}

export type Accounts = ReturnType<typeof openAccounts>;
