"use client";

import { useEffect, useState } from "react";
import { Building2, Check, CreditCard, Download, Sparkles } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authFetch } from "@/lib/auth/client";

type PlanId = "starter" | "pro" | "team";

type SavedBilling = {
	plan: PlanId;
	cycle: "monthly" | "yearly";
	cardLast4?: string;
	cardExp?: string;
};

export function CompanyBillingClient({
	userEmail = "",
}: {
	userEmail?: string;
}) {
	const domainName = userEmail.split("@")[1] || "yourcompany.com";

	const [currentPlan, setCurrentPlan] = useState<PlanId>("starter");
	const [cycle, setCycle] = useState<"monthly" | "yearly">("yearly");
	const [cardLast4, setCardLast4] = useState<string | null>(null);
	const [cardExp, setCardExp] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);

	const [cardModalOpen, setCardModalOpen] = useState(false);
	const [cardNumber, setCardNumber] = useState("");
	const [cardExpInput, setCardExpInput] = useState("");
	const [cardCvc, setCardCvc] = useState("");
	const [cardSaved, setCardSaved] = useState(false);

	const [checkoutPlan, setCheckoutPlan] = useState<"pro" | "team" | null>(null);

	useEffect(() => {
		async function loadBilling() {
			try {
				const res = await authFetch("/api/org/billing");
				if (!res.ok) return;
				const data = (await res.json()) as { billing?: SavedBilling };
				if (!data.billing) return;
				setCurrentPlan(data.billing.plan);
				setCycle(data.billing.cycle);
				if (data.billing.cardLast4) setCardLast4(data.billing.cardLast4);
				if (data.billing.cardExp) setCardExp(data.billing.cardExp);
			} catch {
				// Ignore transient load error
			}
		}
		loadBilling();
	}, []);

	async function persistBilling(next: SavedBilling) {
		setSaving(true);
		try {
			const res = await authFetch("/api/org/billing", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(next),
			});
			const data = (await res.json().catch(() => ({}))) as { checkoutUrl?: string; billing?: SavedBilling };
			if (data.checkoutUrl) {
				window.location.href = data.checkoutUrl;
				return;
			}
			if (data.billing) {
				setCurrentPlan(data.billing.plan);
				setCycle(data.billing.cycle);
				if (data.billing.cardLast4) setCardLast4(data.billing.cardLast4);
				if (data.billing.cardExp) setCardExp(data.billing.cardExp);
			}
		} finally {
			setSaving(false);
		}
	}

	const handleSaveCard = async (e: React.FormEvent) => {
		e.preventDefault();
		const digits = cardNumber.replace(/\D/g, "");
		const last4 = digits.slice(-4) || "0000";
		const exp = cardExpInput || "12/28";
		await persistBilling({ plan: currentPlan, cycle, cardLast4: last4, cardExp: exp });
		setCardSaved(true);
		setTimeout(() => {
			setCardSaved(false);
			setCardModalOpen(false);
		}, 1000);
	};

	const handleConfirmPlan = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!checkoutPlan) return;
		let nextLast4 = cardLast4;
		let nextExp = cardExp;
		if (cardNumber.trim()) {
			const digits = cardNumber.replace(/\D/g, "");
			nextLast4 = digits.slice(-4) || "0000";
			nextExp = cardExpInput || "12/28";
		}
		await persistBilling({
			plan: checkoutPlan,
			cycle,
			...(nextLast4 ? { cardLast4: nextLast4, cardExp: nextExp ?? undefined } : {}),
		});
		setCheckoutPlan(null);
	};

	const plans = [
		{
			id: "starter" as const,
			name: "Free Starter",
			icon: CreditCard,
			description: "Get started with limited mailboxes and storage on your custom domain.",
			price: 0,
			originalPrice: null as number | null,
			periodLabel: "/ forever",
			subtext: "Free $0 tier • Limited capacity",
			features: [
				"1 Custom Domain (@" + domainName + ")",
				"Up to 5 Employee User Mailboxes",
				"1 GB Mail Storage per Mailbox",
				"10 MB Attachment Limit",
				"Standard Webmail & Basic Anti-Spam",
			],
			popular: false,
		},
		{
			id: "pro" as const,
			name: "Pro Business",
			icon: Sparkles,
			description: "Everything a growing business needs for custom professional email on your domain.",
			price: cycle === "monthly" ? 19 : 190,
			originalPrice: cycle === "monthly" ? 29 : 249,
			periodLabel: cycle === "monthly" ? "/ month" : "/ year",
			subtext: cycle === "yearly" ? "Billed annually ($15.80/mo) • Save 20%" : "Billed monthly",
			features: [
				"Up to 3 Custom Domains",
				"Up to 25 Employee User Mailboxes",
				"50 GB Mail & Drive Storage per User",
				"25 MB File Attachments",
				"Full Calendar & Contacts Sync (CalDAV/CardDAV)",
				"Outlook, Apple Mail & Mobile IMAP/SMTP Access",
			],
			popular: false,
		},
		{
			id: "team" as const,
			name: "Team Enterprise",
			icon: Building2,
			description: "Full collaboration suite with unlimited domains, storage, shared inboxes, and priority SLA.",
			price: cycle === "monthly" ? 49 : 490,
			originalPrice: cycle === "monthly" ? 69 : 590,
			periodLabel: cycle === "monthly" ? "/ month" : "/ year",
			subtext: cycle === "yearly" ? "Billed annually ($40.80/mo) • Save 20%" : "Billed monthly",
			features: [
				"Unlimited Custom Domains",
				"Unlimited Employee User Mailboxes",
				"Unlimited Mail & Drive Storage",
				"Shared Team Inboxes (sales@, support@)",
				"2FA, FIDO2 Passkeys & Organization Security Hub",
				"Advanced Email Routing & Archive Export",
				"Priority Business SLA Support",
			],
			popular: true,
		},
	];

	const planLabel =
		currentPlan === "team"
			? "Team Enterprise"
			: currentPlan === "pro"
				? "Pro Business"
				: "Free Starter ($0)";

	const seatSummary =
		currentPlan === "team"
			? "Unlimited Seats & Storage"
			: currentPlan === "pro"
				? "Up to 25 Seats • 50 GB/User"
				: "Up to 5 Mailboxes • 1 GB/Mailbox";

	return (
		<div className="space-y-8">
			{/* Current Subscription Overview Card */}
			<Card className="rounded-3xl border border-neutral-200/80 bg-white p-6 shadow-sm">
				<div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
					<div className="space-y-3">
						<div className="flex items-center gap-3">
							<span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
								<Building2 className="h-6 w-6" />
							</span>
							<div>
								<div className="flex flex-wrap items-center gap-2">
									<h2 className="text-xl font-bold text-neutral-900">Current Plan: {planLabel}</h2>
									{currentPlan === "starter" ? (
										<Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100 border-amber-200">
											Select a Plan Below
										</Badge>
									) : (
										<Badge className="bg-green-100 text-green-800 hover:bg-green-100 border-green-200">
											● Active ({cycle === "yearly" ? "Yearly" : "Monthly"})
										</Badge>
									)}
								</div>
								<p className="text-sm text-neutral-500 font-mono">Organization Domain: @{domainName}</p>
							</div>
						</div>

						<div className="pt-2">
							<div className="flex items-center justify-between text-xs font-semibold text-neutral-700 mb-1.5">
								<span>Seat Allowance</span>
								<span>{seatSummary}</span>
							</div>
							<div className="h-2 w-full max-w-md rounded-full bg-neutral-100 overflow-hidden">
								<div
									className={`h-full rounded-full ${currentPlan === "starter" ? "w-1/6 bg-amber-500" : "w-1/3 bg-blue-600"}`}
								/>
							</div>
							<p className="mt-1 text-xs text-neutral-500">
								{currentPlan === "starter"
									? "Choose Pro Business or Team Enterprise below based on your organization's seat and domain needs."
									: "Your organization plan is active. You can upgrade or switch billing cycles anytime."}
							</p>
						</div>
					</div>

					{/* Payment Method */}
					<div className="flex flex-col gap-3 rounded-2xl border border-neutral-100 bg-neutral-50/80 p-5 min-w-[280px]">
						<div className="flex items-center justify-between">
							<span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Payment Method</span>
							<span className="text-xs font-medium text-neutral-600">
								{cardLast4 ? "Card on file" : "Not configured"}
							</span>
						</div>
						{cardLast4 ? (
							<div className="flex items-center gap-3">
								<span className="flex h-9 w-12 items-center justify-center rounded-md bg-neutral-900 text-white font-bold text-xs">
									CARD
								</span>
								<div>
									<p className="text-sm font-semibold text-neutral-800">Card ending in {cardLast4}</p>
									<p className="text-xs text-neutral-500">Expires {cardExp}</p>
								</div>
							</div>
						) : (
							<p className="text-xs text-neutral-500">
								No payment card saved yet. Add a card when selecting your plan.
							</p>
						)}
						<div className="flex gap-2 pt-1">
							<Dialog open={cardModalOpen} onOpenChange={setCardModalOpen}>
								<DialogTrigger asChild>
									<Button variant="outline" size="sm" className="rounded-xl flex-1 text-xs">
										<CreditCard className="mr-1.5 h-3.5 w-3.5" /> {cardLast4 ? "Update Card" : "Add Card"}
									</Button>
								</DialogTrigger>
								<DialogContent className="rounded-3xl sm:max-w-md">
									<DialogHeader>
										<DialogTitle>{cardLast4 ? "Update Payment Card" : "Add Payment Card"}</DialogTitle>
										<DialogDescription>
											Enter the payment card for @{domainName}&apos;s subscription.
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
													value={cardExpInput}
													onChange={(e) => setCardExpInput(e.target.value)}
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
												✓ Payment method saved successfully!
											</p>
										)}
										<Button type="submit" className="w-full rounded-2xl">
											Save Payment Card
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

			{/* Choose Subscription Tier */}
			<div className="space-y-6">
				<div className="text-center">
					<h3 className="text-xl font-bold text-neutral-900">Choose Your Organization Plan</h3>
					<p className="mt-1 text-sm text-neutral-500">
						Select the plan that fits your team size and domain needs. You can upgrade or switch anytime.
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
				<div className="grid gap-6 lg:grid-cols-3">
					{plans.map((plan) => {
						const Icon = plan.icon;
						const isSelected = currentPlan === plan.id;
						return (
							<Card
								key={plan.id}
								className={`relative flex flex-col rounded-3xl border bg-white p-6 transition-all ${
									isSelected
										? "border-emerald-600 shadow-lg ring-1 ring-emerald-600"
										: plan.popular
											? "border-blue-600 shadow-lg ring-1 ring-blue-600"
											: "border-neutral-200 shadow-sm"
								}`}
							>
								{isSelected ? (
									<span className="absolute -top-3 right-6 rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white shadow-sm">
										Current Plan
									</span>
								) : plan.popular ? (
									<span className="absolute -top-3 right-6 rounded-full bg-blue-600 px-3 py-1 text-xs font-semibold text-white shadow-sm">
										Recommended
									</span>
								) : null}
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
										type="button"
										size="lg"
										disabled={isSelected || saving}
										onClick={() => {
											if (plan.id === "starter") {
												void persistBilling({ plan: "starter", cycle });
											} else {
												setCheckoutPlan(plan.id);
											}
										}}
										className={`w-full rounded-2xl font-semibold ${
											isSelected
												? "bg-emerald-600 text-white opacity-90"
												: plan.popular
													? "bg-blue-600 text-white hover:bg-blue-700 shadow-md"
													: "bg-neutral-900 text-white hover:bg-neutral-800"
										}`}
									>
										{isSelected ? "Active Plan" : `Select ${plan.name}`}
									</Button>
								</CardContent>
							</Card>
						);
					})}
				</div>
			</div>

			{/* Plan Checkout / Selection Modal */}
			<Dialog open={checkoutPlan !== null} onOpenChange={(open) => !open && setCheckoutPlan(null)}>
				<DialogContent className="rounded-3xl sm:max-w-md">
					<DialogHeader>
						<DialogTitle>
							Confirm {checkoutPlan === "team" ? "Team Enterprise" : "Pro Business"} Plan
						</DialogTitle>
						<DialogDescription>
							Activate this plan for @{domainName} ({cycle === "yearly" ? "Yearly Billing" : "Monthly Billing"}).
						</DialogDescription>
					</DialogHeader>
					<form onSubmit={handleConfirmPlan} className="space-y-4 pt-2">
						<div className="rounded-2xl bg-neutral-50 p-4 text-sm">
							<div className="flex items-center justify-between font-semibold text-neutral-900">
								<span>{checkoutPlan === "team" ? "Team Enterprise" : "Pro Business"}</span>
								<span>
									${checkoutPlan === "team" ? (cycle === "monthly" ? 49 : 490) : (cycle === "monthly" ? 19 : 190)}
									{cycle === "monthly" ? "/mo" : "/yr"}
								</span>
							</div>
							<p className="mt-1 text-xs text-neutral-500">Organization: @{domainName}</p>
						</div>

						{!cardLast4 && (
							<>
								<div className="space-y-2">
									<Label htmlFor="checkout-cc">Card Number</Label>
									<Input
										id="checkout-cc"
										value={cardNumber}
										onChange={(e) => setCardNumber(e.target.value)}
										placeholder="4242 4242 4242 4242"
										required
									/>
								</div>
								<div className="grid grid-cols-2 gap-4">
									<div className="space-y-2">
										<Label htmlFor="checkout-exp">Expiration</Label>
										<Input
											id="checkout-exp"
											value={cardExpInput}
											onChange={(e) => setCardExpInput(e.target.value)}
											placeholder="MM/YY"
											required
										/>
									</div>
									<div className="space-y-2">
										<Label htmlFor="checkout-cvc">CVC</Label>
										<Input
											id="checkout-cvc"
											value={cardCvc}
											onChange={(e) => setCardCvc(e.target.value)}
											placeholder="CVC"
											required
										/>
									</div>
								</div>
							</>
						)}

						<Button type="submit" className="w-full rounded-2xl bg-blue-600 hover:bg-blue-700 text-white">
							Confirm & Activate Plan
						</Button>
					</form>
				</DialogContent>
			</Dialog>
		</div>
	);
}
