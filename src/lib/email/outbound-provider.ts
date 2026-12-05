import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { appSettings, domains } from "@/db/schema";
import { getAwsConfig, requireAwsConfig } from "@/lib/aws/config";
import { isManualZone } from "@/lib/domains/provision";
import { isOffWorkers } from "@/lib/runtime";
import { sendSesEmail } from "@/lib/aws/ses";
import { getEmailAddress } from "@/lib/email/address";
import { fetchSentMessageId, resendClient, resendOmittedHeaders, resendSetsMessageId, type ResendClient } from "@/lib/email/resend-api";
import type { OutboundProviderConfig, OutboundProviderMessage, ResendKeyStatus } from "@/lib/email/outbound-provider-types";

/**
 * Each domain picks its own sender: Cloudflare Email Sending, Resend, or none
 * (receive-only). Receiving and storage always stay on Cloudflare. The Resend key
 * is shared by every domain; a RESEND_API_KEY secret wins, so it never has to be
 * stored in the database, and the admin setting is used without one.
 */
export async function getResendKeyStatus(env: CloudflareEnv): Promise<ResendKeyStatus & { apiKey: string | null }> {
	const [settings] = await getDb(env)
		.select({ resendApiKey: appSettings.resendApiKey })
		.from(appSettings)
		.where(eq(appSettings.id, "default"))
		.limit(1);
	const saved = settings?.resendApiKey?.trim();
	const fromEnv = (env as { RESEND_API_KEY?: string }).RESEND_API_KEY?.trim();
	return {
		configured: !!(fromEnv || saved),
		source: fromEnv ? "environment" : saved ? "settings" : null,
		apiKey: fromEnv || saved || null,
	};
}

export async function getResendClient(env: CloudflareEnv): Promise<ResendClient> {
	const { apiKey } = await getResendKeyStatus(env);
	if (!apiKey) throw new Error("Resend is selected but no API key is configured");
	return resendClient(env, apiKey);
}

export async function getCustomRelayConfig(env: CloudflareEnv): Promise<{ url: string; secret: string | null } | null> {
	const vars = env as unknown as Record<string, string | undefined>;
	const envUrl = vars.CUSTOM_MAIL_RELAY_URL?.trim();
	if (envUrl) {
		return { url: envUrl, secret: vars.CUSTOM_MAIL_RELAY_SECRET?.trim() || null };
	}
	try {
		const [row] = await getDb(env)
			.select({ data: appSettings.awsConfig })
			.from(appSettings)
			.where(eq(appSettings.id, "custom-relay"))
			.limit(1);
		if (!row?.data) return null;
		const parsed = JSON.parse(row.data) as { url?: string; secret?: string };
		if (!parsed.url?.trim()) return null;
		return { url: parsed.url.trim(), secret: parsed.secret?.trim() || null };
	} catch {
		return null;
	}
}

/** The provider for the domain a message is sent from. */
export async function getOutboundProviderConfig(env: CloudflareEnv, fromAddress: string): Promise<OutboundProviderConfig> {
	const hostname = getEmailAddress(fromAddress).split("@")[1]?.toLowerCase();
	const [domain] = hostname
		? await getDb(env).select({ provider: domains.sendingProvider, zoneId: domains.zoneId }).from(domains).where(eq(domains.hostname, hostname)).limit(1)
		: [];
	if (!domain) {
		throw new Error(`Domain ${hostname ?? "unknown"} is not registered.`);
	}
	if (domain.provider === "resend") return { provider: "resend", apiKey: (await getResendClient(env)).apiKey };
	if (domain.provider === "ses") return { provider: "ses", config: await requireAwsConfig(env) };
	if (domain.provider === "cloudflare") return { provider: "cloudflare" };

	// Auto-fallback when sendingProvider is "none" (e.g. non-Cloudflare / Skip DNS domains):
	// automatically use whichever platform-wide outbound engine is configured.
	const customRelay = await getCustomRelayConfig(env);
	if (customRelay) return { provider: "custom_relay", ...customRelay };
	const resend = await getResendKeyStatus(env);
	if (resend.apiKey) return { provider: "resend", apiKey: resend.apiKey };
	const aws = await getAwsConfig(env);
	if (aws) return { provider: "ses", config: aws };
	const mailer = env.EMAIL as unknown as { configured?: boolean } | undefined;
	if (!isManualZone(domain.zoneId) || (isOffWorkers(env) && mailer?.configured)) return { provider: "cloudflare" };

	throw new Error(`No platform outbound mail provider (Self-Hosted Relay, Resend, Amazon SES, or Cloudflare) is configured yet for ${hostname}.`);
}

function toBase64(buffer: ArrayBuffer): string {
	const bytes = new Uint8Array(buffer);
	let binary = "";
	for (let offset = 0; offset < bytes.length; offset += 0x8000) {
		binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
	}
	return btoa(binary);
}

