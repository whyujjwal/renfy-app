/**
 * Who runs Renfy, for the terms and privacy pages. These are facts only the owner knows, so they come
 * from the environment, and the pages stay unpublished until the two that matter are set:
 *
 *   LEGAL_OPERATOR  the person or company that runs this Renfy ("Example Learning Ltd")
 *   LEGAL_CONTACT   an email address people can write to
 *   LEGAL_LAW       optional: whose law governs the terms ("England and Wales")
 *   LEGAL_HOSTING   optional: where the servers are ("Google Cloud, in Belgium")
 *   LEGAL_MIN_AGE   optional: the youngest age allowed, 16 unless set
 */
export interface LegalFacts {
	operator: string;
	contact: string;
	law: string | null;
	hosting: string | null;
	minAge: number;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_MIN_AGE = 16;

/** Null until the owner has said who runs Renfy and how to reach them. */
export function legalFacts(env: Record<string, string | undefined> = process.env): LegalFacts | null {
	const operator = env.LEGAL_OPERATOR?.trim();
	const contact = env.LEGAL_CONTACT?.trim();
	if (!operator || !contact || !EMAIL.test(contact)) return null;
	const age = Number(env.LEGAL_MIN_AGE);
	return {
		operator,
		contact,
		law: env.LEGAL_LAW?.trim() || null,
		hosting: env.LEGAL_HOSTING?.trim() || null,
		minAge: Number.isInteger(age) && age >= 13 && age <= 21 ? age : DEFAULT_MIN_AGE,
	};
}
