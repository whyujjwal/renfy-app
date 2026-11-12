/**
 * Draws a chemical structure (SMILES) or a score (ABC) as SVG text, in the browser. Adapted from the LearnHarness
 * "Rich code blocks" plugin (see components/rich/THIRD-PARTY.md). The libraries load only when a lesson has such a
 * block. TikZ diagrams are not drawn: they need a TeX engine of about 10 MB, so they stay readable code.
 */
export type RichLanguage = "smiles" | "abc";
export const RICH_LANGUAGES: readonly string[] = ["smiles", "abc"];
export const SOURCE_LIMITS: Record<RichLanguage, number> = { smiles: 2 * 1024, abc: 16 * 1024 };
export const RICH_LABELS: Record<RichLanguage, string> = { smiles: "Chemical structure", abc: "Musical notation" };

export function isRichLanguage(language: string | undefined): language is RichLanguage {
	return language === "smiles" || language === "abc";
}

/** Plain problems with the code, found before any library runs. Returns the words to show, or null. */
export function checkRichSource(language: RichLanguage, source: string): string | null {
	if (!source.trim()) return "This block is empty.";
	if (new TextEncoder().encode(source).byteLength > SOURCE_LIMITS[language]) return "This block is too long to draw.";
	if (language === "smiles" && /[\s.>]/.test(source.trim())) return "Use one molecule per block, with nothing else in it.";
	if (language === "abc") {
		for (const header of ["X", "M", "L", "K"]) if (!new RegExp(`^${header}:[\\t ]*\\S`, "m").test(source)) return "A tune needs the X:, M:, L: and K: lines.";
		if ((source.match(/^X:/gm) ?? []).length !== 1) return "Use one tune per block.";
	}
	return null;
}

export async function renderRich(language: RichLanguage, source: string): Promise<string> {
	const problem = checkRichSource(language, source);
	if (problem) throw new Error(problem);
	if (language === "smiles") {
		const mod = await import("smiles-drawer");
		const SmilesDrawer = (mod as unknown as { default?: unknown }).default ?? mod;
		const S = SmilesDrawer as { parse(s: string, ok: (t: unknown) => void, err: (e: unknown) => void): void; SvgDrawer: new (o: object) => { draw(t: unknown, target: null, theme: string): SVGElement; opts: { fontSizeLarge: number; fontSizeSmall: number; fontFamily: string } } };
		return new Promise<string>((resolve, reject) =>
			S.parse(
				source.trim(),
				(tree) => {
					try {
						const drawer = new S.SvgDrawer({ scale: 1 });
						const svg = drawer.draw(tree, null, "light");
						// The library styles labels with a stylesheet; use plain attributes instead, since style rules are not kept.
						for (const node of Array.from(svg.querySelectorAll(".element, .sub"))) {
							node.setAttribute("font-size", `${node.classList.contains("sub") ? drawer.opts.fontSizeSmall : drawer.opts.fontSizeLarge}pt`);
							node.setAttribute("font-family", drawer.opts.fontFamily);
						}
						resolve(new XMLSerializer().serializeToString(svg));
					} catch (e) {
						reject(e);
					}
				},
				reject,
			),
		);
	}
	const abc = await import("abcjs/src/api/abc_tunebook_svg.js");
	const render = ((abc as unknown as { default?: unknown }).default ?? abc) as (target: HTMLElement, code: string, params: object) => unknown[];
	const target = document.createElement("div");
	const tunes = render(target, source, { staffwidth: 700, add_classes: false, selectTypes: false, dragging: false });
	const svg = target.querySelector("svg");
	if (tunes.length !== 1 || !svg || !svg.querySelector("path")) throw new Error("This tune did not produce a score.");
	return new XMLSerializer().serializeToString(svg);
}
