"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AuthGuard } from "@/components/auth/auth-guard";
import { ArrowRight, Globe2, Mail, Plus, Sparkles, Users } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authFetch } from "@/lib/auth/client";
import { MEET_LANGUAGES } from "@/lib/meet/languages";

function MeetLobbyContent() {
	const router = useRouter();
	const videoRef = useRef<HTMLVideoElement | null>(null);
	const previewStreamRef = useRef<MediaStream | null>(null);
	const [title, setTitle] = useState("");
	const [joinCode, setJoinCode] = useState("");
	const [spokenLang, setSpokenLang] = useState("en");
	const [targetLang, setTargetLang] = useState("ar");
	const [joinMicOn, setJoinMicOn] = useState(true);
	const [joinCamOn, setJoinCamOn] = useState(true);
	const [creating, setCreating] = useState(false);
	const [previewError, setPreviewError] = useState<string | null>(null);

	useEffect(() => {
		let stream: MediaStream | null = null;
		async function startPreview() {
			if (!joinCamOn) {
				previewStreamRef.current?.getTracks().forEach((t) => t.stop());
				previewStreamRef.current = null;
				if (videoRef.current) videoRef.current.srcObject = null;
				return;
			}
			try {
				stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
				previewStreamRef.current = stream;
				if (videoRef.current) {
					videoRef.current.srcObject = stream;
				}
				setPreviewError(null);
			} catch {
				setPreviewError("Camera preview unavailable. You can still join audio/text meetings.");
			}
		}
		void startPreview();
		return () => {
			stream?.getTracks().forEach((t) => t.stop());
			previewStreamRef.current = null;
		};
	}, [joinCamOn]);

	async function handleCreateMeeting(e: React.FormEvent) {
		e.preventDefault();
		setCreating(true);
		try {
			const res = await authFetch("/api/meet/rooms", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ title: title.trim() || "QurexMeeting" }),
			});
			const data = (await res.json()) as { room?: { roomId: string } };
			if (data.room?.roomId) {
				previewStreamRef.current?.getTracks().forEach((t) => t.stop());
				router.push(
					`/meet/${data.room.roomId}?speak=${encodeURIComponent(spokenLang)}&out=${encodeURIComponent(targetLang)}&mic=${joinMicOn ? "1" : "0"}&cam=${joinCamOn ? "1" : "0"}`,
				);
			}
		} finally {
			setCreating(false);
		}
	}

	function handleJoin(e: React.FormEvent) {
		e.preventDefault();
		const cleaned = joinCode.trim().split("/").pop()?.trim().toLowerCase();
		if (!cleaned) return;
		previewStreamRef.current?.getTracks().forEach((t) => t.stop());
		router.push(
			`/meet/${cleaned}?speak=${encodeURIComponent(spokenLang)}&out=${encodeURIComponent(targetLang)}&mic=${joinMicOn ? "1" : "0"}&cam=${joinCamOn ? "1" : "0"}`,
		);
	}

	return (
		<div className="min-h-dvh bg-[#f6f8fc] px-4 py-8 md:px-10">
			<div className="mx-auto max-w-6xl space-y-8">
				{/* Top Bar */}
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div className="flex items-center gap-3">
						<img
							src="/qurexmeeting-logo.jpg"
							alt="QurexMeeting"
							className="h-11 w-11 rounded-2xl object-contain bg-white p-1 shadow-sm border border-neutral-200/80"
						/>
						<div>
							<h1 className="text-xl font-bold text-neutral-900">QurexMeeting</h1>
							<p className="text-xs text-neutral-500">HD Video Conferencing with Live AI Speech Translation</p>
						</div>
					</div>
					<div className="flex items-center gap-2">
						<Link
							href="/inbox"
							className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
						>
							<Mail className="h-3.5 w-3.5" /> Webmail
						</Link>
						<Link
							href="/admin"
							className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
						>
							Admin Console
						</Link>
					</div>
				</div>

				{/* Main Grid */}
				<div className="grid gap-8 lg:grid-cols-2 lg:items-center">
					<div className="space-y-6">
						<div className="space-y-3">
							<span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200/70 px-3 py-1 text-xs font-semibold text-blue-700">
								<Sparkles className="h-3.5 w-3.5" /> Live Multi-Language Translation
							</span>
							<h2 className="text-3xl font-bold tracking-tight text-neutral-900 md:text-4xl">
								Video meetings without language barriers.
							</h2>
							<p className="text-sm leading-relaxed text-neutral-600">
								Speak naturally in your language. Every participant chooses their own output language and sees live translated subtitles — with optional real-time voice readout.
							</p>
						</div>

						{/* Language Preferences */}
						<Card className="rounded-3xl border border-neutral-200/80 bg-white p-5 shadow-2xs space-y-4">
							<div className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
								<Globe2 className="h-4 w-4 text-blue-600" />
								Your Live Translation Settings
							</div>
							<div className="grid gap-4 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="speak-lang" className="text-xs text-neutral-600">I speak in</Label>
									<select
										id="speak-lang"
										value={spokenLang}
										onChange={(e) => setSpokenLang(e.target.value)}
										className="h-10 w-full rounded-xl border border-neutral-200 bg-white px-3 text-sm text-neutral-900"
									>
										{MEET_LANGUAGES.map((lang) => (
											<option key={lang.code} value={lang.code}>{lang.label}</option>
										))}
									</select>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="target-lang" className="text-xs text-neutral-600">Translate captions &amp; audio to</Label>
									<select
										id="target-lang"
										value={targetLang}
										onChange={(e) => setTargetLang(e.target.value)}
										className="h-10 w-full rounded-xl border border-blue-200 bg-blue-50/40 px-3 text-sm font-medium text-blue-900"
									>
										{MEET_LANGUAGES.map((lang) => (
											<option key={lang.code} value={lang.code}>{lang.label}</option>
										))}
									</select>
								</div>
							</div>
						</Card>

						{/* Start or Join */}
						<div className="grid gap-4 sm:grid-cols-2">
							<Card className="rounded-3xl border border-neutral-200/80 bg-white p-5 shadow-2xs">
								<form onSubmit={handleCreateMeeting} className="space-y-3">
									<Label htmlFor="meet-title" className="text-xs font-semibold text-neutral-700">New Meeting Title</Label>
									<Input
										id="meet-title"
										value={title}
										onChange={(e) => setTitle(e.target.value)}
										placeholder="e.g. Weekly Team Sync"
										className="rounded-xl"
									/>
									<Button type="submit" disabled={creating} className="w-full rounded-full bg-blue-600 hover:bg-blue-700 text-white">
										<Plus className="h-4 w-4" />
										{creating ? "Starting..." : "Start Instant Meeting"}
									</Button>
								</form>
							</Card>

							<Card className="rounded-3xl border border-neutral-200/80 bg-white p-5 shadow-2xs">
								<form onSubmit={handleJoin} className="space-y-3">
									<Label htmlFor="join-code" className="text-xs font-semibold text-neutral-700">Join with Code or Link</Label>
									<Input
										id="join-code"
										value={joinCode}
										onChange={(e) => setJoinCode(e.target.value)}
										placeholder="qrx-abcd-1234"
										className="rounded-xl"
									/>
									<Button type="submit" variant="outline" disabled={!joinCode.trim()} className="w-full rounded-full">
										Join Meeting <ArrowRight className="h-4 w-4" />
									</Button>
								</form>
							</Card>
						</div>
					</div>

					{/* Camera Preview */}
					<Card className="overflow-hidden rounded-3xl border border-neutral-200/80 bg-neutral-950 shadow-lg">
						<div className="relative aspect-video w-full bg-neutral-900 flex items-center justify-center">
							{!joinCamOn ? (
								<div className="flex flex-col items-center justify-center p-6 text-center text-neutral-300">
									<Users className="h-10 w-10 text-neutral-500 mb-2" />
									<p className="text-sm font-medium">Camera is OFF</p>
								</div>
							) : (
								<video
									ref={videoRef}
									autoPlay
									muted
									playsInline
									className="h-full w-full object-cover"
								/>
							)}
							{joinCamOn && previewError && (
								<div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-neutral-300">
									<Users className="h-10 w-10 text-neutral-500 mb-2" />
									<p className="text-sm">{previewError}</p>
								</div>
							)}
							<div className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
								{joinMicOn ? "Mic ON" : "Mic OFF"} • {joinCamOn ? "Camera ON" : "Camera OFF"}
							</div>
							<div className="absolute bottom-3 right-3 flex items-center gap-2">
								<button
									type="button"
									onClick={() => setJoinMicOn((v) => !v)}
									title={joinMicOn ? "Turn Mic Off Before Joining" : "Turn Mic On"}
									className={`flex h-10 w-10 items-center justify-center rounded-full transition shadow ${
										joinMicOn ? "bg-neutral-800/90 hover:bg-neutral-700 text-white" : "bg-red-600 hover:bg-red-700 text-white"
									}`}
								>
									<svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
										{joinMicOn ? (
											<>
												<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
												<path d="M19 10v2a7 7 0 0 1-14 0v-2" />
												<line x1="12" x2="12" y1="19" y2="22" />
											</>
										) : (
											<>
												<line x1="2" x2="22" y1="2" y2="22" />
												<path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2" />
												<path d="M5 10v2a7 7 0 0 0 12 5" />
												<line x1="12" x2="12" y1="19" y2="22" />
											</>
										)}
									</svg>
								</button>
								<button
									type="button"
									onClick={() => setJoinCamOn((v) => !v)}
									title={joinCamOn ? "Turn Camera Off Before Joining" : "Turn Camera On"}
									className={`flex h-10 w-10 items-center justify-center rounded-full transition shadow ${
										joinCamOn ? "bg-neutral-800/90 hover:bg-neutral-700 text-white" : "bg-red-600 hover:bg-red-700 text-white"
									}`}
								>
									<svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
										{joinCamOn ? (
											<>
												<path d="m22 8-6 4 6 4V8Z" />
												<rect width="14" height="12" x="2" y="6" rx="2" ry="2" />
											</>
										) : (
											<>
												<path d="M10.66 6H14a2 2 0 0 1 2 2v2.5l5.248-3.062A.5.5 0 0 1 22 7.87v8.196" />
												<path d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2" />
												<path d="m2 2 20 20" />
											</>
										)}
									</svg>
								</button>
							</div>
						</div>
					</Card>
				</div>
			</div>
		</div>
	);
}

export default function MeetLobbyPage() {
	return (
		<AuthGuard requireMailbox>
			<MeetLobbyContent />
		</AuthGuard>
	);
}
