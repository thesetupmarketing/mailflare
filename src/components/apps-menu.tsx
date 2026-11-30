"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { CalendarDays, HardDrive, Inbox, More01, Sparkles, UsersRound } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { useDismissible } from "@/components/use-dismissible";
import type { AppsMenuProps } from "./mailbox-selector-types";

export function AppsMenu({ user }: AppsMenuProps) {
	const { t } = useLanguage();
	const [open, setOpen] = useState(false);
	const ref = useRef<HTMLDivElement>(null);
	useDismissible(open, () => setOpen(false), ref);

	const items = [
		{ href: "/inbox", label: t("navigation.inbox"), icon: Inbox, show: true },
		{ href: "/meet", label: "QMeet", icon: Sparkles, show: true },
		{ href: "/calendar", label: t("account.calendar"), icon: CalendarDays, show: user?.calendarEnabled !== false },
		{ href: "/drive", label: t("account.drive"), icon: HardDrive, show: user?.driveEnabled !== false },
		{ href: "/contacts", label: t("navigation.contacts"), icon: UsersRound, show: true },
	].filter((item) => item.show);

	return (
		<div ref={ref} className="relative">
			<button
				type="button"
				onClick={() => setOpen((value) => !value)}
				className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-600 transition-colors hover:bg-neutral-200"
				aria-label={t("account.openApps")}
				aria-expanded={open}
			>
				<More01 size={20} />
			</button>
			{open && (
				<div className="absolute right-0 top-12 z-90 w-56 rounded-2xl border border-neutral-200 bg-white p-2 shadow-2xl shadow-neutral-900/20">
					{items.map(({ href, label, icon: Icon }) => (
						<Link
							key={href}
							href={href}
							onClick={() => setOpen(false)}
							className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-[#f2f6fc]"
						>
							{href === "/meet" ? (
								<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-neutral-600 shrink-0">
									<path d="m22 8-6 4 6 4V8Z" />
									<rect width="14" height="12" x="2" y="6" rx="2" ry="2" />
								</svg>
							) : (
								<Icon size={18} className="text-neutral-600" />
							)}
							{label}
						</Link>
					))}
				</div>
			)}
		</div>
	);
}
