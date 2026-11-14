import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { ArrowRight } from "lucide-react-native";
import type { PublicProfile, ShelfBook } from "@renfy/core/profile";
import { Text, TrackCover } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { bookHref, bookLines, dayShort, dayTile, feedDay, figures, isFinished, noteByline, num, pace, papersMore, phoneDays, PROFILE_INK, problemLine, problemsFooter, recordHref, takeawayCaption, TILE_GAP, wroteFacts, count } from "./model";
import { GUTTER, HAIR, openUrl, Section, Sub, Tag, Ticks } from "./parts";

// ------------------------------------------------------------------ the numbers

/** Up to six big figures, three to a row, between hairlines. Nothing is drawn when every figure is zero. */
export function NumbersRow({ numbers }: { numbers: NonNullable<PublicProfile["numbers"]> }) {
	const { colors } = useTheme();
	const shown = figures(numbers);
	if (shown.length === 0) return null;
	return (
		<View accessibilityLabel="The numbers" style={{ borderBottomWidth: HAIR, borderBottomColor: colors.border }}>
			<View style={{ flexDirection: "row", flexWrap: "wrap", paddingHorizontal: GUTTER }}>
				{shown.map((f, i) => (
					<View
						key={i}
						accessible
						accessibilityLabel={`${num(f.value)} ${f.label}`}
						style={{ width: "33.3333%", paddingVertical: 16, paddingLeft: i % 3 === 0 ? 0 : 14, paddingRight: 4, borderLeftWidth: i % 3 === 0 ? 0 : HAIR, borderTopWidth: i >= 3 ? HAIR : 0, borderColor: colors.border }}
					>
						<Text style={{ fontSize: 30, lineHeight: 30, fontWeight: "500", letterSpacing: -1.35, fontVariant: ["tabular-nums"] }}>{num(f.value)}</Text>
						<Text variant="muted" style={{ marginTop: 5, fontSize: 12.5, lineHeight: 16 }}>
							{f.label}
						</Text>
					</View>
				))}
			</View>
		</View>
	);
}

// ------------------------------------------------------------------ days studied

function Bold({ children }: { children: string }) {
	const { colors } = useTheme();
	return <Text style={{ fontWeight: "600", color: colors.foreground }}>{children}</Text>;
}

/**
 * Days studied: small tiles, one column a week, Monday at the top, the last 16 to 26 weeks. The phone
 * says what it draws ("in the last 16 weeks"). Today is outlined in pink; places after today are empty.
 * It is a plain record: no count of days in a row, no goal.
 */
export function DaysSection({ data }: { data: PublicProfile }) {
	const { colors, scheme } = useTheme();
	const [width, setWidth] = useState(0);
	const grid = useMemo(() => phoneDays(data.days, data.builtOn), [data.days, data.builtOn]);
	if (!data.days || data.days.length === 0) return null;
	const ink = PROFILE_INK[scheme].days;
	const cols = grid.weeks.length;
	const tile = dayTile(width, cols);
	const span = cols * tile + (cols - 1) * TILE_GAP;
	const pacing = pace(data.hoursPerWeek);
	return (
		<Section title="Days studied" note={grid.note}>
			<View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
				{tile > 0 ? (
					<View accessible accessibilityRole="image" accessibilityLabel={`Studied on ${count(grid.studied, "day")} ${grid.span}`} importantForAccessibility="yes">
						<View style={{ height: 16, marginBottom: 4, width: span }}>
							{grid.months.map((m) => (
								<Text key={`${m.text}-${m.at}`} variant="mono" style={{ position: "absolute", top: 0, left: (m.at / 100) * span, fontSize: 11.5 }}>
									{m.text}
								</Text>
							))}
						</View>
						<View style={{ flexDirection: "row", gap: TILE_GAP }}>
							{grid.weeks.map((w, wi) => (
								<View key={wi} style={{ gap: TILE_GAP }}>
									{w.cells.map((c, ci) => (
										<View
											key={ci}
											style={{ width: tile, height: tile, borderRadius: 3, backgroundColor: c.day === null ? "transparent" : ink[c.level], borderWidth: c.today ? 1.5 : 0, borderColor: colors.now }}
										/>
									))}
								</View>
							))}
						</View>
					</View>
				) : null}
			</View>
			<View style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 24, rowGap: 8 }}>
				<Text variant="muted" style={{ fontSize: 13.5, lineHeight: 19, flexShrink: 1 }}>
					<Bold>{`Studied on ${count(grid.studied, "day")}`}</Bold>
					{` ${grid.span}`}
					{pacing ? (
						<>
							{", "}
							<Bold>{pacing}</Bold>
							{" lately"}
						</>
					) : null}
					{"."}
				</Text>
				<View accessible={false} importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
					<Text variant="muted" style={{ fontSize: 12.5 }}>
						Less
					</Text>
					{ink.map((c, i) => (
						<View key={i} style={{ width: 13, height: 13, borderRadius: 3, backgroundColor: c }} />
					))}
					<Text variant="muted" style={{ fontSize: 12.5 }}>
						More
					</Text>
				</View>
			</View>
		</Section>
	);
}

