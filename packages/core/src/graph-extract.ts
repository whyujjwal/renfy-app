/**
 * Pulling ideas and arguments out of a session or a set of notes. Ported from LearnHarness
 * (AGPL-3.0): src/agent/subagents/extraction.ts, src/core/coverage.ts and
 * src/core/proposition-candidates.ts, with the model calls left out. This file is the part that
 * needs no network: the prompts, the shapes the model must submit, the checks on what it
 * submitted, what has already been folded in, and the search for ideas the graph already has.
 *
 * Three stages, as in the old app:
 *   1. The extractor reads the source and submits ideas and chains.
 *   2. The auditor sees only the new ideas, with the best matches from the graph, and says which
 *      of them are ideas the graph already has.
 *   3. The merger (graph.ts) applies both, with no model involved.
 */
import type { AuditVerdicts, ExtractedChain, ExtractedProposition, GraphNode, GraphState, SessionFindings } from "./graph.ts";
import { formatChainLine, namesOf } from "./graph.ts";

// ------------------------------------------------------------------ settings

/** Fewest tokens of unread tutor prose that may start an extraction. Below this a run costs more than it finds. */
export const EXTRACTION_TOKENS_FLOOR = 500;
export const EXTRACTION_TOKENS_DEFAULT = 4096;
/** The sizes the learner can choose, in tokens. Shown as words. */
export const EXTRACTION_TOKEN_CHOICES = [500, 1500, 4096, 8192] as const;

export interface GraphSettings {
	/** Pull ideas out of sessions and notes. Off means no model work for the graph at all. */
	enabled: boolean;
	/** Let the tutor read the graph (the prober and the practitioner). */
	graphTools: boolean;
	/** How much unread tutor prose in a session starts an extraction, in tokens. */
	extractionTokens: number;
}

/** Read anything into valid settings: missing means the default, a wrong type means the default, too small means the floor. */
export function sanitizeGraphSettings(raw: unknown): GraphSettings {
	const r = (raw ?? {}) as Record<string, unknown>;
	const tokens = typeof r.extractionTokens === "number" && Number.isFinite(r.extractionTokens) ? Math.floor(r.extractionTokens) : EXTRACTION_TOKENS_DEFAULT;
	return {
		enabled: typeof r.enabled === "boolean" ? r.enabled : true,
		graphTools: typeof r.graphTools === "boolean" ? r.graphTools : true,
		extractionTokens: Math.max(EXTRACTION_TOKENS_FLOOR, tokens),
	};
}

/** About how many words a token budget is, for the words on screen. A token is about four characters; a word about five and a bit. */
export function approxWords(tokens: number): number {
	return Math.round((tokens * 0.75) / 100) * 100;
}

// ------------------------------------------------------------------ what the extractor sees

/** The part of a stored message that coverage needs. */
export interface CoverageMessage {
	id: string;
	role: "user" | "assistant";
	content: ReadonlyArray<{ type: string; text?: unknown; [k: string]: unknown }>;
}

/**
 * The lines of one message the extractor reads: the tutor's prose, one line per text block,
 * labelled with the message id so an idea can say where it came from. Learner messages, tool
 * calls and tool results give nothing, so answering a quiz opens nothing.
 */
export function messageViewLines(message: CoverageMessage): string[] {
	if (message.role !== "assistant") return [];
	const lines: string[] = [];
	for (const b of message.content) {
		if (b.type !== "text") continue;
		const text = typeof b.text === "string" ? b.text.trim() : "";
		if (text) lines.push(`TEACHER [${message.id}] ${text}`);
	}
	return lines;
}

/** Tokens in some lines: a quarter of the characters, rounded up. */
export const viewTokens = (lines: readonly string[]): number => Math.ceil(lines.join("\n").length / 4);

export interface CoverageSlot {
	message: CoverageMessage;
	/** A fingerprint of the message's view. It changes only when the prose does. */
	fp: string;
	tokens: number;
	lines: string[];
}

