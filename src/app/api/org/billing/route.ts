import { NextResponse } from "next/server";
import { z } from "zod";
import { assertAdmin } from "@/lib/auth/admin";
import { requireUser } from "@/lib/auth/cookies";
import { hasValidSessionMutationOrigin } from "@/lib/auth/origin";
import { getEnv } from "@/lib/cloudflare";
import { getOrgBilling, getPlanSeatLimit, resolveOrgAdminId, saveOrgBilling } from "@/lib/org/settings";

const schema = z.object({
	plan: z.enum(["starter", "pro", "team"]),
	cycle: z.enum(["monthly", "yearly"]),
	cardLast4: z.string().max(4).optional(),
	cardExp: z.string().max(10).optional(),
});

export async function GET(request: Request) {
	const env = getEnv();
	let actor: Awaited<ReturnType<typeof requireUser>>;
	try {
		actor = await requireUser(env, request);
		assertAdmin(actor);
	} catch {
		return NextResponse.json({ error: "Forbidden" }, { status: 403 });
	}

	const orgAdminId = resolveOrgAdminId(actor);
	const billing = await getOrgBilling(env, orgAdminId);
	const vars = env as unknown as Record<string, string | undefined>;
	return NextResponse.json({
		billing,
		seatLimit: getPlanSeatLimit(billing.plan),
		stripeEnabled: !!vars.STRIPE_SECRET_KEY,
	});
}

export async function POST(request: Request) {
	const env = getEnv();
	let actor: Awaited<ReturnType<typeof requireUser>>;
	try {
		actor = await requireUser(env, request);
		assertAdmin(actor);
	} catch {
		return NextResponse.json({ error: "Forbidden" }, { status: 403 });
	}
	if (!hasValidSessionMutationOrigin(request)) {
		return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
	}

	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json({ error: "Invalid billing payload" }, { status: 400 });
	}

	const orgAdminId = resolveOrgAdminId(actor);
	const existing = await getOrgBilling(env, orgAdminId);
	const vars = env as unknown as Record<string, string | undefined>;
	const stripeSecret = vars.STRIPE_SECRET_KEY?.trim();

	// If Stripe is configured and a paid plan is selected, create a real Stripe Checkout Session.
	if (stripeSecret && parsed.data.plan !== "starter") {
		const priceEnvKey = `STRIPE_PRICE_${parsed.data.plan.toUpperCase()}_${parsed.data.cycle.toUpperCase()}`;
		const priceId = vars[priceEnvKey]?.trim();
		if (priceId) {
			const origin = new URL(request.url).origin;
			const form = new URLSearchParams({
				mode: "subscription",
				"line_items[0][price]": priceId,
				"line_items[0][quantity]": "1",
				success_url: `${origin}/licenses?checkout=success`,
				cancel_url: `${origin}/licenses?checkout=cancelled`,
				client_reference_id: orgAdminId,
				"metadata[orgAdminId]": orgAdminId,
				"metadata[plan]": parsed.data.plan,
				"metadata[cycle]": parsed.data.cycle,
				customer_email: actor.email,
			});
			const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
				method: "POST",
				headers: {
					Authorization: `Bearer ${stripeSecret}`,
					"Content-Type": "application/x-www-form-urlencoded",
				},
				body: form.toString(),
			});
			const stripeJson = (await stripeRes.json().catch(() => null)) as { url?: string; error?: { message?: string } } | null;
			if (!stripeRes.ok || !stripeJson?.url) {
				return NextResponse.json({ error: stripeJson?.error?.message ?? "Stripe checkout failed" }, { status: 502 });
			}
			return NextResponse.json({ checkoutUrl: stripeJson.url });
		}
	}

	const next = await saveOrgBilling(env, orgAdminId, {
		...existing,
		plan: parsed.data.plan,
		cycle: parsed.data.cycle,
		...(parsed.data.cardLast4 ? { cardLast4: parsed.data.cardLast4 } : {}),
		...(parsed.data.cardExp ? { cardExp: parsed.data.cardExp } : {}),
	});

	return NextResponse.json({
		billing: next,
		seatLimit: getPlanSeatLimit(next.plan),
	});
}
