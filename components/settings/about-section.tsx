"use client";
/**
 * Settings, About: the version, updates (desktop app only), where the source
 * code is, and the licence. Renfy is AGPL-3.0, so anyone using a hosted
 * Renfy can get the code.
 */
import { useEffect, useState } from "react";
import type { PlatformInfo } from "@/src/core";
import { Equipment } from "@/components/gym/equipment-img";
import { SettingsGroup, SettingsRow, SettingsSection } from "./controls.tsx";
import { APP_VERSION, UpdateSettings } from "./update-settings.tsx";

export const LICENCE_URL = "https://www.gnu.org/licenses/agpl-3.0.html";

export function AboutSection({
	platform,
	autoUpdate,
	onAutoUpdateChange,
}: {
	platform: PlatformInfo;
	autoUpdate: boolean;
	onAutoUpdateChange: (on: boolean) => void;
}) {
	// The desktop app is the only place with an updater; decided after mount.
	const [desktop, setDesktop] = useState(false);
	useEffect(() => setDesktop(typeof window !== "undefined" && window.lh !== undefined), []);
	return (
		<SettingsSection title="About" testid="section-about">
			<SettingsGroup label="Renfy" testid="group-version">
				<div className="flex items-center gap-4 pb-3">
					<Equipment kind="logo" size={72} />
					<div className="min-w-0">
						<p className="font-display text-xl font-bold leading-tight">Renfy</p>
						<p className="text-sm text-muted-foreground">A gym for thinking and learning.</p>
					</div>
				</div>
				{desktop ? (
					<UpdateSettings autoUpdate={autoUpdate} onAutoUpdateChange={onAutoUpdateChange} />
				) : (
					<SettingsRow label={`Version ${APP_VERSION || "unknown"}`} testid="row-version">
						<span />
					</SettingsRow>
				)}
			</SettingsGroup>
			<SettingsGroup label="Source code and licence" testid="group-source">
				<SettingsRow label="Source code" hint="Read or copy how Renfy is built.">
					<a href={platform.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline-offset-2 hover:underline" data-testid="source-link">
						Open the source code
					</a>
				</SettingsRow>
				<SettingsRow label="Licence" hint="Renfy is free software. You may use, study and share it under these terms.">
					<a href={LICENCE_URL} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline-offset-2 hover:underline" data-testid="licence-link">
						AGPL-3.0
					</a>
				</SettingsRow>
			</SettingsGroup>
		</SettingsSection>
	);
}