/**
 * Which messages have been folded in, and which have not. `hash` fingerprints a string (the
 * server uses SHA-256). A message with no view lines is invisible: it is neither covered nor
 * uncovered. `uncovered` holds indexes into `slots`.
 */
export function coverageOf(messages: readonly CoverageMessage[], covered: ReadonlyArray<{ fp: string }>, hash: (text: string) => string) {
	const done = new Set(covered.map((c) => c.fp));
	const slots: CoverageSlot[] = messages.map((message) => {
		const lines = messageViewLines(message);
		return { message, lines, tokens: viewTokens(lines), fp: hash(JSON.stringify([message.role, lines])) };
	});
	const uncovered: number[] = [];
	let coveredTokens = 0;
	let uncoveredTokens = 0;
	let visible = 0;
	slots.forEach((slot, i) => {
		if (slot.tokens === 0) return;
		visible++;
		if (done.has(slot.fp)) coveredTokens += slot.tokens;
		else {
			uncovered.push(i);
			uncoveredTokens += slot.tokens;
		}
	});
	return { slots, uncovered, coveredTokens, uncoveredTokens, coveredCount: visible - uncovered.length, uncoveredCount: uncovered.length };
}

/** Group uncovered messages into runs of at most `budget` tokens, oldest first. A message is never split; one over budget rides alone. */
export function batchRuns(slots: readonly CoverageSlot[], uncovered: readonly number[], budget: number): CoverageSlot[][] {
	if (budget <= 0 || uncovered.length === 0) return [];
	const runs: CoverageSlot[][] = [];
	let current: CoverageSlot[] = [];
	let tokens = 0;
	for (const i of uncovered) {
		const slot = slots[i]!;
		if (current.length > 0 && tokens + slot.tokens > budget) {
			runs.push(current);
			current = [];
			tokens = 0;
		}
		current.push(slot);
		tokens += slot.tokens;
	}
	if (current.length > 0) runs.push(current);
	return runs;
}

/** Cut notes into stretches of at most `budget` tokens, whole lines only. A line over budget rides alone. */
export function chunkNotes(text: string, budget: number): string[] {
	if (text.trim().length === 0) return [];
	const out: string[] = [];
	let current = "";
	for (const line of text.split("\n")) {
		const candidate = current.length === 0 ? line : `${current}\n${line}`;
		if (current.length > 0 && Math.ceil(candidate.length / 4) > budget) {
			out.push(current);
			current = line;
		} else current = candidate;
	}
	if (current.trim().length > 0) out.push(current);
	return out;
}

// ------------------------------------------------------------------ the digest

/** What this source has already given the graph, so the next stretch builds on it. Empty when it has given nothing. */
export function sourceDigest(state: GraphState, sourceId: string): string {
	const names = namesOf(state.nodes);
	const ours = state.nodes.filter((n) => n.provenance.some((p) => p.chatId === sourceId));
	const chains = state.chains.filter((c) => c.provenance.some((p) => p.chatId === sourceId));
	if (ours.length === 0 && chains.length === 0) return "";
	const lines = ["THE GRAPH SO FAR. Everything already taken from this source (use these ids exactly):"];
	for (const n of ours) lines.push(`  ${n.id} | ${n.name} | ${n.statement.replace(/\s+/g, " ")}`);
	if (chains.length > 0) {
		lines.push("ARGUMENTS ALREADY RECORDED (build on these; do not repeat them):");
		for (const c of chains) lines.push(`  [${c.premises.join(" + ")} ⇒ ${c.conclusion}]  ${formatChainLine(c, names)}`);
	}
	return lines.join("\n");
}

// ------------------------------------------------------------------ prompts

