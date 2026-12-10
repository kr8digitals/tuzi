import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { hasAccess, parseAccess } from "@/lib/access";

export const NOT_ACTIVE = "Activate your tutor to keep learning.";

// Server-side check that the signed-in student holds a tester seat or a paid period.
export async function callerHasAccess(supabase: SupabaseClient<Database>): Promise<boolean> {
  const { data, error } = await supabase.rpc("my_access");
  if (error) {
    console.error("my_access failed", error);
    return false;
  }
  return hasAccess(parseAccess(data));
}
