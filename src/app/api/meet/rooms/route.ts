import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { appSettings } from "@/db/schema";
import { getCurrentUser, requireUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";

export type MeetParticipant = {
	peerId: string;
	userId: string;
	name: string;
	isHost?: boolean;
	muted: boolean;
	cameraOff: boolean;
	screenSharing: boolean;
	handRaised?: boolean;
	spokenLang: string;
	lastSeen: number;
};

export type MeetWaitingGuest = {
	guestId: string;
	name: string;
	spokenLang: string;
	requestedAt: number;
};

export type MeetCaption = {
	id: string;
	peerId: string;
	speakerName: string;
	text: string;
	sourceLang: string;
	timestamp: number;
};

export type MeetChatMessage = {
	id: string;
	senderName: string;
	text: string;
	timestamp: number;
};

export type MeetSignalPacket = {
	id: string;
	fromPeerId: string;
	toPeerId: string;
	type: "offer" | "answer" | "ice";
	payload: unknown;
	timestamp: number;
};

export type MeetRoomState = {
	roomId: string;
	title: string;
	hostId: string;
	hostName: string;
	createdAt: string;
	participants: MeetParticipant[];
	waitingGuests?: MeetWaitingGuest[];
	admittedGuestIds?: string[];
	deniedGuestIds?: string[];
	captions: MeetCaption[];
	chat: MeetChatMessage[];
	signals: MeetSignalPacket[];
};

const createSchema = z.object({
	title: z.string().trim().max(100).optional(),
});

function generateRoomId(): string {
	const chars = "abcdefghijkmnpqrstuvwxyz23456789";
	const part = (len: number) =>
		Array.from(crypto.getRandomValues(new Uint8Array(len)), (b) => chars[b % chars.length]).join("");
	return `qrx-${part(4)}-${part(4)}`;
}

export async function readMeetRoom(env: CloudflareEnv, roomId: string): Promise<MeetRoomState | null> {
	const [row] = await getDb(env)
		.select({ data: appSettings.awsConfig })
		.from(appSettings)
		.where(eq(appSettings.id, `meet-room:${roomId}`))
		.limit(1);
	if (!row?.data) return null;
	try {
		return JSON.parse(row.data) as MeetRoomState;
	} catch {
		return null;
	}
}

export async function writeMeetRoom(env: CloudflareEnv, room: MeetRoomState): Promise<void> {
	const serialized = JSON.stringify(room);
	await getDb(env)
		.insert(appSettings)
		.values({ id: `meet-room:${room.roomId}`, awsConfig: serialized, updatedAt: new Date() })
		.onConflictDoUpdate({
			target: appSettings.id,
			set: { awsConfig: serialized, updatedAt: new Date() },
		});
}

export async function POST(request: Request) {
	const env = getEnv();
	let user: Awaited<ReturnType<typeof requireUser>>;
	try {
		user = await requireUser(env, request);
	} catch {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const parsed = createSchema.safeParse(await request.json().catch(() => ({})));
	const roomId = generateRoomId();
	const room: MeetRoomState = {
		roomId,
		title: parsed.success && parsed.data.title ? parsed.data.title : "QurexMeeting",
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
	};
	await writeMeetRoom(env, room);
	return NextResponse.json({ room }, { status: 201 });
}

export async function GET(request: Request) {
	const env = getEnv();
	const user = await getCurrentUser(env, request).catch(() => null);
	const url = new URL(request.url);
	const roomId = url.searchParams.get("roomId")?.trim().toLowerCase();
	const guestId = url.searchParams.get("guestId")?.trim() || "";
	if (!roomId) return NextResponse.json({ error: "roomId is required" }, { status: 400 });

	const room = await readMeetRoom(env, roomId);
	if (!room) {
		return NextResponse.json({ error: "Meeting room not found" }, { status: 404 });
	}

	const now = Date.now();
	const activeParticipants = room.participants.filter((p) => now - p.lastSeen < 25_000);
	const isHost = !!user && user.id === room.hostId;
	const isAdmitted = !!user || (!!guestId && (room.admittedGuestIds ?? []).includes(guestId));
	const isDenied = !user && !!guestId && (room.deniedGuestIds ?? []).includes(guestId);

	return NextResponse.json({
		roomId: room.roomId,
		title: room.title,
		hostName: room.hostName,
		authenticated: !!user,
		isHost,
		admitted: isAdmitted,
		denied: isDenied,
		participantCount: activeParticipants.length,
		waitingGuests: isHost ? (room.waitingGuests ?? []).filter((g) => now - g.requestedAt < 120_000) : [],
	});
}
