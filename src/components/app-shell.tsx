import { Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { BookOpen, Home, MessageCircle, Mic, Settings, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

import { Mascot } from "@/components/mascot";
import { brand } from "@/lib/brand";
import { accessQuery, profileQuery } from "@/lib/data";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/dashboard", label: "Home", icon: Home },
  { to: "/tutor", label: "Tutor", icon: MessageCircle },
  { to: "/library", label: "Library", icon: BookOpen },
  { to: "/record", label: "Record", icon: Mic },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

// Signed-in frame: side rail on wide screens, bottom bar on phones.
export function AppShell({ children, flush = false }: { children: ReactNode; flush?: boolean }) {
  const { data: profile } = useSuspenseQuery(profileQuery);
  const { data: access } = useQuery(accessQuery);
  return (
    <div className="min-h-dvh bg-background md:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r-2 border-border bg-sidebar p-4 md:flex">
        <Link to="/dashboard" className="mb-6 flex items-center gap-2 px-2">
          <Mascot color={profile.agent_avatar} className="size-10" />
          <span className="font-display text-2xl font-extrabold">{brand.name}</span>
        </Link>
        <nav className="flex flex-col gap-1" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="flex items-center gap-3 rounded-2xl border-2 border-transparent px-3 py-2.5 font-bold text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              activeProps={{ className: "border-primary/30 bg-secondary text-secondary-foreground" }}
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
      <main className={cn(flush ? "" : "mx-auto w-full max-w-4xl px-4 pt-6 pb-28 md:px-8 md:pb-12")}>
        {children}
      </main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t-2 border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {NAV.map(({ to, label, icon: Icon }) => (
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
