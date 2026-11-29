"use client";

import Link from "next/link";
import { BadgeDollarSign, Bot, Globe2, KeyRound, Mail, Palette, Users } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import type { TranslationKey } from "@/lib/i18n/types";
import { AdminUpdateCard } from "@/components/admin-update-card";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useCurrentUser } from "@/hooks/use-current-user";

type AdminSection = {
	href: string;
	titleKey: TranslationKey;
	descriptionKey: TranslationKey;
	icon: typeof Bot;
	permission?: "primary" | "domains" | "users";
};

const sections: AdminSection[] = [
	{
		href: "/agent",
		titleKey: "admin.nav.agent",
		descriptionKey: "admin.section.agent",
		icon: Bot,
		permission: "primary",
	},
	{
		href: "/mailboxes",
		titleKey: "admin.nav.mailboxes",
		descriptionKey: "admin.section.mailboxes",
		icon: Mail,
	},
	{
		href: "/domains",
		titleKey: "admin.nav.domains",
		descriptionKey: "admin.section.domains",
		icon: Globe2,
		permission: "domains",
	},
	{
		href: "/branding",
		titleKey: "admin.nav.branding",
		descriptionKey: "admin.section.branding",
		icon: Palette,
		permission: "primary",
	},
	{
		href: "/licenses",
		titleKey: "admin.nav.licenses",
		descriptionKey: "admin.section.licenses",
		icon: BadgeDollarSign,
		permission: "primary",
	},
	{
		href: "/accounts",
		titleKey: "admin.nav.accounts",
		descriptionKey: "admin.section.accounts",
		icon: Users,
	},
	{
		href: "/api-keys",
		titleKey: "admin.section.apiKeysTitle",
		descriptionKey: "admin.section.apiKeys",
		icon: KeyRound,
		permission: "primary",
	},
	// {
	// 	href: "/webhooks",
	// 	title: "Webhooks",
	// 	description: "Send mail events to external systems.",
	// 	icon: Webhook,
	// },
	// {
	// 	href: "/settings/account",
	// 	title: "Account",
	// 	description: "View personal account and platform configuration.",
	// 	icon: Settings,
	// },
];

export default function AdminSettingsPage() {
	const { t } = useLanguage();
	const user = useCurrentUser();
	const isOwner = user?.isPrimaryAdmin ?? false;

	const companySections = [
		{
			href: "/accounts",
			title: "Users & Employees",
			description: "Add, edit, or remove employee email accounts for your company.",
			icon: Users,
		},
		{
			href: "/domains",
			title: "Company Domain & DNS",
			description: "Verify and monitor your custom domain, MX, and SPF records.",
			icon: Globe2,
		},
		{
			href: "/mailboxes",
			title: "Mailboxes & Aliases",
			description: "Configure individual employee inboxes and shared company addresses.",
			icon: Mail,
		},
		{
			href: "/licenses",
			title: "Subscription & Billing",
			description: "Manage your company's subscription plan, seats, credit card, and invoices.",
			icon: BadgeDollarSign,
		},
		{
			href: "/deliverability",
			title: "Deliverability & Reputation",
			description: "Monitor email deliverability health and DMARC reports.",
			icon: Globe2,
		},
	];

	function canSee(section: AdminSection): boolean {
		if (!section.permission) return true;
		if (!user) return false;
		if (section.permission === "primary") return user.isPrimaryAdmin;
		if (section.permission === "domains") return user.isPrimaryAdmin || user.canManageDomains;
		return user.isPrimaryAdmin || user.canManageUsers;
	}

	return (
		<div>
			<div className="mb-8">
				<div className="flex items-center gap-2">
					<h1 className="text-2xl md:text-3xl font-medium text-neutral-900">
						{isOwner ? "👑 Master Owner Control Center" : "🏢 Company Admin Console"}
					</h1>
					<span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${isOwner ? "bg-amber-100 text-amber-900" : "bg-blue-100 text-blue-900"}`}>
						{isOwner ? "Super Admin" : "Company Admin"}
					</span>
				</div>
				<p className="mt-2 text-sm text-neutral-500">
					{isOwner
						? "Platform-wide master oversight: client organizations, domains, mailboxes, and revenue."
						: "Manage your company domain, employee email accounts, and billing subscription."}
				</p>
			</div>

			{isOwner ? (
				<div className="grid lg:grid-cols-2 gap-4">
					{sections.filter(canSee).map((section) => {
						const Icon = section.icon;
						const title = section.href === "/licenses" ? "Client Subscriptions & Revenue" : t(section.titleKey);
						const desc = section.href === "/licenses" ? "View client company plans, active subscriptions, and revenue metrics." : t(section.descriptionKey);

						return (
							<Link key={section.href} href={section.href}>
								<Card className="h-full rounded-3xl border-0 bg-white p-6 transition-colors hover:bg-blue-50/60 shadow-xs">
									<CardHeader className="flex-row items-center gap-4 space-y-0 py-0">
										<div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
											<Icon className="h-5 w-5" />
										</div>
										<h2 className="text-base font-semibold leading-none">{title}</h2>
									</CardHeader>
									<CardContent className="pt-4">
										<p className="text-sm text-neutral-500">{desc}</p>
									</CardContent>
								</Card>
							</Link>
						);
					})}
				</div>
			) : (
				<div className="grid lg:grid-cols-2 gap-4">
					{companySections.map((section) => {
						const Icon = section.icon;

						return (
							<Link key={section.href} href={section.href}>
								<Card className="h-full rounded-3xl border-0 bg-white p-6 transition-colors hover:bg-blue-50/60 shadow-xs">
									<CardHeader className="flex-row items-center gap-4 space-y-0 py-0">
										<div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
											<Icon className="h-5 w-5" />
										</div>
										<h2 className="text-base font-semibold leading-none">{section.title}</h2>
									</CardHeader>
									<CardContent className="pt-4">
										<p className="text-sm text-neutral-500">{section.description}</p>
									</CardContent>
								</Card>
							</Link>
						);
					})}
				</div>
			)}

			{user?.isPrimaryAdmin && (
				<div className="mt-8">
					<AdminUpdateCard />
				</div>
			)}
		</div>
	);
}
