"use client";

import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import type { Me } from "@renfy/core/contract";
import { applyTheme } from "@/lib/theme";
import { cn } from "@/lib/cn";
import { useSaveSettings } from "./use-save";
import { Panel, Status } from "./ui";
import { AppearanceExtras } from "./appearance-extras";

const OPTIONS: Array<{ id: Me["settings"]["theme"]; label: string; sub: string; icon: LucideIcon }> = [
	{ id: "light", label: "Light", sub: "Always light", icon: Sun },
	{ id: "dark", label: "Dark", sub: "Always dark", icon: Moon },
	{ id: "system", label: "System", sub: "Follow your device", icon: Monitor },
];

export function AppearanceSection({ me }: { me: Me }) {
	const { save, saved, error, busy } = useSaveSettings();
	const current = me.settings.theme;
	return (
		<div className="space-y-4">
		<Panel title="Appearance" intro="Pick how Renfy looks on this account. It applies on every device.">
			<div role="radiogroup" aria-label="Theme" className="grid gap-3 sm:grid-cols-3">
				{OPTIONS.map((o) => {
					const on = current === o.id;
					const Icon = o.icon;
					return (
						<button
							key={o.id}
							type="button"
							role="radio"
							aria-checked={on}
							disabled={busy}
							onClick={() => {
								applyTheme(o.id);
								void save({ theme: o.id });
							}}
							className={cn(
								"flex min-h-14 items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors",
								on ? "border-primary bg-brand-soft" : "border-input bg-card hover:bg-accent",
							)}
						>
							<Icon className={cn("size-5 shrink-0", on ? "text-primary" : "text-muted-foreground")} aria-hidden="true" />
							<span className="min-w-0">
								<span className="block text-base font-medium">{o.label}</span>
								<span className="block text-sm text-muted-foreground">{o.sub}</span>
							</span>
						</button>
					);
				})}
			</div>
			<Status saved={saved} error={error} />
		</Panel>
		<AppearanceExtras />
		</div>
	);
}
