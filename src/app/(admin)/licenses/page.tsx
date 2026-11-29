import { getServerTranslator } from "@/lib/i18n/server";
import { getCurrentUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";
import { getDb } from "@/db";
import { listAccountsForAdmin } from "@/app/api/accounts/utils";
import { OwnerSubscriptionsClient } from "./owner-subscriptions-client";
import { CompanyBillingClient } from "./company-billing-client";

export default async function LicensesPage() {
  const env = getEnv();
  const user = await getCurrentUser(env).catch(() => null);
  const isOwner = user?.isPrimaryAdmin ?? false;

  let accounts: any[] = [];
  if (isOwner && user) {
    try {
      accounts = await listAccountsForAdmin(getDb(env), user);
    } catch {
      accounts = [];
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-medium text-neutral-900">
          {isOwner ? "Client Subscriptions & Revenue" : "Company Subscription & Billing"}
        </h1>
        <p className="mt-2 text-sm text-neutral-500">
          {isOwner
            ? "Platform-wide subscription management, client company plans, and revenue metrics."
            : "Manage your company domain plan, assigned employee seats, and payment details."}
        </p>
      </div>

      {isOwner ? (
        <OwnerSubscriptionsClient accounts={accounts} />
      ) : (
        <CompanyBillingClient userEmail={user?.email} />
      )}
    </div>
  );
}