const CORE = {
	entailment: `Each chain is premises that together lead to a conclusion. Only a real "this follows from that" earns a chain. Where the link is historical or narrative (who said what, how a talk is laid out), there is no chain: keep the pieces as bare ideas or leave them out. Foundations sit at the bottom and derived ideas above them; each chain shows how its conclusion follows from what is more basic.`,
	knowledge: `The graph holds true ideas about the world and nothing else. Never write anything about the learner, the tutor or this reading: not "the learner understands X" but X. A misconception goes in as its true correction. Each statement is one self-contained idea at full precision.`,
	standalone: `Every idea must make sense to someone who never saw this source. Do not lean on the source's own scaffolding (step numbers, labels). A claim that only matters as part of how the source is organised is not knowledge; leave it out.`,
	continuation: `When the input carries THE GRAPH SO FAR, you are continuing a source already partly read. Build on it. Refer to an existing idea by its id ("n_...") instead of writing it again, and prefer chains that rest on ideas already established. Do not derive a conclusion the graph already holds unless the route is really different.`,
	submission: `Submit with one submit_findings call: every new idea with a short name and a precise statement, and every chain as premises and a conclusion. A chain's premises and conclusion may be ids from this submission ("p1", "p2") or ids from THE GRAPH SO FAR, exactly as given. Premises in one chain are used together; independent arguments for the same conclusion are separate chains. An idea no argument uses goes in propositions alone. Always include both fields: use "chains": [] when the source makes no argument.`,
} as const;

function compose(preamble: string, goal: string, selection: string): string {
	return `${preamble}\n\n${goal}\n${CORE.entailment}\n\n${CORE.knowledge}\n\n${selection} ${CORE.standalone}\n\n${CORE.continuation}\n\n${CORE.submission}`;
}

export const SESSION_EXTRACTOR_PROMPT = `${compose(
	"You are the extraction step of a learning app. You read one stretch of a teaching session, shown as the tutor's prose in order, and report what it teaches, for the learner's own knowledge graph, building on everything already taken from this session.",
	`THE GOAL: find the core ideas of the session and show how they follow from the foundations. The session teaches by arguing: ideas worked out from other ideas. Report the core ideas, and the chains that derive them.`,
	`Take the ideas the subject rests on, what a good reference would teach, not every word said. An idea earns its place only when the session's arguments run through it. Examples, notation notes and repeats that no argument needs are not core ideas.`,
)}\n\nFor each new idea, copy the message id of the passage that most directly states or explains it into messageId. Copy it exactly from that passage's "TEACHER [id]" label.`;

export const NOTES_EXTRACTOR_PROMPT = compose(
	"You are the extraction step of a learning app. You read one stretch of a learner's own notes, in order, and report what they teach, for the learner's own knowledge graph, building on everything already taken from these notes.",
	`THE GOAL: bring the knowledge in these notes into the learner's graph. Notes may hold definitions, formulas, facts, arguments or outlines without being a whole lesson. Report the substantial ideas and the reasoning the notes support. A useful picture of this material is the goal, not a rebuild of the subject from its foundations.`,
	`Keep the meaningful definitions, formulas, claims and explanations, including ideas with no derivation. Use chains for reasoning the notes give, including direct inferences from what they state. A topic outline or a list of what depends on what is not a derivation. Where the notes only state an idea, record it as an idea and do not invent an argument for it. Keep enough detail to preserve the knowledge without turning the notes into a full course.`,
);

export const AUDITOR_PROMPT = `You match newly found ideas against ideas the graph already has. The extractor has already read the source; you do not check it. Your job is to spot ideas that are the same.

Your input has, for each new idea, up to five ranked candidates from the graph. For each new idea, decide whether its main point is already held by one of its candidates. Link paraphrases, compressions and different explanations of the same point. Otherwise leave the idea new. Sharing a subject is not a match.

A candidate's statement and its matched aliases both count as accepted knowledge. If an alias already says the new point, that is a match. Make a practical call, not a proof of logical equivalence. An idea with no match stays new; you do not need to prove that nothing in the graph matches.

Finish by calling submit_review with links. Each link has the new idea's id and the existing node's id as linkTo. Include only matches to candidates you were shown. Leave out ideas that stay new; use "links": [] when none match. A text reply does not submit anything. Do not restate the ideas or explain.`;

// ------------------------------------------------------------------ tool shapes (JSON Schema, for the model)

