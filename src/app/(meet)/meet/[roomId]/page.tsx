"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AuthGuard } from "@/components/auth/auth-guard";
import { Check, Copy, Globe2, Send, Users } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCurrentUser } from "@/hooks/use-current-user";
import { authFetch } from "@/lib/auth/client";
import { getLanguageLabel, getSpeechLocale, MEET_LANGUAGES } from "@/lib/meet/languages";

type Participant = {
	peerId: string;
	userId: string;
	name: string;
	muted: boolean;
	cameraOff: boolean;
	screenSharing: boolean;
	spokenLang: string;
	lastSeen: number;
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

function RemoteVideoTile({ stream, participant }: { stream: MediaStream | undefined; participant: Participant }) {
	const videoRef = useRef<HTMLVideoElement | null>(null);
	useEffect(() => {
		if (videoRef.current && stream) {
			videoRef.current.srcObject = stream;
		}
	}, [stream]);

	return (
		<div className="relative aspect-video overflow-hidden rounded-3xl bg-neutral-900 border border-neutral-800 flex items-center justify-center">
			{stream && !participant.cameraOff ? (
				<video ref={videoRef} autoPlay playsInline className="h-full w-full object-cover" />
			) : (
				<div className="flex flex-col items-center gap-2 text-neutral-400">
					<div className="flex h-16 w-16 items-center justify-center rounded-full bg-neutral-800 text-xl font-bold text-white">
						{participant.name.charAt(0).toUpperCase()}
					</div>
					<span className="text-xs">{participant.cameraOff ? "Camera off" : "Connecting video..."}</span>
				</div>
			)}
			<div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
				<span>{participant.name}</span>
				<span className="text-neutral-300">• {getLanguageLabel(participant.spokenLang).split(" ")[0]}</span>
				{participant.muted && <span className="text-red-400">Muted</span>}
			</div>
		</div>
	);
}

function MeetingRoomContent() {
	const params = useParams<{ roomId: string }>();
	const searchParams = useSearchParams();
	const router = useRouter();
	const currentUser = useCurrentUser();

	const roomId = String(params?.roomId ?? "").toLowerCase();
	const [peerId] = useState(() => `peer_${crypto.randomUUID().slice(0, 10)}`);

	const [spokenLang, setSpokenLang] = useState(() => searchParams.get("speak") || "en");
	const [targetLang, setTargetLang] = useState(() => searchParams.get("out") || "ar");
	const [captionsEnabled, setCaptionsEnabled] = useState(true);
	const [ttsEnabled, setTtsEnabled] = useState(false);

	const [muted, setMuted] = useState(false);
	const [cameraOff, setCameraOff] = useState(false);
	const [screenSharing, setScreenSharing] = useState(false);
	const [copied, setCopied] = useState(false);
	const [sideTab, setSideTab] = useState<"transcript" | "chat">("transcript");
	const [chatInput, setChatInput] = useState("");
	const [manualSpeakInput, setManualSpeakInput] = useState("");

	const [participants, setParticipants] = useState<Participant[]>([]);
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

	// Initialize local camera + microphone
	useEffect(() => {
		let cancelled = false;
		async function initMedia() {
			try {
				const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
				if (cancelled) {
					stream.getTracks().forEach((t) => t.stop());
					return;
				}
				localStreamRef.current = stream;
				if (localVideoRef.current) {
					localVideoRef.current.srcObject = stream;
				}
			} catch {
				setCameraOff(true);
				setMuted(true);
			}
		}
		void initMedia();
		return () => {
			cancelled = true;
			localStreamRef.current?.getTracks().forEach((t) => t.stop());
			pcsRef.current.forEach((pc) => pc.close());
			pcsRef.current.clear();
		};
	}, []);

	const sendSignal = useCallback(
		async (body: Record<string, unknown>) => {
			try {
				const res = await authFetch("/api/meet/signal", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						roomId,
						peerId,
						name: currentUser?.name || currentUser?.email || "Guest",
						muted,
						cameraOff,
						screenSharing,
						spokenLang,
						...body,
					}),
				});
				if (!res.ok) return null;
				return (await res.json()) as {
					participants?: Participant[];
					captions?: CaptionItem[];
					chat?: ChatItem[];
					signals?: SignalPacket[];
				};
			} catch {
				return null;
			}
		},
		[roomId, peerId, currentUser?.name, currentUser?.email, muted, cameraOff, screenSharing, spokenLang],
	);

	const getOrCreatePeerConnection = useCallback(
		(remotePeerId: string) => {
			const existing = pcsRef.current.get(remotePeerId);
			if (existing) return existing;

			const pc = new RTCPeerConnection({
				iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
			});
			if (localStreamRef.current) {
				localStreamRef.current.getTracks().forEach((track) => {
					pc.addTrack(track, localStreamRef.current!);
				});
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
			pc.ontrack = (event) => {
				const stream = event.streams[0];
				if (stream) {
					setRemoteStreams((prev) => ({ ...prev, [remotePeerId]: stream }));
				}
			};
			pcsRef.current.set(remotePeerId, pc);
			return pc;
		},
		[sendSignal],
	);

	// Translate incoming captions to listener's selected targetLang
	const syncTranslations = useCallback(
		async (incoming: CaptionItem[]) => {
			const updated = await Promise.all(
				incoming.map(async (item) => {
					const cacheKey = `${item.id}:${targetLang}`;
					const cached = translatedCacheRef.current.get(cacheKey);
					if (cached) return { ...item, translatedText: cached };

					try {
						const res = await authFetch("/api/meet/translate", {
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

			if (ttsEnabled && typeof window !== "undefined" && "speechSynthesis" in window && updated.length > 0) {
				const latest = updated[updated.length - 1];
				if (latest.peerId !== peerId && !spokenCaptionIdsRef.current.has(latest.id) && latest.translatedText) {
					spokenCaptionIdsRef.current.add(latest.id);
					const utter = new SpeechSynthesisUtterance(latest.translatedText);
					utter.lang = getSpeechLocale(targetLang);
					window.speechSynthesis.speak(utter);
				}
			}
		},
		[targetLang, ttsEnabled, peerId],
	);

	// Heartbeat & WebRTC signaling loop
	useEffect(() => {
		let active = true;

		async function tick(action: "join" | "heartbeat") {
			const data = await sendSignal({ action });
			if (!active || !data) return;

			const list = data.participants ?? [];
			setParticipants(list);
			setChat(data.chat ?? []);
			if (data.captions) {
				void syncTranslations(data.captions);
			}

			// Handle incoming WebRTC signals
			for (const sig of data.signals ?? []) {
				if (handledSignalsRef.current.has(sig.id)) continue;
				handledSignalsRef.current.add(sig.id);
				const pc = getOrCreatePeerConnection(sig.fromPeerId);
				try {
					if (sig.type === "offer") {
						await pc.setRemoteDescription(new RTCSessionDescription(sig.payload as RTCSessionDescriptionInit));
						const answer = await pc.createAnswer();
						await pc.setLocalDescription(answer);
						await sendSignal({ action: "signal", toPeerId: sig.fromPeerId, signalType: "answer", payload: answer });
					} else if (sig.type === "answer") {
						await pc.setRemoteDescription(new RTCSessionDescription(sig.payload as RTCSessionDescriptionInit));
					} else if (sig.type === "ice") {
						await pc.addIceCandidate(new RTCIceCandidate(sig.payload as RTCIceCandidateInit));
					}
				} catch {
					// Ignore transient WebRTC state races
				}
			}

			// Initiate WebRTC offer to peers with lexicographically greater peerId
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
		const timer = setInterval(() => void tick("heartbeat"), 2500);
		return () => {
			active = false;
			clearInterval(timer);
			void sendSignal({ action: "leave" });
		};
	}, [peerId, sendSignal, getOrCreatePeerConnection, syncTranslations]);

	// Continuous Live Speech Recognition when unmuted and captions enabled
	useEffect(() => {
		if (typeof window === "undefined") return;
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
		const rec = new RecognitionCtor();
		rec.continuous = true;
		rec.interimResults = false;
		rec.lang = getSpeechLocale(spokenLang);

		rec.onresult = (event) => {
			const results = event.results;
			const last = results[results.length - 1];
			if (last?.isFinal && last[0]?.transcript?.trim()) {
				void sendSignal({ action: "caption", text: last[0].transcript.trim() });
			}
		};
		rec.onerror = () => {
			// Ignore transient speech recognition errors
		};
		rec.onend = () => {
			if (!stopped) {
				try {
					rec.start();
				} catch {
					// Ignore restart failure
				}
			}
		};

		try {
			rec.start();
		} catch {
			// Ignore initial start failure
		}
		return () => {
			stopped = true;
			try {
				rec.stop();
			} catch {
				// Ignore stop error
			}
		};
	}, [muted, captionsEnabled, spokenLang, sendSignal]);

	function toggleMute() {
		const next = !muted;
		setMuted(next);
		localStreamRef.current?.getAudioTracks().forEach((t) => {
			t.enabled = !next;
		});
	}

	function toggleCamera() {
		const next = !cameraOff;
		setCameraOff(next);
		localStreamRef.current?.getVideoTracks().forEach((t) => {
			t.enabled = !next;
		});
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

	const remotePeers = participants.filter((p) => p.peerId !== peerId);
	const latestCaption = captions[captions.length - 1];

	return (
		<div className="flex h-dvh flex-col bg-neutral-950 text-white">
			{/* Top Header */}
			<header className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 px-4 py-3 md:px-6">
				<div className="flex items-center gap-3">
					<img
						src="/qurexmeeting-logo.jpg"
						alt="QurexMeeting"
						className="h-9 w-9 rounded-xl object-contain bg-white p-0.5"
					/>
					<div>
						<div className="flex items-center gap-2">
							<h1 className="text-sm font-semibold">QurexMeeting</h1>
							<span className="rounded-full bg-neutral-800 px-2.5 py-0.5 font-mono text-[11px] text-neutral-300">
								{roomId}
							</span>
						</div>
						<p className="text-[11px] text-neutral-400">
							{participants.length || 1} participant{(participants.length || 1) === 1 ? "" : "s"} • Live AI Translation Active
						</p>
					</div>
				</div>

				{/* Live Language Switchers */}
				<div className="flex flex-wrap items-center gap-2">
					<div className="flex items-center gap-1.5 rounded-full bg-neutral-900 border border-neutral-800 px-3 py-1 text-xs">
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

					<div className="flex items-center gap-1.5 rounded-full bg-blue-600/20 border border-blue-500/40 px-3 py-1 text-xs">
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

			{/* Stage + Side Panel */}
			<div className="flex min-h-0 flex-1 flex-col lg:flex-row">
				{/* Video Stage */}
				<div className="relative flex flex-1 flex-col justify-between p-4 overflow-y-auto">
					<div className={`grid gap-4 my-auto ${remotePeers.length === 0 ? "max-w-3xl mx-auto w-full" : remotePeers.length === 1 ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1 md:grid-cols-2 xl:grid-cols-3"}`}>
						{/* Local Video */}
						<div className="relative aspect-video overflow-hidden rounded-3xl bg-neutral-900 border border-neutral-800 flex items-center justify-center">
							{!cameraOff ? (
								<video ref={localVideoRef} autoPlay muted playsInline className="h-full w-full object-cover" />
							) : (
								<div className="flex flex-col items-center gap-2 text-neutral-400">
									<div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 text-xl font-bold text-white">
										{(currentUser?.name || currentUser?.email || "Y").charAt(0).toUpperCase()}
									</div>
									<span className="text-xs">Camera Off</span>
								</div>
							)}
							<div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
								<span>You ({currentUser?.name || "Host"})</span>
								{muted && <span className="text-red-400">• Muted</span>}
							</div>
						</div>

						{/* Remote Participants */}
						{remotePeers.map((p) => (
							<RemoteVideoTile key={p.peerId} stream={remoteStreams[p.peerId]} participant={p} />
						))}
					</div>

					{/* Live Translated Subtitle Bar */}
					{captionsEnabled && (
						<div className="mx-auto mt-4 w-full max-w-3xl rounded-2xl border border-neutral-800 bg-black/80 px-5 py-3 backdrop-blur-md">
							<div className="flex items-center justify-between text-[11px] text-neutral-400 mb-1">
								<span>
									Live Translation ({getLanguageLabel(targetLang)})
								</span>
								{!speechSupported && (
									<span className="text-amber-400">Browser voice capture unavailable — type below to translate live</span>
								)}
							</div>
							{latestCaption ? (
								<div className="space-y-0.5">
									<p className="text-base font-semibold text-white">
										<span className="text-blue-400">{latestCaption.speakerName}: </span>
										{latestCaption.translatedText || latestCaption.text}
									</p>
									{latestCaption.translatedText && latestCaption.translatedText !== latestCaption.text && (
										<p className="text-xs text-neutral-400">Original: {latestCaption.text}</p>
									)}
								</div>
							) : (
								<p className="text-sm text-neutral-500">
									Speak into your microphone (or type in the Live Translate box) to broadcast translated captions...
								</p>
							)}
						</div>
					)}
				</div>

				{/* Right Side Panel: Live Transcript & Chat */}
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
									Live spoken &amp; translated captions will appear here in real time.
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

			{/* Bottom Control Bar */}
			<footer className="flex flex-wrap items-center justify-center gap-3 border-t border-neutral-800 bg-neutral-950 px-4 py-3">
				<Button
					type="button"
					onClick={toggleMute}
					className={`rounded-full px-5 ${muted ? "bg-red-600 hover:bg-red-700 text-white" : "bg-neutral-800 hover:bg-neutral-700 text-white"}`}
				>
					{muted ? "Unmute Mic" : "Mute Mic"}
				</Button>

				<Button
					type="button"
					onClick={toggleCamera}
					className={`rounded-full px-5 ${cameraOff ? "bg-red-600 hover:bg-red-700 text-white" : "bg-neutral-800 hover:bg-neutral-700 text-white"}`}
				>
					{cameraOff ? "Start Camera" : "Stop Camera"}
				</Button>

				<Button
					type="button"
					onClick={() => void toggleScreenShare()}
					className={`rounded-full px-5 ${screenSharing ? "bg-blue-600 hover:bg-blue-700 text-white" : "bg-neutral-800 hover:bg-neutral-700 text-white"}`}
				>
					{screenSharing ? "Stop Sharing" : "Share Screen"}
				</Button>

				<Button
					type="button"
					onClick={() => setCaptionsEnabled((v) => !v)}
					className={`rounded-full px-5 ${captionsEnabled ? "bg-blue-600 hover:bg-blue-700 text-white" : "bg-neutral-800 hover:bg-neutral-700 text-white"}`}
				>
					{captionsEnabled ? "Live Translate: ON" : "Live Translate: OFF"}
				</Button>

				<Button
					type="button"
					onClick={() => setTtsEnabled((v) => !v)}
					className={`rounded-full px-5 ${ttsEnabled ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-neutral-800 hover:bg-neutral-700 text-white"}`}
				>
					{ttsEnabled ? "Voice Audio: ON" : "Voice Audio: OFF"}
				</Button>

				<Button
					type="button"
					onClick={() => {
						void sendSignal({ action: "leave" });
						router.push("/meet");
					}}
					className="rounded-full bg-red-600 hover:bg-red-700 px-6 text-white font-semibold"
				>
					Leave Meeting
				</Button>
			</footer>
		</div>
	);
}

export default function MeetRoomPage() {
	return (
		<AuthGuard requireMailbox>
			<MeetingRoomContent />
		</AuthGuard>
	);
}
