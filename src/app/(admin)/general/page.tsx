"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useCurrentUser } from "@/hooks/use-current-user";
import { authFetch } from "@/lib/auth/client";
import { loadGeneralSettings, saveGeneralSettings } from "./utils";

export default function GeneralSettingsPage() {
	const { t } = useLanguage();
	const currentUser = useCurrentUser();
	const isOwner = !!currentUser?.isPrimaryAdmin;
	const [maxMb, setMaxMb] = useState(25);
	const [ceilingMb, setCeilingMb] = useState(25);
	const [loaded, setLoaded] = useState(false);
	const [saving, setSaving] = useState(false);
	const [status, setStatus] = useState("");
	const [unlimited, setUnlimited] = useState(true);
	const [limitGb, setLimitGb] = useState(10);
	const [driveSaving, setDriveSaving] = useState(false);
	const [driveStatus, setDriveStatus] = useState("");
	const [davEnabled, setDavEnabled] = useState(false);
	const [davSaving, setDavSaving] = useState(false);
	const [davStatus, setDavStatus] = useState("");
	const [orgName, setOrgName] = useState("");
	const [emailFooter, setEmailFooter] = useState("");
	const [orgStatus, setOrgStatus] = useState("");
	const [relayUrl, setRelayUrl] = useState("");
	const [relaySecret, setRelaySecret] = useState("");
	const [relayStatus, setRelayStatus] = useState("");

	useEffect(() => {
		let active = true;
		void loadGeneralSettings().then((settings) => {
			if (active) { setMaxMb(settings.outboundAttachmentMaxMb); setCeilingMb(settings.outboundAttachmentCeilingMb); setUnlimited(settings.driveStorageLimitGb === null); if (settings.driveStorageLimitGb !== null) setLimitGb(settings.driveStorageLimitGb); setDavEnabled(settings.davEnabled); setLoaded(true); }
		}).catch((error) => { if (active) setStatus(error instanceof Error ? error.message : t("general.loadFailed")); });
		void authFetch("/api/org/branding").then((r) => r.json()).then((data: { branding?: { organizationName?: string; emailFooter?: string } }) => {
			if (active && data?.branding) {
				setOrgName(data.branding.organizationName ?? "");
				setEmailFooter(data.branding.emailFooter ?? "");
			}
		}).catch(() => undefined);
		if (isOwner) {
			void authFetch("/api/admin/custom-relay").then((r) => r.json()).then((data: { url?: string }) => {
				if (active && data?.url) setRelayUrl(data.url);
			}).catch(() => undefined);
		}
		return () => { active = false; };
	}, [t, isOwner]);

	async function save(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setSaving(true);
		setStatus("");
		try {
			const settings = await saveGeneralSettings({ outboundAttachmentMaxMb: maxMb });
			setMaxMb(settings.outboundAttachmentMaxMb);
			setStatus(t("general.saved"));
		} catch (error) {
			setStatus(error instanceof Error ? error.message : t("general.saveFailed"));
		} finally { setSaving(false); }
	}

	async function saveDrive(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setDriveSaving(true);
		setDriveStatus("");
		try {
			const settings = await saveGeneralSettings({ driveStorageLimitGb: unlimited ? null : limitGb });
			setUnlimited(settings.driveStorageLimitGb === null);
			if (settings.driveStorageLimitGb !== null) setLimitGb(settings.driveStorageLimitGb);
			setDriveStatus(t("general.driveSaved"));
		} catch (error) {
			setDriveStatus(error instanceof Error ? error.message : t("general.saveFailed"));
		} finally { setDriveSaving(false); }
	}

	async function saveDav(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setDavSaving(true);
		setDavStatus("");
		try {
			const settings = await saveGeneralSettings({ davEnabled });
			setDavEnabled(settings.davEnabled);
			setDavStatus(t("general.davSaved"));
		} catch (error) {
			setDavStatus(error instanceof Error ? error.message : t("general.saveFailed"));
		} finally { setDavSaving(false); }
	}

	return <div className="space-y-6">
		<div><h1 className="text-2xl md:text-3xl font-medium text-neutral-900">{t("general.title")}</h1><p className="mt-2 text-sm text-neutral-500">{t("general.description")}</p></div>
		<Card className="rounded-3xl border-0 bg-white p-6">
			<CardHeader className="py-0"><CardTitle>{t("general.attachments")}</CardTitle></CardHeader>
			<CardContent className="pt-6"><form onSubmit={save} className="space-y-4">
				<div className="space-y-2"><Label htmlFor="attachment-limit">{t("general.maxAttachments")}</Label><Input id="attachment-limit" type="number" min="1" max={ceilingMb} step="1" value={maxMb} onChange={(event) => setMaxMb(Number(event.target.value))} disabled={!loaded || saving} className="max-w-40" required /><p className="text-sm text-neutral-500">{t("general.appliesToMax", { max: ceilingMb })}</p></div>
				<div className="space-y-2 rounded-xl bg-neutral-50 p-4 text-sm text-neutral-700"><p>{t("general.cloudflareLimit")}</p><p>{t("general.largeFiles")}</p><p>{t("general.largeFilesOthers")}</p></div>
				{status && <p role="status" className="text-sm text-neutral-700">{status}</p>}
				<Button type="submit" disabled={!loaded || saving || !Number.isInteger(maxMb) || maxMb < 1 || maxMb > ceilingMb}>{saving ? t("common.saving") : t("general.save")}</Button>
			</form></CardContent>
		</Card>
		<Card className="rounded-3xl border-0 bg-white p-6">
			<CardHeader className="py-0"><CardTitle>{t("general.drive")}</CardTitle></CardHeader>
			<CardContent className="pt-6"><form onSubmit={saveDrive} className="space-y-4">
				<div className="flex items-center gap-3"><Switch id="drive-unlimited" checked={unlimited} onCheckedChange={setUnlimited} disabled={!loaded || driveSaving} /><Label htmlFor="drive-unlimited">{t("general.driveUnlimited")}</Label></div>
				{!unlimited && <div className="space-y-2"><Label htmlFor="drive-limit">{t("general.driveLimit")}</Label><Input id="drive-limit" type="number" min="0.01" max="1000000" step="any" value={limitGb} onChange={(event) => setLimitGb(Number(event.target.value))} disabled={!loaded || driveSaving} className="max-w-40" required /></div>}
				<p className="text-sm text-neutral-500">{t("general.driveHint")}</p>
				{driveStatus && <p role="status" className="text-sm text-neutral-700">{driveStatus}</p>}
				<Button type="submit" disabled={!loaded || driveSaving || (!unlimited && !(limitGb > 0))}>{driveSaving ? t("common.saving") : t("general.save")}</Button>
			</form></CardContent>
		</Card>
		<Card className="rounded-3xl border-0 bg-white p-6">
			<CardHeader className="py-0"><CardTitle>{t("general.dav")}</CardTitle></CardHeader>
			<CardContent className="pt-6"><form onSubmit={saveDav} className="space-y-4">
				<div className="flex items-center gap-3"><Switch id="dav-enabled" checked={davEnabled} onCheckedChange={setDavEnabled} disabled={!loaded || davSaving} /><Label htmlFor="dav-enabled">{t("general.davEnabled")}</Label></div>
				<p className="text-sm text-neutral-500">{t("general.davHint")}</p>
				{davStatus && <p role="status" className="text-sm text-neutral-700">{davStatus}</p>}
				<Button type="submit" disabled={!loaded || davSaving}>{davSaving ? t("common.saving") : t("general.save")}</Button>
			</form></CardContent>
		</Card>
		<Card className="rounded-3xl border-0 bg-white p-6">
			<CardHeader className="py-0"><CardTitle>Organization Profile &amp; Email Footer</CardTitle></CardHeader>
			<CardContent className="pt-6">
				<form
					onSubmit={async (e) => {
						e.preventDefault();
						setOrgStatus("");
						const res = await authFetch("/api/org/branding", {
							method: "PUT",
							headers: { "Content-Type": "application/json" },
							body: JSON.stringify({ organizationName: orgName, emailFooter }),
						});
						setOrgStatus(res.ok ? "Organization profile saved" : "Failed to save organization profile");
					}}
					className="space-y-4"
				>
					<div className="space-y-2">
						<Label htmlFor="org-name">Organization Display Name</Label>
						<Input id="org-name" value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="e.g. Acme Corporation" />
					</div>
					<div className="space-y-2">
						<Label htmlFor="org-footer">Default Outbound Disclaimer / Footer</Label>
						<Input id="org-footer" value={emailFooter} onChange={(e) => setEmailFooter(e.target.value)} placeholder="e.g. Confidential — Acme Corporation" />
					</div>
					{orgStatus && <p role="status" className="text-sm text-neutral-700">{orgStatus}</p>}
					<Button type="submit">Save Organization Profile</Button>
				</form>
			</CardContent>
		</Card>
		{isOwner && (
			<Card className="rounded-3xl border-0 bg-white p-6">
				<CardHeader className="py-0"><CardTitle>Self-Hosted Custom Mail Engine (HTTPS Relay)</CardTitle></CardHeader>
				<CardContent className="pt-6">
					<form
						onSubmit={async (e) => {
							e.preventDefault();
							setRelayStatus("");
							const res = await authFetch("/api/admin/custom-relay", {
								method: "PUT",
								headers: { "Content-Type": "application/json" },
								body: JSON.stringify({ url: relayUrl, ...(relaySecret ? { secret: relaySecret } : {}) }),
							});
							const data = (await res.json().catch(() => ({}))) as { error?: string };
							setRelayStatus(res.ok ? "Self-hosted mail relay saved" : data.error ?? "Failed to save relay");
						}}
						className="space-y-4"
					>
						<p className="text-sm text-neutral-500">
							Route outbound mail through your own VPS mail engine (Stalwart, Postal, or Postfix) with zero third-party per-email fees.
						</p>
						<div className="space-y-2">
							<Label htmlFor="relay-url">Relay HTTPS Endpoint URL</Label>
							<Input id="relay-url" value={relayUrl} onChange={(e) => setRelayUrl(e.target.value)} placeholder="https://mail-relay.yourdomain.com/send" />
						</div>
						<div className="space-y-2">
							<Label htmlFor="relay-secret">Bearer Secret Token</Label>
							<Input id="relay-secret" type="password" value={relaySecret} onChange={(e) => setRelaySecret(e.target.value)} placeholder="Leave blank to keep existing secret" />
						</div>
						{relayStatus && <p role="status" className="text-sm text-neutral-700">{relayStatus}</p>}
						<Button type="submit">Save Self-Hosted Relay</Button>
					</form>
				</CardContent>
			</Card>
		)}
	</div>;
}
