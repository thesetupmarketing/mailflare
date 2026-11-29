"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Globe2, KeyRound, Mail, ShieldCheck } from "@/components/icons";
import { Card } from "@/components/ui/card";
import { useCurrentUser } from "@/hooks/use-current-user";

export default function MigrationAndClientsPage() {
	const user = useCurrentUser();
	const isOwner = !!user?.isPrimaryAdmin;

	const providers = [
		{
			name: "Google Workspace / Gmail",
			steps: "Export mail via Google Takeout (MBOX) or enable IMAP, then upload directly in the Import Center.",
			badge: "MBOX / EML Ready",
		},
		{
			name: "Microsoft 365 / Outlook",
			steps: "Export PST/EML archives or connect Outlook Desktop via App Passwords & IMAP/SMTP.",
			badge: "Outlook & Exchange",
		},
		{
			name: "Zoho Mail / cPanel / Roundcube",
			steps: "Download MBOX/EML backup from Zoho or cPanel Webmail and bulk-import preserving folders.",
			badge: "1-Click MBOX",
		},
	];

	return (
		<div className="space-y-6 pb-8">
			<div>
				<span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${isOwner ? "bg-amber-100 text-amber-900" : "bg-blue-50 text-blue-700 border border-blue-200/70"}`}>
					{isOwner ? "Platform Migration" : "Data Migration & Mail Clients"}
				</span>
				<h1 className="mt-2 text-2xl md:text-3xl font-semibold text-neutral-900">
					Email Migration & Client Setup
				</h1>
				<p className="mt-1 text-sm text-neutral-500">
					Migrate emails from Google Workspace, Microsoft 365, or Zoho Mail, and connect Outlook, Apple Mail, or mobile apps.
				</p>
			</div>

			{/* Primary Actions */}
			<div className="grid gap-4 md:grid-cols-2">
				<Card className="rounded-3xl border border-neutral-200/80 bg-white p-6 shadow-2xs flex flex-col justify-between">
					<div>
						<div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
							<Mail className="h-5 w-5" />
						</div>
						<h2 className="mt-4 text-lg font-semibold text-neutral-900">Bulk MBOX / EML Import & Export</h2>
						<p className="mt-1 text-sm text-neutral-500">
							Import entire mailbox archives from Google Takeout, Zoho, Thunderbird, or cPanel while preserving folder hierarchy and timestamps.
						</p>
					</div>
					<Link
						href="/settings/import-export"
						className="mt-5 inline-flex w-fit items-center gap-2 rounded-full bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
					>
						Open Import & Export Tool <ArrowRight className="h-4 w-4" />
					</Link>
				</Card>

				<Card className="rounded-3xl border border-neutral-200/80 bg-white p-6 shadow-2xs flex flex-col justify-between">
					<div>
						<div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
							<KeyRound className="h-5 w-5" />
						</div>
						<h2 className="mt-4 text-lg font-semibold text-neutral-900">App Passwords for Outlook & Apple Mail</h2>
						<p className="mt-1 text-sm text-neutral-500">
							Generate dedicated per-device credentials for IMAP, SMTP, CalDAV, and CardDAV clients without exposing your primary password.
						</p>
					</div>
					<Link
						href="/settings/app-passwords"
						className="mt-5 inline-flex w-fit items-center gap-2 rounded-full border border-neutral-200 bg-white px-5 py-2.5 text-sm font-medium text-neutral-800 transition hover:bg-neutral-50"
					>
						Manage App Passwords <ArrowRight className="h-4 w-4" />
					</Link>
				</Card>
			</div>

			{/* Supported Migration Sources */}
			<Card className="rounded-3xl border border-neutral-200/80 bg-white p-6 shadow-2xs">
				<h2 className="text-base font-semibold text-neutral-900">Supported Migration Paths</h2>
				<div className="mt-4 grid gap-4 md:grid-cols-3">
					{providers.map((p) => (
						<div key={p.name} className="rounded-2xl border border-neutral-100 bg-neutral-50/70 p-4">
							<div className="flex items-center justify-between gap-2">
								<span className="text-sm font-semibold text-neutral-900">{p.name}</span>
								<span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-blue-700 border border-blue-100">
									{p.badge}
								</span>
							</div>
							<p className="mt-2 text-xs leading-relaxed text-neutral-500">{p.steps}</p>
						</div>
					))}
				</div>
			</Card>

			{/* Protocol & Sync Summary */}
			<Card className="rounded-3xl border border-neutral-200/80 bg-white p-6 shadow-2xs">
				<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<div>
						<h2 className="text-base font-semibold text-neutral-900">Enterprise Sync & Protocols</h2>
						<p className="text-xs text-neutral-500">JMAP, IMAP/SMTP, CalDAV (Calendar), and CardDAV (Contacts) support.</p>
					</div>
					<Link href="/general" className="text-xs font-semibold text-blue-600 hover:underline">
						Check CalDAV/CardDAV Status →
					</Link>
				</div>
				<div className="mt-4 grid gap-3 sm:grid-cols-3">
					{[
						{ label: "JMAP Modern Sync", desc: "Ultra-fast push mail & search", icon: Globe2 },
						{ label: "TLS 1.3 Transport", desc: "End-to-end encrypted relay", icon: ShieldCheck },
						{ label: "Auto-Reply & Rules", desc: "Server-side Sieve & OOO", icon: CheckCircle2 },
					].map((item) => {
						const Icon = item.icon;
						return (
							<div key={item.label} className="flex items-start gap-3 rounded-2xl bg-neutral-50 p-3.5">
								<Icon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
								<div>
									<p className="text-xs font-semibold text-neutral-900">{item.label}</p>
									<p className="text-[11px] text-neutral-500">{item.desc}</p>
								</div>
							</div>
						);
					})}
				</div>
			</Card>
		</div>
	);
}
