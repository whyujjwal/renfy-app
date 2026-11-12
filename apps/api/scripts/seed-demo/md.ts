/**
 * Markdown written inside template strings. Backticks are awkward there, so write them as the reversed prime
 * (U+2035) and they become backticks. The text is kept raw, so a backslash in a LaTeX command or a "\n" in a code
 * sample stays as written. Do not use dollar-brace inside: it would be read as a substitution.
 */
export function md(strings: TemplateStringsArray, ...subs: unknown[]): string {
	return String.raw({ raw: strings.raw }, ...subs)
		.replaceAll("‵", "`")
		.trim();
}
