import { NextResponse } from "next/server";

function baseLang(code: string): string {
	return code.toLowerCase().split("-")[0] || "en";
}

export async function GET(request: Request) {
	const url = new URL(request.url);
	const text = url.searchParams.get("text")?.trim() ?? "";
	const lang = baseLang(url.searchParams.get("lang") ?? "en");

	if (!text) {
		return NextResponse.json({ error: "Missing text" }, { status: 400 });
	}

	const clipped = text.slice(0, 200);
	const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(lang)}&client=tw-ob&q=${encodeURIComponent(clipped)}`;

	try {
		const res = await fetch(ttsUrl, {
			headers: {
				"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
				Referer: "https://translate.google.com/",
			},
		});
		if (!res.ok) {
			return NextResponse.json({ error: "TTS unavailable" }, { status: 502 });
		}
		const audioBuffer = await res.arrayBuffer();
		return new NextResponse(audioBuffer, {
			status: 200,
			headers: {
				"Content-Type": "audio/mpeg",
				"Cache-Control": "public, max-age=3600",
			},
		});
	} catch {
		return NextResponse.json({ error: "TTS failed" }, { status: 502 });
	}
}
