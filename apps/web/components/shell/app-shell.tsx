"use client";

import { useCallback, useState, type ReactNode } from "react";
import { WorkspaceLayer } from "@/components/workspace/workspace-layer";
import { ScopeProvider } from "./scope";
import { Sidebar } from "./sidebar";
import { TopBar, TopBarProvider } from "./top-bar";

/** Sidebar, then a top bar and a scrolling main that runs to the edges. The current track is shared by the top bar and both sidebars. */
export function AppShell({ name, children }: { name: string; children: ReactNode }) {
	const [open, setOpen] = useState(false);
	const close = useCallback(() => setOpen(false), []);
	return (
		<TopBarProvider>
			<ScopeProvider>
				<WorkspaceLayer />
				<div className="flex h-dvh bg-background text-foreground">
					<Sidebar name={name} open={open} onClose={close} />
					<div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background">
						<TopBar name={name} onMenu={() => setOpen(true)} />
						<main id="main" className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
							<div className="mx-auto max-w-[72rem] px-4 pb-12 pt-4 sm:px-6 sm:pt-6">{children}</div>
						</main>
					</div>
				</div>
			</ScopeProvider>
		</TopBarProvider>
	);
}
