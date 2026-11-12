import { Linking } from "react-native";
import MarkdownDisplay from "react-native-markdown-display";
import { useTheme } from "@/lib/theme";

/** Lesson text. Uses the reading font; links open in the browser. */
export function Markdown({ children }: { children: string }) {
	const { colors, fonts, radii } = useTheme();
	return (
		<MarkdownDisplay
			onLinkPress={(url) => {
				void Linking.openURL(url);
				return false;
			}}
			style={{
				body: { color: colors.foreground, fontFamily: fonts.prose, fontSize: 17, lineHeight: 26 },
				heading1: { fontFamily: fonts.display, fontSize: 25, lineHeight: 31, fontWeight: "700", marginTop: 16, marginBottom: 8 },
				heading2: { fontFamily: fonts.display, fontSize: 20, lineHeight: 26, fontWeight: "600", marginTop: 14, marginBottom: 6 },
				heading3: { fontFamily: fonts.display, fontSize: 17, lineHeight: 24, fontWeight: "600", marginTop: 12, marginBottom: 4 },
				link: { color: colors.primary, textDecorationLine: "underline" },
				blockquote: { backgroundColor: colors.secondary, borderLeftWidth: 0, borderRadius: radii[1], paddingHorizontal: 12, marginVertical: 8 },
				// The library's own inline code has a border and 10px of padding all round, which made each word a
				// tall box that ran into the lines above and below. Code in a sentence is a tinted word, in line.
				code_inline: { fontFamily: fonts.mono, fontSize: 15, backgroundColor: colors.secondary, color: colors.foreground, borderWidth: 0, borderRadius: 4, padding: 0, paddingHorizontal: 4 },
				code_block: { fontFamily: fonts.mono, fontSize: 13.5, backgroundColor: colors.secondary, color: colors.foreground, borderColor: colors.border, borderRadius: radii[1], padding: 12 },
				fence: { fontFamily: fonts.mono, fontSize: 13.5, backgroundColor: colors.secondary, color: colors.foreground, borderColor: colors.border, borderRadius: radii[1], padding: 12 },
				hr: { backgroundColor: colors.border },
				table: { borderColor: colors.border },
				th: { borderColor: colors.border },
				td: { borderColor: colors.border },
				tr: { borderColor: colors.border },
			}}
		>
			{children}
		</MarkdownDisplay>
	);
}
