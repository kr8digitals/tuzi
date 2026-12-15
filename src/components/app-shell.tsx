import { Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { BarChart3, BookOpen, Globe, Home, MessageCircle, Mic, Settings, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

import { Mascot } from "@/components/mascot";
import { canUse } from "@/lib/access";
import { brand } from "@/lib/brand";
import { accessQuery, profileQuery } from "@/lib/data";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/dashboard", label: "Home", icon: Home },
  { to: "/tutor", label: "Tutor", icon: MessageCircle },
  { to: "/library", label: "Library", icon: BookOpen },
  { to: "/analytics", label: "Progress", icon: BarChart3 },
  { to: "/record", label: "Record", icon: Mic },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

const NETWORK_NAV = { to: "/network", label: "Network", icon: Globe } as const;

// Signed-in frame: side rail on wide screens, bottom bar on phones.
export function AppShell({ children, flush = false }: { children: ReactNode; flush?: boolean }) {
  const { data: profile } = useSuspenseQuery(profileQuery);
  const { data: access } = useQuery(accessQuery);
  const showNetwork = Boolean(access && (access.is_admin || canUse(access, "mother_agent")));
  const navItems = showNetwork ? [...NAV.slice(0, 4), NETWORK_NAV, NAV[4]] : [...NAV];
  const mobileCols =
    navItems.length >= 7 ? "grid-cols-7" : navItems.length === 6 ? "grid-cols-6" : "grid-cols-5";
  return (
    <div className="min-h-dvh bg-background md:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r-2 border-border bg-sidebar p-4 md:flex">
        <Link to="/dashboard" className="mb-6 flex items-center gap-2 px-2">
          <Mascot color={profile.agent_avatar} className="size-10" />
          <span className="font-display text-2xl font-extrabold">{brand.name}</span>
        </Link>
        <nav className="flex flex-col gap-1" aria-label="Main">
          {navItems.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="flex items-center gap-3 rounded-2xl border-2 border-transparent px-3 py-2.5 font-bold text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              activeProps={{
                className: "border-primary/30 bg-secondary text-secondary-foreground",
              }}
            >
              <Icon className="size-5" />
              {label}
            </Link>
          ))}
          {access?.is_admin ? (
            <Link
              to="/admin"
              className="flex items-center gap-3 rounded-2xl border-2 border-transparent px-3 py-2.5 font-bold text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <ShieldCheck className="size-5" />
              Admin
            </Link>
          ) : null}
        </nav>
        <div className="mt-auto rounded-2xl bg-muted p-3 text-sm">
          <p className="font-bold">{profile.agent_name || brand.defaultAgentName}</p>
          <p className="text-muted-foreground">Your tutor · {profile.xp} XP</p>
        </div>
      </aside>
      <main
        className={cn(flush ? "" : "mx-auto w-full max-w-4xl px-4 pt-6 pb-28 md:px-8 md:pb-12")}
      >
        {children}
      </main>
      <nav
        aria-label="Main"
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 grid border-t-2 border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden",
          mobileCols,
        )}
      >
        {navItems.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="flex flex-col items-center gap-0.5 py-2 text-xs font-bold text-muted-foreground"
            activeProps={{ className: "text-primary" }}
          >
            <Icon className="size-5" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