// ------------------------------------------------------------------ the shelf

function Book({ book, today, handle, base }: { book: ShelfBook; today: string; handle: string | null; base: string }) {
	const { colors } = useTheme();
	const lines = bookLines(book, today);
	const record = handle && book.slug && book.finishedOn ? recordHref(base, handle, book.slug) : null;
	const body = (
		<>
			<View style={{ width: 132, height: 176, shadowColor: "#062c40", shadowOpacity: 0.28, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 3 }}>
				<View style={{ flex: 1, overflow: "hidden", borderTopLeftRadius: 4, borderBottomLeftRadius: 4, borderTopRightRadius: 9, borderBottomRightRadius: 9 }}>
					<TrackCover id={book.cover} variant="shelf" />
					<View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: 8, backgroundColor: "rgba(6,44,64,0.1)" }} />
				</View>
			</View>
			<Text style={{ marginTop: 14, fontSize: 15.5, lineHeight: 19, fontWeight: "600", letterSpacing: -0.2 }}>{book.title}</Text>
			{lines.kind ? (
				<Text variant="mono" style={{ marginTop: 3, fontSize: 12 }}>
					{lines.kind}
				</Text>
			) : null}
			{!lines.finished ? (
				<View style={{ marginTop: 10, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 4 }}>
					<Ticks total={lines.ticks.total} done={lines.ticks.done} />
					<Text variant="mono" style={{ fontSize: 12 }}>
						{lines.progress}
					</Text>
				</View>
			) : null}
			<Text variant="muted" style={{ marginTop: 6, fontSize: 13, lineHeight: 18 }}>
				{lines.when}
			</Text>
			{book.slug ? (
				<View style={{ marginTop: 4, flexDirection: "row", alignItems: "center", gap: 4 }}>
					<Text style={{ fontSize: 13, fontWeight: "500", color: colors.primary }}>Open track</Text>
					<ArrowRight size={14} color={colors.primary} />
				</View>
			) : null}
		</>
	);
	return (
		<View style={{ width: 132 }}>
			{book.slug ? (
				<Pressable accessibilityRole="link" accessibilityLabel={`Open track: ${book.title}`} onPress={() => openUrl(bookHref(base, book.slug!))}>
					{body}
				</Pressable>
			) : (
				<View>{body}</View>
			)}
			{record ? (
				<Pressable accessibilityRole="link" accessibilityLabel={`See the record: ${book.title}`} onPress={() => openUrl(record)} hitSlop={6} style={{ marginTop: 6, flexDirection: "row", alignItems: "center", gap: 4 }}>
					<Text style={{ fontSize: 13, fontWeight: "500", color: colors.primary }}>See the record</Text>
					<ArrowRight size={14} color={colors.primary} />
				</Pressable>
			) : null}
		</View>
	);
}

function Rail({ books, today, handle, base }: { books: ShelfBook[]; today: string; handle: string | null; base: string }) {
	// The row bleeds to the screen's edges so books slide under the gutter.
	return (
		<ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -GUTTER }} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 12, gap: 16, alignItems: "flex-start" }}>
			{books.map((b, i) => (
				<Book key={`${b.title}-${i}`} book={b} today={today} handle={handle} base={base} />
			))}
		</ScrollView>
	);
}

