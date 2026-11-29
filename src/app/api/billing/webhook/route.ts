import { NextResponse } from "next/server";
import { getEnv } from "@/lib/cloudflare";
import { getOrgBilling, saveOrgBilling } from "@/lib/org/settings";

async function verifyStripeSignature(payload: string, header: string, secret: string): Promise<boolean> {
	const parts = Object.fromEntries(header.split(",").map((kv) => kv.split("=").map((s) => s.trim())));
	const timestamp = parts.t;
	const signature = parts.v1;
	if (!timestamp || !signature) return false;
	const key = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign"],
	);
	const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${payload}`));
	const expected = Array.from(new Uint8Array(mac))
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
	return expected === signature;
}

export async function POST(request: Request) {
	const env = getEnv();
	const vars = env as unknown as Record<string, string | undefined>;
	const webhookSecret = vars.STRIPE_WEBHOOK_SECRET?.trim();
	const rawBody = await request.text();

	if (webhookSecret) {
		const sig = request.headers.get("stripe-signature") ?? "";
		if (!(await verifyStripeSignature(rawBody, sig, webhookSecret))) {
			return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
		}
	}

	const event = JSON.parse(rawBody) as {
		type?: string;
		data?: {
			object?: {
				client_reference_id?: string;
				customer?: string;
				subscription?: string;
				metadata?: { orgAdminId?: string; plan?: "pro" | "team"; cycle?: "monthly" | "yearly" };
			};
		};
	};

	const obj = event.data?.object;
	const orgAdminId = obj?.metadata?.orgAdminId ?? obj?.client_reference_id;
	if (!orgAdminId) {
		return NextResponse.json({ received: true });
	}

	if (event.type === "checkout.session.completed") {
		const existing = await getOrgBilling(env, orgAdminId);
		await saveOrgBilling(env, orgAdminId, {
			...existing,
			plan: obj?.metadata?.plan ?? "pro",
			cycle: obj?.metadata?.cycle ?? "yearly",
			stripeCustomerId: obj?.customer,
			stripeSubscriptionId: obj?.subscription,
		});
	} else if (event.type === "customer.subscription.deleted") {
		const existing = await getOrgBilling(env, orgAdminId);
		await saveOrgBilling(env, orgAdminId, {
			...existing,
			plan: "starter",
		});
	}

	return NextResponse.json({ received: true });
}
