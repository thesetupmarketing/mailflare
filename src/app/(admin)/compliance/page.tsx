"use client";

import Link from "next/link";
import { useState } from "react";
import { Activity, ArrowRight, CheckCircle2, Download, KeyRound, ShieldAlert, ShieldCheck } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useCurrentUser } from "@/hooks/use-current-user";

export default function ComplianceAndVaultPage() {
	const user = useCurrentUser();
	const isOwner = !!user?.isPrimaryAdmin;
	const [exporting, setExporting] = useState(false);

	async function handleExportArchive() {
		setExporting(true);
		try {
			const res = await fetch("/api/org/export");
			if (!res.ok) return;
			const blob = await res.blob();
			const url = URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			const host = user?.email?.split("@")[1] || "organization";
			a.download = `qurexmail-archive-${host}-${new Date().toISOString().slice(0, 10)}.json`;
			a.click();
			URL.revokeObjectURL(url);
		} finally {
			setExporting(false);
		}
	}

	const controls = [
		{
			title: "DMARC, SPF & DKIM Alignment",
			description: "Cryptographic email signing and anti-spoofing enforcement across all organization domains.",
			status: "Enforced",
			href: "/deliverability",
			icon: ShieldAlert,
		},
		{
			title: "Zero-Trust 2FA & Passkey Policy",
			description: "TOTP authenticator apps, FIDO2 hardware keys, and SHA-256 encrypted recovery OTPs.",
			status: "Active",
			href: "/security",
			icon: KeyRound,
		},
		{
			title: "Audit & Sign-In Trail",
			description: "Immutable administrative and authentication event logging scoped to your organization.",
			status: "Recording",
			href: "/audit-logs",
			icon: Activity,
		},
		{
			title: "Anti-Spam & Threat Intelligence",
			description: "Real-time Spamhaus, abuse.ch malware feeds, and brand impersonation protection.",
			status: "Protected",
			href: "/spam-filter",
			icon: ShieldCheck,
		},
	];

	return (
		<div className="space-y-6 pb-8">
			<div>
				<span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${isOwner ? "bg-amber-100 text-amber-900" : "bg-blue-50 text-blue-700 border border-blue-200/70"}`}>
					{isOwner ? "Platform Governance" : "Governance & Compliance"}
				</span>
				<h1 className="mt-2 text-2xl md:text-3xl font-semibold text-neutral-900">
					Compliance, Retention & Security Vault
				</h1>
				<p className="mt-1 text-sm text-neutral-500">
					Enterprise governance controls for SOC 2, ISO 27001, GDPR, and zero-trust mail security.
				</p>
			</div>

			<div className="grid gap-4 md:grid-cols-2">
				{controls.map((item) => {
					const Icon = item.icon;
					return (
						<Link key={item.href} href={item.href} className="group">
							<Card className="h-full rounded-3xl border border-neutral-200/80 bg-white p-6 shadow-2xs transition hover:border-blue-300 hover:shadow-md">
								<div className="flex items-start justify-between">
									<div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
										<Icon className="h-5 w-5" />
									</div>
									<span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
										<CheckCircle2 className="h-3 w-3" /> {item.status}
									</span>
								</div>
								<h2 className="mt-4 text-base font-semibold text-neutral-900 group-hover:text-blue-700">
									{item.title}
								</h2>
								<p className="mt-1 text-xs leading-relaxed text-neutral-500">{item.description}</p>
								<div className="mt-4 flex items-center gap-1 text-xs font-semibold text-blue-600">
									Configure policy <ArrowRight className="h-3.5 w-3.5" />
								</div>
							</Card>
						</Link>
					);
				})}
			</div>

			{/* Organization Archive Export */}
			<Card className="rounded-3xl border border-neutral-200/80 bg-white p-6 shadow-2xs">
				<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
					<div>
						<h2 className="text-base font-semibold text-neutral-900">Organization Data Export & Archive</h2>
						<p className="mt-1 text-xs text-neutral-500">
							Download a scoped compliance archive of your organization&apos;s domains, users, mailboxes, and messages.
						</p>
					</div>
					<Button
						type="button"
						onClick={handleExportArchive}
						disabled={exporting}
						className="rounded-full bg-neutral-900 hover:bg-neutral-800 text-white shrink-0"
					>
						<Download className="h-4 w-4" />
						{exporting ? "Exporting..." : "Download Organization Archive"}
					</Button>
				</div>
			</Card>
		</div>
	);
}
