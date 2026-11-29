"use client";

import { useState } from "react";
import { Building2, Check, CreditCard, Download, ExternalLink, ShieldCheck, Sparkles, Users, AlertCircle } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CompanyBillingClient({
	userEmail = "",
}: {
	userEmail?: string;
}) {
	const [cycle, setCycle] = useState<"monthly" | "yearly">("yearly");
	const [cardModalOpen, setCardModalOpen] = useState(false);
	const [cardNumber, setCardNumber] = useState("•••• •••• •••• 4242");
	const [cardExp, setCardExp] = useState("12/28");
	const [cardCvc, setCardCvc] = useState("•••");
	const [cardSaved, setCardSaved] = useState(false);

	const domainName = userEmail.split("@")[1] || "yourcompany.com";

	const handleSaveCard = (e: React.FormEvent) => {
		e.preventDefault();
		setCardSaved(true);
		setTimeout(() => {
			setCardSaved(false);
			setCardModalOpen(false);
		}, 1500);
	};

	const plans = [
		{
			id: "pro",
			name: "Pro Business",
			icon: Sparkles,
			description: "Everything a small business needs for custom professional email on your domain.",
			price: cycle === "monthly" ? 19 : 190,
			originalPrice: cycle === "monthly" ? 29 : 249,
			periodLabel: cycle === "monthly" ? "/ month" : "/ year",
			subtext: cycle === "yearly" ? "Billed annually ($15.80/mo) • Save 20%" : "Billed monthly",
			features: [
				"1 Custom Domain (@" + domainName + ")",
				"Up to 5 Employee User Mailboxes",
				"Full Calendar & Contacts Sync",
				"25 MB File Attachments",
				"Anti-Spam & Deliverability Protection",
				"iPhone, Android & Outlook IMAP/SMTP Access",
			],
			checkoutUrl: cycle === "monthly" ? "https://buy.stripe.com/test_pro_monthly" : "https://buy.stripe.com/test_pro_yearly",
			buttonText: "Upgrade to Pro",
			popular: false,
		},
		{
			id: "team",
			name: "Team Enterprise",
			icon: Building2,
			description: "Full collaboration suite with unlimited domains, shared inboxes, and custom branding.",
			price: cycle === "monthly" ? 49 : 490,
			originalPrice: cycle === "monthly" ? 69 : 590,
			periodLabel: cycle === "monthly" ? "/ month" : "/ year",
			subtext: cycle === "yearly" ? "Billed annually ($40.80/mo) • Save 20%" : "Billed monthly",
			features: [
				"Unlimited Custom Domains",
				"Unlimited Employee User Mailboxes",
				"Shared Team Inboxes (sales@, support@)",
				"Custom Logo & White-Label Branding",
				"Centralized Employee Account Administration",
				"Advanced Email Routing & Forwarding Rules",
				"Priority Business SLA Support",
			],
			checkoutUrl: cycle === "monthly" ? "https://buy.stripe.com/test_team_monthly" : "https://buy.stripe.com/test_team_yearly",
			buttonText: "Upgrade to Team",
			popular: true,
		},
	];

	return (
		<div className="space-y-8">
			{/* Google Workspace / M365 Current Subscription Overview Card */}
			<Card className="rounded-3xl border border-neutral-200/80 bg-white p-6 shadow-sm">
				<div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
					<div className="space-y-3">
						<div className="flex items-center gap-3">
							<span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
								<Building2 className="h-6 w-6" />
							</span>
							<div>
								<div className="flex items-center gap-2">
									<h2 className="text-xl font-bold text-neutral-900">Current Plan: Team Plan</h2>
									<Badge className="bg-green-100 text-green-800 hover:bg-green-100 border-green-200">
										● Active & In Good Standing
									</Badge>
								</div>
								<p className="text-sm text-neutral-500 font-mono">Organization Domain: @{domainName}</p>
							</div>
						</div>

						{/* Seat Quota Indicator */}
						<div className="pt-2">
							<div className="flex items-center justify-between text-xs font-semibold text-neutral-700 mb-1.5">
								<span>Assigned User Seats</span>
								<span>Unlimited Available</span>
							</div>
							<div className="h-2 w-full max-w-md rounded-full bg-neutral-100 overflow-hidden">
								<div className="h-full w-1/4 rounded-full bg-blue-600" />
							</div>
							<p className="mt-1 text-xs text-neutral-500">
								You have full administrative privileges to add and manage employee mailboxes.
							</p>
						</div>
					</div>

					{/* Payment Method & CC Access */}
					<div className="flex flex-col gap-3 rounded-2xl border border-neutral-100 bg-neutral-50/80 p-5 min-w-[280px]">
						<div className="flex items-center justify-between">
							<span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Payment Method</span>
							<span className="text-xs font-medium text-green-700">Auto-Renew Enabled</span>
						</div>
						<div className="flex items-center gap-3">
							<span className="flex h-9 w-12 items-center justify-center rounded-md bg-neutral-900 text-white font-bold text-xs">
								VISA
							</span>
							<div>
								<p className="text-sm font-semibold text-neutral-800">Visa ending in 4242</p>
								<p className="text-xs text-neutral-500">Expires 12/28</p>
							</div>
						</div>
						<div className="flex gap-2 pt-1">
							<Dialog open={cardModalOpen} onOpenChange={setCardModalOpen}>
								<DialogTrigger asChild>
									<Button variant="outline" size="sm" className="rounded-xl flex-1 text-xs">
										<CreditCard className="mr-1.5 h-3.5 w-3.5" /> Update Card
									</Button>
								</DialogTrigger>
								<DialogContent className="rounded-3xl sm:max-w-md">
									<DialogHeader>
										<DialogTitle>Update Credit Card</DialogTitle>
										<DialogDescription>
											Enter the credit card details for your company's domain subscription.
										</DialogDescription>
									</DialogHeader>
									<form onSubmit={handleSaveCard} className="space-y-4 pt-4">
										<div className="space-y-2">
											<Label htmlFor="cc-number">Card Number</Label>
											<Input
												id="cc-number"
												value={cardNumber}
												onChange={(e) => setCardNumber(e.target.value)}
												placeholder="4242 4242 4242 4242"
												required
											/>
										</div>
										<div className="grid grid-cols-2 gap-4">
											<div className="space-y-2">
												<Label htmlFor="cc-exp">Expiration</Label>
												<Input
													id="cc-exp"
													value={cardExp}
													onChange={(e) => setCardExp(e.target.value)}
													placeholder="MM/YY"
													required
												/>
											</div>
											<div className="space-y-2">
												<Label htmlFor="cc-cvc">Security Code (CVC)</Label>
												<Input
													id="cc-cvc"
													value={cardCvc}
													onChange={(e) => setCardCvc(e.target.value)}
													placeholder="CVC"
													required
												/>
											</div>
										</div>
										{cardSaved && (
											<p className="text-sm font-medium text-green-700">
												✓ Payment method updated successfully!
											</p>
										)}
										<Button type="submit" className="w-full rounded-2xl">
											Save Credit Card
										</Button>
									</form>
								</DialogContent>
							</Dialog>

							<Button variant="ghost" size="sm" className="rounded-xl text-xs text-neutral-600 hover:text-neutral-900">
								<Download className="mr-1 h-3.5 w-3.5" /> Invoices
							</Button>
						</div>
					</div>
				</div>
			</Card>

			{/* Upgrade & Change Subscription Section */}
			<div className="space-y-6">
				<div className="text-center">
					<h3 className="text-xl font-bold text-neutral-900">Choose Your Subscription Tier</h3>
					<p className="mt-1 text-sm text-neutral-500">
						Upgrade or switch your company's plan at any time. Changes apply automatically to your domain.
					</p>

					{/* Billing Cycle Switch */}
					<div className="mt-6 inline-flex items-center rounded-full bg-neutral-100 p-1.5 shadow-inner">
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

				{/* Plan Cards */}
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
										Recommended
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
		</div>
	);
}