/** Resend does not return the RFC 5322 Message-ID, so we mint one for replies to thread against. */
function mintMessageId(from: string): string {
	const domain = getEmailAddress(from).split("@")[1] || "mailflare.local";
	return `<${crypto.randomUUID()}@${domain}>`;
}

function resendPayload(message: OutboundProviderMessage, messageIdHeader: string | null, omitted: Set<string>) {
	// Drop any caller-supplied Message-ID so only the one decided here is sent,
	// and any header the configured service refuses.
	const headers = Object.fromEntries(Object.entries(message.headers ?? {})
		.filter(([name]) => name !== "Message-ID" && !omitted.has(name.toLowerCase())));
	return {
		from: message.from,
		to: message.to,
		...(message.cc?.length ? { cc: message.cc } : {}),
		...(message.bcc?.length ? { bcc: message.bcc } : {}),
		subject: message.subject,
		html: message.html,
		text: message.text,
		headers: messageIdHeader ? { ...headers, "Message-ID": messageIdHeader } : headers,
		attachments: message.attachments?.map((attachment) => ({
			filename: attachment.filename,
			content: toBase64(attachment.content),
			content_type: attachment.type,
			...(attachment.disposition === "inline" && attachment.contentId ? { content_id: attachment.contentId } : {}),
		})),
	};
}

async function sendWithResend(
	env: CloudflareEnv,
	client: ResendClient,
	message: OutboundProviderMessage,
	idempotencyKey?: string,
): Promise<{ messageId: string }> {
	const mintedId = message.headers?.["Message-ID"] ?? mintMessageId(message.from);
	const setsMessageId = resendSetsMessageId(env);
	const response = await fetch(`${client.baseUrl}/emails`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${client.apiKey}`,
			"Content-Type": "application/json",
			...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
		},
		body: JSON.stringify(resendPayload(message, setsMessageId ? mintedId : null, resendOmittedHeaders(env))),
	});
	const body = (await response.json().catch(() => null)) as { id?: string; message?: string } | null;
	if (!response.ok) throw new Error(`Resend: ${body?.message ?? `request failed (${response.status})`}`);
	if (setsMessageId || !body?.id) return { messageId: mintedId };
	// Without our own header, thread replies against the ID the provider assigned.
	// It can be missing while the send is still queued; the minted ID is the fallback.
	return { messageId: (await fetchSentMessageId(client, body.id)) ?? mintedId };
}

async function sendWithCustomRelay(
	url: string,
	secret: string | null,
	message: OutboundProviderMessage,
): Promise<{ messageId: string }> {
	const messageId = message.headers?.["Message-ID"] ?? mintMessageId(message.from);
	const response = await fetch(url, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			...(secret ? { Authorization: `Bearer ${secret}` } : {}),
		},
		body: JSON.stringify({
			from: message.from,
			to: message.to,
			cc: message.cc,
			bcc: message.bcc,
			subject: message.subject,
			html: message.html,
			text: message.text,
			headers: { ...(message.headers ?? {}), "Message-ID": messageId },
			attachments: message.attachments?.map((attachment) => ({
				filename: attachment.filename,
				content: toBase64(attachment.content),
				contentType: attachment.type,
				disposition: attachment.disposition,
				contentId: attachment.contentId,
			})),
		}),
	});
	const body = (await response.json().catch(() => null)) as { messageId?: string; error?: string } | null;
	if (!response.ok) throw new Error(`Self-hosted relay: ${body?.error ?? `request failed (${response.status})`}`);
	return { messageId: body?.messageId ?? messageId };
}

export async function sendThroughProvider(
	env: CloudflareEnv,
	config: OutboundProviderConfig,
	message: OutboundProviderMessage,
	idempotencyKey?: string,
): Promise<{ messageId: string }> {
	if (config.provider === "custom_relay") return sendWithCustomRelay(config.url, config.secret, message);
	if (config.provider === "resend") return sendWithResend(env, resendClient(env, config.apiKey), message, idempotencyKey);
	if (config.provider === "ses") return sendSesEmail(config.config, message);
	const response = await env.EMAIL.send({
		from: message.from,
		to: message.to,
		...(message.cc?.length ? { cc: message.cc } : {}),
		...(message.bcc?.length ? { bcc: message.bcc } : {}),
		subject: message.subject,
		headers: message.headers && Object.keys(message.headers).length ? message.headers : undefined,
		html: message.html,
		text: message.text,
		attachments: message.attachments?.map((attachment) =>
			attachment.disposition === "inline" && attachment.contentId
				? { filename: attachment.filename, type: attachment.type, content: attachment.content, disposition: "inline" as const, contentId: attachment.contentId }
				: { filename: attachment.filename, type: attachment.type, content: attachment.content, disposition: "attachment" as const },
		),
	});
	return { messageId: response.messageId };
}
