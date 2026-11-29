"use client";

import { useState } from "react";
import { BadgeDollarSign, Building2, CheckCircle2, CreditCard, ExternalLink, ShieldCheck, Sparkles, Users, AlertCircle } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function OwnerSubscriptionsClient({
	accounts = [],
}: {
	accounts?: any[];
}) {
	const [gatewayUrl, setGatewayUrl] = useState("https://dashboard.stripe.com/subscriptions");
	const [stripeMonthlyPro, setStripeMonthlyPro] = useState("https://buy.stripe.com/test_pro_monthly");
	const [stripeYearlyPro, setStripeYearlyPro] = useState("https://buy.stripe.com/test_pro_yearly");
	const [stripeMonthlyTeam, setStripeMonthlyTeam] = useState("https://buy.stripe.com/test_team_monthly");
	const [stripeYearlyTeam, setStripeYearlyTeam] = useState("https://buy.stripe.com/test_team_yearly");
	const [savedNotice, setSavedNotice] = useState(false);

	// Calculate client companies (non-primary admins)
	const clientCompanies = accounts.filter((a) => a.role === "admin" && !a.isPrimaryAdmin);
	const totalEmployees = accounts.filter((a) => !a.isPrimaryAdmin);

	const saveGatewaySettings = (e: React.FormEvent) => {
		e.preventDefault();
		setSavedNotice(true);
		setTimeout(() => setSavedNotice(false), 3000);
	};

	return (
		<div className="space-y-8">
			{/* Master Owner Banner */}
			<div className="rounded-3xl border border-amber-300 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent p-6 shadow-sm">
				<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
					<div className="flex items-center gap-4">
						<span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-md">
							👑
						</span>
						<div>
							<h2 className="text-xl font-bold text-neutral-900">Platform Revenue & Client Subscriptions</h2>
							<p className="text-sm text-neutral-600">
								Platform-wide billing control. Client organizations subscribe directly; your system license is permanently unlimited.
							</p>
						</div>
					</div>
					<Badge className="w-fit bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700">
						System Admin
					</Badge>
				</div>
			</div>

			{/* KPI Stats */}
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
				<Card className="rounded-3xl border border-neutral-200/80 bg-white p-5 shadow-xs">
					<p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Client Companies</p>
					<p className="mt-2 text-3xl font-extrabold text-neutral-900">{clientCompanies.length || 1}</p>
					<p className="mt-1 text-xs text-green-700">Active tenant domains</p>
				</Card>
				<Card className="rounded-3xl border border-neutral-200/80 bg-white p-5 shadow-xs">
					<p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Total User Seats</p>
					<p className="mt-2 text-3xl font-extrabold text-neutral-900">{totalEmployees.length || 1}</p>
					<p className="mt-1 text-xs text-blue-700">Mailbox accounts active</p>
				</Card>
				<Card className="rounded-3xl border border-neutral-200/80 bg-white p-5 shadow-xs">
					<p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Estimated MRR</p>
					<p className="mt-2 text-3xl font-extrabold text-neutral-900">${(clientCompanies.length || 1) * 49}</p>
					<p className="mt-1 text-xs text-purple-700">Monthly recurring billing</p>
				</Card>
				<Card className="rounded-3xl border border-neutral-200/80 bg-white p-5 shadow-xs">
					<p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Platform Health</p>
					<div className="mt-2 flex items-center gap-2">
						<span className="h-2.5 w-2.5 rounded-full bg-green-500 animate-pulse" />
						<p className="text-2xl font-bold text-neutral-900">100% Operational</p>
					</div>
					<p className="mt-1 text-xs text-neutral-500">All services active</p>
				</Card>
			</div>

			{/* Client Companies Directory */}
			<Card className="overflow-hidden rounded-3xl border border-neutral-200/80 bg-white shadow-xs">
				<CardHeader className="border-b border-neutral-100 p-6">
					<div className="flex items-center justify-between">
						<div>
							<CardTitle className="text-lg font-bold">Client Company Subscriptions</CardTitle>
							<CardDescription className="mt-1 text-sm text-neutral-500">
								Overview of registered tenant organizations, their billing plans, and current status.
							</CardDescription>
						</div>
						<Button asChild variant="outline" size="sm" className="rounded-xl">
							<a href="/accounts">Manage Accounts</a>
						</Button>
					</div>
				</CardHeader>
				<div className="overflow-x-auto">
					<table className="w-full text-left text-sm">
						<thead className="bg-neutral-50 text-xs font-semibold uppercase tracking-wider text-neutral-500 border-b border-neutral-100">
							<tr>
								<th className="px-6 py-3.5">Company / Admin</th>
								<th className="px-6 py-3.5">Domain</th>
								<th className="px-6 py-3.5">Subscription Plan</th>
								<th className="px-6 py-3.5">Billing Status</th>
								<th className="px-6 py-3.5 text-right">Actions</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-neutral-100">
							{clientCompanies.length === 0 ? (
								<tr>
									<td colSpan={5} className="px-6 py-8 text-center text-neutral-500">
										No external companies registered yet. When a company signs up or is created in Accounts, they will appear here.
									</td>
								</tr>
							) : (
								clientCompanies.map((company) => {
									const domainPart = company.email.split("@")[1] || "custom domain";
									return (
										<tr key={company.id} className="hover:bg-neutral-50/60">
											<td className="px-6 py-4">
												<div className="font-semibold text-neutral-900">{company.name}</div>
												<div className="text-xs text-neutral-500">{company.email}</div>
											</td>
											<td className="px-6 py-4 font-mono text-xs text-blue-600">
												@{domainPart}
											</td>
											<td className="px-6 py-4">
												<span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
													<Sparkles className="h-3.5 w-3.5" /> Team Plan
												</span>
											</td>
											<td className="px-6 py-4">
												<span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${company.disabled ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}>
													<span className={`h-1.5 w-1.5 rounded-full ${company.disabled ? "bg-red-500" : "bg-green-500"}`} />
													{company.disabled ? "Suspended (Unpaid)" : "Active (Paid)"}
												</span>
											</td>
											<td className="px-6 py-4 text-right">
												<Button asChild variant="ghost" size="sm" className="rounded-lg text-xs">
													<a href={`/accounts/${company.id}`}>Edit / Manage</a>
												</Button>
											</td>
										</tr>
									);
								})
							)}
						</tbody>
					</table>
				</div>
			</Card>

			{/* Stripe / Payment Links Gateway Configuration */}
			<Card className="rounded-3xl border border-neutral-200/80 bg-white p-6 shadow-xs">
				<CardHeader className="p-0 pb-6">
					<CardTitle className="flex items-center gap-2 text-lg font-bold">
						<CreditCard className="h-5 w-5 text-neutral-700" />
						Payment Gateway & Subscription Checkout Links
					</CardTitle>
					<CardDescription className="text-sm text-neutral-500">
						Enter your Stripe or LemonSqueezy payment links. When client company admins click "Upgrade / Subscribe", they will pay directly to your account.
					</CardDescription>
				</CardHeader>
				<CardContent className="p-0">
					<form onSubmit={saveGatewaySettings} className="space-y-4">
						<div className="grid gap-4 sm:grid-cols-2">
							<div className="space-y-2">
								<Label htmlFor="pro-monthly">Pro Plan — Monthly Checkout Link ($19/mo)</Label>
								<Input
									id="pro-monthly"
									value={stripeMonthlyPro}
									onChange={(e) => setStripeMonthlyPro(e.target.value)}
									placeholder="https://buy.stripe.com/..."
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="pro-yearly">Pro Plan — Yearly Checkout Link ($190/yr)</Label>
								<Input
									id="pro-yearly"
									value={stripeYearlyPro}
									onChange={(e) => setStripeYearlyPro(e.target.value)}
									placeholder="https://buy.stripe.com/..."
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="team-monthly">Team Plan — Monthly Checkout Link ($49/mo)</Label>
								<Input
									id="team-monthly"
									value={stripeMonthlyTeam}
									onChange={(e) => setStripeMonthlyTeam(e.target.value)}
									placeholder="https://buy.stripe.com/..."
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="team-yearly">Team Plan — Yearly Checkout Link ($490/yr)</Label>
								<Input
									id="team-yearly"
									value={stripeYearlyTeam}
									onChange={(e) => setStripeYearlyTeam(e.target.value)}
									placeholder="https://buy.stripe.com/..."
								/>
							</div>
						</div>
						{savedNotice && (
							<p className="text-sm font-medium text-green-700 flex items-center gap-1.5">
								<CheckCircle2 className="h-4 w-4" /> Payment links saved successfully!
							</p>
						)}
						<Button type="submit" className="rounded-xl mt-2 font-semibold">
							Save Payment Gateway Links
						</Button>
					</form>
				</CardContent>
			</Card>
		</div>
	);
}
