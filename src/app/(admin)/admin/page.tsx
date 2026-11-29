"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
	Activity,
	ArrowRight,
	BadgeDollarSign,
	Bot,
	CheckCircle2,
	DatabaseBackup,
	Globe2,
	KeyRound,
	Mail,
	Palette,
	Plus,
	Route,
	Search,
	Settings,
	ShieldAlert,
	ShieldCheck,
	Sparkles,
	Users,
	Webhook,
} from "@/components/icons";
import { AdminUpdateCard } from "@/components/admin-update-card";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useCurrentUser } from "@/hooks/use-current-user";
import { authFetch } from "@/lib/auth/client";

type ModuleCategory = "directory" | "security" | "automation";

type ConsoleModule = {
	href: string;
	title: string;
	description: string;
	icon: typeof Users;
	category: ModuleCategory;
	accent: string;
	badge?: string;
};

export default function AdminSettingsPage() {
	const user = useCurrentUser();
	const isOwner = user?.isPrimaryAdmin ?? false;
	const [search, setSearch] = useState("");
	const [activeTab, setActiveTab] = useState<"all" | ModuleCategory>("all");

	const [stats, setStats] = useState({
		accountsCount: 0,
		mfaActiveCount: 0,
		domainsCount: 0,
		pendingDomainsCount: 0,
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
					authFetch("/api/domains?dnsStatus=true").then((r) => r.json()),
					authFetch("/api/mailboxes?scope=admin").then((r) => r.json()),
				]);

				const accountsData = accountsRes.status === "fulfilled" ? accountsRes.value : {};
				const domainsData = domainsRes.status === "fulfilled" ? domainsRes.value : {};
				const mailboxesData = mailboxesRes.status === "fulfilled" ? mailboxesRes.value : {};

				const accountsList = Array.isArray(accountsData?.accounts) ? accountsData.accounts : [];
				const domainsList = Array.isArray(domainsData?.domains) ? domainsData.domains : [];
				const mailboxesList = Array.isArray(mailboxesData?.mailboxes) ? mailboxesData.mailboxes : [];
				const pendingDomainsCount = domainsList.filter(
					(d: { status?: string; dnsReady?: boolean }) => d.status !== "active" || d.dnsReady === false,
				).length;

				setStats({
					accountsCount: accountsList.length,
					mfaActiveCount: accountsList.filter((a: { mfaActive?: boolean }) => a.mfaActive).length,
					domainsCount: domainsList.length,
					pendingDomainsCount,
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

	const mfaPercentage = stats.accountsCount > 0 ? Math.round((stats.mfaActiveCount / stats.accountsCount) * 100) : 0;

	const companyModules: ConsoleModule[] = [
		{
			href: "/accounts",
			title: "Users & Directory",
			description: "Create employee accounts, reset passwords, assign roles, and manage seats.",
			icon: Users,
			category: "directory",
			accent: "bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white",
			badge: `${stats.accountsCount} Users`,
		},
		{
			href: "/mailboxes",
			title: "Mailboxes & Shared Inboxes",
			description: "Manage individual inboxes, team shared mailboxes (support@, sales@), and aliases.",
			icon: Mail,
			category: "directory",
			accent: "bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white",
			badge: `${stats.mailboxesCount} Inboxes`,
		},
		{
			href: "/groups",
			title: "Groups & Distribution Lists",
			description: "Organize shared team inboxes, department addresses, and multi-alias routing.",
			icon: Users,
			category: "directory",
			accent: "bg-purple-50 text-purple-600 group-hover:bg-purple-600 group-hover:text-white",
		},
		{
			href: "/domains",
			title: "Domains & DNS Records",
			description: "Connect custom domains and verify MX, SPF, DKIM, and DMARC records.",
			icon: Globe2,
			category: "directory",
			accent: "bg-sky-50 text-sky-600 group-hover:bg-sky-600 group-hover:text-white",
			badge: stats.primaryDomain,
		},
		{
			href: "/security",
			title: "2FA, Passkeys & MFA",
			description: "Enforce TOTP authenticators, hardware passkeys, step-up verification, and OTP recovery.",
			icon: KeyRound,
			category: "security",
			accent: "bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white",
			badge: `${mfaPercentage}% Protected`,
		},
		{
			href: "/compliance",
			title: "Compliance & Security Vault",
			description: "SOC 2 / ISO 27001 governance, DMARC enforcement, retention, and audit trail controls.",
			icon: ShieldCheck,
			category: "security",
			accent: "bg-green-50 text-green-600 group-hover:bg-green-600 group-hover:text-white",
		},
		{
			href: "/spam-filter",
			title: "Anti-Spam & Threat Protection",
			description: "Configure Spamhaus, abuse.ch threat feeds, brand impersonation guard, and filtering.",
			icon: ShieldCheck,
			category: "security",
			accent: "bg-teal-50 text-teal-600 group-hover:bg-teal-600 group-hover:text-white",
		},
		{
			href: "/deliverability",
			title: "Deliverability & DMARC",
			description: "Track domain reputation, TLS encryption health, and DMARC alignment reports.",
			icon: ShieldAlert,
			category: "security",
			accent: "bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white",
		},
		{
			href: "/routing",
			title: "Routing & Delivery Rules",
			description: "Set up catch-all addresses, inbound filters, and automated email forwarding.",
			icon: Route,
			category: "security",
			accent: "bg-orange-50 text-orange-600 group-hover:bg-orange-600 group-hover:text-white",
		},
		{
			href: "/activity",
			title: "Audit & Sign-in Logs",
			description: "Inspect login history, security alerts, and administrative events across your domain.",
			icon: Activity,
			category: "security",
			accent: "bg-slate-100 text-slate-700 group-hover:bg-slate-800 group-hover:text-white",
		},
		{
			href: "/api-keys",
			title: "API Keys & Integrations",
			description: "Generate scoped API tokens for CRM, ERP, and external server integrations.",
			icon: KeyRound,
			category: "automation",
			accent: "bg-fuchsia-50 text-fuchsia-600 group-hover:bg-fuchsia-600 group-hover:text-white",
		},
		{
			href: "/webhooks",
			title: "Webhooks",
			description: "Stream real-time events for incoming messages, bounces, and delivery status.",
			icon: Webhook,
			category: "automation",
			accent: "bg-pink-50 text-pink-600 group-hover:bg-pink-600 group-hover:text-white",
		},
		{
			href: "/general",
			title: "Storage & Domain Limits",
			description: "View outbound attachment sizes, WebDAV sync status, and organization storage limits.",
			icon: Settings,
			category: "automation",
			accent: "bg-neutral-100 text-neutral-700 group-hover:bg-neutral-800 group-hover:text-white",
		},
		{
			href: "/migration",
			title: "Migration & Mail Clients",
			description: "Import MBOX/EML from Google, Outlook, or Zoho and configure App Passwords for IMAP/SMTP.",
			icon: Mail,
			category: "automation",
			accent: "bg-sky-50 text-sky-600 group-hover:bg-sky-600 group-hover:text-white",
		},
		{
			href: "/meet",
			title: "QurexMeeting (Video & Live Translate)",
			description: "Launch HD video meetings with real-time speech-to-speech & caption translation.",
			icon: Sparkles,
			category: "automation",
			accent: "bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white",
		},
		{
			href: "/licenses",
			title: "Plan, Seats & Billing",
			description: "Manage subscription tier, add employee seats, update cards, and download invoices.",
			icon: BadgeDollarSign,
			category: "automation",
			accent: "bg-emerald-50 text-emerald-700 group-hover:bg-emerald-700 group-hover:text-white",
		},
	];

	const ownerModules: ConsoleModule[] = [
		{
			href: "/accounts",
			title: "Organizations & Users",
			description: "Supervise all tenant organizations, domain admins, and user accounts platform-wide.",
			icon: Users,
			category: "directory",
			accent: "bg-amber-50 text-amber-700 group-hover:bg-amber-600 group-hover:text-white",
			badge: `${stats.accountsCount} Accounts`,
		},
		{
			href: "/domains",
			title: "Global Domains & DNS Zones",
			description: "Monitor all customer domains and Cloudflare Email Routing configurations.",
			icon: Globe2,
			category: "directory",
			accent: "bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white",
			badge: `${stats.domainsCount} Domains`,
		},
		{
			href: "/mailboxes",
			title: "All System Mailboxes",
			description: "Platform-wide overview of personal and shared mailboxes across every tenant.",
			icon: Mail,
			category: "directory",
			accent: "bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white",
			badge: `${stats.mailboxesCount} Inboxes`,
		},
		{
			href: "/security",
			title: "Platform MFA & Security",
			description: "Track 2FA/Passkey adoption and enforce authentication standards platform-wide.",
			icon: KeyRound,
			category: "security",
			accent: "bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white",
			badge: `${mfaPercentage}% Protected`,
		},
		{
			href: "/spam-filter",
			title: "Spam & Threat Engine",
			description: "Global Bayesian filtering, IP reputation feeds, and anti-abuse rules.",
			icon: ShieldCheck,
			category: "security",
			accent: "bg-teal-50 text-teal-600 group-hover:bg-teal-600 group-hover:text-white",
		},
		{
			href: "/activity",
			title: "Platform Audit Logs",
			description: "System-wide audit trail of logins, admin actions, and DNS verifications.",
			icon: Activity,
			category: "security",
			accent: "bg-slate-100 text-slate-700 group-hover:bg-slate-800 group-hover:text-white",
		},
		{
			href: "/licenses",
			title: "Client Subscriptions & Revenue",
			description: "Monitor active plans, MRR/ARR, and Stripe checkout links across tenants.",
			icon: BadgeDollarSign,
			category: "automation",
			accent: "bg-emerald-50 text-emerald-700 group-hover:bg-emerald-700 group-hover:text-white",
		},
		{
			href: "/branding",
			title: "White-Label Platform Branding",
			description: "Customize the global portal name, logo, favicon, and platform appearance.",
			icon: Palette,
			category: "automation",
			accent: "bg-purple-50 text-purple-600 group-hover:bg-purple-600 group-hover:text-white",
		},
		{
			href: "/backups",
			title: "Disaster Recovery & Backups",
			description: "Generate and restore full encrypted database snapshots across the platform.",
			icon: DatabaseBackup,
			category: "automation",
			accent: "bg-cyan-50 text-cyan-600 group-hover:bg-cyan-600 group-hover:text-white",
		},
		{
			href: "/api-keys",
			title: "API Keys & Webhooks",
			description: "Manage platform integration tokens and event webhooks.",
			icon: Webhook,
			category: "automation",
			accent: "bg-fuchsia-50 text-fuchsia-600 group-hover:bg-fuchsia-600 group-hover:text-white",
		},
		{
			href: "/ai-usage",
			title: "AI Assistant & Usage",
			description: "Configure platform AI models, token usage, and smart triage automation.",
			icon: Bot,
			category: "automation",
			accent: "bg-violet-50 text-violet-600 group-hover:bg-violet-600 group-hover:text-white",
		},
	];

	const activeModules = isOwner ? ownerModules : companyModules;
	const q = search.trim().toLowerCase();
	const filteredModules = activeModules.filter((item) => {
		if (activeTab !== "all" && item.category !== activeTab) return false;
		if (!q) return true;
		return (
			item.title.toLowerCase().includes(q) ||
			item.description.toLowerCase().includes(q) ||
			item.href.toLowerCase().includes(q)
		);
	});

	const setupSteps = [
		{ label: "Organization Created", sub: "Admin account active", done: true, href: "/admin" },
		{
			label: "Domain Verified",
			sub: stats.domainsCount === 0 ? "Add your domain" : stats.pendingDomainsCount > 0 ? `${stats.primaryDomain} (DNS pending)` : `${stats.primaryDomain} verified`,
			done: stats.domainsCount > 0 && stats.pendingDomainsCount === 0,
			href: "/domains",
		},
		{ label: "Team Members", sub: stats.accountsCount > 1 ? `${stats.accountsCount} accounts active` : "Add your first user", done: stats.accountsCount > 1, href: "/accounts" },
		{ label: "2FA Security", sub: stats.mfaActiveCount > 0 ? `${mfaPercentage}% enrolled` : "Protect accounts", done: stats.mfaActiveCount > 0, href: "/security" },
	];
	const completedSteps = setupSteps.filter((s) => s.done).length;

	return (
		<div className="space-y-6 pb-8">
			{/* Hero Header & Command Search */}
			<div className="rounded-3xl border border-neutral-200/80 bg-white p-6 md:p-8 shadow-xs">
				<div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
					<div className="space-y-2">
						<div className="flex flex-wrap items-center gap-2">
							<span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${isOwner ? "bg-amber-100 text-amber-900" : "bg-blue-50 text-blue-700 border border-blue-200/70"}`}>
								{isOwner ? "Platform Console" : "Workspace Admin Console"}
							</span>
							<span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
								<span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
								All Systems Operational
							</span>
						</div>
						<h1 className="text-2xl md:text-3xl font-bold tracking-tight text-neutral-900">
							{isOwner ? "Platform Control Center" : `${stats.primaryDomain || "Organization"} Admin`}
						</h1>
						<p className="text-sm text-neutral-500 max-w-2xl">
							{isOwner
								? "Centralized infrastructure control for tenant organizations, global DNS zones, security compliance, and billing."
								: "Everything you need to run your organization's email, users, domains, 2FA security, AI rules, and billing."}
						</p>
					</div>

					<div className="flex flex-wrap items-center gap-2.5">
						<Link
							href="/meet"
							className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-sm font-medium text-blue-700 transition hover:bg-blue-100"
						>
							<Sparkles className="h-4 w-4 text-blue-600" />
							QurexMeeting
						</Link>
						<Link
							href="/inbox"
							className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-4 py-2.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50"
						>
							<Mail className="h-4 w-4 text-neutral-500" />
							Open Webmail
						</Link>
						<Link
							href={isOwner ? "/licenses" : "/accounts"}
							className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-blue-700"
						>
							{isOwner ? (
								<>
									<BadgeDollarSign className="h-4 w-4" />
									Revenue & Plans
								</>
							) : (
								<>
									<Plus className="h-4 w-4" />
									Add User
								</>
							)}
						</Link>
					</div>
				</div>

				{/* Command Search */}
				<div className="relative mt-6">
					<Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
					<Input
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						placeholder="Search admin settings, users, DNS records, 2FA, spam rules, webhooks, billing..."
						className="h-11 rounded-2xl border-neutral-200 bg-neutral-50/70 pl-11 pr-4 text-sm focus:bg-white"
					/>
				</div>

				{/* Live KPI Cards */}
				<div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
					<Link href="/accounts" className="group rounded-2xl border border-neutral-200/70 bg-neutral-50/50 p-4 transition hover:border-blue-300 hover:bg-blue-50/30">
						<div className="flex items-center justify-between">
							<span className="text-xs font-medium text-neutral-500">{isOwner ? "Total Accounts" : "Organization Users"}</span>
							<Users className="h-4 w-4 text-blue-600" />
						</div>
						<p className="mt-2 text-2xl font-bold text-neutral-900">{stats.loading ? "—" : stats.accountsCount}</p>
						<p className="mt-0.5 text-xs text-neutral-500">
							{stats.seatLimit ? `${stats.accountsCount} of ${stats.seatLimit} seats used` : "Manage directory →"}
						</p>
					</Link>

					<Link href="/domains" className="group rounded-2xl border border-neutral-200/70 bg-neutral-50/50 p-4 transition hover:border-sky-300 hover:bg-sky-50/30">
						<div className="flex items-center justify-between">
							<span className="text-xs font-medium text-neutral-500">{isOwner ? "Active Domains" : "Primary Domain"}</span>
							<Globe2 className="h-4 w-4 text-sky-600" />
						</div>
						<p className="mt-2 truncate text-2xl font-bold text-neutral-900">
							{stats.loading ? "—" : isOwner ? stats.domainsCount : stats.primaryDomain}
						</p>
						<p className={`mt-0.5 text-xs font-medium ${stats.loading ? "text-neutral-400" : stats.domainsCount === 0 || stats.pendingDomainsCount > 0 ? "text-amber-600" : "text-emerald-600"}`}>
							{stats.loading
								? "Checking DNS..."
								: stats.domainsCount === 0
									? "No domain added →"
									: stats.pendingDomainsCount > 0
										? "DNS Setup Pending →"
										: "MX, SPF & DKIM Verified →"}
						</p>
					</Link>

					<Link href="/mailboxes" className="group rounded-2xl border border-neutral-200/70 bg-neutral-50/50 p-4 transition hover:border-indigo-300 hover:bg-indigo-50/30">
						<div className="flex items-center justify-between">
							<span className="text-xs font-medium text-neutral-500">Active Mailboxes</span>
							<Mail className="h-4 w-4 text-indigo-600" />
						</div>
						<p className="mt-2 text-2xl font-bold text-neutral-900">{stats.loading ? "—" : stats.mailboxesCount}</p>
						<p className="mt-0.5 text-xs text-neutral-500">Personal & shared →</p>
					</Link>

					<Link href="/security" className="group rounded-2xl border border-neutral-200/70 bg-neutral-50/50 p-4 transition hover:border-emerald-300 hover:bg-emerald-50/30">
						<div className="flex items-center justify-between">
							<span className="text-xs font-medium text-neutral-500">2FA / MFA Protection</span>
							<ShieldCheck className="h-4 w-4 text-emerald-600" />
						</div>
						<p className="mt-2 text-2xl font-bold text-neutral-900">{stats.loading ? "—" : `${mfaPercentage}%`}</p>
						<div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
							<div
								className={`h-full rounded-full transition-all ${mfaPercentage >= 80 ? "bg-emerald-500" : mfaPercentage >= 40 ? "bg-amber-500" : "bg-red-500"}`}
								style={{ width: `${Math.max(mfaPercentage, 6)}%` }}
							/>
						</div>
					</Link>
				</div>
			</div>

			{/* Quick Actions Strip (Organization Admin) */}
			{!isOwner && (
				<div className="flex flex-wrap items-center gap-2">
					<span className="mr-1 text-xs font-semibold uppercase tracking-wider text-neutral-400">Quick Actions:</span>
					{[
						{ label: "+ New User", href: "/accounts" },
						{ label: "Shared Mailbox", href: "/mailboxes" },
						{ label: "Verify DNS", href: "/domains" },
						{ label: "Enforce 2FA", href: "/security" },
						{ label: "Spam Rules", href: "/spam-filter" },
						{ label: "Upgrade Plan", href: "/licenses" },
					].map((action) => (
						<Link
							key={action.label}
							href={action.href}
							className="rounded-full border border-neutral-200 bg-white px-3.5 py-1.5 text-xs font-medium text-neutral-700 shadow-2xs transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
						>
							{action.label}
						</Link>
					))}
				</div>
			)}

			{/* Dynamic Setup Checklist (Organization Admin) */}
			{!isOwner && completedSteps < 4 && (
				<div className="rounded-3xl border border-blue-200/70 bg-gradient-to-r from-blue-50/90 via-indigo-50/50 to-white p-5 md:p-6">
					<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
						<div>
							<h2 className="text-sm font-semibold text-blue-950">Organization Setup Progress</h2>
							<p className="text-xs text-blue-800/80">Complete these essentials to finish configuring your workspace.</p>
						</div>
						<span className="w-fit rounded-full bg-blue-600 px-3 py-1 text-xs font-semibold text-white">
							{completedSteps} of 4 Complete
						</span>
					</div>
					<div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
						{setupSteps.map((step) => (
							<Link
								key={step.label}
								href={step.href}
								className="flex items-start gap-3 rounded-2xl border border-white bg-white/90 p-3.5 shadow-2xs transition hover:border-blue-200 hover:bg-white"
							>
								{step.done ? (
									<CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
								) : (
									<Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
								)}
								<div className="min-w-0">
									<p className="text-xs font-semibold text-neutral-900">{step.label}</p>
									<p className="truncate text-[11px] text-neutral-500">{step.sub}</p>
								</div>
							</Link>
						))}
					</div>
				</div>
			)}

			{/* Category Tabs & Modules Grid */}
			<div className="space-y-4">
				<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-neutral-200/60 p-1 w-fit">
						{[
							{ id: "all", label: "All Controls" },
							{ id: "directory", label: "Directory & Domains" },
							{ id: "security", label: "Security & Delivery" },
							{ id: "automation", label: isOwner ? "Billing & System" : "AI, API & Billing" },
						].map((tab) => (
							<button
								key={tab.id}
								type="button"
								onClick={() => setActiveTab(tab.id as typeof activeTab)}
								className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
									activeTab === tab.id
										? "bg-white text-neutral-900 shadow-2xs"
										: "text-neutral-600 hover:text-neutral-900"
								}`}
							>
								{tab.label}
							</button>
						))}
					</div>
					<span className="text-xs text-neutral-500">
						Showing {filteredModules.length} {filteredModules.length === 1 ? "module" : "modules"}
					</span>
				</div>

				{filteredModules.length === 0 ? (
					<div className="rounded-3xl border border-dashed border-neutral-300 bg-white p-10 text-center">
						<p className="text-sm font-medium text-neutral-700">No modules match &ldquo;{search}&rdquo;</p>
						<button
							type="button"
							onClick={() => {
								setSearch("");
								setActiveTab("all");
							}}
							className="mt-2 text-xs font-semibold text-blue-600 hover:underline"
						>
							Clear filters
						</button>
					</div>
				) : (
					<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
						{filteredModules.map((item) => {
							const Icon = item.icon;
							return (
								<Link key={item.href} href={item.href} className="group">
									<Card className="flex h-full flex-col justify-between rounded-3xl border border-neutral-200/80 bg-white p-5 shadow-2xs transition duration-150 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md">
										<div>
											<div className="flex items-start justify-between gap-3">
												<div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition ${item.accent}`}>
													<Icon className="h-5 w-5" />
												</div>
												{item.badge ? (
													<span className="rounded-full bg-neutral-100 px-2.5 py-1 text-[11px] font-semibold text-neutral-700">
														{item.badge}
													</span>
												) : (
													<ArrowRight className="h-4 w-4 text-neutral-300 transition group-hover:translate-x-0.5 group-hover:text-blue-600" />
												)}
											</div>
											<h3 className="mt-4 text-base font-semibold text-neutral-900 group-hover:text-blue-700 transition">
												{item.title}
											</h3>
											<p className="mt-1.5 text-xs leading-relaxed text-neutral-500">{item.description}</p>
										</div>
										<div className="mt-4 flex items-center gap-1 text-xs font-semibold text-blue-600 opacity-0 transition group-hover:opacity-100">
											Open settings <ArrowRight className="h-3.5 w-3.5" />
										</div>
									</Card>
								</Link>
							);
						})}
					</div>
				)}
			</div>

			{isOwner && (
				<div className="pt-2">
					<AdminUpdateCard />
				</div>
			)}
		</div>
	);
}
