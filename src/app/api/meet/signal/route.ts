import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";
import { readMeetRoom, writeMeetRoom, type MeetRoomState } from "../rooms/route";

const signalSchema = z.object({
	roomId: z.string().min(3).max(64),
	peerId: z.string().min(3).max(80),
	action: z.enum(["join", "heartbeat", "leave", "signal", "caption", "chat"]),
	name: z.string().max(100).optional(),
	muted: z.boolean().optional(),
	cameraOff: z.boolean().optional(),
	screenSharing: z.boolean().optional(),
	spokenLang: z.string().max(16).optional(),
	toPeerId: z.string().max(80).optional(),
	signalType: z.enum(["offer", "answer", "ice"]).optional(),
	payload: z.unknown().optional(),
	text: z.string().max(2000).optional(),
});

export async function POST(request: Request) {
	const env = getEnv();
	let user: Awaited<ReturnType<typeof requireUser>>;
	try {
		user = await requireUser(env, request);
	} catch {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const parsed = signalSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json({ error: "Invalid meeting signal" }, { status: 400 });
	}

	const data = parsed.data;
	const roomId = data.roomId.trim().toLowerCase();
	let room = await readMeetRoom(env, roomId);
	if (!room) {
		// Allow joining by code directly (creates room on first join)
		room = {
			roomId,
			title: "QurexMeeting",
			hostId: user.id,
			hostName: user.name || user.email,
			createdAt: new Date().toISOString(),
			participants: [],
			captions: [],
			chat: [],
			signals: [],
		} satisfies MeetRoomState;
	}

	const now = Date.now();
	// Prune stale participants & old signals
	room.participants = room.participants.filter((p) => now - p.lastSeen < 25_000);
	room.signals = room.signals.filter((s) => now - s.timestamp < 30_000);

	const displayName = data.name?.trim() || user.name || user.email;

	if (data.action === "leave") {
		room.participants = room.participants.filter((p) => p.peerId !== data.peerId);
	} else if (data.action === "join" || data.action === "heartbeat") {
		const idx = room.participants.findIndex((p) => p.peerId === data.peerId);
		const participant = {
			peerId: data.peerId,
			userId: user.id,
			name: displayName,
			muted: !!data.muted,
			cameraOff: !!data.cameraOff,
			screenSharing: !!data.screenSharing,
			spokenLang: data.spokenLang || "en",
			lastSeen: now,
		};
		if (idx >= 0) room.participants[idx] = participant;
		else room.participants.push(participant);
	} else if (data.action === "signal" && data.toPeerId && data.signalType) {
		room.signals.push({
			id: crypto.randomUUID(),
			fromPeerId: data.peerId,
			toPeerId: data.toPeerId,
			type: data.signalType,
			payload: data.payload,
			timestamp: now,
		});
		if (room.signals.length > 200) room.signals = room.signals.slice(-200);
	} else if (data.action === "caption" && data.text?.trim()) {
		room.captions.push({
			id: crypto.randomUUID(),
			peerId: data.peerId,
			speakerName: displayName,
			text: data.text.trim(),
			sourceLang: data.spokenLang || "en",
			timestamp: now,
		});
		if (room.captions.length > 60) room.captions = room.captions.slice(-60);
	} else if (data.action === "chat" && data.text?.trim()) {
		room.chat.push({
			id: crypto.randomUUID(),
			senderName: displayName,
			text: data.text.trim(),
			timestamp: now,
		});
		if (room.chat.length > 100) room.chat = room.chat.slice(-100);
	}

	await writeMeetRoom(env, room);

	const mySignals = room.signals.filter((s) => s.toPeerId === data.peerId);
	return NextResponse.json({
		participants: room.participants,
		captions: room.captions.slice(-30),
		chat: room.chat.slice(-50),
		signals: mySignals,
	});
}
