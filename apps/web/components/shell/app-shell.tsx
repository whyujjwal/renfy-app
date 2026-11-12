"use client";

import { useCallback, useState, type ReactNode } from "react";
import { WorkspaceLayer } from "@/components/workspace/workspace-layer";
import { Sidebar } from "./sidebar";
import { TopBar, TopBarProvider } from "./top-bar";

/** Sidebar, then a rounded page panel with a top bar and a scrolling main. */
export function AppShell({ name, children }: { name: string; children: ReactNode }) {
	const [open, setOpen] = useState(false);
	const close = useCallback(() => setOpen(false), []);
	return (
		<TopBarProvider>
			<WorkspaceLayer />
			<div className="flex h-dvh bg-shell text-foreground">
				<Sidebar name={name} open={open} onClose={close} />
				<div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background md:my-2 md:mr-2 md:rounded-[18px] md:border md:border-border/70">
					<TopBar onMenu={() => setOpen(true)} />
					<main id="main" className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
						<div className="mx-auto max-w-[72rem] px-4 pb-12 pt-4 sm:px-6 sm:pt-6">{children}</div>
					</main>
				</div>
			</div>
		</TopBarProvider>
	);
}
