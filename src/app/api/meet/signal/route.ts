import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";
import { readMeetRoom, writeMeetRoom, type MeetRoomState } from "../rooms/route";

const signalSchema = z.object({
	roomId: z.string().min(3).max(64),
	peerId: z.string().min(3).max(80),
	action: z.enum(["join", "heartbeat", "leave", "signal", "caption", "chat", "request_join", "admit_guest", "deny_guest"]),
	name: z.string().max(100).optional(),
	muted: z.boolean().optional(),
	cameraOff: z.boolean().optional(),
	screenSharing: z.boolean().optional(),
	handRaised: z.boolean().optional(),
	spokenLang: z.string().max(16).optional(),
	toPeerId: z.string().max(80).optional(),
	guestId: z.string().max(80).optional(),
	signalType: z.enum(["offer", "answer", "ice"]).optional(),
	payload: z.unknown().optional(),
	text: z.string().max(2000).optional(),
});

export async function POST(request: Request) {
	const env = getEnv();
	const user = await getCurrentUser(env, request).catch(() => null);

	const parsed = signalSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json({ error: "Invalid meeting signal" }, { status: 400 });
	}

	const data = parsed.data;
	const roomId = data.roomId.trim().toLowerCase();
	let room = await readMeetRoom(env, roomId);
	if (!room) {
		if (!user) {
			return NextResponse.json({ error: "Meeting room not found" }, { status: 404 });
		}
		room = {
			roomId,
			title: "QurexMeeting",
			hostId: user.id,
			hostName: user.name || user.email,
			createdAt: new Date().toISOString(),
			participants: [],
			waitingGuests: [],
			admittedGuestIds: [],
			deniedGuestIds: [],
			captions: [],
			chat: [],
			signals: [],
		} satisfies MeetRoomState;
	}

	const now = Date.now();
	room.participants = room.participants.filter((p) => now - p.lastSeen < 25_000);
	room.signals = room.signals.filter((s) => now - s.timestamp < 30_000);
	room.waitingGuests = (room.waitingGuests ?? []).filter((g) => now - g.requestedAt < 120_000);
	room.admittedGuestIds = room.admittedGuestIds ?? [];
	room.deniedGuestIds = room.deniedGuestIds ?? [];

	const isHost = !!user && user.id === room.hostId;
	const guestId = data.guestId || data.peerId;

	if (data.action === "request_join") {
		if (!room.admittedGuestIds.includes(guestId) && !room.deniedGuestIds.includes(guestId)) {
			const idx = room.waitingGuests.findIndex((g) => g.guestId === guestId);
			const entry = {
				guestId,
				name: data.name?.trim() || "Guest",
				spokenLang: data.spokenLang || "en",
				requestedAt: now,
			};
			if (idx >= 0) room.waitingGuests[idx] = entry;
			else room.waitingGuests.push(entry);
			await writeMeetRoom(env, room);
		}
		return NextResponse.json({
			admitted: !!user || room.admittedGuestIds.includes(guestId),
			denied: !user && room.deniedGuestIds.includes(guestId),
		});
	}

	if (data.action === "admit_guest" && data.guestId) {
		if (!isHost && user?.role !== "admin") {
			return NextResponse.json({ error: "Only the meeting host can admit guests" }, { status: 403 });
		}
		room.waitingGuests = room.waitingGuests.filter((g) => g.guestId !== data.guestId);
		if (!room.admittedGuestIds.includes(data.guestId)) {
			room.admittedGuestIds.push(data.guestId);
		}
		await writeMeetRoom(env, room);
		return NextResponse.json({ ok: true, waitingGuests: room.waitingGuests });
	}

	if (data.action === "deny_guest" && data.guestId) {
		if (!isHost && user?.role !== "admin") {
			return NextResponse.json({ error: "Only the meeting host can deny guests" }, { status: 403 });
		}
		room.waitingGuests = room.waitingGuests.filter((g) => g.guestId !== data.guestId);
		if (!room.deniedGuestIds.includes(data.guestId)) {
			room.deniedGuestIds.push(data.guestId);
		}
		await writeMeetRoom(env, room);
		return NextResponse.json({ ok: true, waitingGuests: room.waitingGuests });
	}

	// Verify either signed-in user or admitted guest
	if (!user && !room.admittedGuestIds.includes(guestId)) {
		return NextResponse.json({ error: "Waiting for host admission" }, { status: 403 });
	}

	const displayName = data.name?.trim() || user?.name || user?.email || "Guest";

	if (data.action === "leave") {
		room.participants = room.participants.filter((p) => p.peerId !== data.peerId);
	} else if (data.action === "join" || data.action === "heartbeat") {
		const idx = room.participants.findIndex((p) => p.peerId === data.peerId);
		const participant = {
			peerId: data.peerId,
			userId: user?.id ?? guestId,
			name: displayName,
			isHost,
			muted: !!data.muted,
			cameraOff: !!data.cameraOff,
			screenSharing: !!data.screenSharing,
			handRaised: !!data.handRaised,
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
		waitingGuests: isHost || user?.role === "admin" ? room.waitingGuests : [],
		captions: room.captions.slice(-30),
		chat: room.chat.slice(-50),
		signals: mySignals,
	});
}
