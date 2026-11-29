import { getServerTranslator } from "@/lib/i18n/server";
import { getCurrentUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";
import { LicenseActivation } from "./license-activation";
import { SubscriptionPlansClient } from "./subscription-plans-client";

export default async function LicensesPage() {
  const t = await getServerTranslator();
  const user = await getCurrentUser(getEnv()).catch(() => null);
  const isOwner = user?.isPrimaryAdmin ?? false;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-medium text-neutral-900">
          Subscriptions & Plans
        </h1>
        <p className="mt-2 text-sm text-neutral-500">
          Choose a monthly or annual subscription tier for your company domain.
        </p>
      </div>

      <LicenseActivation>
        <SubscriptionPlansClient isOwner={isOwner} />
      </LicenseActivation>
    </div>
  );
}