const propositionProperties = {
	id: { type: "string", description: 'A local id: "p1", "p2", ... Chains in this call refer to it.' },
	name: { type: "string", description: "A very short label, the term the subject itself uses, like a glossary headword. Not a sentence." },
	statement: { type: "string", description: "One true, self-contained idea at full precision. Never about the learner, the tutor or the reading." },
	aliases: { type: "array", items: { type: "string" }, description: "Other ways the source put the same idea, if any." },
};

const chainSchema = {
	type: "object",
	additionalProperties: false,
	properties: {
		premises: { type: "array", minItems: 1, items: { type: "string" }, description: "Ids used together that lead to the conclusion. Local ids, or ids from THE GRAPH SO FAR." },
		conclusion: { type: "string", description: "The id they lead to. A local id, or an id from THE GRAPH SO FAR." },
	},
	required: ["premises", "conclusion"],
};

export const SUBMIT_FINDINGS = "submit_findings";
export const SUBMIT_REVIEW = "submit_review";

/** The tool the extractor must call. Sessions add a messageId to every idea. */
export function submitFindingsTool(session: boolean) {
	return {
		name: SUBMIT_FINDINGS,
		description: session ? "Submit what this stretch of the session teaches." : "Submit what these notes teach.",
		input_schema: {
			type: "object",
			additionalProperties: false,
			properties: {
				propositions: {
					type: "array",
					description: "Only the new core ideas from this stretch. Ideas already in THE GRAPH SO FAR are referred to by id in chains, never written again.",
					items: {
						type: "object",
						additionalProperties: false,
						properties: session
							? { ...propositionProperties, messageId: { type: "string", description: 'The message id of the one passage that most directly states this idea, copied exactly from its "TEACHER [id]" label.' } }
							: propositionProperties,
						required: session ? ["id", "name", "statement", "messageId"] : ["id", "name", "statement"],
					},
				},
				chains: { type: "array", description: "Every argument this stretch makes. Pass [] when there is none; never leave the field out.", items: chainSchema },
			},
			required: ["propositions", "chains"],
		},
	};
}

export const submitReviewTool = {
	name: SUBMIT_REVIEW,
	description: "Submit which new ideas are ideas the graph already has. Links only.",
	input_schema: {
		type: "object",
		additionalProperties: false,
		properties: {
			links: {
				type: "array",
				description: 'Matches to existing nodes. An idea left out becomes a new node. Pass [] when none match.',
				items: {
					type: "object",
					additionalProperties: false,
					properties: {
						id: { type: "string", description: 'The new idea\'s id ("p1", ...).' },
						linkTo: { type: "string", description: "The id of the existing node this idea is." },
					},
					required: ["id", "linkTo"],
				},
			},
		},
		required: ["links"],
	},
};

// ------------------------------------------------------------------ checking what came back

/** A model sometimes sends an array as JSON text. Turn it back. */
function healArray(value: unknown): unknown {
	if (typeof value !== "string") return value;
	try {
		const parsed: unknown = JSON.parse(value);
		return Array.isArray(parsed) ? parsed : value;
	} catch {
		return value;
	}
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === "string" ? v : "");

export interface ParseOptions {
	/** Message ids of the stretch being read. Null for notes, which have none. */
	anchors: ReadonlySet<string> | null;
	/** Ids of nodes already in the graph, which chains may use. */
	existingIds: ReadonlySet<string>;
}

export type ParseResult<T> = { ok: true; findings: T } | { ok: false; error: string };

/**
 * Check what the extractor submitted. The error is written for the model, which gets it back as a
 * tool result and tries again, so it says what is wrong and how to fix it.
 */
