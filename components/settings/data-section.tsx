"use client";
/**
 * Settings, Your data: a backup file of everything that is theirs, and the
 * notebook as one Markdown file. Both are plain downloads from this
 * computer's own Renfy; nothing is sent anywhere.
 */
import { DownloadIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { SettingsGroup, SettingsSection } from "./controls.tsx";

export function DataSection() {
	return (
		<SettingsSection title="Your data" hint="Your chats, tracks and notes belong to you. Keep a copy somewhere safe." testid="section-data">
			<SettingsGroup label="Download a backup" testid="group-backup">
				<div className="space-y-3 py-3 text-sm">
					<p>
						One file with your chats, tracks and progress, learning log, notebook takeaways, weekly reflections, knowledge graph and settings. Your AI keys and sign-in details are never in it.
					</p>
					<p className="text-muted-foreground">
						The file is made on this computer and goes straight to your Downloads folder. Nothing is sent anywhere. It is named renfy-backup with today’s date, and it can be big if you have many chats. To put a backup back, copy its parts into Renfy’s data folder by hand; ask for help if you are unsure.
					</p>
					<a href="/api/export" download data-testid="data-backup" className={buttonVariants({ size: "lg" })}>
						<DownloadIcon className="size-4" aria-hidden="true" />
						Download a backup
					</a>
				</div>
			</SettingsGroup>
			<SettingsGroup label="Download my notebook" testid="group-notebook">
				<div className="space-y-3 py-3 text-sm">
					<p>Every takeaway you have written, in one Markdown file, grouped by track. Handy for pasting into other notes.</p>
					<a href="/api/export/notebook" download data-testid="data-notebook" className={buttonVariants({ variant: "outline", size: "lg" })}>
						<DownloadIcon className="size-4" aria-hidden="true" />
						Download my notebook
					</a>
				</div>
			</SettingsGroup>
		</SettingsSection>
	);
}
