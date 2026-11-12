/** Reading the teacher's mermaid plan: `graph TD` with nodes written `id[Title]`. */

export type PlanNode = {
	id: string;
	title: string;
};

export type Plan = {
	mermaid: string;
	nodes: PlanNode[];
	current?: string;
};

const NODE = /(?:^|[\s;>&|-])([A-Za-z][A-Za-z0-9_-]{0,39})\s*\[\s*"?([^\]"]+?)"?\s*\]/g;

/** The nodes of a plan, in order of first appearance, or an error message the model can act on. */
export function parsePlan(mermaid: string): { ok: true; plan: Plan } | { ok: false; error: string } {
	const source = mermaid
		.replace(/^```(?:mermaid)?\s*/i, "")
		.replace(/```\s*$/, "")
		.trim();
	if (!/^(graph|flowchart)\s+(TD|TB|LR|RL|BT)\b/i.test(source)) return { ok: false, error: "The plan must start with graph TD." };
	const nodes: PlanNode[] = [];
	const seen = new Set<string>();
	for (const m of source.matchAll(NODE)) {
		const id = m[1]!;
		if (seen.has(id)) continue;
		seen.add(id);
		nodes.push({ id, title: m[2]!.trim() });
	}
	if (nodes.length < 2) return { ok: false, error: "The plan needs at least two nodes written like id[Title]." };
	return { ok: true, plan: { mermaid: source, nodes } };
}
