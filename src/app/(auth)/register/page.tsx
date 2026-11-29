import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthGuard } from "@/components/auth/auth-guard";
import { SESSION_COOKIE, getUserFromSession } from "@/lib/auth/session";
import { getEnv } from "@/lib/cloudflare";
import { RegisterClient } from "./register-client";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
	const env = getEnv();
	const cookieStore = await cookies();
	const sessionToken = cookieStore.get(SESSION_COOKIE)?.value;
	if (sessionToken) {
		const user = await getUserFromSession(env, sessionToken).catch(() => null);
		if (user && !user.disabled) {
			redirect("/inbox");
		}
	}

	return (
		<AuthGuard mode="public">
			<RegisterClient />
		</AuthGuard>
	);
}
