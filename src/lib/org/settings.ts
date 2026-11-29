import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { appSettings } from "@/db/schema";

export type OrgBillingConfig = {
	plan: "starter" | "pro" | "team";
	cycle: "monthly" | "yearly";
	cardLast4?: string;
	cardExp?: string;
	stripeCustomerId?: string;
	stripeSubscriptionId?: string;
	updatedAt?: string;
};

export type OrgSecurityPolicy = {
	requireMfa: boolean;
	allowTotp: boolean;
	allowPasskeys: boolean;
	requireStepUp: boolean;
	minPasswordLength: number;
};

export type OrgBrandingConfig = {
	organizationName: string;
	emailFooter: string;
};

export const DEFAULT_ORG_BILLING: OrgBillingConfig = {
	plan: "starter",
	cycle: "yearly",
};

export const DEFAULT_ORG_SECURITY_POLICY: OrgSecurityPolicy = {
	requireMfa: false,
	allowTotp: true,
	allowPasskeys: true,
	requireStepUp: true,
	minPasswordLength: 10,
};

export const DEFAULT_ORG_BRANDING: OrgBrandingConfig = {
	organizationName: "",
	emailFooter: "",
};

/** Resolves the top-level organization admin ID for a user. */
export function resolveOrgAdminId(user: { id: string; createdByUserId?: string | null; isPrimaryAdmin?: boolean }): string {
	if (user.isPrimaryAdmin) return user.id;
	return user.createdByUserId || user.id;
}

async function readJsonSetting<T>(env: CloudflareEnv, key: string, fallback: T): Promise<T> {
	try {
		const [row] = await getDb(env)
			.select({ data: appSettings.awsConfig })
			.from(appSettings)
			.where(eq(appSettings.id, key))
			.limit(1);
		if (!row?.data) return fallback;
		return { ...fallback, ...(JSON.parse(row.data) as Partial<T>) };
	} catch {
		return fallback;
	}
}

async function writeJsonSetting<T>(env: CloudflareEnv, key: string, value: T): Promise<T> {
	const serialized = JSON.stringify(value);
	await getDb(env)
		.insert(appSettings)
		.values({ id: key, awsConfig: serialized, updatedAt: new Date() })
		.onConflictDoUpdate({
			target: appSettings.id,
			set: { awsConfig: serialized, updatedAt: new Date() },
		});
	return value;
}

export function getOrgBilling(env: CloudflareEnv, orgAdminId: string) {
	return readJsonSetting<OrgBillingConfig>(env, `org-billing:${orgAdminId}`, DEFAULT_ORG_BILLING);
}

export function saveOrgBilling(env: CloudflareEnv, orgAdminId: string, billing: OrgBillingConfig) {
	return writeJsonSetting(env, `org-billing:${orgAdminId}`, { ...billing, updatedAt: new Date().toISOString() });
}

export function getOrgSecurityPolicy(env: CloudflareEnv, orgAdminId: string) {
	return readJsonSetting<OrgSecurityPolicy>(env, `org-security:${orgAdminId}`, DEFAULT_ORG_SECURITY_POLICY);
}

export function saveOrgSecurityPolicy(env: CloudflareEnv, orgAdminId: string, policy: OrgSecurityPolicy) {
	return writeJsonSetting(env, `org-security:${orgAdminId}`, policy);
}

export function getOrgBranding(env: CloudflareEnv, orgAdminId: string) {
	return readJsonSetting<OrgBrandingConfig>(env, `org-branding:${orgAdminId}`, DEFAULT_ORG_BRANDING);
}

export function saveOrgBranding(env: CloudflareEnv, orgAdminId: string, branding: OrgBrandingConfig) {
	return writeJsonSetting(env, `org-branding:${orgAdminId}`, branding);
}

export function getPlanSeatLimit(plan: OrgBillingConfig["plan"]): number | null {
	if (plan === "team") return null;
	if (plan === "pro") return 25;
	return 5;
}
