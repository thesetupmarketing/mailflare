"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Mail, Plus, Search, Users } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useCurrentUser } from "@/hooks/use-current-user";
import { authFetch } from "@/lib/auth/client";

type MailboxItem = {
	id: string;
	localPart: string;
	displayName: string;
	type: "personal" | "shared";
	disabled?: boolean;
	senderAddresses?: string[];
};

export default function GroupsAndAliasesPage() {
	const user = useCurrentUser();
	const isOwner = !!user?.isPrimaryAdmin;
	const [mailboxes, setMailboxes] = useState<MailboxItem[]>([]);
	const [loading, setLoading] = useState(true);
	const [search, setSearch] = useState("");

	useEffect(() => {
		async function load() {
			try {
				const res = await authFetch("/api/mailboxes?scope=admin");
				const data = (await res.json()) as { mailboxes?: MailboxItem[] };
				setMailboxes(Array.isArray(data.mailboxes) ? data.mailboxes : []);
			} catch {
				setMailboxes([]);
			} finally {
				setLoading(false);
			}
		}
		load();
	}, []);

	const sharedInboxes = mailboxes.filter((m) => m.type === "shared");
	const personalWithAliases = mailboxes.filter((m) => (m.senderAddresses?.length ?? 0) > 1);
	const q = search.trim().toLowerCase();
	const filteredShared = sharedInboxes.filter(
		(m) =>
			!q ||
			m.displayName.toLowerCase().includes(q) ||
			m.localPart.toLowerCase().includes(q) ||
			(m.senderAddresses ?? []).some((addr) => addr.toLowerCase().includes(q)),
	);

	return (
		<div className="space-y-6 pb-8">
			<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${isOwner ? "bg-amber-100 text-amber-900" : "bg-blue-50 text-blue-700 border border-blue-200/70"}`}>
						{isOwner ? "Platform Groups" : "Organization Groups"}
					</span>
					<h1 className="mt-2 text-2xl md:text-3xl font-semibold text-neutral-900">
						Shared Mailboxes & Distribution Groups
					</h1>
					<p className="mt-1 text-sm text-neutral-500">
						Centralize team inboxes (support@, sales@, billing@) and manage multi-address aliases across your domain.
					</p>
				</div>
				<Link href="/mailboxes">
					<Button className="rounded-full bg-blue-600 hover:bg-blue-700 text-white">
						<Plus className="h-4 w-4" />
						Create Shared Mailbox
					</Button>
				</Link>
			</div>

			{/* KPI Strip */}
			<div className="grid gap-4 sm:grid-cols-3">
				<Card className="rounded-3xl border border-neutral-200/80 bg-white p-5 shadow-2xs">
					<p className="text-xs font-medium text-neutral-500">Shared Team Inboxes</p>
					<p className="mt-2 text-3xl font-bold text-neutral-900">{loading ? "—" : sharedInboxes.length}</p>
					<p className="mt-1 text-xs text-neutral-500">Collaborative team addresses</p>
				</Card>
				<Card className="rounded-3xl border border-neutral-200/80 bg-white p-5 shadow-2xs">
					<p className="text-xs font-medium text-neutral-500">Multi-Alias Accounts</p>
					<p className="mt-2 text-3xl font-bold text-neutral-900">{loading ? "—" : personalWithAliases.length}</p>
					<p className="mt-1 text-xs text-neutral-500">Users with extra send-as addresses</p>
				</Card>
				<Card className="rounded-3xl border border-neutral-200/80 bg-white p-5 shadow-2xs">
					<p className="text-xs font-medium text-neutral-500">Total Active Addresses</p>
					<p className="mt-2 text-3xl font-bold text-neutral-900">
						{loading ? "—" : mailboxes.reduce((acc, m) => acc + Math.max(m.senderAddresses?.length ?? 1, 1), 0)}
					</p>
					<p className="mt-1 text-xs text-emerald-600 font-medium">Routed & active</p>
				</Card>
			</div>

			{/* Search */}
			<div className="relative max-w-md">
				<Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
				<Input
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					placeholder="Search shared mailboxes or addresses..."
					className="h-10 rounded-full bg-white pl-10 text-sm"
				/>
			</div>

			{/* Shared Mailboxes List */}
			<Card className="overflow-hidden rounded-3xl border border-neutral-200/80 bg-white shadow-2xs">
				<div className="border-b border-neutral-100 px-6 py-4 flex items-center justify-between">
					<div className="flex items-center gap-2">
						<Users className="h-4 w-4 text-blue-600" />
						<h2 className="text-sm font-semibold text-neutral-900">Team Shared Mailboxes</h2>
					</div>
					<Link href="/routing" className="text-xs font-medium text-blue-600 hover:underline">
						Configure Catch-All & Forwarding →
					</Link>
				</div>
				{loading ? (
					<p className="p-6 text-sm text-neutral-500">Loading shared mailboxes...</p>
				) : filteredShared.length === 0 ? (
					<div className="p-8 text-center">
						<Mail className="mx-auto h-8 w-8 text-neutral-300" />
						<p className="mt-2 text-sm font-medium text-neutral-700">No shared team mailboxes yet</p>
						<p className="mt-1 text-xs text-neutral-500">
							Create a shared inbox like support@ or sales@ so multiple team members can collaborate.
						</p>
						<Link href="/mailboxes" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline">
							Go to Mailboxes to create one <ArrowRight className="h-3.5 w-3.5" />
						</Link>
					</div>
				) : (
					<div className="divide-y divide-neutral-100">
						{filteredShared.map((box) => (
							<Link
								key={box.id}
								href={`/mailboxes/${box.id}`}
								className="flex items-center justify-between px-6 py-4 transition hover:bg-neutral-50"
							>
								<div>
									<p className="text-sm font-semibold text-neutral-900">{box.displayName}</p>
									<p className="text-xs text-neutral-500">
										{box.senderAddresses?.join(", ") || box.localPart}
									</p>
								</div>
								<span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
									Manage Members <ArrowRight className="h-3.5 w-3.5" />
								</span>
							</Link>
						))}
					</div>
				)}
			</Card>
		</div>
	);
}
