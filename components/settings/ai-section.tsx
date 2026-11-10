"use client";
/**
 * Settings, AI: connect an AI, pick the three models, and the web search the
 * course designer uses. The technical options sit under a closed "More
 * options". Each group below composes an existing settings component; this
 * file only decides which ones the running Renfy may show.
 */
import type { AgentSettings, CompactionSettings, GraphSettings, ModelsSettings, PlatformInfo } from "@/src/core";
import { AgentSection } from "./agent-section.tsx";
import { ClaudeCodeInstallationStatus } from "./claude-code-status.tsx";
import { MoreOptions, SettingsGroup, SettingsSection } from "./controls.tsx";
import { KeysSection } from "./keys-section.tsx";
import { SubscriptionConnections } from "./subscription-connections.tsx";

export interface AiSectionProps {
	platform: PlatformInfo;
	agent: AgentSettings | undefined;
	models: ModelsSettings | undefined;
	graph: GraphSettings | undefined;
	compaction: CompactionSettings | undefined;
	initialRow?: string;
	onAgentChange: (next: AgentSettings) => void;
	onModelsChange: (next: ModelsSettings) => void;
}

export function AiSection({ platform, agent, models, graph, compaction, initialRow, onAgentChange, onModelsChange }: AiSectionProps) {
	const { features } = platform;
	const agentProps = {
		agent,
		models,
		graph,
		compaction,
		onSectionChange: onAgentChange,
		onModelsChange,
		onCompactionChange: () => {},
	};
	return (
		<SettingsSection title="AI" hint="Renfy needs an AI to be your tutor. Connect one, then choose which models do which job." testid="section-ai">
			<SettingsGroup
				label="Connect your AI"
				description="Paste a key from an AI company. Renfy keeps it private and only uses it for your sessions."
				testid="group-connect"
			>
				<KeysSection groups={["providers"]} initialRow={initialRow} />
			</SettingsGroup>

			{features.subscriptions && (
				<SettingsGroup label="Use a subscription you already have" description="Sign in with an account instead of pasting a key." testid="group-subscriptions">
					<SubscriptionConnections />
				</SettingsGroup>
			)}

			{features.claudeCode && (
				<SettingsGroup label="Claude Code" description="Use the Claude Code app installed on this computer." testid="group-claude-code">
					<ClaudeCodeInstallationStatus />
				</SettingsGroup>
			)}

			<SettingsGroup label="Models" description={platform.budget?.locked ? "These are the models your plan uses." : "Pick which AI does each job. You can change these at any time."} testid="group-models-panel">
				<AgentSection parts={["models"]} {...agentProps} />
			</SettingsGroup>

			<SettingsGroup
				label="Web search for the track designer"
				description="When you design a track, Renfy searches the web for the best books, courses and videos. Add a key for a search service so it can."
				testid="group-web-search"
			>
				<KeysSection groups={["search"]} initialRow={initialRow} />
				<AgentSection parts={["search"]} {...agentProps} />
			</SettingsGroup>

			<MoreOptions testid="more-options-ai" defaultOpen={initialRow === "DEEPGRAM_API_KEY"}>
				{features.customProvider && (
					<SettingsGroup
						label="Custom endpoint"
						description="Connect any AI server that speaks the OpenAI format, such as one running on your own computer."
						testid="group-custom-endpoint"
					>
						<KeysSection groups={["custom"]} />
					</SettingsGroup>
				)}
				<SettingsGroup
					label="Thinking and saved answers"
					description="For each model: how hard it thinks, and how long answers stay cached to save cost."
					testid="group-model-details-panel"
				>
					<AgentSection parts={["modelDetails"]} {...agentProps} />
				</SettingsGroup>
				<SettingsGroup label="Dictation" description="Talk instead of typing." testid="group-dictation-panel">
					<KeysSection groups={["dictation"]} initialRow={initialRow} />
				</SettingsGroup>
			</MoreOptions>
		</SettingsSection>
	);
}
