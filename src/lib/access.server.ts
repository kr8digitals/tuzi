import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { hasAccess, parseAccess, type Access } from "@/lib/access";

export const NOT_ACTIVE = "Activate your tutor to keep learning.";
export const NOT_IN_PLAN = "Your plan does not include this yet.";

// The signed-in student's access as the database sees it, or null when it cannot be read.
export async function callerAccess(supabase: SupabaseClient<Database>): Promise<Access | null> {
  const { data, error } = await supabase.rpc("my_access");
  if (error) {
    console.error("my_access failed", error);
    return null;
  }
  return parseAccess(data);
}

// Server-side check that the signed-in student holds a tester seat or a paid period.
export async function callerHasAccess(supabase: SupabaseClient<Database>): Promise<boolean> {
  const access = await callerAccess(supabase);
  return access !== null && hasAccess(access);
}

// Server-side check that the student's plan includes a feature and that the feature is switched on.
export async function callerCan(supabase: SupabaseClient<Database>, feature: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("has_feature", { _key: feature });
  if (error) {
    console.error("has_feature failed", error);
    return false;
  }
  return data === true;
}
