"use client";
/**
 * Settings, Profile: the public name and bio, what to show, which tracks to
 * hide and, on hosted Renfy only, the public address and the on/off switch.
 * Everything starts private. Saves through PUT /api/profile; the address and
 * the switch also talk to the sign-in gateway (GET/PUT /hosting-api/profile).
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { PROFILE_BLOCKS, type ProfileBlock, type ProfileSettings } from "@/src/core";
import { CommitInput, SettingsGroup, SettingsRow, SettingsSection, Toggle } from "./controls.tsx";
import { hostingCall } from "./hosting-api.ts";

export const BLOCK_LABELS: Record<ProfileBlock, { label: string; hint: string }> = {
	topics: { label: "What I know", hint: "Your topics, how strong each is and how well it has stuck." },
	calibration: { label: "How well I judge myself", hint: "One line comparing how sure you said you were with how reviews went." },
	tracks: { label: "In the gym right now", hint: "The tracks you are working on, with a line of progress." },
	map: { label: "My map", hint: "Your topics as dots, joined in order." },
	takeaways: { label: "In my own words", hint: "Only the takeaways you choose to share in the Notebook." },
	calendar: { label: "Showing up", hint: "Which days you studied over the last half year. No times, no minutes." },
};

export const BIO_LIMIT = 140;

export interface ProfileTrackChoice {
	id: string;
	title: string;
}

/** What the gateway knows about this person's public page. */
export interface PublicState {
	address: string | null;
	public: boolean;
}

/** One change on top of the stored settings. Pure. */
export function composeProfile(s: ProfileSettings, change: Partial<ProfileSettings>): ProfileSettings {
	return { ...s, ...change };
}

export function toggled(list: readonly string[], id: string, on: boolean): string[] {
	const rest = list.filter((x) => x !== id);
	return on ? [...rest, id] : rest;
}

/** The markup and wiring, no fetching: the render-test seam. */
export function ProfileSectionBody({
	settings,
	tracks,
	hosted,
	address,
	publicOn,
	error,
	onSave,
	onAddress,
	onPublic,
}: {
	settings: ProfileSettings;
	tracks: readonly ProfileTrackChoice[];
	hosted: boolean;
	/** The claimed address, or null when none (or the gateway cannot say). */
	address: string | null;
	publicOn: boolean;
	error: string | null;
	onSave: (change: Partial<ProfileSettings>) => void;
	onAddress: (next: string) => void;
	onPublic: (on: boolean) => void;
}) {
	const [bio, setBio] = useState(settings.bio);
	useEffect(() => setBio(settings.bio), [settings.bio]);
	const ready = settings.name !== "" && !!address;
	return (
		<SettingsSection title="Profile" hint="A page that shows what you know and how well it has stuck. Nothing is shared until you switch it on." testid="section-profile">
			{error && <p role="alert" data-testid="profile-error" className="text-sm text-destructive">{error}</p>}
			<SettingsGroup label="About you" testid="group-profile-about">
				<SettingsRow label="Display name" hint="This is the name visitors see. It is never filled in from your sign-up name." testid="row-profile-name">
					<CommitInput value={settings.name} placeholder="A name you are happy to share" ariaLabel="Display name" testid="input-profile-name" onCommit={(next) => onSave({ name: next })} />
				</SettingsRow>
				<SettingsRow label="Bio" hint="One line about you." testid="row-profile-bio">
					<span className="flex flex-col gap-1 sm:items-end">
						<textarea
							value={bio}
							rows={2}
							maxLength={BIO_LIMIT}
							aria-label="Bio"
							data-testid="input-profile-bio"
							placeholder="What are you learning, and why?"
							onChange={(e) => setBio(e.target.value)}
							onBlur={() => bio.trim() !== settings.bio && onSave({ bio: bio.trim() })}
							className="w-full resize-none rounded-lg border border-input bg-background px-2.5 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:w-72"
						/>
						<span data-testid="profile-bio-count" className="text-xs tabular-nums text-muted-foreground">{Array.from(bio).length} / {BIO_LIMIT}</span>
					</span>
				</SettingsRow>
			</SettingsGroup>
			<SettingsGroup label="Public page" testid="group-profile-public">
				{hosted ? (
					<>
						<SettingsRow label="Address" hint="Letters, numbers and hyphens, 3 to 30. Your page lives at this name." testid="row-profile-address">
							<CommitInput value={address ?? ""} placeholder="your-name" ariaLabel="Public address" testid="input-profile-address" onCommit={onAddress} />
						</SettingsRow>
						<SettingsRow
							label="Public profile"
							hint={ready || publicOn ? "Anyone with the link can see the parts you leave on below. Switch it off any time." : "Set a display name and an address first."}
							testid="row-profile-public"
						>
							<Toggle checked={publicOn} disabled={!ready && !publicOn} label="Public profile" onChange={onPublic} />
						</SettingsRow>
						{publicOn && address && (
							<p className="pb-2 text-sm">
								<Link href={`/@${address}`} target="_blank" data-testid="profile-public-link" className="font-semibold text-primary hover:underline">View my public page</Link>
							</p>
						)}
					</>
				) : (
					<p data-testid="profile-needs-hosted" className="py-3 text-sm text-muted-foreground">A public page needs hosted Renfy. Until then your profile stays on this computer.</p>
				)}
			</SettingsGroup>
			<SettingsGroup label="What to show" testid="group-profile-blocks">
				{PROFILE_BLOCKS.map((b) => (
					<SettingsRow key={b} label={BLOCK_LABELS[b].label} hint={BLOCK_LABELS[b].hint} testid={`row-profile-block-${b}`}>
						<Toggle checked={!settings.hide.includes(b)} label={`Show ${BLOCK_LABELS[b].label}`} onChange={(on) => onSave({ hide: toggled(settings.hide, b, !on) as ProfileBlock[] })} />
					</SettingsRow>
				))}
			</SettingsGroup>
			<SettingsGroup label="Tracks" testid="group-profile-tracks">
				{tracks.length === 0 ? (
					<p className="py-3 text-sm text-muted-foreground">You have no tracks yet.</p>
				) : (
					tracks.map((t) => (
						<SettingsRow key={t.id} label={t.title} hint="Show on my profile" testid={`row-profile-track-${t.id}`}>
							<Toggle checked={!settings.hiddenTracks.includes(t.id)} label={`Show ${t.title} on my profile`} onChange={(on) => onSave({ hiddenTracks: toggled(settings.hiddenTracks, t.id, !on) })} />
						</SettingsRow>
					))
				)}
			</SettingsGroup>
		</SettingsSection>
	);
}

