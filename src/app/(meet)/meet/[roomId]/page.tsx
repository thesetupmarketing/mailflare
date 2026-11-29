"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Globe2, Send, Users } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCurrentUser } from "@/hooks/use-current-user";
import { authFetch } from "@/lib/auth/client";
import { getLanguageLabel, getSpeechLocale, MEET_LANGUAGES } from "@/lib/meet/languages";

type Participant = {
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

type WaitingGuest = {
	guestId: string;
	name: string;
	spokenLang: string;
	requestedAt: number;
};

type CaptionItem = {
	id: string;
	peerId: string;
	speakerName: string;
	text: string;
	sourceLang: string;
	timestamp: number;
	translatedText?: string;
};

type ChatItem = {
	id: string;
	senderName: string;
	text: string;
	timestamp: number;
};

type SignalPacket = {
	id: string;
	fromPeerId: string;
	toPeerId: string;
	type: "offer" | "answer" | "ice";
	payload: unknown;
};

function RemoteVideoTile({
	stream,
	participant,
	muteOriginalAudio,
}: {
	stream: MediaStream | undefined;
	participant: Participant;
	muteOriginalAudio: boolean;
}) {
	const videoRef = useRef<HTMLVideoElement | null>(null);
	useEffect(() => {
		const el = videoRef.current;
		if (el && stream) {
			el.srcObject = stream;
			void el.play().catch(() => undefined);
		}
	}, [stream, participant.cameraOff]);

	const showVideo = !!stream && !participant.cameraOff;

	return (
		<div className="relative aspect-video overflow-hidden rounded-3xl bg-neutral-900 border border-neutral-800 flex items-center justify-center shadow-lg">
			<video
				ref={videoRef}
				autoPlay
				muted={muteOriginalAudio}
				playsInline
				className={showVideo ? "h-full w-full object-cover" : "hidden"}
			/>
			{!showVideo && (
				<div className="flex flex-col items-center gap-2 text-neutral-400">
					<div className="flex h-16 w-16 items-center justify-center rounded-full bg-neutral-800 text-xl font-bold text-white">
						{participant.name.charAt(0).toUpperCase()}
					</div>
					<span className="text-xs">{participant.cameraOff ? "Camera off" : "Connecting video..."}</span>
				</div>
			)}
			{participant.handRaised && (
				<span className="absolute top-3 right-3 rounded-full bg-amber-500 px-2.5 py-1 text-xs font-semibold text-black shadow">
					✋ Hand Raised
				</span>
			)}
			<div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-black/65 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
				<span>{participant.name}</span>
				<span className="text-neutral-300">• {getLanguageLabel(participant.spokenLang).split(" ")[0]}</span>
				{participant.muted && <span className="text-red-400">• Muted</span>}
			</div>
		</div>
	);
}

export default function MeetRoomPage() {
	const params = useParams<{ roomId: string }>();
	const searchParams = useSearchParams();
	const router = useRouter();
	const currentUser = useCurrentUser();

	const roomId = String(params?.roomId ?? "").toLowerCase();
	const [peerId] = useState(() => `peer_${crypto.randomUUID().slice(0, 10)}`);

	const [roomTitle, setRoomTitle] = useState("QurexMeeting");
	const [hostName, setHostName] = useState("");
	const [admitted, setAdmitted] = useState<boolean | null>(null);
	const [denied, setDenied] = useState(false);
	const [notFound, setNotFound] = useState(false);
	const [guestName, setGuestName] = useState("");
	const [waitingForHost, setWaitingForHost] = useState(false);

	const [spokenLang, setSpokenLang] = useState(() => searchParams.get("speak") || "en");
	const [targetLang, setTargetLang] = useState(() => searchParams.get("out") || "ar");
	const [captionsEnabled, setCaptionsEnabled] = useState(true);
	const [ttsEnabled, setTtsEnabled] = useState(true);

	const [muted, setMuted] = useState(() => searchParams.get("mic") === "0");
	const [cameraOff, setCameraOff] = useState(() => searchParams.get("cam") === "0");
	const [screenSharing, setScreenSharing] = useState(false);
	const [handRaised, setHandRaised] = useState(false);
	const [mediaNotice, setMediaNotice] = useState<string | null>(null);
	const [audioBlockedNotice, setAudioBlockedNotice] = useState(false);
	const [copied, setCopied] = useState(false);
	const [sideTab, setSideTab] = useState<"transcript" | "chat">("chat");
	const [chatInput, setChatInput] = useState("");
	const [manualSpeakInput, setManualSpeakInput] = useState("");

	const [participants, setParticipants] = useState<Participant[]>([]);
	const [waitingGuests, setWaitingGuests] = useState<WaitingGuest[]>([]);
	const [captions, setCaptions] = useState<CaptionItem[]>([]);
	const [chat, setChat] = useState<ChatItem[]>([]);
	const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
	const [speechSupported, setSpeechSupported] = useState(true);

	const localVideoRef = useRef<HTMLVideoElement | null>(null);
	const localStreamRef = useRef<MediaStream | null>(null);
	const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
	const handledSignalsRef = useRef<Set<string>>(new Set());
	const translatedCacheRef = useRef<Map<string, string>>(new Map());
	const spokenCaptionIdsRef = useRef<Set<string>>(new Set());
	const joinedAtRef = useRef<number>(Date.now());
	const audioQueueRef = useRef<Array<{ text: string; lang: string }>>([]);
	const audioPlayingRef = useRef<boolean>(false);

	// Check room & admission status (supports both signed-in users and external guests)
	useEffect(() => {
		let active = true;
		async function checkRoom() {
			try {
				const res = await fetch(`/api/meet/rooms?roomId=${encodeURIComponent(roomId)}&guestId=${encodeURIComponent(peerId)}`, {
					cache: "no-store",
				});
				if (res.status === 404) {
					if (active) setNotFound(true);
					return;
				}
				const data = (await res.json()) as {
					title?: string;
					hostName?: string;
					admitted?: boolean;
					denied?: boolean;
					waitingGuests?: WaitingGuest[];
				};
				if (!active) return;
				if (data.title) setRoomTitle(data.title);
				if (data.hostName) setHostName(data.hostName);
				setAdmitted(!!data.admitted);
				setDenied(!!data.denied);
				if (data.waitingGuests) setWaitingGuests(data.waitingGuests);
			} catch {
				if (active) setNotFound(true);
			}
		}
		void checkRoom();
		return () => {
			active = false;
		};
	}, [roomId, peerId]);

	// Poll admission while guest is waiting
	useEffect(() => {
		if (!waitingForHost || admitted || denied) return;
		const timer = setInterval(async () => {
			try {
				const res = await fetch("/api/meet/signal", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						roomId,
						peerId,
						guestId: peerId,
						action: "request_join",
						name: guestName.trim() || "Guest",
						spokenLang,
					}),
				});
				const data = (await res.json().catch(() => ({}))) as { admitted?: boolean; denied?: boolean };
				if (data.admitted) {
					setAdmitted(true);
					setWaitingForHost(false);
				} else if (data.denied) {
					setDenied(true);
					setWaitingForHost(false);
				}
			} catch {
				// Ignore transient network errors
			}
		}, 2000);
		return () => clearInterval(timer);
	}, [waitingForHost, admitted, denied, roomId, peerId, guestName, spokenLang]);

	// Unlock browser audio playback on first user interaction so live translated voice never gets blocked
	useEffect(() => {
		if (!admitted) return;
		joinedAtRef.current = Date.now();
		function unlockAudio() {
			try {
				const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
				if (AudioCtx) {
					const ctx = new AudioCtx();
					void ctx.resume().then(() => ctx.close()).catch(() => undefined);
				}
			} catch {
				// Ignore unlock error
			}
		}
		window.addEventListener("pointerdown", unlockAudio, { once: true });
		return () => window.removeEventListener("pointerdown", unlockAudio);
	}, [admitted]);

	// Initialize local camera + microphone independently once admitted
	useEffect(() => {
		if (!admitted) return;
		let cancelled = false;
		async function initMedia() {
			if (!navigator.mediaDevices?.getUserMedia) {
				setCameraOff(true);
				setMuted(true);
				setMediaNotice("Camera & microphone require HTTPS or localhost.");
				return;
			}
			const combined = new MediaStream();
			let hasVideo = false;
			let hasAudio = false;

			const wantCam = searchParams.get("cam") !== "0";
			const wantMic = searchParams.get("mic") !== "0";

			if (wantCam) {
				try {
					const vStream = await navigator.mediaDevices.getUserMedia({
						video: {
							width: { ideal: 480, max: 854 },
							height: { ideal: 270, max: 480 },
							frameRate: { ideal: 15, max: 20 },
						},
					});
					if (cancelled) {
						vStream.getTracks().forEach((t) => t.stop());
						return;
					}
					vStream.getVideoTracks().forEach((t) => combined.addTrack(t));
					hasVideo = combined.getVideoTracks().length > 0;
				} catch {
					hasVideo = false;
				}
			}

			if (wantMic) {
				try {
					const aStream = await navigator.mediaDevices.getUserMedia({
						audio: {
							echoCancellation: true,
							noiseSuppression: true,
							autoGainControl: true,
						},
					});
					if (cancelled) {
						aStream.getTracks().forEach((t) => t.stop());
						return;
					}
					aStream.getAudioTracks().forEach((t) => combined.addTrack(t));
					hasAudio = combined.getAudioTracks().length > 0;
				} catch {
					hasAudio = false;
				}
			}

			if (cancelled) {
				combined.getTracks().forEach((t) => t.stop());
				return;
			}

			localStreamRef.current = combined;
			if (localVideoRef.current && hasVideo) {
				localVideoRef.current.srcObject = combined;
			}
			setCameraOff(!hasVideo);
			setMuted(!hasAudio);
			if ((wantCam || wantMic) && !hasVideo && !hasAudio) {
				setMediaNotice("Allow Camera & Microphone in your browser's address bar (🔒 icon), then click the Camera or Mic button.");
			} else {
				setMediaNotice(null);
			}
			// Attach newly acquired tracks to any peer connections already created
			void renegotiateAllPeers();
		}
		void initMedia();
		return () => {
			cancelled = true;
			localStreamRef.current?.getTracks().forEach((t) => t.stop());
			localStreamRef.current = null;
			pcsRef.current.forEach((pc) => pc.close());
			pcsRef.current.clear();
		};
	}, [admitted]);

	// Re-bind local video element whenever cameraOff toggles back to false
	useEffect(() => {
		if (!cameraOff && !screenSharing && localVideoRef.current && localStreamRef.current) {
			localVideoRef.current.srcObject = localStreamRef.current;
		}
	}, [cameraOff, screenSharing, admitted]);

	const displayName = currentUser?.name || currentUser?.email || guestName.trim() || "Guest";

	const latestStateRef = useRef({
		displayName,
		muted,
		cameraOff,
		screenSharing,
		handRaised,
		spokenLang,
	});
	latestStateRef.current = {
		displayName,
		muted,
		cameraOff,
		screenSharing,
		handRaised,
		spokenLang,
	};

	const sendSignal = useCallback(
		async (body: Record<string, unknown>) => {
			try {
				const st = latestStateRef.current;
				const res = await authFetch("/api/meet/signal", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					redirectOnUnauthorized: false,
					body: JSON.stringify({
						roomId,
						peerId,
						guestId: peerId,
						name: st.displayName,
						muted: st.muted,
						cameraOff: st.cameraOff,
						screenSharing: st.screenSharing,
						handRaised: st.handRaised,
						spokenLang: st.spokenLang,
						...body,
					}),
				});
				if (!res.ok) return null;
				return (await res.json()) as {
					participants?: Participant[];
					waitingGuests?: WaitingGuest[];
					captions?: CaptionItem[];
					chat?: ChatItem[];
					signals?: SignalPacket[];
				};
			} catch {
				return null;
			}
		},
		[roomId, peerId],
	);

	const applyLowBandwidthLimits = useCallback(async (pc: RTCPeerConnection) => {
		for (const sender of pc.getSenders()) {
			if (sender.track?.kind !== "video") continue;
			try {
				const params = sender.getParameters();
				if (!params.encodings || params.encodings.length === 0) {
					params.encodings = [{}];
				}
				params.encodings[0].maxBitrate = 250_000;
				params.encodings[0].maxFramerate = 18;
				await sender.setParameters(params);
			} catch {
				// Ignore browsers that restrict setParameters
			}
		}
	}, []);

	const getOrCreatePeerConnection = useCallback(
		(remotePeerId: string) => {
			const existing = pcsRef.current.get(remotePeerId);
			if (existing) return existing;

			const pc = new RTCPeerConnection({
				iceServers: [
					{ urls: "stun:stun.l.google.com:19302" },
					{ urls: "stun:stun1.l.google.com:19302" },
					{ urls: "stun:stun2.l.google.com:19302" },
					{ urls: "stun:stun.cloudflare.com:3478" },
				],
			});
			if (localStreamRef.current) {
				localStreamRef.current.getTracks().forEach((track) => {
					pc.addTrack(track, localStreamRef.current!);
				});
				void applyLowBandwidthLimits(pc);
			}
			pc.onicecandidate = (event) => {
				if (event.candidate) {
					void sendSignal({
						action: "signal",
						toPeerId: remotePeerId,
						signalType: "ice",
						payload: event.candidate.toJSON(),
					});
				}
			};
			pc.oniceconnectionstatechange = () => {
				if (pc.iceConnectionState === "failed") {
					pc.restartIce();
				}
			};
			pc.ontrack = (event) => {
				const stream = event.streams[0] ?? new MediaStream([event.track]);
				setRemoteStreams((prev) => ({ ...prev, [remotePeerId]: stream }));
			};
			pcsRef.current.set(remotePeerId, pc);
			return pc;
		},
		[sendSignal, applyLowBandwidthLimits],
	);

	const renegotiateAllPeers = useCallback(async () => {
		const stream = localStreamRef.current;
		if (!stream) return;
		for (const [remotePeerId, pc] of pcsRef.current.entries()) {
			let added = false;
			for (const track of stream.getTracks()) {
				const alreadySending = pc.getSenders().some((s) => s.track?.id === track.id || s.track?.kind === track.kind);
				if (!alreadySending) {
					pc.addTrack(track, stream);
					added = true;
				}
			}
			if (added) {
				await applyLowBandwidthLimits(pc);
				try {
					const offer = await pc.createOffer();
					await pc.setLocalDescription(offer);
					await sendSignal({ action: "signal", toPeerId: remotePeerId, signalType: "offer", payload: offer });
				} catch {
					// Ignore transient renegotiation failure
				}
			}
		}
	}, [applyLowBandwidthLimits, sendSignal]);

	const playNextAudio = useCallback(async () => {
		if (audioPlayingRef.current || audioQueueRef.current.length === 0) return;
		audioPlayingRef.current = true;
		const next = audioQueueRef.current.shift()!;
		const spokenText = next.text.slice(0, 180);

		try {
			const ttsSrc = `/api/meet/tts?text=${encodeURIComponent(spokenText)}&lang=${encodeURIComponent(next.lang)}`;
			const audio = new Audio(ttsSrc);
			await new Promise<void>((resolve, reject) => {
				const safety = setTimeout(() => {
					audio.pause();
					resolve();
				}, 5000);
				audio.onended = () => {
					clearTimeout(safety);
					resolve();
				};
				audio.onerror = () => {
					clearTimeout(safety);
					reject(new Error("audio error"));
				};
				void audio.play().catch((err) => {
					clearTimeout(safety);
					if (err instanceof DOMException && err.name === "NotAllowedError") {
						setAudioBlockedNotice(true);
					}
					reject(err);
				});
			});
			setAudioBlockedNotice(false);
		} catch {
			// Fallback to browser SpeechSynthesis if server TTS fails
			if (typeof window !== "undefined" && "speechSynthesis" in window) {
				const locale = getSpeechLocale(next.lang);
				const base = next.lang.toLowerCase().split("-")[0];
				const voices = window.speechSynthesis.getVoices();
				const matchedVoice =
					voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase()) ||
					voices.find((v) => v.lang.toLowerCase().startsWith(base));
				const utter = new SpeechSynthesisUtterance(spokenText);
				utter.lang = matchedVoice?.lang || locale;
				if (matchedVoice) utter.voice = matchedVoice;
				utter.rate = 1.05;
				window.speechSynthesis.speak(utter);
			}
		} finally {
			audioPlayingRef.current = false;
			if (audioQueueRef.current.length > 0) {
				void playNextAudio();
			}
		}
	}, []);

	const syncTranslations = useCallback(
		async (incoming: CaptionItem[]) => {
			const updated = await Promise.all(
				incoming.map(async (item) => {
					const cacheKey = `${item.id}:${targetLang}`;
					const cached = translatedCacheRef.current.get(cacheKey);
					if (cached) return { ...item, translatedText: cached };

					try {
						const res = await fetch("/api/meet/translate", {
							method: "POST",
							headers: { "Content-Type": "application/json" },
							body: JSON.stringify({
								text: item.text,
								sourceLang: item.sourceLang || "auto",
								targetLang,
							}),
						});
						const json = (await res.json().catch(() => ({}))) as { translatedText?: string };
						const translated = json.translatedText || item.text;
						translatedCacheRef.current.set(cacheKey, translated);
						return { ...item, translatedText: translated };
					} catch {
						return { ...item, translatedText: item.text };
					}
				}),
			);

			setCaptions(updated);

			if (ttsEnabled) {
				for (const item of updated) {
					if (
						item.peerId !== peerId &&
						item.timestamp >= joinedAtRef.current - 3000 &&
						!spokenCaptionIdsRef.current.has(item.id) &&
						item.translatedText
					) {
						spokenCaptionIdsRef.current.add(item.id);
						audioQueueRef.current.push({ text: item.translatedText, lang: targetLang });
					}
				}
				void playNextAudio();
			}
		},
		[targetLang, ttsEnabled, peerId, playNextAudio],
	);

	const syncTranslationsRef = useRef(syncTranslations);
	syncTranslationsRef.current = syncTranslations;

	// Heartbeat & WebRTC signaling loop once admitted (stable dependencies so state toggles never disconnect!)
	useEffect(() => {
		if (!admitted) return;
		let active = true;

		async function tick(action: "join" | "heartbeat") {
			const data = await sendSignal({ action });
			if (!active || !data) return;

			const list = data.participants ?? [];
			setParticipants(list);
			if (data.waitingGuests) setWaitingGuests(data.waitingGuests);
			setChat(data.chat ?? []);
			if (data.captions) {
				void syncTranslationsRef.current(data.captions);
			}

			for (const sig of data.signals ?? []) {
				if (handledSignalsRef.current.has(sig.id)) continue;
				handledSignalsRef.current.add(sig.id);
				const pc = getOrCreatePeerConnection(sig.fromPeerId);
				try {
					if (sig.type === "offer") {
						if (pc.signalingState !== "stable") {
							if (peerId < sig.fromPeerId) continue;
							await pc.setLocalDescription({ type: "rollback" });
						}
						await pc.setRemoteDescription(new RTCSessionDescription(sig.payload as RTCSessionDescriptionInit));
						const answer = await pc.createAnswer();
						await pc.setLocalDescription(answer);
						await sendSignal({ action: "signal", toPeerId: sig.fromPeerId, signalType: "answer", payload: answer });
					} else if (sig.type === "answer") {
						if (pc.signalingState === "have-local-offer") {
							await pc.setRemoteDescription(new RTCSessionDescription(sig.payload as RTCSessionDescriptionInit));
						}
					} else if (sig.type === "ice") {
						await pc.addIceCandidate(new RTCIceCandidate(sig.payload as RTCIceCandidateInit));
					}
				} catch {
					// Ignore transient WebRTC state races
				}
			}

			for (const p of list) {
				if (p.peerId === peerId) continue;
				if (!pcsRef.current.has(p.peerId) && peerId < p.peerId) {
					const pc = getOrCreatePeerConnection(p.peerId);
					try {
						const offer = await pc.createOffer();
						await pc.setLocalDescription(offer);
						await sendSignal({ action: "signal", toPeerId: p.peerId, signalType: "offer", payload: offer });
					} catch {
						// Ignore offer failure
					}
				}
			}
		}

		void tick("join");
		const timer = setInterval(() => void tick("heartbeat"), 800);
		return () => {
			active = false;
			clearInterval(timer);
			void sendSignal({ action: "leave" });
		};
	}, [admitted, peerId, sendSignal, getOrCreatePeerConnection]);

	// Continuous Live Speech Recognition
	useEffect(() => {
		if (!admitted || typeof window === "undefined") return;
		const win = window as unknown as {
			SpeechRecognition?: new () => {
				continuous: boolean;
				interimResults: boolean;
				lang: string;
				onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
				onerror: (() => void) | null;
				onend: (() => void) | null;
				start: () => void;
				stop: () => void;
			};
			webkitSpeechRecognition?: new () => {
				continuous: boolean;
				interimResults: boolean;
				lang: string;
				onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
				onerror: (() => void) | null;
				onend: (() => void) | null;
				start: () => void;
				stop: () => void;
			};
		};
		const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
		if (!RecognitionCtor) {
			setSpeechSupported(false);
			return;
		}
		if (muted || !captionsEnabled) return;

		let stopped = false;
		let flushTimer: ReturnType<typeof setTimeout> | null = null;
		let lastSent = "";
		let pendingInterim = "";

		const rec = new RecognitionCtor();
		rec.continuous = true;
		rec.interimResults = true;
		rec.lang = getSpeechLocale(spokenLang);

		function flushPhrase(raw: string) {
			const cleaned = raw.trim();
			if (!cleaned || cleaned === lastSent) return;
			lastSent = cleaned;
			pendingInterim = "";
			void sendSignal({ action: "caption", text: cleaned });
		}

		rec.onresult = (event) => {
			const results = event.results;
			const last = results[results.length - 1];
			const transcript = last?.[0]?.transcript?.trim() ?? "";
			if (!transcript) return;

			if (flushTimer) clearTimeout(flushTimer);
			if (last.isFinal) {
				flushPhrase(transcript);
			} else {
				pendingInterim = transcript;
				// Fast 700ms pause flush so listeners hear translated voice almost immediately
				flushTimer = setTimeout(() => {
					if (pendingInterim) flushPhrase(pendingInterim);
				}, 700);
			}
		};
		rec.onerror = () => undefined;
		rec.onend = () => {
			if (pendingInterim) flushPhrase(pendingInterim);
			if (!stopped) {
				try {
					rec.start();
				} catch {
					// Ignore restart error
				}
			}
		};

		try {
			rec.start();
		} catch {
			// Ignore start error
		}
		return () => {
			stopped = true;
			if (flushTimer) clearTimeout(flushTimer);
			try {
				rec.stop();
			} catch {
				// Ignore stop error
			}
		};
	}, [admitted, muted, captionsEnabled, spokenLang, sendSignal]);

	async function toggleMute() {
		const next = !muted;
		if (!next) {
			const audioTracks = localStreamRef.current?.getAudioTracks() ?? [];
			if (audioTracks.length === 0) {
				try {
					const audioStream = await navigator.mediaDevices.getUserMedia({
						audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
					});
					const track = audioStream.getAudioTracks()[0];
					if (track) {
						if (!localStreamRef.current) localStreamRef.current = new MediaStream();
						localStreamRef.current.addTrack(track);
						setMediaNotice(null);
						void renegotiateAllPeers();
					}
				} catch (err) {
					const name = err instanceof DOMException ? err.name : "";
					if (name === "NotFoundError" || name === "DevicesNotFoundError") {
						setMediaNotice("No microphone device was found on this computer.");
					} else if (name === "NotReadableError" || name === "TrackStartError") {
						setMediaNotice("Microphone is in use by another application.");
					} else {
						setMediaNotice("Microphone blocked by browser. Click the 🔒 lock icon in the address bar → Allow Microphone.");
					}
					return;
				}
			} else {
				audioTracks.forEach((t) => {
					t.enabled = true;
				});
			}
		} else {
			localStreamRef.current?.getAudioTracks().forEach((t) => {
				t.enabled = false;
			});
		}
		setMuted(next);
	}

	async function toggleCamera() {
		const next = !cameraOff;
		if (!next) {
			const videoTracks = localStreamRef.current?.getVideoTracks() ?? [];
			if (videoTracks.length === 0 || videoTracks.every((t) => t.readyState === "ended")) {
				try {
					const camStream = await navigator.mediaDevices.getUserMedia({
						video: {
							width: { ideal: 480, max: 854 },
							height: { ideal: 270, max: 480 },
							frameRate: { ideal: 15, max: 20 },
						},
					});
					const track = camStream.getVideoTracks()[0];
					if (track) {
						if (!localStreamRef.current) localStreamRef.current = new MediaStream();
						localStreamRef.current.addTrack(track);
						pcsRef.current.forEach((pc) => {
							const sender = pc.getSenders().find((s) => s.track?.kind === "video");
							if (sender) void sender.replaceTrack(track);
						});
						if (localVideoRef.current) {
							localVideoRef.current.srcObject = localStreamRef.current;
						}
						setMediaNotice(null);
						void renegotiateAllPeers();
					}
				} catch (err) {
					const name = err instanceof DOMException ? err.name : "";
					if (name === "NotFoundError" || name === "DevicesNotFoundError") {
						setMediaNotice("No camera device was found on this computer.");
					} else if (name === "NotReadableError" || name === "TrackStartError") {
						setMediaNotice("Camera is currently in use by another app or tab.");
					} else {
						setMediaNotice("Camera blocked by browser. Click the 🔒 lock icon in the address bar → Allow Camera.");
					}
					return;
				}
			} else {
				videoTracks.forEach((t) => {
					t.enabled = true;
				});
			}
		} else {
			localStreamRef.current?.getVideoTracks().forEach((t) => {
				t.enabled = false;
			});
		}
		setCameraOff(next);
	}

	async function toggleScreenShare() {
		if (!screenSharing) {
			try {
				const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
				const screenTrack = screenStream.getVideoTracks()[0];
				pcsRef.current.forEach((pc) => {
					const sender = pc.getSenders().find((s) => s.track?.kind === "video");
					if (sender && screenTrack) void sender.replaceTrack(screenTrack);
				});
				if (localVideoRef.current) localVideoRef.current.srcObject = screenStream;
				screenTrack.onended = () => setScreenSharing(false);
				setScreenSharing(true);
			} catch {
				// User cancelled screen share
			}
		} else {
			const camTrack = localStreamRef.current?.getVideoTracks()[0];
			if (camTrack) {
				pcsRef.current.forEach((pc) => {
					const sender = pc.getSenders().find((s) => s.track?.kind === "video");
					if (sender) void sender.replaceTrack(camTrack);
				});
				if (localVideoRef.current && localStreamRef.current) {
					localVideoRef.current.srcObject = localStreamRef.current;
				}
			}
			setScreenSharing(false);
		}
	}

	async function handleGuestRequestJoin(e: React.FormEvent) {
		e.preventDefault();
		if (!guestName.trim()) return;
		setWaitingForHost(true);
		await fetch("/api/meet/signal", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				roomId,
				peerId,
				guestId: peerId,
				action: "request_join",
				name: guestName.trim(),
				spokenLang,
			}),
		});
	}

	async function handleAdmitGuest(guestId: string, admit: boolean) {
		await sendSignal({ action: admit ? "admit_guest" : "deny_guest", guestId });
		setWaitingGuests((prev) => prev.filter((g) => g.guestId !== guestId));
	}

	async function handleSendChat(e: React.FormEvent) {
		e.preventDefault();
		if (!chatInput.trim()) return;
		const text = chatInput.trim();
		setChatInput("");
		await sendSignal({ action: "chat", text });
	}

	async function handleManualSpeak(e: React.FormEvent) {
		e.preventDefault();
		if (!manualSpeakInput.trim()) return;
		const text = manualSpeakInput.trim();
		setManualSpeakInput("");
		await sendSignal({ action: "caption", text });
	}

	function copyInvite() {
		const url = `${window.location.origin}/meet/${roomId}`;
		void navigator.clipboard.writeText(url);
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	}

	if (notFound) {
		return (
			<div className="flex min-h-dvh items-center justify-center bg-[#f6f8fc] p-6">
				<Card className="max-w-md w-full rounded-3xl bg-white p-8 text-center space-y-4 shadow-sm">
					<img src="/qurexmeeting-logo.jpg" alt="QurexMeeting" className="mx-auto h-14 w-14 rounded-2xl object-contain" />
					<h1 className="text-xl font-bold text-neutral-900">Meeting Not Found</h1>
					<p className="text-sm text-neutral-500">This meeting link has expired or does not exist.</p>
					<Button onClick={() => router.push("/meet")} className="rounded-full bg-blue-600 text-white">
						Go to QurexMeeting
					</Button>
				</Card>
			</div>
		);
	}

	if (denied) {
		return (
			<div className="flex min-h-dvh items-center justify-center bg-[#f6f8fc] p-6">
				<Card className="max-w-md w-full rounded-3xl bg-white p-8 text-center space-y-4 shadow-sm">
					<img src="/qurexmeeting-logo.jpg" alt="QurexMeeting" className="mx-auto h-14 w-14 rounded-2xl object-contain" />
					<h1 className="text-xl font-bold text-neutral-900">Join Request Declined</h1>
					<p className="text-sm text-neutral-500">The meeting host did not admit your request to join.</p>
				</Card>
			</div>
		);
	}

	// External Guest Pre-Join & Waiting Room (No registration required!)
	if (admitted === false) {
		return (
			<div className="flex min-h-dvh items-center justify-center bg-[#f6f8fc] p-6">
				<Card className="max-w-md w-full rounded-3xl border border-neutral-200 bg-white p-8 space-y-6 shadow-lg">
					<div className="flex items-center gap-3">
						<img src="/qurexmeeting-logo.jpg" alt="QurexMeeting" className="h-12 w-12 rounded-2xl object-contain border border-neutral-100 p-1" />
						<div>
							<h1 className="text-lg font-bold text-neutral-900">{roomTitle}</h1>
							<p className="text-xs text-neutral-500">Host: {hostName || "Organizer"} • {roomId}</p>
						</div>
					</div>

					{waitingForHost ? (
						<div className="rounded-2xl bg-blue-50 border border-blue-200/70 p-6 text-center space-y-3">
							<div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
							<h2 className="text-base font-semibold text-blue-950">Waiting for host to let you in...</h2>
							<p className="text-xs text-blue-800">
								You don&apos;t need an account. You will join automatically as soon as the host clicks Admit.
							</p>
						</div>
					) : (
						<form onSubmit={handleGuestRequestJoin} className="space-y-4">
							<div className="space-y-1.5">
								<Label htmlFor="guest-name">Your Name</Label>
								<Input
									id="guest-name"
									value={guestName}
									onChange={(e) => setGuestName(e.target.value)}
									placeholder="Enter your name to join"
									required
									className="rounded-xl"
								/>
							</div>
							<div className="grid gap-3 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="guest-speak" className="text-xs">I speak</Label>
									<select
										id="guest-speak"
										value={spokenLang}
										onChange={(e) => setSpokenLang(e.target.value)}
										className="h-10 w-full rounded-xl border border-neutral-200 bg-white px-2.5 text-sm"
									>
										{MEET_LANGUAGES.map((l) => (
											<option key={l.code} value={l.code}>{l.label}</option>
										))}
									</select>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="guest-out" className="text-xs">Translate to</Label>
									<select
										id="guest-out"
										value={targetLang}
										onChange={(e) => setTargetLang(e.target.value)}
										className="h-10 w-full rounded-xl border border-blue-200 bg-blue-50/40 px-2.5 text-sm font-medium text-blue-900"
									>
										{MEET_LANGUAGES.map((l) => (
											<option key={l.code} value={l.code}>{l.label}</option>
										))}
									</select>
								</div>
							</div>
							<Button type="submit" className="w-full rounded-full bg-blue-600 hover:bg-blue-700 text-white py-2.5">
								Ask to Join Meeting
							</Button>
						</form>
					)}
				</Card>
			</div>
		);
	}

	if (admitted === null) {
		return (
			<div className="flex min-h-dvh items-center justify-center bg-neutral-950 text-white">
				<p className="text-sm text-neutral-400">Joining QurexMeeting...</p>
			</div>
		);
	}

	const remotePeers = participants.filter((p) => p.peerId !== peerId);
	const latestCaption = captions[captions.length - 1];

	return (
		<div className="flex h-dvh flex-col bg-neutral-950 text-white">
			{/* Top Header */}
			<header className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800/80 bg-neutral-950/90 px-4 py-3 md:px-6">
				<div className="flex items-center gap-3">
					<img
						src="/qurexmeeting-logo.jpg"
						alt="QurexMeeting"
						className="h-9 w-9 rounded-xl object-contain bg-white p-0.5"
					/>
					<div>
						<div className="flex items-center gap-2">
							<h1 className="text-sm font-semibold">{roomTitle}</h1>
							<span className="rounded-full bg-neutral-800 px-2.5 py-0.5 font-mono text-[11px] text-neutral-300">
								{roomId}
							</span>
						</div>
						<p className="text-[11px] text-neutral-400 flex items-center gap-1.5">
							<Users className="h-3 w-3" />
							{participants.length || 1} in call • Live AI Translation
						</p>
					</div>
				</div>

				{/* Live Language Switchers & Copy Invite */}
				<div className="flex flex-wrap items-center gap-2">
					<div className="flex items-center gap-1.5 rounded-full bg-neutral-900 border border-neutral-800 px-3 py-1.5 text-xs">
						<span className="text-neutral-400">Speak:</span>
						<select
							value={spokenLang}
							onChange={(e) => setSpokenLang(e.target.value)}
							className="bg-transparent text-white font-medium outline-none"
						>
							{MEET_LANGUAGES.map((l) => (
								<option key={l.code} value={l.code} className="bg-neutral-900 text-white">
									{l.label}
								</option>
							))}
						</select>
					</div>

					<div className="flex items-center gap-1.5 rounded-full bg-blue-600/20 border border-blue-500/40 px-3 py-1.5 text-xs">
						<Globe2 className="h-3.5 w-3.5 text-blue-400" />
						<span className="text-blue-200">Output:</span>
						<select
							value={targetLang}
							onChange={(e) => setTargetLang(e.target.value)}
							className="bg-transparent text-white font-semibold outline-none"
						>
							{MEET_LANGUAGES.map((l) => (
								<option key={l.code} value={l.code} className="bg-neutral-900 text-white">
									{l.label}
								</option>
							))}
						</select>
					</div>

					<Button
						type="button"
						size="sm"
						variant="outline"
						onClick={copyInvite}
						className="rounded-full border-neutral-700 bg-neutral-900 text-xs text-white hover:bg-neutral-800"
					>
						{copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
						{copied ? "Copied Link" : "Copy Invite"}
					</Button>
				</div>
			</header>

			{/* Host Waiting Room Admit/Deny Banner */}
			{waitingGuests.length > 0 && (
				<div className="border-b border-blue-900/50 bg-blue-950/70 px-4 py-2.5 md:px-6 flex flex-wrap items-center justify-between gap-3">
					<div className="flex items-center gap-2 text-xs text-blue-100">
						<span className="h-2 w-2 rounded-full bg-blue-400 animate-pulse" />
						<span>
							<strong>{waitingGuests[0].name}</strong> wants to join this meeting
							{waitingGuests.length > 1 ? ` (+${waitingGuests.length - 1} waiting)` : ""}
						</span>
					</div>
					<div className="flex items-center gap-2">
						<Button
							type="button"
							size="sm"
							onClick={() => void handleAdmitGuest(waitingGuests[0].guestId, false)}
							className="h-7 rounded-full bg-neutral-800 hover:bg-neutral-700 text-xs text-white px-3"
						>
							Deny
						</Button>
						<Button
							type="button"
							size="sm"
							onClick={() => void handleAdmitGuest(waitingGuests[0].guestId, true)}
							className="h-7 rounded-full bg-blue-600 hover:bg-blue-500 text-xs text-white px-4 font-semibold"
						>
							Admit
						</Button>
					</div>
				</div>
			)}

			{mediaNotice && (
				<div className="bg-amber-950/70 border-b border-amber-800/50 px-4 py-2 text-center text-xs text-amber-200">
					{mediaNotice}
				</div>
			)}

			{audioBlockedNotice && (
				<div className="bg-blue-950/80 border-b border-blue-700/60 px-4 py-2 flex items-center justify-center gap-3 text-xs text-blue-100">
					<span>Browser paused translated voice playback. Click to enable live voice audio:</span>
					<Button
						type="button"
						size="sm"
						onClick={() => {
							setAudioBlockedNotice(false);
							void playNextAudio();
						}}
						className="h-7 rounded-full bg-blue-600 hover:bg-blue-500 text-xs text-white px-4"
					>
						Enable Translated Voice
					</Button>
				</div>
			)}

			{/* Stage + Side Panel */}
			<div className="flex min-h-0 flex-1 flex-col lg:flex-row">
				{/* Video Stage */}
				<div className="relative flex flex-1 flex-col justify-between p-4 overflow-y-auto">
					<div className={`grid gap-4 my-auto ${remotePeers.length === 0 ? "max-w-3xl mx-auto w-full" : remotePeers.length === 1 ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1 md:grid-cols-2 xl:grid-cols-3"}`}>
						{/* Local Video */}
						<div className="relative aspect-video overflow-hidden rounded-3xl bg-neutral-900 border border-neutral-800 flex items-center justify-center shadow-lg">
							{!cameraOff || screenSharing ? (
								<video ref={localVideoRef} autoPlay muted playsInline className="h-full w-full object-cover" />
							) : (
								<div className="flex flex-col items-center gap-2 text-neutral-400">
									<div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 text-xl font-bold text-white">
										{displayName.charAt(0).toUpperCase()}
									</div>
									<span className="text-xs">Camera Off</span>
								</div>
							)}
							{handRaised && (
								<span className="absolute top-3 right-3 rounded-full bg-amber-500 px-2.5 py-1 text-xs font-semibold text-black shadow">
									✋ Hand Raised
								</span>
							)}
							<div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-black/65 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
								<span>You ({displayName})</span>
								{muted && <span className="text-red-400">• Muted</span>}
							</div>
						</div>

						{remotePeers.map((p) => (
							<RemoteVideoTile
								key={p.peerId}
								stream={remoteStreams[p.peerId]}
								participant={p}
								muteOriginalAudio={ttsEnabled}
							/>
						))}
					</div>

					{/* Live Voice Translation Status Pill */}
					{ttsEnabled && (
						<div className="mx-auto mt-3 flex w-fit items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-950/70 px-4 py-1.5 text-xs font-medium text-emerald-200 backdrop-blur-md">
							<span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
							<span>
								Live Voice Translation Active: {getLanguageLabel(spokenLang).split(" ")[0]} → {getLanguageLabel(targetLang).split(" ")[0]}
							</span>
						</div>
					)}
				</div>

				{/* Right Side Panel */}
				<aside className="flex w-full flex-col border-t border-neutral-800 bg-neutral-900/90 lg:w-96 lg:border-l lg:border-t-0">
					<div className="flex border-b border-neutral-800 p-2 gap-1">
						<button
							type="button"
							onClick={() => setSideTab("transcript")}
							className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${sideTab === "transcript" ? "bg-neutral-800 text-white" : "text-neutral-400 hover:text-white"}`}
						>
							Live Translation ({captions.length})
						</button>
						<button
							type="button"
							onClick={() => setSideTab("chat")}
							className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${sideTab === "chat" ? "bg-neutral-800 text-white" : "text-neutral-400 hover:text-white"}`}
						>
							Meeting Chat ({chat.length})
						</button>
					</div>

					<div className="flex-1 overflow-y-auto p-4 space-y-3">
						{sideTab === "transcript" ? (
							captions.length === 0 ? (
								<p className="text-xs text-neutral-500 text-center py-8">
									Live spoken &amp; translated captions appear here in real time.
								</p>
							) : (
								captions.map((c) => (
									<div key={c.id} className="rounded-2xl bg-neutral-800/70 p-3 space-y-1">
										<div className="flex items-center justify-between text-[11px] text-neutral-400">
											<span className="font-semibold text-blue-300">{c.speakerName}</span>
											<span>{getLanguageLabel(c.sourceLang).split(" ")[0]} → {getLanguageLabel(targetLang).split(" ")[0]}</span>
										</div>
										<p className="text-sm font-medium text-white">{c.translatedText || c.text}</p>
										{c.translatedText && c.translatedText !== c.text && (
											<p className="text-[11px] text-neutral-400">{c.text}</p>
										)}
									</div>
								))
							)
						) : chat.length === 0 ? (
							<p className="text-xs text-neutral-500 text-center py-8">No chat messages yet.</p>
						) : (
							chat.map((m) => (
								<div key={m.id} className="rounded-2xl bg-neutral-800/70 p-3">
									<p className="text-[11px] font-semibold text-blue-300">{m.senderName}</p>
									<p className="mt-0.5 text-sm text-white">{m.text}</p>
								</div>
							))
						)}
					</div>

					<form
						onSubmit={sideTab === "transcript" ? handleManualSpeak : handleSendChat}
						className="flex gap-2 border-t border-neutral-800 p-3"
					>
						<Input
							value={sideTab === "transcript" ? manualSpeakInput : chatInput}
							onChange={(e) =>
								sideTab === "transcript"
									? setManualSpeakInput(e.target.value)
									: setChatInput(e.target.value)
							}
							placeholder={
								sideTab === "transcript"
									? `Type in ${getLanguageLabel(spokenLang).split(" ")[0]} to translate...`
									: "Send a message to everyone..."
							}
							className="h-10 rounded-full border-neutral-700 bg-neutral-800 text-sm text-white placeholder:text-neutral-500"
						/>
						<Button type="submit" size="sm" className="h-10 w-10 rounded-full bg-blue-600 hover:bg-blue-700 p-0 shrink-0">
							<Send className="h-4 w-4" />
						</Button>
					</form>
				</aside>
			</div>

			{/* Sleek Icon-Based Control Bar */}
			<footer className="flex flex-wrap items-center justify-center gap-3 border-t border-neutral-800/80 bg-neutral-950 px-4 py-3.5">
				{/* Mic */}
				<button
					type="button"
					onClick={() => void toggleMute()}
					title={muted ? "Unmute Microphone" : "Mute Microphone"}
					aria-label={muted ? "Unmute Microphone" : "Mute Microphone"}
					className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
						muted ? "bg-red-600 hover:bg-red-700 text-white" : "bg-neutral-800 hover:bg-neutral-700 text-white"
					}`}
				>
					{muted ? (
						<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
							<line x1="2" x2="22" y1="2" y2="22" />
							<path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2" />
							<path d="M5 10v2a7 7 0 0 0 12 5" />
							<path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" />
							<path d="M9 9v3a3 3 0 0 0 5.12 2.12" />
							<line x1="12" x2="12" y1="19" y2="22" />
						</svg>
					) : (
						<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
							<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
							<path d="M19 10v2a7 7 0 0 1-14 0v-2" />
							<line x1="12" x2="12" y1="19" y2="22" />
						</svg>
					)}
				</button>

				{/* Camera */}
				<button
					type="button"
					onClick={() => void toggleCamera()}
					title={cameraOff ? "Start Camera" : "Stop Camera"}
					aria-label={cameraOff ? "Start Camera" : "Stop Camera"}
					className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
						cameraOff ? "bg-red-600 hover:bg-red-700 text-white" : "bg-neutral-800 hover:bg-neutral-700 text-white"
					}`}
				>
					{cameraOff ? (
						<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
							<path d="M10.66 6H14a2 2 0 0 1 2 2v2.5l5.248-3.062A.5.5 0 0 1 22 7.87v8.196" />
							<path d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2" />
							<path d="m2 2 20 20" />
						</svg>
					) : (
						<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
							<path d="m22 8-6 4 6 4V8Z" />
							<rect width="14" height="12" x="2" y="6" rx="2" ry="2" />
						</svg>
					)}
				</button>

				{/* Screen Share */}
				<button
					type="button"
					onClick={() => void toggleScreenShare()}
					title={screenSharing ? "Stop Screen Share" : "Share Screen"}
					aria-label={screenSharing ? "Stop Screen Share" : "Share Screen"}
					className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
						screenSharing ? "bg-blue-600 hover:bg-blue-700 text-white" : "bg-neutral-800 hover:bg-neutral-700 text-white"
					}`}
				>
					<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
						<rect width="20" height="14" x="2" y="3" rx="2" />
						<line x1="8" x2="16" y1="21" y2="21" />
						<line x1="12" x2="12" y1="17" y2="21" />
						<path d="m9 10 3-3 3 3" />
						<path d="M12 7v7" />
					</svg>
				</button>

				{/* Live Captions & Translation */}
				<button
					type="button"
					onClick={() => setCaptionsEnabled((v) => !v)}
					title={captionsEnabled ? "Disable Live Translation Captions" : "Enable Live Translation Captions"}
					aria-label="Toggle Live Translation Captions"
					className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
						captionsEnabled ? "bg-blue-600 hover:bg-blue-700 text-white" : "bg-neutral-800 hover:bg-neutral-700 text-white"
					}`}
				>
					<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
						<rect width="18" height="14" x="3" y="5" rx="2" />
						<path d="M7 15h4M15 15h2M7 11h2M13 11h4" />
					</svg>
				</button>

				{/* Live Voice Translation (TTS) */}
				<button
					type="button"
					onClick={() => setTtsEnabled((v) => !v)}
					title={ttsEnabled ? "Disable Translated Voice Audio" : "Speak Translated Captions Aloud"}
					aria-label="Toggle Translated Voice Audio"
					className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
						ttsEnabled ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-neutral-800 hover:bg-neutral-700 text-white"
					}`}
				>
					<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
						<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
						<path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
						<path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
					</svg>
				</button>

				{/* Raise Hand */}
				<button
					type="button"
					onClick={() => setHandRaised((v) => !v)}
					title={handRaised ? "Lower Hand" : "Raise Hand"}
					aria-label="Toggle Raise Hand"
					className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
						handRaised ? "bg-amber-500 hover:bg-amber-600 text-black" : "bg-neutral-800 hover:bg-neutral-700 text-white"
					}`}
				>
					<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
						<path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2" />
						<path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2" />
						<path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8" />
						<path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
					</svg>
				</button>

				{/* End / Leave Call */}
				<button
					type="button"
					onClick={() => {
						void sendSignal({ action: "leave" });
						router.push(currentUser ? "/meet" : "/");
					}}
					title="Leave Meeting"
					aria-label="Leave Meeting"
					className="flex h-12 w-16 items-center justify-center rounded-full bg-red-600 hover:bg-red-700 text-white shadow-md transition"
				>
					<svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
						<path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91" />
						<line x1="22" x2="2" y1="2" y2="22" />
					</svg>
				</button>
			</footer>
		</div>
	);
}
