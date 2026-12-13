import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { describeAction } from "@/lib/admin";
import { adminAuditQuery } from "@/lib/data";

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
}

function detailsText(details: Record<string, unknown>) {
  const entries = Object.entries(details).filter(
    ([, v]) => v !== null && v !== undefined && v !== "",
  );
  if (entries.length === 0) return "—";
  return entries
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(" · ");
}

export function AdminAudit() {
  const audit = useQuery(adminAuditQuery);

  if (audit.isLoading) {
    return <div className="card-pop p-8 text-center text-muted-foreground">Loading audit log…</div>;
  }
  if (audit.isError || !audit.data) {
    return (
      <div className="card-pop p-8 text-center">
        <p className="font-bold">The audit log could not be loaded.</p>
        <Button
          variant="outline"
          className="mt-4 rounded-2xl border-2 font-bold"
          onClick={() => void audit.refetch()}
        >
          Try again
        </Button>
      </div>
    );
  }

  if (audit.data.length === 0) {
    return (
      <div className="card-pop p-8 text-center">
        <p className="font-bold">No admin actions recorded yet.</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Changes to plans, campaigns, access and settings will appear here.
        </p>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">Audit log</h2>
        <p className="text-sm text-muted-foreground">A record of admin actions. Newest first.</p>
      </div>
      <div className="card-pop overflow-x-auto">
        <table className="w-full min-w-[52rem] text-left text-sm">
          <thead className="border-b-2 border-border text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-bold">When</th>
              <th className="px-4 py-3 font-bold">Admin</th>
              <th className="px-4 py-3 font-bold">Action</th>
              <th className="px-4 py-3 font-bold">Details</th>
            </tr>
          </thead>
          <tbody>
            {audit.data.map((entry) => (
              <tr key={entry.id} className="border-b border-border align-top last:border-0">
                <td className="px-4 py-3 whitespace-nowrap">{formatWhen(entry.created_at)}</td>
                <td className="px-4 py-3">{entry.actor_email || "—"}</td>
                <td className="px-4 py-3 font-medium">{describeAction(entry.action)}</td>
                <td className="px-4 py-3 text-muted-foreground">{detailsText(entry.details)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
