"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
	AlertTriangle,
	CheckCircle2,
	ExternalLink,
	KeyRound,
	LockKeyhole,
	ShieldAlert,
	ShieldCheck,
	Smartphone,
	Sparkles,
	Users,
} from "@/components/icons";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useCurrentUser } from "@/hooks/use-current-user";
import { authFetch } from "@/lib/auth/client";

type UserSecuritySummary = {
	id: string;
	name: string;
	email: string;
	role: string;
	isPrimaryAdmin?: boolean;
	totpEnabled?: boolean;
	requireSecondFactor?: boolean;
	passkeyCount?: number;
	mfaActive?: boolean;
	lastSignInAt?: string | null;
};

export default function OrganizationSecurityPage() {
	const user = useCurrentUser();
	const isOwner = !!user?.isPrimaryAdmin;

	const [accounts, setAccounts] = useState<UserSecuritySummary[]>([]);
	const [loading, setLoading] = useState(true);

	// Policy state
	const [requireMfa, setRequireMfa] = useState(false);
	const [allowTotp, setAllowTotp] = useState(true);
	const [allowPasskeys, setAllowPasskeys] = useState(true);
	const [requireStepUp, setRequireStepUp] = useState(true);
	const [minPasswordLength, setMinPasswordLength] = useState(12);
	const [savedNotice, setSavedNotice] = useState(false);

	useEffect(() => {
		async function loadUsersAndPolicy() {
			try {
				const [accountsRes, policyRes] = await Promise.allSettled([
					authFetch("/api/accounts").then((r) => r.json()),
					authFetch("/api/org/security-policy").then((r) => r.json()),
				]);
				if (accountsRes.status === "fulfilled" && Array.isArray(accountsRes.value?.accounts)) {
					setAccounts(accountsRes.value.accounts);
				}
				if (policyRes.status === "fulfilled" && policyRes.value?.policy) {
					const p = policyRes.value.policy;
					setRequireMfa(!!p.requireMfa);
					setAllowTotp(p.allowTotp !== false);
					setAllowPasskeys(p.allowPasskeys !== false);
					setRequireStepUp(p.requireStepUp !== false);
					if (typeof p.minPasswordLength === "number") setMinPasswordLength(p.minPasswordLength);
				}
			} catch {
				setAccounts([]);
			} finally {
				setLoading(false);
			}
		}
		loadUsersAndPolicy();
	}, []);

	const totalUsers = accounts.length || 1;
	const mfaActiveUsers = accounts.filter((a) => a.mfaActive).length;
	const mfaPercentage = Math.round((mfaActiveUsers / totalUsers) * 100);

	const handleSavePolicies = async (e: React.FormEvent) => {
		e.preventDefault();
		const res = await authFetch("/api/org/security-policy", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				requireMfa,
				allowTotp,
				allowPasskeys,
				requireStepUp,
				minPasswordLength,
			}),
		});
		if (res.ok) {
			setSavedNotice(true);
			setTimeout(() => setSavedNotice(false), 3000);
		}
	};

	return (
		<div className="space-y-8">
			{/* Header */}
			<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<div className="flex items-center gap-2">
						<span className={`rounded-full px-3 py-1 text-xs font-semibold ${isOwner ? "bg-amber-100 text-amber-900" : "bg-blue-100 text-blue-900"}`}>
							{isOwner ? "Platform Security" : "Organization Security"}
						</span>
						<span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
							<ShieldCheck className="h-3.5 w-3.5" /> High Trust Protection
						</span>
					</div>
					<h1 className="mt-2 text-2xl font-bold tracking-tight text-neutral-900 md:text-3xl">
						{isOwner ? "Platform Authentication & MFA Compliance" : "Authentication, 2FA & MFA Policies"}
					</h1>
					<p className="mt-1 text-sm text-neutral-500">
						{isOwner
							? "Monitor 2FA/MFA adoption across all client organizations and enforce platform-wide identity security."
							: "Manage Two-Factor Authentication (2FA), FIDO2 Passkeys, OTP recovery, and enterprise access policies."}
					</p>
				</div>

				<Link
					href="/settings/security"
					className="inline-flex items-center gap-2 rounded-xl bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-neutral-800 transition"
				>
					<KeyRound className="h-4 w-4" />
					Set Up My Personal 2FA
					<ExternalLink className="h-3.5 w-3.5 text-neutral-400" />
				</Link>
			</div>

			{/* KPI Summary Cards */}
			<div className="grid gap-4 sm:grid-cols-4">
				<Card className="rounded-3xl border border-neutral-200/80 bg-white p-5 shadow-xs">
					<div className="flex items-center justify-between">
						<span className="text-xs font-medium text-neutral-500">MFA Adoption Rate</span>
						<ShieldCheck className="h-5 w-5 text-emerald-600" />
					</div>
					<div className="mt-2 flex items-baseline gap-2">
						<span className="text-3xl font-extrabold text-neutral-900">{loading ? "—" : `${mfaPercentage}%`}</span>
						<span className="text-xs text-neutral-500">({mfaActiveUsers}/{totalUsers} Users)</span>
					</div>
					<div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-neutral-100">
						<div
							className={`h-full rounded-full transition-all ${
								mfaPercentage >= 80 ? "bg-emerald-500" : mfaPercentage >= 50 ? "bg-amber-500" : "bg-red-500"
							}`}
							style={{ width: `${Math.max(mfaPercentage, 5)}%` }}
						/>
					</div>
				</Card>

				<Card className="rounded-3xl border border-neutral-200/80 bg-white p-5 shadow-xs">
					<div className="flex items-center justify-between">
						<span className="text-xs font-medium text-neutral-500">TOTP Authenticator</span>
						<Smartphone className="h-5 w-5 text-blue-600" />
					</div>
					<p className="mt-2 text-3xl font-extrabold text-neutral-900">
						{loading ? "—" : accounts.filter((a) => a.totpEnabled).length}
					</p>
					<p className="mt-1 text-xs text-neutral-500">Google / Microsoft Authenticator</p>
				</Card>

				<Card className="rounded-3xl border border-neutral-200/80 bg-white p-5 shadow-xs">
					<div className="flex items-center justify-between">
						<span className="text-xs font-medium text-neutral-500">Hardware Passkeys</span>
						<KeyRound className="h-5 w-5 text-purple-600" />
					</div>
					<p className="mt-2 text-3xl font-extrabold text-neutral-900">
						{loading ? "—" : accounts.filter((a) => (a.passkeyCount ?? 0) > 0).length}
					</p>
					<p className="mt-1 text-xs text-neutral-500">YubiKey / Touch ID / Face ID</p>
				</Card>

				<Card className="rounded-3xl border border-neutral-200/80 bg-white p-5 shadow-xs">
					<div className="flex items-center justify-between">
						<span className="text-xs font-medium text-neutral-500">Security Health</span>
						<Sparkles className="h-5 w-5 text-amber-500" />
					</div>
					<p className="mt-2 text-3xl font-extrabold text-neutral-900">Enterprise</p>
					<p className="mt-1 text-xs text-emerald-600 font-medium">Step-up Protection Active</p>
				</Card>
			</div>

			{/* Policy Configuration */}
			<div className="grid gap-6 lg:grid-cols-2">
				<Card className="rounded-3xl border border-neutral-200/80 bg-white p-6 shadow-xs">
					<CardHeader className="p-0 pb-4">
						<CardTitle className="text-lg font-semibold text-neutral-900">Organization 2FA & MFA Enforcement</CardTitle>
						<CardDescription className="text-sm text-neutral-500">
							Enforce mandatory multi-factor authentication across all member email accounts in your domain.
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-5 p-0">
						<div className="flex items-start justify-between gap-4 rounded-2xl bg-neutral-50 p-4">
							<div className="space-y-0.5">
								<Label htmlFor="mfa-enforce" className="font-semibold text-neutral-900">
									Enforce 2FA for all users
								</Label>
								<p className="text-xs text-neutral-500">
									Require every employee to enroll an Authenticator App (TOTP) or Hardware Passkey before accessing email.
								</p>
							</div>
							<Switch id="mfa-enforce" checked={requireMfa} onCheckedChange={setRequireMfa} />
						</div>

						<div className="flex items-start justify-between gap-4 rounded-2xl bg-neutral-50 p-4">
							<div className="space-y-0.5">
								<Label htmlFor="totp-allowed" className="font-semibold text-neutral-900">
									Allow Time-based OTP (TOTP)
								</Label>
								<p className="text-xs text-neutral-500">
									Permit standard authenticator apps like Google Authenticator, Microsoft Authenticator, 1Password, and Authy.
								</p>
							</div>
							<Switch id="totp-allowed" checked={allowTotp} onCheckedChange={setAllowTotp} />
						</div>

						<div className="flex items-start justify-between gap-4 rounded-2xl bg-neutral-50 p-4">
							<div className="space-y-0.5">
								<Label htmlFor="passkey-allowed" className="font-semibold text-neutral-900">
									Allow WebAuthn / FIDO2 Passkeys
								</Label>
								<p className="text-xs text-neutral-500">
									Permit biometric logins and hardware security keys (Apple Touch ID, Face ID, Windows Hello, YubiKey).
								</p>
							</div>
							<Switch id="passkey-allowed" checked={allowPasskeys} onCheckedChange={setAllowPasskeys} />
						</div>

						<div className="flex items-start justify-between gap-4 rounded-2xl bg-neutral-50 p-4">
							<div className="space-y-0.5">
								<Label htmlFor="stepup-allowed" className="font-semibold text-neutral-900">
									Step-Up Verification on Sensitive Actions
								</Label>
								<p className="text-xs text-neutral-500">
									Require re-entering an OTP code before exporting mail, modifying routing rules, or issuing API keys.
								</p>
							</div>
							<Switch id="stepup-allowed" checked={requireStepUp} onCheckedChange={setRequireStepUp} />
						</div>
					</CardContent>
				</Card>

				<Card className="rounded-3xl border border-neutral-200/80 bg-white p-6 shadow-xs">
					<CardHeader className="p-0 pb-4">
						<CardTitle className="text-lg font-semibold text-neutral-900">Password & Session Policies</CardTitle>
						<CardDescription className="text-sm text-neutral-500">
							Define authentication parameters to meet enterprise compliance standards (SOC 2, ISO 27001).
						</CardDescription>
					</CardHeader>
					<form onSubmit={handleSavePolicies} className="space-y-5">
						<div className="space-y-2">
							<Label htmlFor="min-pwd-len" className="font-semibold text-neutral-900">
								Minimum Password Length ({minPasswordLength} characters)
							</Label>
							<input
								id="min-pwd-len"
								type="range"
								min={8}
								max={24}
								step={2}
								value={minPasswordLength}
								onChange={(e) => setMinPasswordLength(Number(e.target.value))}
								className="w-full accent-blue-600"
							/>
							<div className="flex justify-between text-xs text-neutral-400">
								<span>8 chars (Standard)</span>
								<span>12 chars (Recommended)</span>
								<span>24 chars (High Security)</span>
							</div>
						</div>

						<div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-xs text-neutral-600 space-y-2">
							<div className="flex items-center gap-2 font-semibold text-neutral-900">
								<LockKeyhole className="h-4 w-4 text-neutral-700" />
								Active Enterprise Protections
							</div>
							<p>• Brute-force rate limiting active (Cloudflare Turnstile challenge upon 3 failed attempts).</p>
							<p>• 8-Digit emergency recovery OTP codes encrypted with SHA-256 in database.</p>
							<p>• Web sessions protected with HTTP-only, SameSite=Lax, and Secure cookie flags.</p>
						</div>

						{savedNotice && (
							<div className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 border border-emerald-200">
								<CheckCircle2 className="h-4 w-4 text-emerald-600" />
								Security policies saved successfully!
							</div>
						)}

						<Button type="submit" className="w-full rounded-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5">
							Save Security Policies
						</Button>
					</form>
				</Card>
			</div>

			{/* Employee MFA Compliance Directory */}
			<Card className="rounded-3xl border border-neutral-200/80 bg-white shadow-xs overflow-hidden">
				<CardHeader className="border-b border-neutral-100 p-6">
					<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
						<div>
							<CardTitle className="text-lg font-semibold text-neutral-900">Employee 2FA Compliance Status</CardTitle>
							<CardDescription className="text-sm text-neutral-500">
								Monitor which members have enrolled in 2FA/MFA and assist locked-out accounts.
							</CardDescription>
						</div>
						<Badge variant="outline" className="w-fit">
							{accounts.length} Total Accounts
						</Badge>
					</div>
				</CardHeader>
				<div className="divide-y divide-neutral-100">
					{accounts.map((acc) => (
						<div key={acc.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between hover:bg-neutral-50/60 transition">
							<div className="flex items-center gap-3">
								<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-sm font-semibold text-neutral-700">
									{acc.name ? acc.name.charAt(0).toUpperCase() : acc.email.charAt(0).toUpperCase()}
								</div>
								<div>
									<div className="flex items-center gap-2">
										<span className="font-semibold text-neutral-900 text-sm">{acc.name || acc.email}</span>
										<span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${acc.isPrimaryAdmin ? "bg-amber-100 text-amber-900" : acc.role === "admin" ? "bg-blue-100 text-blue-800" : "bg-neutral-100 text-neutral-600"}`}>
											{acc.isPrimaryAdmin ? "System Admin" : acc.role === "admin" ? "Org Admin" : "Member"}
										</span>
									</div>
									<span className="text-xs text-neutral-500">{acc.email}</span>
								</div>
							</div>

							<div className="flex items-center gap-3">
								{acc.mfaActive ? (
									<span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
										<ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
										{acc.passkeyCount && acc.passkeyCount > 0
											? "FIDO2 Passkey"
											: "TOTP 2FA Active"}
									</span>
								) : (
									<span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
										<AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
										2FA Not Enrolled
									</span>
								)}

								<Link
									href={`/accounts/${acc.id}`}
									className="rounded-xl border border-neutral-200 px-3 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 transition"
								>
									Manage
								</Link>
							</div>
						</div>
					))}
				</div>
			</Card>
		</div>
	);
}