export function ProfileSection({ hosted }: { hosted: boolean }) {
	const [settings, setSettings] = useState<ProfileSettings | null>(null);
	const [tracks, setTracks] = useState<ProfileTrackChoice[]>([]);
	const [gateway, setGateway] = useState<PublicState>({ address: null, public: false });
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let live = true;
		fetch("/api/profile")
			.then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
			.then((body: { settings: ProfileSettings; view: { tracks: ProfileTrackChoice[] } }) => {
				if (!live) return;
				setSettings(body.settings);
				setTracks(body.view.tracks.map((t) => ({ id: t.id, title: t.title })));
			})
			.catch(() => live && setError("Your profile settings couldn’t be loaded. Refresh the page to try again."));
		if (hosted) {
			// No gateway answer (404, offline) just means no address yet.
			hostingCall<PublicState>("/profile").then((r) => {
				if (live && r.ok && r.data) setGateway({ address: r.data.address ?? null, public: r.data.public === true });
			});
		}
		return () => {
			live = false;
		};
	}, [hosted]);

	async function save(change: Partial<ProfileSettings>): Promise<boolean> {
		setError(null);
		const res = await fetch("/api/profile", {
			method: "PUT",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(change),
		}).catch(() => null);
		const body = (await res?.json().catch(() => null)) as { settings?: ProfileSettings; error?: string } | null;
		if (!res?.ok || !body?.settings) {
			setError(body?.error ?? "That couldn’t be saved. Try again.");
			return false;
		}
		setSettings(body.settings);
		return true;
	}

	async function claim(address: string) {
		setError(null);
		const r = await hostingCall<PublicState>("/profile", { method: "PUT", body: { address } });
		if (!r.ok) {
			setError(r.error);
			return;
		}
		setGateway({ address: r.data?.address ?? address, public: r.data?.public === true });
	}

	async function setPublic(on: boolean) {
		// The app checks the name first; the gateway then does the publishing.
		if (!(await save({ public: on }))) return;
		const r = await hostingCall<PublicState>("/profile", { method: "PUT", body: { public: on } });
		if (!r.ok) {
			setError(r.error);
			await save({ public: false });
			return;
		}
		setGateway((g) => ({ address: r.data?.address ?? g.address, public: on }));
	}

	if (!settings) return error ? <p role="alert" className="text-sm text-destructive">{error}</p> : <p className="text-sm text-muted-foreground">Loading…</p>;
	return (
		<ProfileSectionBody
			settings={settings}
			tracks={tracks}
			hosted={hosted}
			address={gateway.address}
			publicOn={settings.public && gateway.public}
			error={error}
			onSave={(change) => void save(change)}
			onAddress={(a) => void claim(a)}
			onPublic={(on) => void setPublic(on)}
		/>
	);
}