/** The shelf: tracks as paperbacks, the ones on the desk and the finished ones, each row sliding sideways. */
export function ShelfSection({ data, today, handle, base }: { data: PublicProfile; today: string; handle: string | null; base: string }) {
	const books = data.shelf ?? [];
	if (books.length === 0) return null;
	const desk = books.filter((b) => !isFinished(b));
	const done = books.filter(isFinished);
	return (
		<Section title="The shelf" note={books.some((b) => b.slug) ? "Each track opens its public page, where a visitor can start it too." : undefined}>
			{desk.length > 0 ? (
				<View>
					<Sub>On the desk</Sub>
					<Rail books={desk} today={today} handle={handle} base={base} />
				</View>
			) : null}
			{done.length > 0 ? (
				<View style={{ marginTop: desk.length > 0 ? 28 : 0 }}>
					<Sub>Finished</Sub>
					<Rail books={done} today={today} handle={handle} base={base} />
				</View>
			) : null}
		</Section>
	);
}

// ------------------------------------------------------------------ my own words, work, the note, lately

export function TakeawaysSection({ data, today }: { data: PublicProfile; today: string }) {
	const { colors } = useTheme();
	const notes = data.takeaways ?? [];
	if (notes.length === 0) return null;
	return (
		<Section title="In my own words" note="Notes written at the end of a section and chosen to be shown here.">
			<View style={{ gap: 18 }}>
				{notes.map((t, i) => {
					const cap = takeawayCaption(t, today);
					return (
						<View key={i} style={{ borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 22, paddingBottom: 18 }}>
							<Text style={{ fontSize: 15, lineHeight: 22 }}>{t.text}</Text>
							<View style={{ marginTop: 18 }}>
								{cap.section ? <Text style={{ fontSize: 13, fontWeight: "500" }}>{cap.section}</Text> : null}
								{cap.rest ? (
									<Text variant="muted" style={{ fontSize: 13, lineHeight: 18 }}>
										{cap.rest}
									</Text>
								) : null}
							</View>
						</View>
					);
				})}
			</View>
		</Section>
	);
}

function Problems({ problems, today }: { problems: NonNullable<PublicProfile["problems"]>; today: string }) {
	const { colors } = useTheme();
	const footer = problemsFooter(problems);
	return (
		<View>
			<Sub>Problems solved</Sub>
			<View style={{ borderTopWidth: HAIR, borderTopColor: colors.border }}>
				{problems.items.map((p, i) => (
					<View key={`${p.title}-${i}`} style={{ paddingVertical: 13, borderBottomWidth: HAIR, borderBottomColor: colors.border, gap: 4 }}>
						<View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
							<Text style={{ flex: 1, fontSize: 15, lineHeight: 21, fontWeight: "500" }}>{p.title}</Text>
							{p.track ? <Tag label={p.track} maxWidth={140} /> : null}
						</View>
						<Text variant="muted" style={{ fontSize: 13, lineHeight: 18 }}>
							{problemLine(p, today)}
						</Text>
					</View>
				))}
				{footer ? (
					<Text variant="muted" style={{ paddingTop: 12, fontSize: 13.5, lineHeight: 19 }}>
						{footer}
					</Text>
				) : null}
			</View>
		</View>
	);
}

function Papers({ papers, today }: { papers: NonNullable<PublicProfile["papers"]>; today: string }) {
	const { colors } = useTheme();
	const more = papersMore(papers);
	return (
		<View>
			<Sub>Papers read</Sub>
			<View style={{ borderTopWidth: HAIR, borderTopColor: colors.border }}>
				{papers.items.map((p, i) => (
					<View key={`${p.title}-${i}`} style={{ paddingVertical: 13, borderBottomWidth: HAIR, borderBottomColor: colors.border, gap: 4 }}>
						<View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
							<Text style={{ flex: 1, fontSize: 15, lineHeight: 21, fontWeight: "500" }}>{p.title}</Text>
							{p.on ? (
								<Text variant="mono" style={{ fontSize: 12, paddingTop: 3 }}>
									{dayShort(p.on, today)}
								</Text>
							) : null}
						</View>
						{p.by ? (
							<Text variant="muted" style={{ fontSize: 13, lineHeight: 18 }}>
								{p.by}
							</Text>
						) : null}
					</View>
				))}
				{more ? (
					<Text variant="muted" style={{ paddingTop: 12, fontSize: 13.5, lineHeight: 19 }}>
						{more}
					</Text>
				) : null}
			</View>
		</View>
	);
}

