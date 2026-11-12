/** The commands for the setup steps. Until the program is packaged, it runs from the Renfy folder with pnpm. */
export function setupCommands(origin: string) {
	const run = "pnpm --filter @renfy/connect start";
	return {
		install: "pnpm install",
		login: `${run} login chatgpt`,
		pair: `${run} pair --server ${origin}`,
		run: `${run} run`,
	};
}

export function tokenProblem(name: string): string | null {
	const n = name.trim();
	if (!n) return "Give this computer a name.";
	if (n.length > 40) return "Use 40 characters or fewer.";
	return null;
}