export function parseFindings(input: unknown, opts: ParseOptions): ParseResult<SessionFindings> {
	if (!isRecord(input)) return { ok: false, error: "The submission must be an object with propositions and chains." };
	const rawProps = healArray(input.propositions);
	const rawChains = healArray(input.chains);
	if (!Array.isArray(rawProps)) return { ok: false, error: "propositions must be an array. Pass [] when there is nothing new." };
	if (!Array.isArray(rawChains)) return { ok: false, error: 'chains must be an array. Pass [] when the source makes no argument; never leave it out.' };

	const propositions: ExtractedProposition[] = [];
	for (const [i, p] of rawProps.entries()) {
		if (!isRecord(p)) return { ok: false, error: `propositions.${i} must be an object with id, name and statement.` };
		const id = text(p.id).trim();
		const name = text(p.name).trim();
		const statement = text(p.statement).trim();
		if (!id) return { ok: false, error: `propositions.${i} needs an id such as "p1".` };
		if (!name) return { ok: false, error: `propositions.${i} (${id}) needs a name: a few words, like a glossary headword.` };
		if (!statement) return { ok: false, error: `propositions.${i} (${id}) needs a statement.` };
		const aliasesRaw = healArray(p.aliases);
		const aliases = Array.isArray(aliasesRaw) ? aliasesRaw.filter((a): a is string => typeof a === "string") : [];
		const out: ExtractedProposition = { id, name, statement, aliases };
		if (opts.anchors) {
			const messageId = text(p.messageId).trim();
			if (!messageId) return { ok: false, error: `propositions: "${id}" is missing its messageId. Copy the id from the brackets of the passage (TEACHER [id]) that most directly states it.` };
			if (!opts.anchors.has(messageId)) return { ok: false, error: `propositions: "${id}" names messageId "${messageId}", which is not a passage of this stretch. Copy the id from one of this stretch's own TEACHER [id] labels.` };
			out.messageId = messageId;
		}
		propositions.push(out);
	}

	const local = new Set(propositions.map((p) => p.id));
	const chains: ExtractedChain[] = [];
	for (const [i, c] of rawChains.entries()) {
		if (!isRecord(c)) return { ok: false, error: `chains.${i} must be an object with premises and conclusion.` };
		const premisesRaw = healArray(c.premises);
		const premises = Array.isArray(premisesRaw) ? premisesRaw.filter((x): x is string => typeof x === "string") : [];
		const conclusion = text(c.conclusion).trim();
		if (premises.length === 0) return { ok: false, error: `chains.${i}: premises needs at least one id. An idea with no argument stays in propositions alone.` };
		if (!conclusion) return { ok: false, error: `chains.${i} needs a conclusion.` };
		const unknown = [...premises, conclusion].find((id) => !local.has(id) && !opts.existingIds.has(id));
		if (unknown !== undefined) return { ok: false, error: `chains.${i}: "${unknown}" is neither an id you submitted nor an id from THE GRAPH SO FAR. Every premise and conclusion must be one of those.` };
		if (premises.includes(conclusion)) return { ok: false, error: `chains.${i}: a conclusion cannot be its own premise.` };
		chains.push({ premises, conclusion });
	}
	return { ok: true, findings: { propositions, chains } };
}

/** Read the auditor's answer. A link survives only if both ends were shown to it. A bad answer gives no links. */
export function parseVerdicts(input: unknown, findingIds: ReadonlySet<string>, nodeIds: ReadonlySet<string>): AuditVerdicts {
	if (!isRecord(input)) return { links: [] };
	const raw = healArray(input.links);
	if (!Array.isArray(raw)) return { links: [] };
	const seen = new Set<string>();
	const links: AuditVerdicts["links"] = [];
	for (const l of raw) {
		if (!isRecord(l)) continue;
		const id = text(l.id).trim();
		const linkTo = text(l.linkTo).trim();
		if (!findingIds.has(id) || !nodeIds.has(linkTo) || seen.has(id)) continue;
		seen.add(id);
		links.push({ id, linkTo });
	}
	return { links };
}

// ------------------------------------------------------------------ candidates

export interface Candidate {
	id: string;
	name: string;
	statement: string;
	matchedAliases: string[];
	sessions: string[];
}

/** Candidates shown to the auditor for each new idea. */
export const CANDIDATE_PAGE_SIZE = 5;

const STOP_WORDS = new Set(
	(
		"a an the and or of to in on at by for from with as is are was were be been being it its this that these those which who whose their them they we our you your " +
		"can could may might must will would should has have had does do did such than then when where each every any all also into through"
	).split(" "),
);

function words(value: string): string[] {
	return (value.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => !STOP_WORDS.has(w));
}

