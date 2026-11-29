"use client";

import {
  DatabaseBackup,
  Globe2,
  Activity,
  Mail,
  Settings,
  Palette,
  BadgeDollarSign,
  Users,
  Route,
  Webhook,
  KeyRound,
  Bot,
  ShieldCheck,
  ShieldAlert,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { useLanguage } from "./language-provider";
import type { TranslationKey } from "@/lib/i18n/types";
import type { NavLink } from "./components-nav-types";
import { useCurrentUser } from "@/hooks/use-current-user";
import { NavItem } from "./components-nav";
import { NavSectionHeader, useSectionOpen } from "./nav-section-header";
import { SidebarFooter } from "./sidebar-footer";
import { SidebarHeader } from "./sidebar-header";
import { SidebarScaffold } from "./sidebar-scaffold";
import { useSidebar } from "./sidebar-state";

type AdminLinkPermission = "primary" | "domains" | "users";

type AdminNavLink = {
  href: string;
  labelKey?: TranslationKey;
  labelOwner?: string;
  labelCompany?: string;
  icon: typeof Settings;
  permission?: AdminLinkPermission;
};

type AdminNavSectionDef = {
  id: string;
  labelOwner: string;
  labelCompany: string;
  links: AdminNavLink[];
};

const navSections: AdminNavSectionDef[] = [
  {
    id: "Overview",
    labelOwner: "Control Center",
    labelCompany: "Console",
    links: [
      {
        href: "/admin",
        labelOwner: "Platform Dashboard",
        labelCompany: "Admin Console",
        icon: Settings,
      },
    ],
  },
  {
    id: "Directory",
    labelOwner: "Directory & Tenants",
    labelCompany: "Organization Directory",
    links: [
      {
        href: "/accounts",
        labelOwner: "Organizations & Users",
        labelCompany: "Users & Directory",
        icon: Users,
      },
      {
        href: "/mailboxes",
        labelOwner: "All System Mailboxes",
        labelCompany: "Mailboxes & Aliases",
        icon: Mail,
      },
      {
        href: "/groups",
        labelOwner: "Shared Groups & Lists",
        labelCompany: "Groups & Shared Inboxes",
        icon: Users,
      },
      {
        href: "/domains",
        labelOwner: "Global Domains & DNS",
        labelCompany: "Company Domains",
        icon: Globe2,
        permission: "domains",
      },
    ],
  },
  {
    id: "Security",
    labelOwner: "Security & Deliverability",
    labelCompany: "Security & Compliance",
    links: [
      {
        href: "/security",
        labelOwner: "2FA, Passkeys & MFA",
        labelCompany: "2FA, Passkeys & MFA",
        icon: KeyRound,
      },
      {
        href: "/compliance",
        labelOwner: "Compliance & Vault",
        labelCompany: "Compliance & Retention",
        icon: ShieldCheck,
      },
      {
        href: "/spam-filter",
        labelOwner: "Spam & Security Engine",
        labelCompany: "Anti-Spam & Protection",
        icon: ShieldCheck,
      },
      {
        href: "/deliverability",
        labelOwner: "Deliverability & DMARC",
        labelCompany: "Deliverability & Health",
        icon: ShieldAlert,
        permission: "domains",
      },
      {
        href: "/routing",
        labelOwner: "Routing & Forwarding",
        labelCompany: "Routing & Forwarding",
        icon: Route,
        permission: "domains",
      },
      {
        href: "/activity",
        labelOwner: "Platform Audit Logs",
        labelCompany: "Audit & Sign-in Activity",
        icon: Activity,
      },
    ],
  },
  {
    id: "Integrations",
    labelOwner: "Integrations & Automation",
    labelCompany: "Integrations & Automation",
    links: [
      {
        href: "/api-keys",
        labelOwner: "API Keys & Integrations",
        labelCompany: "API Keys & Integrations",
        icon: KeyRound,
      },
      {
        href: "/webhooks",
        labelOwner: "Platform Webhooks",
        labelCompany: "Webhooks",
        icon: Webhook,
      },
      {
        href: "/agent",
        labelOwner: "AI Assistant & Rules",
        icon: Bot,
        permission: "primary",
      },
    ],
  },
  {
    id: "Configuration",
    labelOwner: "Platform System",
    labelCompany: "Domain Configuration",
    links: [
      {
        href: "/branding",
        labelOwner: "White-Label Branding",
        icon: Palette,
        permission: "primary",
      },
      {
        href: "/general",
        labelOwner: "Platform Settings",
        labelCompany: "Domain Settings",
        icon: Settings,
      },
      {
        href: "/migration",
        labelOwner: "Migration & Mail Clients",
        labelCompany: "Migration & Mail Clients",
        icon: Mail,
      },
      {
        href: "/backups",
        labelOwner: "Disaster Recovery & Backups",
        icon: DatabaseBackup,
        permission: "primary",
      },
    ],
  },
  {
    id: "Billing",
    labelOwner: "Monetization & Plans",
    labelCompany: "Billing & Subscription",
    links: [
      {
        href: "/licenses",
        labelOwner: "Client Subscriptions & Revenue",
        labelCompany: "Subscription & Seats",
        icon: BadgeDollarSign,
      },
    ],
  },
];

function AdminSection({ id, label, links, showDivider, minimal }: { id?: string; label?: string; links: NavLink[]; showDivider: boolean; minimal: boolean }) {
  const [open, toggle] = useSectionOpen(`mailflare:nav:admin-section-open:${id ?? ""}`);
  // Unlabelled sections have nothing to toggle; the icon rail always shows everything.
  const expanded = minimal || !label || open;
  return (
    <section>
      {showDivider && <hr className="mx-6 mb-3 border-neutral-200/70" />}
      {!minimal && label && <NavSectionHeader label={label} open={open} onToggle={toggle} />}
      {expanded && (
        <div className="space-y-px">
          {links.map((link) => (
            <NavItem link={link} key={link.href} />
          ))}
        </div>
      )}
    </section>
  );
}

export function AdminNav({ className }: { className?: string }) {
  const { t } = useLanguage();
  const { minimal } = useSidebar();
  const user = useCurrentUser();
  const isOwner = !!user?.isPrimaryAdmin;

  function canSee(link: AdminNavLink): boolean {
    if (!link.permission) return true;
    if (!user) return false;
    if (link.permission === "primary") return user.isPrimaryAdmin;
    if (link.permission === "domains") return user.isPrimaryAdmin || user.canManageDomains;
    return user.isPrimaryAdmin || user.canManageUsers;
  }

  return (
    <SidebarScaffold className={className} header={<SidebarHeader href="/inbox" label={isOwner ? "Platform Console" : "Admin Console"} />} footer={<SidebarFooter />}>
      <div className={cn("space-y-4", minimal && "space-y-2 pl-1")}>
        {navSections.map((section, sectionIndex) => {
          const links = section.links.filter(canSee).map((link): NavLink => ({
            href: link.href,
            icon: link.icon,
            label: isOwner ? link.labelOwner : link.labelCompany,
          }));
          if (links.length === 0) return null;

          const sectionLabel = isOwner ? section.labelOwner : section.labelCompany;

          return (
            <AdminSection
              key={section.id}
              id={section.id}
              label={section.id === "Overview" ? undefined : sectionLabel}
              links={links}
              showDivider={minimal && sectionIndex > 0}
              minimal={minimal}
            />
          );
        })}
      </div>
    </SidebarScaffold>
  );
}
