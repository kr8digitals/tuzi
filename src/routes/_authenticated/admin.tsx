import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AdminAudit } from "@/components/admin-audit";
import { AdminCatalog } from "@/components/admin-catalog";
import { AdminFunnel } from "@/components/admin-funnel";
import { AdminMotherAgent } from "@/components/admin-mother-agent";
import { ConfirmButton } from "@/components/confirm-button";
import { Mascot } from "@/components/mascot";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { brand, formatNaira } from "@/lib/brand";
import {
  accessQuery,
  adminAuditQuery,
  adminCatalogQuery,
  adminNetworkQuery,
  adminOverviewQuery,
  adminStudentsQuery,
  pricingQuery,
} from "@/lib/data";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [{ title: `Admin — ${brand.name}` }, { name: "robots", content: "noindex" }],
  }),
  loader: async ({ context: { queryClient } }) => {
    const access = await queryClient.fetchQuery(accessQuery);
    if (!access.is_admin) throw redirect({ to: "/dashboard" });
    await Promise.all([
      queryClient.ensureQueryData(adminOverviewQuery),
      queryClient.ensureQueryData(adminStudentsQuery),
    ]);
  },
  component: Admin,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type Action = "tester_on" | "tester_off" | "add_month" | "end_paid";

const day = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString("en-NG", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

function Admin() {
  const queryClient = useQueryClient();
  const { data: overview } = useSuspenseQuery(adminOverviewQuery);
  const { data: students } = useSuspenseQuery(adminStudentsQuery);
  const [tab, setTab] = useState<
    "overview" | "students" | "mother" | "catalog" | "funnel" | "audit"
  >("overview");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "waiting" | "testers" | "paid">("all");
  const [seats, setSeats] = useState(String(overview.tester_seats));
  const motherEnabled = tab === "mother";
  const catalogQuery = useQuery({
    ...adminCatalogQuery,
    enabled: motherEnabled || tab === "catalog",
  });
  const auditQuery = useQuery({ ...adminAuditQuery, enabled: motherEnabled || tab === "audit" });
  const networkQuery = useQuery({ ...adminNetworkQuery, enabled: motherEnabled });
  const record: Record<string, unknown> = overview;
  const n = (key: string) => {
    const value = record[key];
    return typeof value === "number" ? value : 0;
  };
  const c = overview.campaign;
  const now = Date.now();

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin"] }),
      queryClient.invalidateQueries({ queryKey: pricingQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: accessQuery.queryKey }),
    ]);

  const setAccess = useMutation({
    mutationFn: async (input: { userId: string; action: Action }) => {
      const { error } = await supabase.rpc("admin_manage_access", {
        _user_id: input.userId,
        _action: input.action,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Updated");
    },
    onError: () => toast.error("That change could not be saved."),
  });

  const saveSettings = useMutation({
    mutationFn: async () => {
      const count = Number.parseInt(seats, 10);
      if (!Number.isFinite(count) || count < 0) throw new Error("Enter a number of seats.");
      const { error } = await supabase.rpc("admin_save_settings", {
        _tester_seats: count,
        _upgrade_cooldown_days: overview.upgrade_cooldown_days || 7,
        _upgrade_tips_enabled: overview.upgrade_tips_enabled,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Launch settings saved");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save."),
  });

  const campaign = useMutation({
    mutationFn: async (action: "activate" | "end") => {
      const { error } = await supabase.rpc("admin_campaign", { _action: action });
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Launch offer updated");
    },
    onError: () => toast.error("The launch offer could not be changed."),
  });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const paid = s.paid_until !== null && new Date(s.paid_until).getTime() > now;
      if (filter === "testers" && !s.is_tester) return false;
      if (filter === "paid" && !paid) return false;
      if (filter === "waiting" && (s.is_tester || paid || !s.onboarded)) return false;
      if (!q) return true;
      return [s.email, s.preferred_name, s.institution, s.department, s.agent_name]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [students, search, filter, now]);

  const stats: [string, string, string][] = [
    ["Students", String(n("students")), `${n("new_this_week")} new this week`],
    ["Tutors created", String(n("tutors_created")), "finished setup"],
    ["Active this week", String(n("active_this_week")), "studied in the last 7 days"],
    ["Paying", String(n("paying")), `${formatNaira(n("revenue_30d"))} recorded in 30 days`],
    ["Waiting to activate", String(n("awaiting_activation")), "tutor ready, not paid"],
    ["Free testers", `${n("testers")} / ${n("tester_seats")}`, "seats taken"],
    ["Universities", String(n("universities")), "named by students"],
    ["Lectures", String(n("lectures")), `${Math.round(n("recorded_minutes"))} min recorded`],
    [
      "Quizzes taken",
      String(n("quizzes_taken")),
      n("quizzes_taken") ? `${n("quiz_average")}% average` : "no scores yet",
    ],
    ["Questions to tutors", String(n("tutor_messages")), "chat messages from students"],
  ];

  function submit(event: FormEvent) {
    event.preventDefault();
    saveSettings.mutate();
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Mascot className="size-11" />
          <div>
            <h1 className="text-2xl font-extrabold md:text-3xl">{brand.name} admin</h1>
            <p className="text-sm text-muted-foreground">Students, access and launch settings</p>
          </div>
        </div>
        <Button asChild variant="outline" className="rounded-2xl border-2 font-bold">
          <Link to="/dashboard">Back to app</Link>
        </Button>
      </header>

      <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="Admin sections">
        {(
          [
            ["overview", "Overview"],
            ["students", "Students"],
            ["mother", "Mother Agent"],
            ["catalog", "Catalog"],
            ["funnel", "Funnel"],
            ["audit", "Audit"],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={tab === value ? "default" : "outline"}
            className="rounded-xl font-bold"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      {tab === "overview" ? (
        <>
          <section aria-label="Overview" className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5">
            {stats.map(([label, value, note]) => (
              <div key={label} className="card-pop p-4">
                <p className="text-sm font-bold text-muted-foreground">{label}</p>
                <p className="mt-1 font-display text-3xl font-extrabold">{value}</p>
                <p className="text-xs text-muted-foreground">{note}</p>
              </div>
            ))}
          </section>

          <form onSubmit={submit} className="card-pop mt-6 space-y-4 p-5">
            <h2 className="text-xl font-bold">Launch settings</h2>
            <div className="grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)_auto] sm:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="seats">Free tester seats</Label>
                <Input
                  id="seats"
                  type="number"
                  min={0}
                  value={seats}
                  onChange={(e) => setSeats(e.target.value)}
                  className="h-11 rounded-2xl border-2"
                />
              </div>
              <div />
              <Button type="submit" variant="chunky" disabled={saveSettings.isPending}>
                {saveSettings.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
            <div className="grid gap-3 rounded-2xl bg-muted p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0">
                <p className="font-bold">
                  {c.active
                    ? "The launch offer is running"
                    : c.started_at
                      ? "The launch offer has ended"
                      : "The launch offer has not started"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {c.active && c.ends_at
                    ? `It ends ${new Date(c.ends_at).toLocaleString("en-NG")} and prices then return to normal by themselves. ${c.subscriptions} launch subscriptions so far.`
                    : `Starting it gives every plan its launch price for ${c.hours} hours (${c.hours / 24} days). The countdown begins only when you press Start.`}
                </p>
              </div>
              {c.active ? (
                <ConfirmButton
                  trigger={
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-2xl border-2 font-bold"
                    >
                      End now
                    </Button>
                  }
                  title="End the launch offer now?"
                  description="All prices return to the regular prices straight away."
                  confirmLabel="End offer"
                  onConfirm={() => campaign.mutate("end")}
                />
              ) : (
                <ConfirmButton
                  trigger={
                    <Button type="button" variant="chunky" disabled={campaign.isPending}>
                      Start launch offer
                    </Button>
                  }
                  title="Start the launch offer now?"
                  description={`Every visitor sees the launch prices and a ${c.hours}-hour countdown from this moment.`}
                  confirmLabel="Start"
                  onConfirm={() => campaign.mutate("activate")}
                />
              )}
            </div>
          </form>
        </>
      ) : null}

      {tab === "students" ? (
        <>
          <section className="mt-6">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="mr-auto text-xl font-bold">Students ({rows.length})</h2>
              <div className="flex flex-wrap gap-1" role="group" aria-label="Filter students">
                {(
                  [
                    ["all", "All"],
                    ["waiting", "Waiting to activate"],
                    ["testers", "Testers"],
                    ["paid", "Paid"],
                  ] as const
                ).map(([value, label]) => (
                  <Button
                    key={value}
                    type="button"
                    size="sm"
                    variant={filter === value ? "default" : "outline"}
                    className="rounded-xl font-bold"
                    aria-pressed={filter === value}
                    onClick={() => setFilter(value)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              <Input
                aria-label="Search students"
                placeholder="Search name, email, university"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-10 w-full rounded-2xl border-2 sm:w-64"
              />
            </div>

            {rows.length === 0 ? (
              <p className="card-pop mt-4 p-6 text-center text-muted-foreground">
                {students.length === 0 ? "No students have signed up yet." : "No students match."}
              </p>
            ) : (
              <div className="card-pop mt-4 overflow-x-auto">
                <table className="w-full min-w-[56rem] text-left text-sm">
                  <thead className="border-b-2 border-border text-muted-foreground">
                    <tr>
                      {["Student", "Studies", "Tutor", "Joined", "Activity", "Access", ""].map(
                        (h) => (
                          <th key={h} className="px-4 py-3 font-bold">
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((s) => {
                      const paid = s.paid_until !== null && new Date(s.paid_until).getTime() > now;
                      const act = (action: Action) => setAccess.mutate({ userId: s.id, action });
                      return (
                        <tr key={s.id} className="border-b border-border align-top last:border-0">
                          <td className="px-4 py-3">
                            <p className="font-bold">{s.preferred_name || "—"}</p>
                            <p className="text-muted-foreground">{s.email}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p>{s.institution || "—"}</p>
                            <p className="text-muted-foreground">
                              {[s.department, s.level].filter(Boolean).join(" · ")}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            {s.onboarded ? s.agent_name || "—" : "Not created"}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">{day(s.joined_at)}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <p>
                              {s.lectures} lectures · {s.quizzes_taken} quizzes · {s.tutor_messages}{" "}
                              chats
                            </p>
                            <p className="text-muted-foreground">
                              Last active {day(s.last_active)}
                            </p>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {s.is_tester ? (
                              <span className="rounded-full bg-sun px-2 py-0.5 font-bold text-sun-foreground">
                                Free tester
                              </span>
                            ) : paid ? (
                              <span className="rounded-full bg-primary px-2 py-0.5 font-bold text-primary-foreground">
                                Paid to {day(s.paid_until)}
                              </span>
                            ) : (
                              <span className="rounded-full bg-muted px-2 py-0.5 font-bold">
                                Not active
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap justify-end gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                className="rounded-xl"
                                disabled={setAccess.isPending}
                                onClick={() => act("add_month")}
                              >
                                Add paid month
                              </Button>
                              {paid ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="rounded-xl"
                                  disabled={setAccess.isPending}
                                  onClick={() => act("end_paid")}
                                >
                                  End paid access
                                </Button>
                              ) : null}
                              <Button
                                size="sm"
                                variant="ghost"
                                className="rounded-xl"
                                disabled={setAccess.isPending}
                                onClick={() => act(s.is_tester ? "tester_off" : "tester_on")}
                              >
                                {s.is_tester ? "Remove tester seat" : "Make tester"}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}

      {tab === "mother" ? (
        <div className="mt-6">
          <AdminMotherAgent
            overview={overview}
            students={students}
            catalog={catalogQuery.data ?? null}
            audit={auditQuery.data ?? []}
            networkRows={networkQuery.data ?? []}
          />
        </div>
      ) : null}

      {tab === "catalog" ? (
        <div className="mt-6">
          <AdminCatalog />
        </div>
      ) : null}

      {tab === "funnel" ? (
        <div className="mt-6">
          <AdminFunnel overview={overview} />
        </div>
      ) : null}

      {tab === "audit" ? (
        <div className="mt-6">
          <AdminAudit />
        </div>
      ) : null}
    </div>
  );
}
