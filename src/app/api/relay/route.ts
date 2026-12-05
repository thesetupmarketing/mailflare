import { NextResponse } from "next/server";
import { z } from "zod";
import { getEnv } from "@/lib/cloudflare";
import { isOffWorkers } from "@/lib/runtime";

const attachmentSchema = z.object({
	filename: z.string().min(1),
	content: z.string(),
	contentType: z.string().min(1),
	disposition: z.enum(["attachment", "inline"]).optional(),
	contentId: z.string().optional(),
});

const relaySchema = z.object({
	from: z.string().min(1),
	to: z.array(z.string().min(1)).min(1),
	cc: z.array(z.string().min(1)).optional(),
	bcc: z.array(z.string().min(1)).optional(),
	subject: z.string(),
	html: z.string().optional(),
	text: z.string().optional(),
	headers: z.record(z.string(), z.string()).optional(),
	attachments: z.array(attachmentSchema).optional(),
});

function fromBase64(value: string): ArrayBuffer {
	const binary = atob(value);
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index++) {
		bytes[index] = binary.charCodeAt(index);
	}
	return bytes.buffer;
}

/**
 * HTTPS-to-SMTP relay endpoint for Vercel / Node deployments.
 * Lets a Cloudflare Worker installation send mail through this instance's
 * configured SMTP server (`SMTP_URL` or `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS`)
 * by setting `CUSTOM_MAIL_RELAY_URL` and `CUSTOM_MAIL_RELAY_SECRET`.
 */
export async function POST(request: Request) {
	const env = getEnv();
	const vars = env as unknown as Record<string, string | undefined>;
	const secret = vars.CUSTOM_MAIL_RELAY_SECRET?.trim();
	if (!secret) {
		return NextResponse.json({ error: "CUSTOM_MAIL_RELAY_SECRET is not configured" }, { status: 503 });
	}
	const auth = request.headers.get("authorization") ?? "";
	const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
	if (!token || token !== secret) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}
	if (!isOffWorkers(env)) {
		return NextResponse.json({ error: "SMTP relay must run on Vercel or Node runtime" }, { status: 400 });
	}
	const mailer = env.EMAIL as unknown as { configured?: boolean; send?: SendEmail["send"] } | undefined;
	if (!mailer?.configured || typeof mailer.send !== "function") {
		return NextResponse.json({ error: "SMTP is not configured on this server (set SMTP_URL or SMTP_HOST)" }, { status: 503 });
	}

	const parsed = relaySchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json({ error: "Invalid relay payload" }, { status: 400 });
	}

	try {
		const body = parsed.data;
		const result = await mailer.send({
			from: body.from,
			to: body.to,
			...(body.cc?.length ? { cc: body.cc } : {}),
			...(body.bcc?.length ? { bcc: body.bcc } : {}),
			subject: body.subject,
			headers: body.headers && Object.keys(body.headers).length ? body.headers : undefined,
			html: body.html,
			text: body.text,
			attachments: body.attachments?.map((attachment) =>
				attachment.disposition === "inline" && attachment.contentId
					? {
							filename: attachment.filename,
							type: attachment.contentType,
							content: fromBase64(attachment.content),
							disposition: "inline" as const,
							contentId: attachment.contentId,
						}
					: {
							filename: attachment.filename,
							type: attachment.contentType,
							content: fromBase64(attachment.content),
							disposition: "attachment" as const,
						},
			),
		});
		return NextResponse.json({ messageId: result.messageId });
	} catch (error) {
		const message = error instanceof Error ? error.message : "SMTP relay failed";
		return NextResponse.json({ error: message }, { status: 502 });
	}
}