function Wrote({ track }: { track: NonNullable<PublicProfile["authored"]>[number] }) {
	const { colors } = useTheme();
	const w = wroteFacts(track);
	return (
		<View style={{ borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 18, gap: 16 }}>
			<View style={{ height: 120, borderRadius: 10, overflow: "hidden" }}>
				<TrackCover id={track.cover} variant="shelf" />
			</View>
			<View>
				<Text variant="muted" style={{ fontSize: 13, fontWeight: "600", marginBottom: 4 }}>
					A track I wrote
				</Text>
				<Text style={{ fontSize: 18, lineHeight: 23, fontWeight: "600", letterSpacing: -0.4 }}>{track.title}</Text>
				{track.description ? (
					<Text variant="muted" style={{ marginTop: 2, fontSize: 15, lineHeight: 21 }}>
						{track.description}
					</Text>
				) : null}
				<View style={{ marginTop: 10, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 14, rowGap: 8 }}>
					<Text variant="mono" style={{ fontSize: 12 }}>
						{w.facts}
					</Text>
					{w.learners ? <Tag label={w.learners} brand /> : null}
				</View>
			</View>
		</View>
	);
}

/** Work: problems solved, papers read, then any tracks the learner wrote. */
export function WorkSection({ data, today }: { data: PublicProfile; today: string }) {
	const problems = data.problems && data.problems.items.length > 0 ? data.problems : null;
	const papers = data.papers && data.papers.items.length > 0 ? data.papers : null;
	const authored = data.authored ?? [];
	if (!problems && !papers && authored.length === 0) return null;
	return (
		<Section title="Work" note="What came out of the practice sessions and the reading.">
			<View style={{ gap: 36 }}>
				{problems ? <Problems problems={problems} today={today} /> : null}
				{papers ? <Papers papers={papers} today={today} /> : null}
				{authored.length > 0 ? (
					<View style={{ gap: 16 }}>
						{authored.map((t, i) => (
							<Wrote key={`${t.title}-${i}`} track={t} />
						))}
					</View>
				) : null}
			</View>
		</Section>
	);
}

/** The tutor's note: a tinted panel. Drawn only when there is text. */
export function NoteSection({ data }: { data: PublicProfile }) {
	const { colors } = useTheme();
	const paragraphs = (data.note?.paragraphs ?? []).filter((p) => typeof p === "string" && p.trim() !== "");
	if (!data.note || paragraphs.length === 0) return null;
	return (
		<View style={{ paddingTop: 30, paddingHorizontal: GUTTER }}>
			<View style={{ borderRadius: 20, padding: 24, backgroundColor: colors.secondary }}>
				<Text accessibilityRole="header" style={{ fontSize: 23, lineHeight: 26, fontWeight: "500", letterSpacing: -0.7 }}>
					The tutor's note
				</Text>
				<Text variant="muted" style={{ marginTop: 12, fontSize: 13.5, lineHeight: 19 }}>
					{noteByline(data)}
				</Text>
				<View style={{ marginTop: 14, gap: 14 }}>
					{paragraphs.map((p, i) => (
						<Text key={i} style={{ fontSize: 17, lineHeight: 26, letterSpacing: -0.2, color: /^Still building/.test(p.trim()) ? colors.mutedForeground : colors.foreground }}>
							{p}
						</Text>
					))}
				</View>
			</View>
		</View>
	);
}

/** Lately: the last month as a list, the big moments in a heavier weight. */
export function LatelySection({ data, today }: { data: PublicProfile; today: string }) {
	const { colors } = useTheme();
	const rows = data.lately ?? [];
	if (rows.length === 0) return null;
	return (
		<Section title="Lately">
			<View style={{ borderTopWidth: HAIR, borderTopColor: colors.border }}>
				{rows.map((r, i) => (
					<View key={i} style={{ flexDirection: "row", alignItems: "baseline", gap: 16, paddingVertical: 13, borderBottomWidth: HAIR, borderBottomColor: colors.border }}>
						<Text variant="mono" style={{ width: 72, fontSize: 12 }}>
							{feedDay(r.day, today)}
						</Text>
						<View style={{ flex: 1 }}>
							<Text style={{ fontSize: 15, lineHeight: 21, fontWeight: r.big ? "600" : "500" }}>{r.title}</Text>
							{r.sub ? (
								<Text variant="muted" style={{ fontSize: 13, lineHeight: 18 }}>
									{r.sub}
								</Text>
							) : null}
						</View>
					</View>
				))}
			</View>
		</Section>
	);
}
