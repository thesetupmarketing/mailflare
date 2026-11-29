import { and, eq, like } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { appSettings } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";
import {
	readMeetRoom,
	writeMeetRoom,
	type MeetParticipant,
	type MeetRoomState,
	type MeetSignalPacket,
} from "../rooms/route";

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

async function upsertPeer(env: CloudflareEnv, roomId: string, participant: MeetParticipant) {
	const key = `meet-peer:${roomId}:${participant.peerId}`;
	const data = JSON.stringify(participant);
	await getDb(env)
		.insert(appSettings)
		.values({ id: key, awsConfig: data, updatedAt: new Date() })
		.onConflictDoUpdate({
			target: appSettings.id,
			set: { awsConfig: data, updatedAt: new Date() },
		});
}

async function listActivePeers(env: CloudflareEnv, roomId: string): Promise<MeetParticipant[]> {
	const rows = await getDb(env)
		.select({ id: appSettings.id, data: appSettings.awsConfig })
		.from(appSettings)
		.where(like(appSettings.id, `meet-peer:${roomId}:%`));
	const now = Date.now();
	const active: MeetParticipant[] = [];
	for (const row of rows) {
		if (!row.data) continue;
		try {
			const p = JSON.parse(row.data) as MeetParticipant;
			if (now - p.lastSeen < 35_000) active.push(p);
		} catch {
			// Ignore malformed row
		}
	}
	return active;
}

async function appendSignalForPeer(env: CloudflareEnv, roomId: string, packet: MeetSignalPacket) {
	const key = `meet-sig:${roomId}:${packet.toPeerId}:${packet.id}`;
	await getDb(env)
		.insert(appSettings)
		.values({ id: key, awsConfig: JSON.stringify(packet), updatedAt: new Date() })
		.onConflictDoNothing({ target: appSettings.id });
}

async function listSignalsForPeer(env: CloudflareEnv, roomId: string, peerId: string): Promise<MeetSignalPacket[]> {
	const db = getDb(env);
	const rows = await db
		.select({ id: appSettings.id, data: appSettings.awsConfig })
		.from(appSettings)
		.where(like(appSettings.id, `meet-sig:${roomId}:${peerId}:%`));
	const now = Date.now();
	const valid: MeetSignalPacket[] = [];
	for (const row of rows) {
		if (!row.data) continue;
		try {
			const sig = JSON.parse(row.data) as MeetSignalPacket;
			if (now - sig.timestamp < 45_000) {
				valid.push(sig);
			} else {
				await db.delete(appSettings).where(eq(appSettings.id, row.id)).catch(() => undefined);
			}
		} catch {
			// Ignore malformed row
		}
	}
	return valid.sort((a, b) => a.timestamp - b.timestamp);
}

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
		await writeMeetRoom(env, room);
	}

	const now = Date.now();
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

	if (!user && !room.admittedGuestIds.includes(guestId)) {
		return NextResponse.json({ error: "Waiting for host admission" }, { status: 403 });
	}

	const displayName = data.name?.trim() || user?.name || user?.email || "Guest";

	if (data.action === "leave") {
		await getDb(env).delete(appSettings).where(and(eq(appSettings.id, `meet-peer:${roomId}:${data.peerId}`))).catch(() => undefined);
	} else if (data.action === "join" || data.action === "heartbeat") {
		await upsertPeer(env, roomId, {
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
		});
	} else if (data.action === "signal" && data.toPeerId && data.signalType) {
		await appendSignalForPeer(env, roomId, {
			id: crypto.randomUUID(),
			fromPeerId: data.peerId,
			toPeerId: data.toPeerId,
			type: data.signalType,
			payload: data.payload,
			timestamp: now,
		});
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
		await writeMeetRoom(env, room);
	} else if (data.action === "chat" && data.text?.trim()) {
		room.chat.push({
			id: crypto.randomUUID(),
			senderName: displayName,
			text: data.text.trim(),
			timestamp: now,
		});
		if (room.chat.length > 100) room.chat = room.chat.slice(-100);
		await writeMeetRoom(env, room);
	}

	const [participants, signals] = await Promise.all([
		listActivePeers(env, roomId),
		listSignalsForPeer(env, roomId, data.peerId),
	]);

	return NextResponse.json({
		participants,
		waitingGuests: isHost || user?.role === "admin" ? room.waitingGuests : [],
		captions: room.captions.slice(-30),
		chat: room.chat.slice(-50),
		signals,
	});
}
