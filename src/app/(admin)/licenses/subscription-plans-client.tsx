"use client";

import { useState } from "react";
import { Building2, Check, ExternalLink, Sparkles } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function SubscriptionPlansClient({
	isOwner = false,
}: {
	isOwner?: boolean;
}) {
	const [cycle, setCycle] = useState<"monthly" | "yearly">("yearly");

	const plans = [
		{
			id: "pro",
			name: "Pro",
			icon: Sparkles,
			description: "Ideal for small businesses and growing teams needing custom business email.",
			price: cycle === "monthly" ? 19 : 190,
			originalPrice: cycle === "monthly" ? 29 : 249,
			periodLabel: cycle === "monthly" ? "/ month" : "/ year",
			subtext: cycle === "yearly" ? "Billed annually ($15.80/mo)" : "Billed monthly",
			features: [
				"1 Custom Domain",
				"Up to 5 User Mailboxes",
				"Calendar & Contacts Sync",
				"25 MB File Attachments",
				"Anti-Spam & Deliverability Protection",
				"Webmail, iOS & Android IMAP/SMTP Access",
			],
			checkoutUrl: cycle === "monthly" ? "https://buy.stripe.com/test_pro_monthly" : "https://buy.stripe.com/test_pro_yearly",
			buttonText: "Upgrade to Pro",
			popular: false,
		},
		{
			id: "team",
			name: "Team",
			icon: Building2,
			description: "Full enterprise power with unlimited domains, shared inboxes, and custom branding.",
			price: cycle === "monthly" ? 49 : 490,
			originalPrice: cycle === "monthly" ? 69 : 590,
			periodLabel: cycle === "monthly" ? "/ month" : "/ year",
			subtext: cycle === "yearly" ? "Billed annually ($40.80/mo)" : "Billed monthly",
			features: [
				"Unlimited Custom Domains",
				"Unlimited User Mailboxes",
				"Shared Team Mailboxes (support@, sales@)",
				"White-Label Custom Logo & Branding",
				"Multi-Tenant User & Domain Management",
				"Advanced Inbound Routing & Catch-All",
				"Priority Business SLA Support",
			],
			checkoutUrl: cycle === "monthly" ? "https://buy.stripe.com/test_team_monthly" : "https://buy.stripe.com/test_team_yearly",
			buttonText: "Upgrade to Team",
			popular: true,
		},
	];

	return (
		<div className="space-y-6">
			{isOwner && (
				<div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-amber-900 shadow-sm flex items-center justify-between">
					<div>
						<p className="font-semibold text-sm">Platform System Account</p>
						<p className="text-xs text-amber-800">
							You have unlimited master permissions. All features, domains, and mailboxes across all client companies are permanently active.
						</p>
					</div>
					<Badge className="bg-amber-600 text-white hover:bg-amber-700">Unlimited Plan</Badge>
				</div>
			)}

			<div className="flex flex-col items-center justify-center gap-4 text-center sm:flex-row">
				<div className="inline-flex items-center rounded-full bg-neutral-100 p-1.5 shadow-inner">
					<button
						type="button"
						onClick={() => setCycle("monthly")}
						className={`rounded-full px-5 py-2 text-sm font-semibold transition-all ${
							cycle === "monthly"
								? "bg-white text-neutral-900 shadow-sm"
								: "text-neutral-500 hover:text-neutral-900"
						}`}
					>
						Monthly Billing
					</button>
					<button
						type="button"
						onClick={() => setCycle("yearly")}
						className={`flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition-all ${
							cycle === "yearly"
								? "bg-white text-neutral-900 shadow-sm"
								: "text-neutral-500 hover:text-neutral-900"
						}`}
					>
						<span>Yearly Billing</span>
						<span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-700">
							Save 20%
						</span>
					</button>
				</div>
			</div>

			<div className="grid gap-6 md:grid-cols-2">
				{plans.map((plan) => {
					const Icon = plan.icon;
					return (
						<Card
							key={plan.id}
							className={`relative flex flex-col rounded-3xl border bg-white p-6 transition-all ${
								plan.popular ? "border-blue-600 shadow-lg ring-1 ring-blue-600" : "border-neutral-200 shadow-sm"
							}`}
						>
							{plan.popular && (
								<span className="absolute -top-3 right-6 rounded-full bg-blue-600 px-3 py-1 text-xs font-semibold text-white shadow-sm">
									Most Popular
								</span>
							)}
							<CardHeader className="space-y-4 py-0">
								<div className="flex items-center justify-between">
									<span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
										<Icon className="h-6 w-6" />
									</span>
								</div>
								<div>
									<CardTitle className="text-xl font-bold">{plan.name}</CardTitle>
									<CardDescription className="mt-1 text-sm text-neutral-500">
										{plan.description}
									</CardDescription>
								</div>
								<div className="flex items-baseline gap-2 pt-2">
									<span className="text-4xl font-extrabold tracking-tight text-neutral-950 sm:text-5xl">
										${plan.price}
									</span>
									<span className="text-sm font-medium text-neutral-500">{plan.periodLabel}</span>
									{plan.originalPrice && (
										<span className="ml-2 text-sm text-neutral-400 line-through">
											${plan.originalPrice}
										</span>
									)}
								</div>
								<p className="text-xs font-medium text-green-700">{plan.subtext}</p>
							</CardHeader>

							<CardContent className="mt-6 flex flex-1 flex-col justify-between space-y-6 pt-0">
								<div className="space-y-3">
									<p className="text-xs font-bold uppercase tracking-wider text-neutral-400">Features included</p>
									{plan.features.map((feature) => (
										<div key={feature} className="flex items-start gap-2.5 text-sm text-neutral-600">
											<Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
											<span>{feature}</span>
										</div>
									))}
								</div>

								<Button
									asChild
									size="lg"
									className={`w-full rounded-2xl font-semibold ${
										plan.popular
											? "bg-blue-600 text-white hover:bg-blue-700 shadow-md"
											: "bg-neutral-900 text-white hover:bg-neutral-800"
									}`}
								>
									<a href={plan.checkoutUrl} target="_blank" rel="noopener noreferrer">
										{plan.buttonText}
										<ExternalLink className="ml-2 h-4 w-4" />
									</a>
								</Button>
							</CardContent>
						</Card>
					);
				})}
			</div>
		</div>
	);
}
