import { desc, eq, inArray, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { domains, mailboxes, messages, users } from "@/db/schema";
import { assertAdmin } from "@/lib/auth/admin";
import { requireUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";
import { resolveOrgAdminId } from "@/lib/org/settings";

export async function GET(request: Request) {
	const env = getEnv();
	let actor: Awaited<ReturnType<typeof requireUser>>;
	try {
		actor = await requireUser(env, request);
		assertAdmin(actor);
	} catch {
		return NextResponse.json({ error: "Forbidden" }, { status: 403 });
	}

	const db = getDb(env);
	const orgAdminId = resolveOrgAdminId(actor);

	const orgUsers = await db
		.select({
			id: users.id,
			email: users.email,
			name: users.name,
			role: users.role,
			createdAt: users.createdAt,
			lastSignInAt: users.lastSignInAt,
		})
		.from(users)
		.where(or(eq(users.id, orgAdminId), eq(users.createdByUserId, orgAdminId)));

	const orgUserIds = orgUsers.map((u) => u.id);
	const [orgDomains, orgMailboxes, orgMessages] = orgUserIds.length
		? await Promise.all([
				db
					.select({
						id: domains.id,
						hostname: domains.hostname,
						status: domains.status,
						sendingProvider: domains.sendingProvider,
						receivingProvider: domains.receivingProvider,
						createdAt: domains.createdAt,
					})
					.from(domains)
					.where(inArray(domains.userId, orgUserIds)),
				db
					.select({
						id: mailboxes.id,
						userId: mailboxes.userId,
						domainId: mailboxes.domainId,
						localPart: mailboxes.localPart,
						displayName: mailboxes.displayName,
						type: mailboxes.type,
						createdAt: mailboxes.createdAt,
					})
					.from(mailboxes)
					.where(inArray(mailboxes.userId, orgUserIds)),
				db
					.select({
						id: messages.id,
						mailboxId: messages.mailboxId,
						direction: messages.direction,
						fromAddr: messages.fromAddr,
						toAddr: messages.toAddr,
						subject: messages.subject,
						textBody: messages.textBody,
						status: messages.status,
						createdAt: messages.createdAt,
					})
					.from(messages)
					.where(inArray(messages.userId, orgUserIds))
					.orderBy(desc(messages.createdAt))
					.limit(1000),
			])
		: [[], [], []];

	const archive = {
		exportedAt: new Date().toISOString(),
		organizationAdminEmail: actor.email,
		counts: {
			users: orgUsers.length,
			domains: orgDomains.length,
			mailboxes: orgMailboxes.length,
			messages: orgMessages.length,
		},
		users: orgUsers,
		domains: orgDomains,
		mailboxes: orgMailboxes,
		messages: orgMessages,
	};

	const host = actor.email.split("@")[1] || "organization";
	const date = new Date().toISOString().slice(0, 10);
	return new NextResponse(JSON.stringify(archive, null, 2), {
		status: 200,
		headers: {
			"Content-Type": "application/json; charset=utf-8",
			"Content-Disposition": `attachment; filename="qurexmail-archive-${host}-${date}.json"`,
			"Cache-Control": "no-store",
		},
	});
}