interface Indexed {
	terms: Map<string, number>;
	length: number;
	alias?: string;
}

function indexText(value: string, alias?: string): Indexed {
	const tokens = words(value);
	const terms = new Map<string, number>();
	for (const t of tokens) terms.set(t, (terms.get(t) ?? 0) + 1);
	return { terms, length: tokens.length, alias };
}

export type CandidateSearch = (proposition: Pick<ExtractedProposition, "name" | "statement" | "aliases">) => Array<{ node: GraphNode; score: number; matchedAlias?: string }>;

/**
 * Word-overlap search over the graph (BM25, k1 1.2, b 0.75). It ranks; it never decides. Each
 * wording of a node is scored on its own, so a node is not marked down for having many aliases.
 */
export function createCandidateSearch(nodes: readonly GraphNode[]): CandidateSearch {
	const indexed = nodes.map((node) => ({
		node,
		texts: [indexText(`${node.name} ${node.statement}`), ...[...new Set(node.aliases)].filter((a) => a !== node.statement).map((a) => indexText(`${node.name} ${a}`, a))],
	}));
	const frequency = new Map<string, number>();
	let totalLength = 0;
	let textCount = 0;
	for (const entry of indexed) {
		const seen = new Set<string>();
		for (const t of entry.texts) {
			totalLength += t.length;
			textCount++;
			for (const term of t.terms.keys()) seen.add(term);
		}
		for (const term of seen) frequency.set(term, (frequency.get(term) ?? 0) + 1);
	}
	const average = totalLength / textCount || 1;
	return (proposition) => {
		const query = new Set(words([proposition.name, proposition.statement, ...proposition.aliases].join(" ")));
		const hits: Array<{ node: GraphNode; score: number; matchedAlias?: string }> = [];
		for (const { node, texts } of indexed) {
			let best = 0;
			let matchedAlias: string | undefined;
			for (const t of texts) {
				let score = 0;
				for (const term of query) {
					const tf = t.terms.get(term) ?? 0;
					if (tf === 0) continue;
					const df = frequency.get(term)!;
					const idf = Math.log(1 + (indexed.length - df + 0.5) / (df + 0.5));
					score += (idf * (tf * 2.2)) / (tf + 1.2 * (0.25 + (0.75 * t.length) / average));
				}
				if (score > best) {
					best = score;
					matchedAlias = t.alias && words(t.alias).some((w) => query.has(w)) ? t.alias : undefined;
				}
			}
			if (best > 0) hits.push({ node, score: best, matchedAlias });
		}
		return hits.sort((a, b) => b.score - a.score || (a.node.id < b.node.id ? -1 : 1));
	};
}

/** The best candidates for one new idea. */
export function findCandidates(search: CandidateSearch, proposition: Pick<ExtractedProposition, "id" | "name" | "statement" | "aliases">): Candidate[] {
	return search(proposition)
		.slice(0, CANDIDATE_PAGE_SIZE)
		.map(({ node, matchedAlias }) => ({
			id: node.id,
			name: node.name,
			statement: node.statement,
			matchedAliases: matchedAlias ? [matchedAlias] : [],
			sessions: [...new Set(node.provenance.map((p) => p.chatId))],
		}));
}

/** The auditor's input: each new idea with its candidates. */
export function auditorPrompt(propositions: readonly ExtractedProposition[], search: CandidateSearch): string {
	const blocks = propositions.map((p) => {
		const found = findCandidates(search, p);
		const lines = [`NEW IDEA ${p.id} | ${p.name} | ${p.statement}`];
		if (p.aliases.length > 0) lines.push(`  also put as: ${p.aliases.join(" / ")}`);
		if (found.length === 0) lines.push("  candidates: none");
		for (const c of found) {
			lines.push(`  candidate ${c.id} | ${c.name} | ${c.statement}`);
			if (c.matchedAliases.length > 0) lines.push(`    matched wording: ${c.matchedAliases.join(" / ")}`);
		}
		return lines.join("\n");
	});
	return blocks.join("\n\n");
}
