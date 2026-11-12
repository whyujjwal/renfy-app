import { useState } from "react";
import { Pressable, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import { chainsOf, ideaOrigins } from "@renfy/core/graph-lists";
import { Button, Card, EmptyState, Screen, Sheet, Text } from "@/components/ui";
import { QueryGate } from "@/components/tracks/QueryGate";
import { problemOf, type Problem } from "@/components/common/problem";
import { useStartChat } from "@/components/today/start";
import { deleteBody } from "./logic";

function Body({ id }: { id: string }) {
	const router = useRouter();
	const { open } = useStartChat();
	const query = useEndpoint("graph", {}, { staleTime: 0 });
	const remove = useMutation(useMutate("deleteGraphNode", { invalidates: ["graph"] }));
	const [asking, setAsking] = useState(false);
	const [problem, setProblem] = useState<Problem | null>(null);

	return (
		<QueryGate query={query}>
			{({ graph }) => {
				const idea = graph.propositions.find((n) => n.id === id);
				if (!idea) {
					return <EmptyState picture="cube" title="This idea is gone" body="It may have been deleted. Go back to your graph to see what is left." action="Back to your graph" onAction={() => (router.canGoBack() ? router.back() : router.replace("/graph"))} />;
				}
				const arguments_ = chainsOf(graph, id);
				const origins = ideaOrigins(graph, id);
				const link = (ideaId: string, name: string, tone?: "primary") => (
					<Pressable key={ideaId} accessibilityRole="button" onPress={() => router.push({ pathname: "/graph/[id]", params: { id: ideaId } })} style={{ minHeight: 44, justifyContent: "center" }}>
						<Text variant="body" tone={tone} style={{ fontWeight: "600" }}>
							{name}
						</Text>
					</Pressable>
				);
				return (
					<>
						<Text variant="title" accessibilityRole="header">
							{idea.name}
						</Text>
						<Card style={{ gap: 12 }}>
							<Text variant="prose">{idea.statement}</Text>
							{idea.aliases.length > 0 ? (
								<View style={{ gap: 2 }}>
									<Text variant="small" tone="muted" style={{ fontWeight: "600" }}>
										Also put as
									</Text>
									{idea.aliases.map((a) => (
										<Text key={a} variant="body">
											{a}
										</Text>
									))}
								</View>
							) : null}
						</Card>

						<Text variant="heading" accessibilityRole="header">
							Came up in
						</Text>
						{origins.length === 0 ? (
							<Text variant="muted">The session this came from has been deleted.</Text>
						) : (
							<Card style={{ gap: 2 }}>
								{origins.map((o) =>
									o.kind === "session" ? (
										<Pressable key={o.id} accessibilityRole="button" accessibilityLabel={`Open the session ${o.title}`} onPress={() => open(o.id)} style={{ minHeight: 44, justifyContent: "center" }}>
											<Text variant="body" tone="primary" style={{ fontWeight: "600" }} numberOfLines={2}>
												{o.title}
											</Text>
										</Pressable>
									) : (
										<View key={o.id} style={{ minHeight: 44, justifyContent: "center" }}>
											<Text variant="body">{o.title}</Text>
											<Text variant="small" tone="muted">
												Notes you added
											</Text>
										</View>
									),
								)}
							</Card>
						)}

						<Text variant="heading" accessibilityRole="header">
							Arguments it is part of
						</Text>
						{arguments_.length === 0 ? (
							<Text variant="muted">This idea is not part of an argument yet.</Text>
						) : (
							arguments_.map((a) => (
								<Card key={a.id} style={{ gap: 2 }}>
									{a.premises.map((p) => link(p.id, p.name))}
									<Text variant="small" tone="muted">
										lead to
									</Text>
									{link(a.conclusion.id, a.conclusion.name, "primary")}
								</Card>
							))
						)}

						<Button title="Delete idea" variant="secondary" onPress={() => (setProblem(null), setAsking(true))} />
						<Sheet visible={asking} onClose={() => setAsking(false)} title="Delete this idea?">
							<Text variant="muted">{deleteBody(idea.name, arguments_.length)}</Text>
							{problem ? (
								<Text variant="small" tone="destructive" accessibilityRole="alert">
									{problem.message}
								</Text>
							) : null}
							<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
								<Button
									title={remove.isPending ? "Deleting" : "Delete idea"}
									variant="destructive"
									loading={remove.isPending}
									onPress={() =>
										remove.mutate(
											{ params: { id } },
											{
												onSuccess: () => {
													setAsking(false);
													router.canGoBack() ? router.back() : router.replace("/graph");
												},
												onError: (e) => setProblem(problemOf(e, "That idea could not be deleted. Try again.")),
											},
										)
									}
								/>
								<Button title="Keep it" variant="secondary" disabled={remove.isPending} onPress={() => setAsking(false)} />
							</View>
						</Sheet>
					</>
				);
			}}
		</QueryGate>
	);
}

export function IdeaScreen() {
	const { id } = useLocalSearchParams<{ id: string }>();
	return (
		<Screen back title="Idea">
			<Body id={String(id)} />
		</Screen>
	);
}
