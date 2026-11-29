import { and, desc, eq, inArray, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import type { getDb } from "@/db";
import { domains, mailboxes, users } from "@/db/schema";
import { assertAdmin } from "@/lib/auth/admin";
import { requireUser } from "@/lib/auth/cookies";
import { getLicenseEntitlements } from "@/lib/licenses/service";
import { getEnv } from "@/lib/cloudflare";

type Db = ReturnType<typeof getDb>;

export function listAccountsForAdmin(db: Db, actor?: { id: string; isPrimaryAdmin?: boolean }) {
	const query = db
		.select({
			id: users.id,
			email: users.email,
			name: users.name,
			resetEmail: users.resetEmail,
			role: users.role,
			isPrimaryAdmin: users.isPrimaryAdmin,
			disabled: users.disabled,
			avatarKey: users.avatarKey,
			canManageMailboxes: users.canManageMailboxes,
			canManageDomains: users.canManageDomains,
			canManageUsers: users.canManageUsers,
			calendarEnabled: users.calendarEnabled,
			driveEnabled: users.driveEnabled,
			createdAt: users.createdAt,
			lastSignInAt: users.lastSignInAt,
			deletedAt: users.deletedAt,
			createdByUserId: users.createdByUserId,
			totpEnabled: users.totpEnabled,
			requireSecondFactor: users.requireSecondFactor,
			passkeyCount: users.passkeyCount,
		})
		.from(users);

	if (actor && !actor.isPrimaryAdmin) {
		return query
			.where(or(eq(users.id, actor.id), eq(users.createdByUserId, actor.id)))
			.orderBy(desc(users.createdAt));
	}

	return query.orderBy(desc(users.createdAt));
}

type DomainAdminActor = {
	id: string;
	canManageMailboxes: boolean;
	createdByUserId: string | null;
	isPrimaryAdmin?: boolean;
};

/**
 * Domains an admin may use for mailboxes and account addresses.
 * Matches mailbox creation and the domains API: a mailbox manager created by
 * another admin may use that creator's domains as well as their own.
 */
export function domainOwnerIdsForAdmin(actor: DomainAdminActor): string[] {
	if (actor.canManageMailboxes && actor.createdByUserId) {
		return [actor.id, actor.createdByUserId];
	}
	return [actor.id];
}

export async function getDomainForAdmin(db: Db, actor: DomainAdminActor, domainId: string) {
	if (actor.isPrimaryAdmin) {
		const [domain] = await db.select().from(domains).where(eq(domains.id, domainId)).limit(1);
		return domain ?? null;
	}
	const [domain] = await db.select().from(domains).where(eq(domains.id, domainId)).limit(1);
	if (!domain) return null;
	if (domainOwnerIdsForAdmin(actor).includes(domain.userId)) return domain;
	const [mailbox] = await db
		.select({ id: mailboxes.id })
		.from(mailboxes)
		.where(and(eq(mailboxes.domainId, domainId), eq(mailboxes.userId, actor.id)))
		.limit(1);
	return mailbox ? domain : null;
}

export async function getExistingMailbox(db: Db, domainId: string, localPart: string) {
	const [mailbox] = await db
		.select()
		.from(mailboxes)
		.where(and(eq(mailboxes.domainId, domainId), eq(mailboxes.localPart, localPart)))
		.limit(1);
	return mailbox ?? null;
}

export function accountListItemFromUser(user: {
	id: string;
	email: string;
	name: string;
	resetEmail: string | null;
	role: "admin" | "user";
	isPrimaryAdmin?: boolean;
	disabled: boolean;
	avatarKey?: string | null;
	canManageMailboxes?: boolean;
	canManageDomains?: boolean;
	canManageUsers?: boolean;
	calendarEnabled?: boolean;
	driveEnabled?: boolean;
	createdAt: Date;
	lastSignInAt?: Date | null;
	deletedAt?: Date | null;
	totpEnabled?: boolean;
	requireSecondFactor?: boolean;
	passkeyCount?: number;
}) {
	const mfaActive = !!user.totpEnabled || !!user.requireSecondFactor || (user.passkeyCount ?? 0) > 0;
	return {
		id: user.id,
		email: user.email,
		name: user.name,
		resetEmail: user.resetEmail,
		role: user.role,
		isPrimaryAdmin: !!user.isPrimaryAdmin,
		disabled: user.disabled,
		hasAvatar: !!user.avatarKey,
		canManageMailboxes: !!user.canManageMailboxes,
		canManageDomains: !!user.canManageDomains,
		canManageUsers: !!user.canManageUsers,
		calendarEnabled: user.calendarEnabled !== false,
		driveEnabled: user.driveEnabled !== false,
		createdAt: user.createdAt,
		lastSignInAt: user.lastSignInAt ?? null,
		deletedAt: user.deletedAt ?? null,
		totpEnabled: !!user.totpEnabled,
		requireSecondFactor: !!user.requireSecondFactor,
		passkeyCount: user.passkeyCount ?? 0,
		mfaActive,
	};
}

/** Recovery addresses are personal; the list shows them only to an admin who manages users. */
export function withoutAccountContacts<T extends { resetEmail?: string | null }>(item: T): Omit<T, "resetEmail"> {
	const rest = { ...item };
	delete rest.resetEmail;
	return rest;
}

/** Admin session on an installation licensed for Team-only mailbox sharing. */
export async function requireTeamSharingAdmin(request: Request) {
	const access = await requireTeamAdmin(request);
	if (access.error) return access;
	if (!(await getLicenseEntitlements(access.env)).canShareMailboxes) {
		return { ...access, error: NextResponse.json({ error: "A Team license is required to share inboxes" }, { status: 403 }) };
	}
	return access;
}

export async function requireTeamAdmin(request: Request) {
	const env = getEnv();
	try {
		const user = await requireUser(env, request);
		assertAdmin(user);
		if (!(await getLicenseEntitlements(env)).canManageAccounts) {
			return {
				env,
				user,
				error: NextResponse.json({ error: "A Pro or Team license is required to manage accounts" }, { status: 403 }),
			};
		}
		return { env, user, error: null };
	} catch {
		return { env, user: null, error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
	}
}
