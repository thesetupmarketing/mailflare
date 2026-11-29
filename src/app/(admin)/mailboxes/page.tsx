"use client";

import { mobilePrimaryActionClass } from "@/components/page-header-utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Plus } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { List, ListRow } from "@/components/ui/list";
import { SectionRowSkeleton } from "@/components/page-skeletons";
import { clearMailboxesCache } from "@/components/mailbox-provider-utils";
import { ProgressiveAvatarImage } from "@/components/progressive-avatar-image";
import { useCurrentUser } from "@/hooks/use-current-user";
import { authFetch } from "@/lib/auth/client";
import type { CurrentAccountResponse, Domain, MailboxOwner, MailboxesResponse } from "./types";
import { formatAccountDateTime } from "../accounts/utils";
import { getMailboxAddress, getMailboxesBase, getMailboxName } from "./utils";

const COLUMNS = "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 md:grid-cols-[auto_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]";
const STATUS_STYLES = {
	active: "bg-green-600/10 text-green-800",
	disabled: "bg-neutral-100 text-neutral-600",
	pendingDeletion: "bg-red-100 text-red-700",
};

export default function MailboxesPage() {
	const { t } = useLanguage();
	const currentUser = useCurrentUser();
	const isOwner = !!currentUser?.isPrimaryAdmin;
	const qc = useQueryClient();
	const router = useRouter();
	const base = getMailboxesBase(usePathname());
	const [displayName, setDisplayName] = useState("");
	const [localPart, setLocalPart] = useState("");
	const [domainId, setDomainId] = useState("");
	const [ownerUserId, setOwnerUserId] = useState("");
	const [ownerMode, setOwnerMode] = useState<"existing" | "new">("new");
	const [newUserPassword, setNewUserPassword] = useState("");
	const [mailboxType, setMailboxType] = useState<"personal" | "shared">("personal");
	const [createOpen, setCreateOpen] = useState(false);

	const account = useQuery({
		queryKey: ["auth", "me"],
		queryFn: async () => {
			const res = await authFetch("/api/auth/me", { redirectOnUnauthorized: false });
			return (await res.json()) as CurrentAccountResponse;
		},
	});

	const accountUserId = account.data?.user?.id;
	const accountUserName = account.data?.user?.name;

	const accounts = useQuery({
		queryKey: ["accounts", "mailbox-owners"],
		queryFn: async () => {
			const res = await authFetch("/api/accounts");
			if (!res.ok) return { accounts: [] as MailboxOwner[] };
			return (await res.json()) as { accounts: MailboxOwner[] };
		},
		enabled: createOpen,
	});

	const domains = useQuery({
		queryKey: ["domains"],
		queryFn: async () => {
			const res = await authFetch("/api/domains");
			if (!res.ok) return { domains: [] as Domain[] };
			return (await res.json()) as { domains: Domain[] };
		},
	});

	useEffect(() => {
		if (!createOpen) return;
		if (ownerMode === "existing" && !displayName && accountUserName?.trim()) {
			setDisplayName(accountUserName.trim());
		}
		if (!ownerUserId && accountUserId) {
			setOwnerUserId(accountUserId);
		}
		if (!domainId && domains.data?.domains?.[0]?.id) {
			setDomainId(domains.data.domains[0].id);
		}
	}, [createOpen, ownerMode, accountUserId, accountUserName, domains.data?.domains, displayName, ownerUserId, domainId]);

	const mailboxes = useQuery({
		queryKey: ["mailboxes"],
		queryFn: async () => {
			const res = await authFetch("/api/mailboxes?scope=admin");
			if (!res.ok) return { mailboxes: [], canCreateShared: false } as MailboxesResponse;
			return (await res.json().catch(() => ({ mailboxes: [] }))) as MailboxesResponse;
		},
	});

	const create = useMutation({
		mutationFn: async () => {
			if (mailboxType === "personal" && ownerMode === "new") {
				const res = await authFetch("/api/accounts", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						username: localPart.trim(),
						domainId,
						name: displayName.trim(),
						password: newUserPassword,
						role: "user",
						useAllDomains: true,
						aliases: [],
					}),
				});
				const json = (await res.json().catch(() => ({}))) as { account?: { mailboxId?: string; id?: string }; error?: unknown };
				if (!res.ok) {
					const errMsg = typeof json.error === "string" ? json.error : t("accounts.checkDetails");
					throw new Error(errMsg);
				}
				setDisplayName("");
				setLocalPart("");
				setNewUserPassword("");
				return json.account?.mailboxId;
			}
			const res = await authFetch("/api/mailboxes", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					domainId,
					...(mailboxType === "personal" ? { ownerUserId } : {}),
					localPart,
					displayName: displayName.trim(),
					type: mailboxType,
				}),
			});
			const json = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
			if (!res.ok) throw new Error(json.error ?? t("mailboxes.failed"));
			setDisplayName("");
			setLocalPart("");
			setDomainId("");
			setOwnerUserId("");
			return json.id;
		},
		onSuccess: (mailboxId) => {
			clearMailboxesCache();
			setCreateOpen(false);
			qc.invalidateQueries({ queryKey: ["mailboxes"] });
			qc.invalidateQueries({ queryKey: ["accounts", "mailbox-owners"] });
			if (mailboxType === "shared" && mailboxId) router.push(`${base}/${mailboxId}`);
			setMailboxType("personal");
		},
	});

	const domainMap = new Map(
		(domains.data?.domains ?? []).map((d) => [d.id, d.hostname]),
	);
	const mailboxOwners = [...(accounts.data?.accounts ?? [])];
	if (account.data?.user?.id && !mailboxOwners.some((owner) => owner.id === account.data?.user?.id)) {
		mailboxOwners.unshift({
			id: account.data.user.id,
			email: account.data.user.email ?? "",
			name: account.data.user.name ?? account.data.user.email ?? t("mailboxes.currentAccount"),
			role: "admin",
		});
	}

	return (
		<div className="space-y-6">
			<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${isOwner ? "bg-amber-100 text-amber-900" : "bg-blue-100 text-blue-900"}`}>
						{isOwner ? "Platform Directory" : "Organization Mailboxes"}
					</span>
					<h1 className="mt-2 text-2xl md:text-3xl font-semibold text-neutral-900">
						{isOwner ? "All System Mailboxes" : "Mailboxes & Shared Inboxes"}
					</h1>
					<p className="mt-1 text-sm text-neutral-500">
						{isOwner
							? "Master overview of personal and shared mailboxes across all registered client domains."
							: "Create and manage employee inboxes, shared team mailboxes, and departmental aliases."}
					</p>
				</div>
				<Dialog open={createOpen} onOpenChange={setCreateOpen}>
					<DialogTrigger asChild>
						<Button className={mobilePrimaryActionClass}>
							<Plus className="h-4 w-4" />
							{t("mailboxes.new")}
						</Button>
					</DialogTrigger>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>{t("mailboxes.createTitle")}</DialogTitle>
							<DialogDescription>{t("mailboxes.createDescription")}</DialogDescription>
						</DialogHeader>
						<div className="space-y-4">
							{mailboxes.data?.canCreateShared && (
								<div className="space-y-2">
									<Label htmlFor="mailbox-type">{t("mailboxes.type")}</Label>
									<Select
										id="mailbox-type"
										value={mailboxType}
										onChange={(event) => setMailboxType(event.target.value as "personal" | "shared")}
										containerClassName="flex w-full rounded-none border-0 p-0"
										className="h-10 rounded-md border border-neutral-200 bg-white px-3 text-sm shadow-sm shadow-neutral-200/50 focus-visible:border-blue-600"
									>
										<option value="personal">{t("mailboxes.personalInbox")}</option>
										<option value="shared">{t("mailboxes.sharedInbox")}</option>
									</Select>
								</div>
							)}
							{mailboxType === "personal" ? (
							<div className="space-y-4">
								<div className="grid grid-cols-2 gap-1.5 rounded-xl bg-neutral-100 p-1">
									<button
										type="button"
										onClick={() => {
											setOwnerMode("new");
											setDisplayName("");
										}}
										className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${ownerMode === "new" ? "bg-white text-neutral-900 shadow-2xs" : "text-neutral-600 hover:text-neutral-900"}`}
									>
										Create New User
									</button>
									<button
										type="button"
										onClick={() => setOwnerMode("existing")}
										className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${ownerMode === "existing" ? "bg-white text-neutral-900 shadow-2xs" : "text-neutral-600 hover:text-neutral-900"}`}
									>
										Existing User
									</button>
								</div>
								{ownerMode === "existing" && (
									<div className="space-y-2">
										<Label htmlFor="mailbox-owner">{t("mailboxes.account")}</Label>
										<Select
											id="mailbox-owner"
											value={ownerUserId}
											onChange={(event) => {
												const owner = mailboxOwners.find((item) => item.id === event.target.value);
												setOwnerUserId(event.target.value);
												if (owner) setDisplayName(owner.name);
											}}
											containerClassName="flex w-full rounded-none border-0 p-0"
											className="h-10 rounded-md border border-neutral-200 bg-white px-3 text-sm shadow-sm shadow-neutral-200/50 focus-visible:border-blue-600"
										>
											{mailboxOwners.map((owner) => (
												<option key={owner.id} value={owner.id}>
													{owner.name} ({owner.email})
												</option>
											))}
										</Select>
									</div>
								)}
							</div>
							) : (
								<p className="rounded-2xl bg-blue-50 px-4 py-3 text-sm text-blue-800">
									{t("mailboxes.sharedHint")}
								</p>
							)}
							<div className="space-y-2">
								<Label htmlFor="mailbox-name">{t("common.name")}</Label>
								<Input
									id="mailbox-name"
									value={displayName}
									onChange={(event) => setDisplayName(event.target.value)}
									placeholder={t("mailboxes.namePlaceholder")}
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="mailbox-username">{t("mailboxes.emailAddress")}</Label>
								<div className="flex h-10 overflow-hidden rounded-md border border-neutral-200 bg-white shadow-sm shadow-neutral-200/50 focus-within:border-blue-600">
									<Input
										id="mailbox-username"
										value={localPart}
										onChange={(event) => setLocalPart(event.target.value)}
										placeholder={t("mailboxes.localPlaceholder")}
										className="min-w-0 flex-1 rounded-none border-0 shadow-none focus-visible:border-0"
									/>
									<span className="flex items-center text-sm text-neutral-500">@</span>
									<Select
										aria-label={t("accounts.domain")}
										containerClassName="max-w-[55%] rounded-none border-0 p-0"
						className="h-full rounded-none border-0 bg-transparent px-3 text-sm text-neutral-700 shadow-none"
										value={domainId}
										onChange={(event) => setDomainId(event.target.value)}
									>
										<option value="">{t("accounts.selectDomain")}</option>
										{(domains.data?.domains ?? []).map((domain) => (
											<option key={domain.id} value={domain.id}>
												{domain.hostname}
											</option>
										))}
									</Select>
								</div>
							</div>
							{mailboxType === "personal" && ownerMode === "new" && (
								<div className="space-y-2">
									<Label htmlFor="mailbox-user-password">User Password (min 8 characters)</Label>
									<Input
										id="mailbox-user-password"
										type="password"
										minLength={8}
										value={newUserPassword}
										onChange={(event) => setNewUserPassword(event.target.value)}
										placeholder="Enter password for user sign-in"
									/>
								</div>
							)}
							{create.isError && (
								<p role="alert" className="text-sm text-red-600">{(create.error as Error).message}</p>
							)}
							{!domains.isLoading && (domains.data?.domains ?? []).length === 0 && (
								<p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
									No domains available yet. <Link href="/domains" className="font-semibold underline">Add a domain</Link> first to create mailboxes.
								</p>
							)}
							<Button
								onClick={() => create.mutate()}
								disabled={
									(mailboxType === "personal" && ownerMode === "existing" && !ownerUserId) ||
									(mailboxType === "personal" && ownerMode === "new" && newUserPassword.length < 8) ||
									!displayName.trim() ||
									!domainId ||
									!localPart ||
									create.isPending
								}
							>
								{create.isPending ? t("accounts.creating") : mailboxType === "personal" && ownerMode === "new" ? "Create User & Mailbox" : t("mailboxes.createButton")}
							</Button>
						</div>
					</DialogContent>
				</Dialog>
			</div>
			<section className="space-y-3">
				{/* <div className="flex items-center justify-between">
					<span className="text-sm text-neutral-500">
						{(mailboxes.data?.mailboxes ?? []).length} total
					</span>
				</div> */}
				{mailboxes.isLoading && (
					<SectionRowSkeleton />
				)}
				{!mailboxes.isLoading && (mailboxes.data?.mailboxes ?? []).length === 0 && (
					<p className="rounded-2xl bg-white px-5 py-4 text-sm text-neutral-500">
						{t("mailboxes.none")}
					</p>
				)}
				<List>
					<div className={`${COLUMNS} bg-white px-5 py-3 text-xs font-medium uppercase text-neutral-500`}>
						<span className="w-10" />
						<span>{t("common.name")}</span>
						<span className="hidden md:block">{t("mailboxes.type")}</span>
						<span className="hidden md:block">{t("accounts.colStatus")}</span>
						<span className="hidden md:block">{t("accounts.colLastSignIn")}</span>
					</div>
					{(mailboxes.data?.mailboxes ?? []).map((mailbox) => {
						const mailboxWithHostname = {
							...mailbox,
							hostname: mailbox.hostname ?? domainMap.get(mailbox.domainId) ?? "?",
						};

						return (
							<ListRow key={mailbox.id} asChild className={`${COLUMNS} px-5 py-4`}>
								<Link
									href={`${base}/${mailbox.id}`}
									className="group transition-colors hover:bg-blue-50/40"
								>
									<span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-100 text-sm font-semibold text-blue-700">
										{getMailboxName(mailboxWithHostname).trim().charAt(0).toUpperCase() || "?"}
										{mailbox.hasAvatar && (
											<ProgressiveAvatarImage
												src={`/api/mailboxes/${mailbox.id}/avatar`}
												alt={t("mailboxes.profileAlt", { name: getMailboxName(mailboxWithHostname) })}
												className="absolute inset-0 h-full w-full object-cover"
											/>
										)}
									</span>
									<span className="min-w-0">
										<span className="flex min-w-0 items-center gap-2">
											<span className="block truncate text-sm font-semibold text-neutral-900">
												{getMailboxName(mailboxWithHostname)}
											</span>
											{mailbox.type === "personal" && mailbox.isPrimary === false && (
												<span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
													Extra Mailbox
												</span>
											)}
										</span>
										<span className="block truncate no-font-mono text-sm text-neutral-500">
											{getMailboxAddress(mailboxWithHostname)}
										</span>
									</span>
									<span className="hidden md:block">
										<span className={`rounded-full px-2 py-0.5 text-xs font-medium ${mailbox.type === "shared" ? "bg-blue-50 text-blue-700" : "bg-neutral-100 text-neutral-600"}`}>
											{mailbox.type === "shared" ? t("mailboxes.sharedInbox") : t("mailboxes.personalInbox")}
										</span>
									</span>
									<span className="hidden md:block">
										<span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[mailbox.status ?? "active"]}`}>
											{t(`accounts.status.${mailbox.status ?? "active"}`, { date: "" })}
										</span>
									</span>
									<span className="hidden text-sm text-neutral-500 md:block">
										{mailbox.type === "shared" ? "—" : mailbox.lastSignInAt ? formatAccountDateTime(mailbox.lastSignInAt) : t("accounts.neverSignedIn")}
									</span>
								</Link>
							</ListRow>
						);
					})}
				</List>
			</section>
		</div>
	);
}
