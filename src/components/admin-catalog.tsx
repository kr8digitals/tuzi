import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { formatNaira } from "@/lib/brand";
import { adminCatalogQuery, pricingQuery } from "@/lib/data";

type PlanDraft = {
  id: string;
  name: string;
  positioning: string;
  price: string;
  launch_price: string;
  storage_gb: string;
  badge: string;
};

function toDraft(plan: {
  id: string;
  name: string;
  positioning: string;
  price: number;
  launch_price: number;
  storage_gb: number;
  badge: string;
}): PlanDraft {
  return {
    id: plan.id,
    name: plan.name,
    positioning: plan.positioning,
    price: String(plan.price),
    launch_price: String(plan.launch_price),
    storage_gb: String(plan.storage_gb),
    badge: plan.badge,
  };
}

export function AdminCatalog() {
  const queryClient = useQueryClient();
  const catalog = useQuery(adminCatalogQuery);
  const [drafts, setDrafts] = useState<Record<string, PlanDraft>>({});

  useEffect(() => {
    if (!catalog.data) return;
    setDrafts((prev) => {
      const next = { ...prev };
      for (const plan of catalog.data.plans) {
        if (!next[plan.id]) next[plan.id] = toDraft(plan);
      }
      return next;
    });
  }, [catalog.data]);

  const savePlan = useMutation({
    mutationFn: async (planId: string) => {
      const draft = drafts[planId];
      if (!draft) throw new Error("Plan not found.");
      const price = Number.parseInt(draft.price, 10);
      const launch = Number.parseInt(draft.launch_price, 10);
      const storage = Number.parseInt(draft.storage_gb, 10);
      if (!Number.isFinite(price) || price < 0) throw new Error("Enter a valid price.");
      if (!Number.isFinite(launch) || launch < 0) throw new Error("Enter a valid launch price.");
      if (!Number.isFinite(storage) || storage < 0)
        throw new Error("Enter a valid storage amount.");
      if (!draft.name.trim()) throw new Error("Plan name is required.");
      const { error } = await supabase.rpc("admin_update_plan", {
        _id: planId,
        _name: draft.name.trim(),
        _positioning: draft.positioning.trim(),
        _price: price,
        _launch_price: launch,
        _storage_gb: storage,
        _badge: draft.badge.trim(),
      });
      if (error) throw error;
    },
    onSuccess: async (_data, planId) => {
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[planId];
        return next;
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminCatalogQuery.queryKey }),
        queryClient.invalidateQueries({ queryKey: pricingQuery.queryKey }),
      ]);
      toast.success("Plan saved");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Could not save plan."),
  });

  const saveFeature = useMutation({
    mutationFn: async (input: { key: string; live: boolean; min_plan: string }) => {
      const { error } = await supabase.rpc("admin_update_feature", {
        _key: input.key,
        _live: input.live,
        _min_plan: input.min_plan,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminCatalogQuery.queryKey }),
        queryClient.invalidateQueries({ queryKey: pricingQuery.queryKey }),
      ]);
      toast.success("Feature updated");
    },
    onError: () => toast.error("Could not update feature."),
  });

  if (catalog.isLoading) {
    return <div className="card-pop p-8 text-center text-muted-foreground">Loading catalog…</div>;
  }
  if (catalog.isError || !catalog.data) {
    return (
      <div className="card-pop p-8 text-center">
        <p className="font-bold">The catalog could not be loaded.</p>
        <Button
          variant="outline"
          className="mt-4 rounded-2xl border-2 font-bold"
          onClick={() => void catalog.refetch()}
        >
          Try again
        </Button>
      </div>
    );
  }

  const plans = catalog.data.plans;
  const features = catalog.data.features;

  function setDraft(planId: string, key: keyof PlanDraft, value: string) {
    const plan = plans.find((p) => p.id === planId);
    if (!plan) return;
    setDrafts((prev) => ({
      ...prev,
      [planId]: { ...(prev[planId] ?? toDraft(plan)), [key]: value },
    }));
  }

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold">Plans & pricing</h2>
          <p className="text-sm text-muted-foreground">
            Edit what students see. Changes apply to the pricing page and new quotes.
          </p>
        </div>
        <div className="grid gap-4">
          {plans.map((plan) => {
            const draft = drafts[plan.id] ?? toDraft(plan);
            return (
              <div key={plan.id} className="card-pop p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-primary">{plan.id}</p>
                    <h3 className="text-lg font-extrabold">{plan.name}</h3>
                  </div>
                  <div className="text-sm text-muted-foreground">
                    Regular {formatNaira(plan.price)} · Launch {formatNaira(plan.launch_price)}
                  </div>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor={`${plan.id}-name`}>Name</Label>
                    <Input
                      id={`${plan.id}-name`}
                      value={draft.name}
                      onChange={(e) => setDraft(plan.id, "name", e.target.value)}
                      className="h-11 rounded-2xl border-2"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`${plan.id}-badge`}>Badge</Label>
                    <Input
                      id={`${plan.id}-badge`}
                      value={draft.badge}
                      onChange={(e) => setDraft(plan.id, "badge", e.target.value)}
                      placeholder="e.g. Most chosen"
                      className="h-11 rounded-2xl border-2"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                    <Label htmlFor={`${plan.id}-positioning`}>Positioning</Label>
                    <Input
                      id={`${plan.id}-positioning`}
                      value={draft.positioning}
                      onChange={(e) => setDraft(plan.id, "positioning", e.target.value)}
                      className="h-11 rounded-2xl border-2"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`${plan.id}-price`}>Regular price (₦)</Label>
                    <Input
                      id={`${plan.id}-price`}
                      type="number"
                      min={0}
                      value={draft.price}
                      onChange={(e) => setDraft(plan.id, "price", e.target.value)}
                      className="h-11 rounded-2xl border-2"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`${plan.id}-launch`}>Launch price (₦)</Label>
                    <Input
                      id={`${plan.id}-launch`}
                      type="number"
                      min={0}
                      value={draft.launch_price}
                      onChange={(e) => setDraft(plan.id, "launch_price", e.target.value)}
                      className="h-11 rounded-2xl border-2"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`${plan.id}-storage`}>Storage (GB)</Label>
                    <Input
                      id={`${plan.id}-storage`}
                      type="number"
                      min={0}
                      value={draft.storage_gb}
                      onChange={(e) => setDraft(plan.id, "storage_gb", e.target.value)}
                      className="h-11 rounded-2xl border-2"
                    />
                  </div>
                </div>
                <div className="mt-4 flex gap-2">
                  <Button
                    variant="chunky"
                    onClick={() => savePlan.mutate(plan.id)}
                    disabled={savePlan.isPending}
                  >
                    {savePlan.isPending ? "Saving…" : "Save plan"}
                  </Button>
                  <Button
                    variant="outline"
                    className="rounded-2xl border-2 font-bold"
                    onClick={() => setDrafts((prev) => ({ ...prev, [plan.id]: toDraft(plan) }))}
                    disabled={savePlan.isPending}
                  >
                    Reset
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold">Features</h2>
          <p className="text-sm text-muted-foreground">
            Control which plan includes a feature and whether it is live.
          </p>
        </div>
        <div className="card-pop overflow-x-auto">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="border-b-2 border-border text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-bold">Feature</th>
                <th className="px-4 py-3 font-bold">Min plan</th>
                <th className="px-4 py-3 font-bold">Live</th>
                <th className="px-4 py-3 font-bold">Note</th>
              </tr>
            </thead>
            <tbody>
              {features.map((feature) => (
                <tr key={feature.key} className="border-b border-border align-top last:border-0">
                  <td className="px-4 py-3">
                    <p className="font-bold">{feature.label}</p>
                    <p className="text-xs text-muted-foreground">{feature.key}</p>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Minimum plan for ${feature.label}`}
                      value={feature.min_plan}
                      onChange={(e) =>
                        saveFeature.mutate({
                          key: feature.key,
                          live: feature.live,
                          min_plan: e.target.value,
                        })
                      }
                      className="h-10 rounded-xl border-2 border-border bg-background px-3 font-medium"
                      disabled={saveFeature.isPending}
                    >
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={feature.live}
                        disabled={saveFeature.isPending}
                        onCheckedChange={(checked) =>
                          saveFeature.mutate({
                            key: feature.key,
                            live: checked,
                            min_plan: feature.min_plan,
                          })
                        }
                        aria-label={`Set ${feature.label} live`}
                      />
                      <span className="text-muted-foreground">
                        {feature.live ? "Live" : "Soon"}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{feature.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
