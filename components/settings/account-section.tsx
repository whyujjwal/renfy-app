"use client";
/**
 * Settings, Account (hosted only): your name, your password, and signing
 * out. Talks to the sign-in gateway (/hosting-api/me, /password,
 * /sign-out-everywhere); signing out is a plain form post.
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { SettingsGroup, SettingsRow, SettingsSection } from "./controls.tsx";
import { hostingCall, type HostingMe } from "./hosting-api.ts";

const fieldClass = "h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:w-64";

export function AccountSection({ onMe }: { onMe?: (me: HostingMe) => void }) {
	const [me, setMe] = useState<HostingMe | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [name, setName] = useState("");
	const [nameStatus, setNameStatus] = useState<{ ok: boolean; text: string } | null>(null);
	const [current, setCurrent] = useState("");
	const [next, setNext] = useState("");
	const [pwStatus, setPwStatus] = useState<{ ok: boolean; text: string } | null>(null);
	const [busy, setBusy] = useState<string | null>(null);

	useEffect(() => {
		let live = true;
		void hostingCall<HostingMe>("/me").then((r) => {
			if (!live) return;
			if (r.ok) {
				setMe(r.data);
				setName(r.data.name);
				onMe?.(r.data);
			} else setLoadError(r.error);
		});
		return () => {
			live = false;
		};
	}, [onMe]);

	async function saveName() {
		setBusy("name");
		setNameStatus(null);
		const r = await hostingCall<HostingMe>("/me", { method: "PATCH", body: { name: name.trim() } });
		setBusy(null);
		if (r.ok) {
			setMe(r.data);
			setName(r.data.name);
			setNameStatus({ ok: true, text: "Saved." });
		} else setNameStatus({ ok: false, text: r.error });
	}

	async function changePassword() {
		setBusy("password");
		setPwStatus(null);
		const r = await hostingCall("/password", { method: "POST", body: { current, next } });
		setBusy(null);
		if (r.ok) {
			setCurrent("");
			setNext("");
			setPwStatus({ ok: true, text: "Password changed. Your other devices were signed out." });
		} else setPwStatus({ ok: false, text: r.error });
	}

	async function signOutEverywhere() {
		setBusy("everywhere");
		const r = await hostingCall("/sign-out-everywhere", { method: "POST" });
		if (r.ok) {
			window.location.assign("/auth/sign-in");
			return;
		}
		setBusy(null);
		setPwStatus({ ok: false, text: r.error });
	}

	return (
		<SettingsSection title="Account" hint={me ? `Signed in as ${me.email}.` : "Your Renfy account."} testid="section-account">
			{loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}
			<SettingsGroup label="Your name" testid="group-name">
				<form
					className="flex flex-col gap-2 sm:flex-row sm:items-center"
					onSubmit={(e) => {
						e.preventDefault();
						void saveName();
					}}
				>
					<input value={name} onChange={(e) => setName(e.target.value)} aria-label="Your name" data-testid="account-name" className={fieldClass} />
					<Button type="submit" size="sm" disabled={busy !== null || !name.trim() || name.trim() === me?.name}>
						{busy === "name" ? "Saving…" : "Save"}
					</Button>
				</form>
				{nameStatus && <p role={nameStatus.ok ? "status" : "alert"} className={`text-sm ${nameStatus.ok ? "text-muted-foreground" : "text-destructive"}`}>{nameStatus.text}</p>}
			</SettingsGroup>

			<SettingsGroup label="Password" description="Use at least 10 characters. Changing it signs out your other devices." testid="group-password">
				<form
					className="flex flex-col gap-3"
					onSubmit={(e) => {
						e.preventDefault();
						void changePassword();
					}}
				>
					<SettingsRow label="Current password">
						<input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} aria-label="Current password" className={fieldClass} />
					</SettingsRow>
					<SettingsRow label="New password">
						<input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} aria-label="New password" className={fieldClass} />
					</SettingsRow>
					<div>
						<Button type="submit" size="sm" disabled={busy !== null || !current || next.length === 0}>
							{busy === "password" ? "Changing…" : "Change password"}
						</Button>
					</div>
				</form>
				{pwStatus && <p role={pwStatus.ok ? "status" : "alert"} className={`text-sm ${pwStatus.ok ? "text-muted-foreground" : "text-destructive"}`}>{pwStatus.text}</p>}
			</SettingsGroup>

			<SettingsGroup label="Signing out" testid="group-sign-out">
				<div className="flex flex-wrap gap-2">
					<form method="post" action="/auth/sign-out">
						<Button type="submit" variant="secondary" size="sm">Sign out</Button>
					</form>
					<Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void signOutEverywhere()}>
						Sign out on all my devices
					</Button>
				</div>
			</SettingsGroup>
		</SettingsSection>
	);
}
