import { eq, inArray, or } from "drizzle-orm";
import { getOrgBilling, getOrgSecurityPolicy, getPlanSeatLimit, resolveOrgAdminId } from "@/lib/org/settings";
import { isUniqueConstraintError } from "@/lib/database-errors";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { domains, mailboxAliases, mailboxes, users } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { ensureBookingUsername } from "@/lib/booking/username";
import { rollbackEmailRoutingRuleChanges } from "@/lib/cloudflare-api";
import type { CfEmailRoutingRuleChange } from "@/lib/cloudflare-api.types";
import { normalizeRecipientLocalPart } from "@/lib/email/recipient-address";
import { newId } from "@/lib/ids";
import { isReportAddressReserved } from "@/lib/deliverability/report-address";
import { getAccountSeatError } from "@/lib/licenses/seats";
import { ensureMailboxDomainRouting } from "@/lib/mailboxes/domain-addresses";
import type { CreateUserAccountInput } from "./types";
import { accountListItemFromUser, domainOwnerIdsForAdmin, getDomainForAdmin } from "./utils";

type AccountAdminActor = {
	id: string;
	canManageMailboxes: boolean;
	createdByUserId: string | null;
	isPrimaryAdmin?: boolean;
};

/** Shared by dashboard and admin API/MCP account creation. */
export async function createAccountResponse(env: CloudflareEnv, actor: AccountAdminActor, input: CreateUserAccountInput) {
	const db = getDb(env);
	const orgAdminId = resolveOrgAdminId(actor);
	const [seatError, orgBilling, securityPolicy] = await Promise.all([
		getAccountSeatError(env),
		getOrgBilling(env, orgAdminId),
		getOrgSecurityPolicy(env, orgAdminId),
	]);
	if (seatError) return NextResponse.json({ error: seatError }, { status: 403 });
	if (!actor.isPrimaryAdmin) {
		const orgSeatLimit = getPlanSeatLimit(orgBilling.plan);
		if (orgSeatLimit !== null) {
			const orgUsers = await db
				.select({ id: users.id })
				.from(users)
				.where(or(eq(users.id, orgAdminId), eq(users.createdByUserId, orgAdminId)));
			if (orgUsers.length >= orgSeatLimit) {
				return NextResponse.json(
					{ error: `Your organization's ${orgBilling.plan} plan allows up to ${orgSeatLimit} seats. Upgrade your plan in Billing & Plans to add more users.` },
					{ status: 403 },
				);
			}
		}
	}
	if (input.password.length < securityPolicy.minPasswordLength) {
		return NextResponse.json(
			{ error: `Organization security policy requires passwords of at least ${securityPolicy.minPasswordLength} characters.` },
			{ status: 400 },
		);
	}
	const adminUserId = actor.id;
	const domainOwnerIds = domainOwnerIdsForAdmin(actor);
	const primaryDomain = await getDomainForAdmin(db, actor, input.domainId);
	if (!primaryDomain) return NextResponse.json({ error: "Domain not found" }, { status: 404 });
	const username = input.username.toLowerCase().trim();
	const displayName = input.name?.trim() || username;
	const email = `${username}@${primaryDomain.hostname}`;
	const requested = [{ domainId: primaryDomain.id, localPart: username }, ...input.aliases];
	const ownedDomains = actor.isPrimaryAdmin
		? await db.select().from(domains)
		: await db.select().from(domains).where(inArray(domains.userId, domainOwnerIds));
	const byId = new Map(ownedDomains.map((domain) => [domain.id, domain]));
	byId.set(primaryDomain.id, primaryDomain);
	const seen = new Set<string>();
	for (const [index, address] of requested.entries()) {
		const domain = byId.get(address.domainId);
		if (!domain || (index > 0 && domain.status !== "active")) {
			return NextResponse.json({ error: "Choose an active alias domain owned by this admin account" }, { status: 400 });
		}
		const localPart = normalizeRecipientLocalPart(address.localPart);
		if (!localPart) return NextResponse.json({ error: "Enter a valid address username" }, { status: 400 });
		if (await isReportAddressReserved(env, domain.id, localPart)) {
			return NextResponse.json({ error: "This address is reserved for DMARC reports" }, { status: 409 });
		}
		const key = `${localPart}@${domain.id}`;
		if (seen.has(key)) {
			return NextResponse.json({ error: "Each alias must be distinct from the primary address and other aliases" }, { status: 400 });
		}
		seen.add(key);
	}
	const [registered] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
	if (registered) return NextResponse.json({ error: "Email already registered" }, { status: 409 });
	const targetDomainIds = Array.from(new Set(requested.map((address) => address.domainId)));
	const [existingMailboxes, existingAliases] = await Promise.all([
		db.select({ domainId: mailboxes.domainId, localPart: mailboxes.localPart }).from(mailboxes).where(inArray(mailboxes.domainId, targetDomainIds)),
		db.select({ domainId: mailboxAliases.domainId, localPart: mailboxAliases.localPart }).from(mailboxAliases).where(inArray(mailboxAliases.domainId, targetDomainIds)),
	]);
	if ([...existingMailboxes, ...existingAliases].some((address) => seen.has(`${normalizeRecipientLocalPart(address.localPart)}@${address.domainId}`))) {
		return NextResponse.json({ error: "An email address is already assigned to a mailbox or alias" }, { status: 409 });
	}

	const userId = newId("usr");
	const mailboxId = newId("mbx");
	const mailbox = { id: mailboxId, userId, domainId: primaryDomain.id, localPart: username, displayName, useAllDomains: input.useAllDomains };
	const changes: CfEmailRoutingRuleChange[] = [];
	let inserted = false;
	try {
		const isNewAdmin = input.role === "admin";
		const accountInsert = db.insert(users).values({
			id: userId, email, passwordHash: hashPassword(input.password), name: displayName,
			role: input.role, createdByUserId: adminUserId, remoteContentMode: "ask",
			canManageMailboxes: isNewAdmin,
			canManageDomains: isNewAdmin,
			canManageUsers: isNewAdmin,
			requireSecondFactor: securityPolicy.requireMfa,
		}).returning();
		const mailboxInsert = db.insert(mailboxes).values(mailbox);
		// Seven bound columns per alias — the four fields below plus the
		// created_at, enabled and masked defaults: 14 rows fit D1's 100-parameter limit.
		const aliasInserts = Array.from({ length: Math.ceil(input.aliases.length / 14) }, (_, index) =>
			db.insert(mailboxAliases).values(input.aliases.slice(index * 14, (index + 1) * 14).map((alias) => ({
				id: newId("als"), mailboxId, domainId: alias.domainId, localPart: alias.localPart,
			}))),
		);
		// D1 batches are atomic: aliases and their owner either all exist or none do.
		const [accounts] = await db.batch([accountInsert, mailboxInsert, ...aliasInserts]);
		inserted = true;
		await ensureBookingUsername(env, userId, email);
		await ensureMailboxDomainRouting(env, db, mailbox, changes);
		return NextResponse.json({ account: accountListItemFromUser(accounts[0]) }, { status: 201 });
	} catch (error) {
		const cleanup = await Promise.allSettled([
			rollbackEmailRoutingRuleChanges(env, changes),
			...(inserted ? [db.delete(users).where(eq(users.id, userId))] : []),
		]);
		if (cleanup.some((result) => result.status === "rejected")) {
			return NextResponse.json({ error: "Account creation failed and cleanup could not finish. Check the account and Cloudflare routing before retrying." }, { status: 502 });
		}
		if (isUniqueConstraintError(error)) {
			return NextResponse.json({ error: "An email address is already assigned" }, { status: 409 });
		}
		return NextResponse.json({ error: "Failed to create account mailbox routing. Please try again." }, { status: 502 });
	}
}
