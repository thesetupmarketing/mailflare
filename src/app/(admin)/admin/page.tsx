"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
	Activity,
	ArrowRight,
	BadgeDollarSign,
	Bot,
	Building2,
	CheckCircle2,
	DatabaseBackup,
	Globe2,
	KeyRound,
	Mail,
	Palette,
	Route,
	Search,
	ShieldAlert,
	ShieldCheck,
	Sparkles,
	Users,
} from "@/components/icons";
import { AdminUpdateCard } from "@/components/admin-update-card";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useCurrentUser } from "@/hooks/use-current-user";
import { authFetch } from "@/lib/auth/client";

export default function AdminSettingsPage() {
	const user = useCurrentUser();
	const isOwner = user?.isPrimaryAdmin ?? false;
	const [search, setSearch] = useState("");

	const [stats, setStats] = useState({
		accountsCount: 0,
		mfaActiveCount: 0,
		domainsCount: 0,
		mailboxesCount: 0,
		primaryDomain: "",
		seatLimit: null as number | null,
		loading: true,
	});

	useEffect(() => {
		async function loadStats() {
			try {
				const [accountsRes, domainsRes, mailboxesRes] = await Promise.allSettled([
					authFetch("/api/accounts").then((r) => r.json()),
					authFetch("/api/domains").then((r) => r.json()),
					authFetch("/api/mailboxes").then((r) => r.json()),
				]);

				const accountsData = accountsRes.status === "fulfilled" ? accountsRes.value : {};
				const domainsData = domainsRes.status === "fulfilled" ? domainsRes.value : {};
				const mailboxesData = mailboxesRes.status === "fulfilled" ? mailboxesRes.value : {};

				const accountsList = Array.isArray(accountsData?.accounts) ? accountsData.accounts : [];
				const domainsList = Array.isArray(domainsData?.domains) ? domainsData.domains : [];
				const mailboxesList = Array.isArray(mailboxesData?.mailboxes) ? mailboxesData.mailboxes : [];

				setStats({
					accountsCount: accountsList.length,
					mfaActiveCount: accountsList.filter((a: { mfaActive?: boolean }) => a.mfaActive).length,
					domainsCount: domainsList.length,
					mailboxesCount: mailboxesList.length,
					primaryDomain: domainsList[0]?.hostname || (user?.email ? user.email.split("@")[1] : "organization"),
					seatLimit: accountsData?.seats?.limit ?? null,
					loading: false,
				});
			} catch {
				setStats((prev) => ({ ...prev, loading: false }));
			}
		}

		loadStats();
	}, [user?.email]);

	const companyDirectoryModules = [
		{
			href: "/accounts",
			title: "Users & Employees",
			description: "Provision employee email accounts, manage passwords, member aliases, and user access.",
			icon: Users,
			badge: `${stats.accountsCount} Active`,
		},
		{
			href: "/domains",
			title: "Company Domains & DNS",
			description: "Verify custom domain records (MX, SPF, DKIM) and email routing health.",
			icon: Globe2,
			badge: stats.primaryDomain,
		},
		{
			href: "/mailboxes",
			title: "Mailboxes & Aliases",
			description: "Configure individual employee inboxes, shared team mailboxes, and departmental aliases.",
			icon: Mail,
			badge: `${stats.mailboxesCount} Inboxes`,
		},
	];

	const companySecurityModules = [
		{
			href: "/security",
			title: "2FA, Passkeys & MFA",
			description: "Enforce multi-factor authentication, TOTP apps, hardware passkeys, and emergency OTP recovery.",
			icon: KeyRound,
			badge: "High Security",
		},
		{
			href: "/spam-filter",
			title: "Anti-Spam & Protection",
			description: "Configure Spamhaus, abuse.ch intelligence, custom domain brand protection, and spam heuristics.",
			icon: ShieldCheck,
		},
		{
			href: "/deliverability",
			title: "Deliverability & DMARC",
			description: "Monitor domain reputation, DMARC alignment reports, and TLS encryption health.",
			icon: ShieldAlert,
		},
		{
			href: "/routing",
			title: "Routing & Delivery Rules",
			description: "Configure inbound address filters, catch-alls, and automatic email forwarding.",
			icon: Route,
		},
		{
			href: "/activity",
			title: "Audit & Sign-in Activity",
			description: "Inspect login history, security events, and administrative actions across your domain.",
			icon: Activity,
		},
		{
			href: "/licenses",
			title: "Subscription & Seats",
			description: "Manage your company's plan, upgrade seats, update payment cards, and download invoices.",
			icon: BadgeDollarSign,
		},
	];

	const companyIntegrationsModules = [
		{
			href: "/api-keys",
			title: "API Keys & Integrations",
			description: "Generate scoped API keys for CRM, ERP, server integrations, and external mail access.",
			icon: KeyRound,
		},
		{
			href: "/webhooks",
			title: "Platform Webhooks",
			description: "Real-time webhook notifications for new incoming mail, bounces, and domain events.",
			icon: Route,
		},
		{
			href: "/agent",
			title: "AI Assistant & Rules",
			description: "Configure automated smart triage, AI drafted replies, and organizational mail rules.",
			icon: Bot,
		},
		{
			href: "/general",
			title: "Domain Storage & Limits",
			description: "Configure outbound attachment limits, WebDAV access, and organization storage policies.",
			icon: Globe2,
		},
		{
			href: "/backups",
			title: "Data Export & Backups",
			description: "Export full domain email archives and mailbox backups for compliance.",
			icon: DatabaseBackup,
		},
	];

	const ownerMasterModules = [
		{
			href: "/accounts",
			title: "Client Organizations & Users",
			description: "Inspect and manage all registered client companies, domain admins, and user mailboxes.",
			icon: Users,
		},
		{
			href: "/domains",
			title: "Global Domains & DNS Zones",
			description: "Supervise all customer domains and Cloudflare Email Routing integrations.",
			icon: Globe2,
		},
		{
			href: "/mailboxes",
			title: "All System Mailboxes",
			description: "Master overview of mailboxes, storage quotas, and alias mappings across all tenants.",
			icon: Mail,
		},
		{
			href: "/licenses",
			title: "Client Subscriptions & Revenue",
			description: "Monitor recurring monthly/yearly subscriptions, active MRR/ARR, and Stripe checkout links.",
			icon: BadgeDollarSign,
		},
		{
			href: "/spam-filter",
			title: "Spam & Security Engine",
			description: "Platform Bayesian filtering, global IP blacklists, and anti-abuse protection rules.",
			icon: ShieldCheck,
		},
		{
			href: "/activity",
			title: "Audit Logs & Activity",
			description: "Platform-wide audit trail of administrative events, logins, and DNS verifications.",
			icon: Activity,
		},
		{
			href: "/branding",
			title: "White-Label Platform Branding",
			description: "Customize platform company logo, portal title, favicon, and email footers.",
			icon: Palette,
		},
		{
			href: "/backups",
			title: "Disaster Recovery & Backups",
			description: "Generate and restore encrypted database snapshots across all tenants.",
			icon: DatabaseBackup,
		},
		{
			href: "/api-keys",
			title: "API Keys & Integrations",
			description: "Issue scoped tokens for enterprise webhooks, automations, and third-party systems.",
			icon: KeyRound,
		},
		{
			href: "/agent",
			title: "AI Assistant & Rules",
			description: "Configure workspace AI models, automated smart triage, and response templates.",
			icon: Bot,
		},
	];

	const q = search.trim().toLowerCase();
	const matchModule = (item: { title: string; description: string; href: string }) =>
		!q || item.title.toLowerCase().includes(q) || item.description.toLowerCase().includes(q) || item.href.toLowerCase().includes(q);

	const filteredOwnerModules = ownerMasterModules.filter(matchModule);
	const filteredDirectoryModules = companyDirectoryModules.filter(matchModule);
	const filteredSecurityModules = companySecurityModules.filter(matchModule);
	const filteredIntegrationsModules = companyIntegrationsModules.filter(matchModule);

	return (
		<div className="space-y-8">
			{/* Top Enterprise Banner */}
			<div className="rounded-3xl border border-neutral-200/80 bg-white p-6 md:p-8 shadow-xs">
				<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
					<div className="space-y-1">
						<div className="flex items-center gap-2">
							<span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${isOwner ? "bg-amber-100 text-amber-900" : "bg-blue-100 text-blue-900"}`}>
								{isOwner ? "Platform Console" : "Workspace Admin Console"}
							</span>
							<span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
								<CheckCircle2 className="h-3 w-3" /> System Operational
							</span>
						</div>
						<h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-neutral-900">
							{isOwner ? "Platform Control Center" : `${stats.primaryDomain.toUpperCase()} Admin Console`}
						</h1>
						<p className="text-sm text-neutral-500">
							{isOwner
								? "Global infrastructure supervision: tenant organizations, DNS zones, platform security, and billing."
								: "Manage users, custom domains, 2FA/MFA security policies, AI triage, and billing in one place."}
						</p>
					</div>

					<div className="flex items-center gap-2">
						<Link
							href="/inbox"
							className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-2 text-sm font-medium text-neutral-700 transition hover:bg-neutral-100"
						>
							<Mail className="h-4 w-4 text-neutral-500" /> Webmail Inbox
						</Link>
						<Link
							href={isOwner ? "/licenses" : "/accounts"}
							className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-blue-700"
						>
							{isOwner ? "View Revenue Portal" : "+ Add Employee"}
						</Link>
					</div>
				</div>

				{/* Key Metric Tiles */}
				<div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
					<div className="rounded-2xl border border-neutral-100 bg-neutral-50/60 p-4">
						<p className="text-xs font-medium text-neutral-500">{isOwner ? "Client Accounts" : "Active Users"}</p>
						<p className="mt-1 text-2xl font-bold text-neutral-900">{stats.loading ? "—" : stats.accountsCount}</p>
						<p className="mt-0.5 text-xs text-neutral-400">{isOwner ? "Across platform" : "Assigned seats"}</p>
					</div>
					<div className="rounded-2xl border border-neutral-100 bg-neutral-50/60 p-4">
						<p className="text-xs font-medium text-neutral-500">{isOwner ? "Active Domains" : "Company Domain"}</p>
						<p className="mt-1 text-2xl font-bold text-neutral-900">{stats.loading ? "—" : isOwner ? stats.domainsCount : stats.primaryDomain}</p>
						<p className="mt-0.5 text-xs text-emerald-600 font-medium">MX & SPF Verified</p>
					</div>
					<div className="rounded-2xl border border-neutral-100 bg-neutral-50/60 p-4">
						<p className="text-xs font-medium text-neutral-500">{isOwner ? "Total Mailboxes" : "Active Inboxes"}</p>
						<p className="mt-1 text-2xl font-bold text-neutral-900">{stats.loading ? "—" : stats.mailboxesCount}</p>
						<p className="mt-0.5 text-xs text-neutral-400">Personal & Shared</p>
					</div>
					<div className="rounded-2xl border border-neutral-100 bg-neutral-50/60 p-4">
						<p className="text-xs font-medium text-neutral-500">2FA / MFA Adoption</p>
						<p className="mt-1 text-2xl font-bold text-neutral-900">
							{stats.loading ? "—" : `${stats.accountsCount ? Math.round((stats.mfaActiveCount / stats.accountsCount) * 100) : 0}%`}
						</p>
						<p className="mt-0.5 text-xs text-neutral-400">{stats.mfaActiveCount} of {stats.accountsCount} protected</p>
					</div>
				</div>

				{/* Quick Search Bar */}
				<div className="relative mt-5">
					<Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
					<Input
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						placeholder="Quick jump to any setting (e.g. 2FA, DNS, spam, webhooks, AI, billing, backups)..."
						className="h-10 rounded-2xl bg-neutral-50/80 pl-10 text-sm"
					/>
				</div>
			</div>

			{/* Setup Checklist for Company Admin */}
			{!isOwner && (
				<div className="rounded-3xl border border-blue-100 bg-gradient-to-r from-blue-50/80 to-indigo-50/40 p-6">
					<div className="flex items-center justify-between">
						<div>
							<h2 className="text-base font-semibold text-blue-950">Enterprise Setup & Onboarding Guide</h2>
							<p className="mt-0.5 text-xs text-blue-800/80">Follow these standard enterprise steps to configure your custom domain email system.</p>
						</div>
						<span className="hidden sm:inline-flex rounded-full bg-blue-200/70 px-3 py-1 text-xs font-semibold text-blue-900">
							3 of 4 Ready
						</span>
					</div>

					<div className="mt-4 grid gap-3 sm:grid-cols-4">
						<div className="flex items-start gap-2.5 rounded-2xl bg-white/90 p-3 shadow-xs">
							<CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
							<div>
								<p className="text-xs font-semibold text-neutral-900">1. Organization Created</p>
								<p className="text-[11px] text-neutral-500">Domain admin account setup</p>
							</div>
						</div>
						<Link href="/domains" className="flex items-start gap-2.5 rounded-2xl bg-white/90 p-3 shadow-xs hover:bg-white transition">
							<CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
							<div>
								<p className="text-xs font-semibold text-neutral-900">2. Domain DNS</p>
								<p className="text-[11px] text-neutral-500">MX, SPF & DKIM records</p>
							</div>
						</Link>
						<Link href="/accounts" className="flex items-start gap-2.5 rounded-2xl bg-white/90 p-3 shadow-xs hover:bg-white transition">
							<CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
							<div>
								<p className="text-xs font-semibold text-neutral-900">3. Employee Mailboxes</p>
								<p className="text-[11px] text-neutral-500">Add company members</p>
							</div>
						</Link>
						<Link href="/licenses" className="flex items-start gap-2.5 rounded-2xl bg-white/90 p-3 shadow-xs hover:bg-white transition">
							<Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
							<div>
								<p className="text-xs font-semibold text-neutral-900">4. Billing & Seats</p>
								<p className="text-[11px] text-neutral-500">Manage plan & invoices</p>
							</div>
						</Link>
					</div>
				</div>
			)}

			{/* Main Modules Grid */}
			{isOwner ? (
				<div className="space-y-4">
					<h2 className="text-lg font-semibold text-neutral-900">Platform Management Modules</h2>
					<div className="grid gap-4 sm:grid-cols-2">
						{filteredOwnerModules.map((item) => {
							const Icon = item.icon;
							const q = search.trim().toLowerCase();
	const matchModule = (item: { title: string; description: string; href: string }) =>
		!q || item.title.toLowerCase().includes(q) || item.description.toLowerCase().includes(q) || item.href.toLowerCase().includes(q);

	const filteredOwnerModules = ownerMasterModules.filter(matchModule);
	const filteredDirectoryModules = companyDirectoryModules.filter(matchModule);
	const filteredSecurityModules = companySecurityModules.filter(matchModule);
	const filteredIntegrationsModules = companyIntegrationsModules.filter(matchModule);

	return (
								<Link key={item.href} href={item.href} className="group">
									<Card className="h-full rounded-3xl border border-neutral-200/70 bg-white p-6 shadow-xs transition hover:border-amber-300 hover:bg-amber-50/20">
										<CardHeader className="flex-row items-center gap-4 space-y-0 py-0">
											<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 group-hover:scale-105 transition">
												<Icon className="h-5 w-5" />
											</div>
											<div className="min-w-0 flex-1">
												<h3 className="text-base font-semibold text-neutral-900 group-hover:text-amber-900 transition">{item.title}</h3>
											</div>
											<ArrowRight className="h-4 w-4 text-neutral-400 group-hover:text-amber-700 transition" />
										</CardHeader>
										<CardContent className="pt-3">
											<p className="text-sm text-neutral-500">{item.description}</p>
										</CardContent>
									</Card>
								</Link>
							);
						})}
					</div>

					<div className="mt-8">
						<AdminUpdateCard />
					</div>
				</div>
			) : (
				<div className="space-y-6">
					{filteredDirectoryModules.length > 0 && (
					<div>
						<h2 className="text-lg font-semibold text-neutral-900">Directory & Organization</h2>
						<div className="mt-3 grid gap-4 sm:grid-cols-3">
							{filteredDirectoryModules.map((item) => {
								const Icon = item.icon;
								const q = search.trim().toLowerCase();
	const matchModule = (item: { title: string; description: string; href: string }) =>
		!q || item.title.toLowerCase().includes(q) || item.description.toLowerCase().includes(q) || item.href.toLowerCase().includes(q);

	const filteredOwnerModules = ownerMasterModules.filter(matchModule);
	const filteredDirectoryModules = companyDirectoryModules.filter(matchModule);
	const filteredSecurityModules = companySecurityModules.filter(matchModule);
	const filteredIntegrationsModules = companyIntegrationsModules.filter(matchModule);

	return (
									<Link key={item.href} href={item.href} className="group">
										<Card className="h-full rounded-3xl border border-neutral-200/70 bg-white p-6 shadow-xs transition hover:border-blue-300 hover:bg-blue-50/30">
											<div className="flex items-center justify-between">
												<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-blue-700 group-hover:scale-105 transition">
													<Icon className="h-5 w-5" />
												</div>
												{item.badge && (
													<span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-medium text-neutral-600">
														{item.badge}
													</span>
												)}
											</div>
											<h3 className="mt-4 text-base font-semibold text-neutral-900 group-hover:text-blue-900 transition">{item.title}</h3>
											<p className="mt-1 text-sm text-neutral-500">{item.description}</p>
										</Card>
									</Link>
								);
							})}
						</div>
					</div>
					)}

					{filteredSecurityModules.length > 0 && (
					<div>
						<h2 className="text-lg font-semibold text-neutral-900">Security, Routing & Compliance</h2>
						<div className="mt-3 grid gap-4 sm:grid-cols-3">
							{filteredSecurityModules.map((item) => {
								const Icon = item.icon;
								const q = search.trim().toLowerCase();
	const matchModule = (item: { title: string; description: string; href: string }) =>
		!q || item.title.toLowerCase().includes(q) || item.description.toLowerCase().includes(q) || item.href.toLowerCase().includes(q);

	const filteredOwnerModules = ownerMasterModules.filter(matchModule);
	const filteredDirectoryModules = companyDirectoryModules.filter(matchModule);
	const filteredSecurityModules = companySecurityModules.filter(matchModule);
	const filteredIntegrationsModules = companyIntegrationsModules.filter(matchModule);

	return (
									<Link key={item.href} href={item.href} className="group">
										<Card className="h-full rounded-3xl border border-neutral-200/70 bg-white p-6 shadow-xs transition hover:border-blue-300 hover:bg-blue-50/30">
											<div className="flex items-center justify-between">
												<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-neutral-100 text-neutral-700 group-hover:scale-105 group-hover:bg-blue-100 group-hover:text-blue-700 transition">
													<Icon className="h-5 w-5" />
												</div>
												{item.badge && (
													<span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-900">
														{item.badge}
													</span>
												)}
											</div>
											<h3 className="mt-4 text-base font-semibold text-neutral-900 group-hover:text-blue-900 transition">{item.title}</h3>
											<p className="mt-1 text-sm text-neutral-500">{item.description}</p>
										</Card>
									</Link>
								);
							})}
						</div>
					</div>
					)}

					{filteredIntegrationsModules.length > 0 && (
					<div>
						<h2 className="text-lg font-semibold text-neutral-900">Integrations, AI & Domain Configuration</h2>
						<div className="mt-3 grid gap-4 sm:grid-cols-3">
							{filteredIntegrationsModules.map((item) => {
								const Icon = item.icon;
								const q = search.trim().toLowerCase();
	const matchModule = (item: { title: string; description: string; href: string }) =>
		!q || item.title.toLowerCase().includes(q) || item.description.toLowerCase().includes(q) || item.href.toLowerCase().includes(q);

	const filteredOwnerModules = ownerMasterModules.filter(matchModule);
	const filteredDirectoryModules = companyDirectoryModules.filter(matchModule);
	const filteredSecurityModules = companySecurityModules.filter(matchModule);
	const filteredIntegrationsModules = companyIntegrationsModules.filter(matchModule);

	return (
									<Link key={item.href} href={item.href} className="group">
										<Card className="h-full rounded-3xl border border-neutral-200/70 bg-white p-6 shadow-xs transition hover:border-blue-300 hover:bg-blue-50/30">
											<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-neutral-100 text-neutral-700 group-hover:scale-105 group-hover:bg-blue-100 group-hover:text-blue-700 transition">
												<Icon className="h-5 w-5" />
											</div>
											<h3 className="mt-4 text-base font-semibold text-neutral-900 group-hover:text-blue-900 transition">{item.title}</h3>
											<p className="mt-1 text-sm text-neutral-500">{item.description}</p>
										</Card>
									</Link>
								);
							})}
						</div>
					</div>
					)}
				</div>
			)}
		</div>
	);
}
