"use client";
/**
 * Settings, Tutor: what the tutor may use, which files it may read (personal
 * only), how it teaches, and its memory.
 */
import type { AgentSettings, CompactionSettings, GraphSettings, ModelsSettings, PlatformInfo } from "@/src/core";
import { AgentSection } from "./agent-section.tsx";
import { MoreOptions, SettingsSection } from "./controls.tsx";

export function TutorSection({
	platform,
	agent,
	models,
	graph,
	compaction,
	fileAccessError,
	onAgentChange,
	onCompactionChange,
}: {
	platform: PlatformInfo;
	agent: AgentSettings | undefined;
	models: ModelsSettings | undefined;
	graph: GraphSettings | undefined;
	compaction: CompactionSettings | undefined;
	fileAccessError: string | null;
	onAgentChange: (next: AgentSettings) => void;
	onCompactionChange: (next: CompactionSettings) => void;
}) {
	const common = {
		agent,
		models,
		graph,
		compaction,
		fileAccessError,
		onSectionChange: onAgentChange,
		onModelsChange: () => {},
		onCompactionChange,
	};
	return (
		<SettingsSection title="Tutor" hint="What your tutor can do and how it works with you." testid="section-tutor">
			<AgentSection parts={platform.features.fileAccess ? ["tools", "fileAccess", "context"] : ["tools", "context"]} {...common} />
			<MoreOptions testid="more-options-tutor">
				<AgentSection parts={["prompts"]} {...common} />
			</MoreOptions>
		</SettingsSection>
	);
}
