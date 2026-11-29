import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { hasAdminAccount } from "@/lib/auth/setup";
import { getEnv } from "@/lib/cloudflare";
import { getDb } from "@/db";
import { domains } from "@/db/schema";
import { preflightSetupDomain } from "@/lib/domains/preflight";
import { getPrimaryDomain } from "@/lib/user";
import { setupDomainSchema } from "@/lib/validators";
import { readJsonBody } from "@/lib/http/request";
import { RequestBodyTooLargeError } from "@/lib/http/errors";

export async function POST(request: Request) {
	const env = getEnv();

	let body: unknown;
	try {
		body = await readJsonBody(request, 16 * 1024);
	} catch (error) {
		const status = error instanceof RequestBodyTooLargeError ? 413 : 400;
		return NextResponse.json({ error: "Invalid setup request" }, { status });
	}
	const parsed = setupDomainSchema.safeParse(body);
	if (!parsed.success) {
		return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
	}

	const hostname = parsed.data.hostname.toLowerCase().trim();
	const db = getDb(env);
	const [existingDomain] = await db
		.select({ id: domains.id })
		.from(domains)
		.where(eq(domains.hostname, hostname))
		.limit(1);

	if (existingDomain) {
		return NextResponse.json({ error: "This domain is already registered on QurexMail" }, { status: 409 });
	}

	try {
		return NextResponse.json({
			domain: await preflightSetupDomain(env, hostname, { skipDns: parsed.data.skipDns }),
		});
	} catch (err) {
		const message = err instanceof Error ? err.message : "Domain check failed";
		return NextResponse.json({ error: message }, { status: 502 });
	}
}
