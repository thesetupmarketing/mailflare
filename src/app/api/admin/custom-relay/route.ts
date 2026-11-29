import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { appSettings } from "@/db/schema";
import { requireSessionUser } from "@/lib/api/auth";
import { isPrimaryAdmin } from "@/lib/auth/admin";
import { hasValidSessionMutationOrigin } from "@/lib/auth/origin";
import { getEnv } from "@/lib/cloudflare";
import { getCustomRelayConfig } from "@/lib/email/outbound-provider";

const schema = z.object({
	url: z.string().trim().url().max(500).or(z.literal("")),
	secret: z.string().trim().max(500).optional(),
});

export async function GET(request: Request) {
	const env = getEnv();
	const auth = await requireSessionUser(env, request);
	if (auth.error) return auth.error;
	if (!isPrimaryAdmin(auth.user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
	const current = await getCustomRelayConfig(env);
	return NextResponse.json({
		configured: !!current,
		url: current?.url ?? "",
		hasSecret: !!current?.secret,
	});
}

export async function PUT(request: Request) {
	const env = getEnv();
	const auth = await requireSessionUser(env, request);
	if (auth.error) return auth.error;
	if (!isPrimaryAdmin(auth.user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
	if (!hasValidSessionMutationOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });

	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return NextResponse.json({ error: "Enter a valid HTTPS relay URL" }, { status: 400 });

	const db = getDb(env);
	if (!parsed.data.url) {
		await db.delete(appSettings).where(eq(appSettings.id, "custom-relay"));
		return NextResponse.json({ configured: false, url: "", hasSecret: false });
	}

	const existing = await getCustomRelayConfig(env);
	const secret = parsed.data.secret !== undefined ? parsed.data.secret : existing?.secret ?? "";
	await db
		.insert(appSettings)
		.values({
			id: "custom-relay",
			awsConfig: JSON.stringify({ url: parsed.data.url, secret }),
			updatedAt: new Date(),
		})
		.onConflictDoUpdate({
			target: appSettings.id,
			set: { awsConfig: JSON.stringify({ url: parsed.data.url, secret }), updatedAt: new Date() },
		});

	return NextResponse.json({
		configured: true,
		url: parsed.data.url,
		hasSecret: !!secret,
	});
}
