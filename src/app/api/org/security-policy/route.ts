import { eq, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { assertAdmin } from "@/lib/auth/admin";
import { requireUser } from "@/lib/auth/cookies";
import { hasValidSessionMutationOrigin } from "@/lib/auth/origin";
import { getEnv } from "@/lib/cloudflare";
import { getOrgSecurityPolicy, resolveOrgAdminId, saveOrgSecurityPolicy } from "@/lib/org/settings";

const schema = z.object({
	requireMfa: z.boolean(),
	allowTotp: z.boolean(),
	allowPasskeys: z.boolean(),
	requireStepUp: z.boolean(),
	minPasswordLength: z.number().int().min(8).max(32),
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

	const policy = await getOrgSecurityPolicy(env, resolveOrgAdminId(actor));
	return NextResponse.json({ policy });
}

export async function PUT(request: Request) {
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
		return NextResponse.json({ error: "Invalid security policy" }, { status: 400 });
	}

	const orgAdminId = resolveOrgAdminId(actor);
	const policy = await saveOrgSecurityPolicy(env, orgAdminId, parsed.data);

	// Propagate mandatory 2FA enforcement to all members in this organization.
	await getDb(env)
		.update(users)
		.set({ requireSecondFactor: policy.requireMfa })
		.where(or(eq(users.id, orgAdminId), eq(users.createdByUserId, orgAdminId)));

	return NextResponse.json({ policy });
}
