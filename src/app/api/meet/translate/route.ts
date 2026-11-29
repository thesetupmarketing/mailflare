import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";

const schema = z.object({
	text: z.string().trim().min(1).max(2000),
	sourceLang: z.string().trim().min(2).max(16).default("auto"),
	targetLang: z.string().trim().min(2).max(16),
});

function baseLang(code: string): string {
	return code.toLowerCase().split("-")[0];
}

export async function POST(request: Request) {
	const env = getEnv();
	try {
		await requireUser(env, request);
	} catch {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json({ error: "Invalid translation request" }, { status: 400 });
	}

	const { text, sourceLang, targetLang } = parsed.data;
	const src = sourceLang === "auto" ? "auto" : baseLang(sourceLang);
	const tgt = baseLang(targetLang);

	if (src !== "auto" && src === tgt) {
		return NextResponse.json({ translatedText: text, provider: "passthrough" });
	}

	// 1. Try Cloudflare Workers AI if bound
	if (env.AI && src !== "auto") {
		try {
			const aiResult = (await (env.AI as { run: (model: string, input: Record<string, unknown>) => Promise<{ translated_text?: string }> }).run(
				"@cf/meta/m2m100-1.2b",
				{ text, source_lang: src, target_lang: tgt },
			)) as { translated_text?: string };
			if (aiResult?.translated_text) {
				return NextResponse.json({ translatedText: aiResult.translated_text, provider: "cloudflare-ai" });
			}
		} catch {
			// Fall through to HTTP translator
		}
	}

	// 2. Fallback to Google Translate public endpoint (works out of the box with no API key)
	try {
		const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(src)}&tl=${encodeURIComponent(tgt)}&dt=t&q=${encodeURIComponent(text)}`;
		const res = await fetch(url, { headers: { "User-Agent": "QurexMeeting/1.0" } });
		if (res.ok) {
			const data = (await res.json()) as Array<Array<[string]>>;
			const translatedText = Array.isArray(data?.[0])
				? data[0].map((seg) => (Array.isArray(seg) ? seg[0] : "")).join("")
				: "";
			if (translatedText) {
				return NextResponse.json({ translatedText, provider: "live-translate" });
			}
		}
	} catch {
		// Fall through
	}

	return NextResponse.json({ translatedText: text, provider: "fallback" });
}
