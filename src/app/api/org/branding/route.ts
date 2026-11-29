import { NextResponse } from "next/server";
import { z } from "zod";
import { assertAdmin } from "@/lib/auth/admin";
import { requireUser } from "@/lib/auth/cookies";
import { hasValidSessionMutationOrigin } from "@/lib/auth/origin";
import { getEnv } from "@/lib/cloudflare";
import { getOrgBranding, resolveOrgAdminId, saveOrgBranding } from "@/lib/org/settings";

const schema = z.object({
	organizationName: z.string().trim().max(100),
	emailFooter: z.string().trim().max(500),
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

	const branding = await getOrgBranding(env, resolveOrgAdminId(actor));
	return NextResponse.json({ branding });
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
		return NextResponse.json({ error: "Invalid organization branding settings" }, { status: 400 });
	}

	const branding = await saveOrgBranding(env, resolveOrgAdminId(actor), parsed.data);
	return NextResponse.json({ branding });
}
