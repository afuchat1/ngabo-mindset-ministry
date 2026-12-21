import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { financeEntrySchema, type FinanceEntry } from "./finance";

const teamRoles = ["admin", "staff", "support"] as const;
type TeamRole = (typeof teamRoles)[number];

type TeamContext = { supabase: SupabaseClient<Database>; userId: string };

// The finance tracker belongs to the ministry team: administrators, staff and
// support share one ledger, and the database policies enforce the same rules.
async function requireTeam(context: TeamContext): Promise<TeamRole> {
  for (const role of teamRoles) {
    const { data, error } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: role,
    });
    if (error) throw new Error("Could not verify team access.");
    if (data === true) return role;
  }
  throw new Error("Team access required.");
}

// Team members may have a member profile or only an email; both name the entry.
async function recordedByName(context: TeamContext, email: string) {
  const profile = await context.supabase
    .from("member_profiles")
    .select("first_name,last_name")
    .eq("user_id", context.userId)
    .maybeSingle();
  const name = `${profile.data?.first_name ?? ""} ${profile.data?.last_name ?? ""}`.trim();
  return (name || email || "Team member").slice(0, 160);
}

export type FinanceLedger = {
  entries: FinanceEntry[];
  viewerId: string;
  isAdmin: boolean;
};

export const getFinanceLedger = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<FinanceLedger> => {
    const role = await requireTeam(context);
    const result = await context.supabase
      .from("finance_entries")
      .select("*")
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(2000);
    if (result.error) throw new Error("Could not load the finance records.");
    return {
      entries: result.data as FinanceEntry[],
      viewerId: context.userId,
      isAdmin: role === "admin",
    };
  });

export const saveFinanceEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => financeEntrySchema.parse(input))
  .handler(async ({ data, context }) => {
    const role = await requireTeam(context);
    const { id, ...values } = data;

    if (!id) {
      const email = typeof context.claims?.email === "string" ? context.claims.email : "";
      const result = await context.supabase
        .from("finance_entries")
        .insert({
          ...values,
          created_by: context.userId,
          created_by_name: await recordedByName(context, email),
        })
        .select("id")
        .single();
      if (result.error) throw new Error("Could not save the entry. Please try again.");
      return { id: result.data.id };
    }

    const existing = await context.supabase
      .from("finance_entries")
      .select("created_by")
      .eq("id", id)
      .maybeSingle();
    if (existing.error) throw new Error("Could not load that entry.");
    if (!existing.data) throw new Error("That entry no longer exists.");
    if (role !== "admin" && existing.data.created_by !== context.userId) {
      throw new Error("Only administrators can edit an entry someone else recorded.");
    }
    const result = await context.supabase
      .from("finance_entries")
      .update(values)
      .eq("id", id)
      .select("id")
      .single();
    if (result.error) throw new Error("Could not save the entry. Please try again.");
    return { id: result.data.id };
  });

export const deleteFinanceEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const role = await requireTeam(context);
    if (role !== "admin") throw new Error("Only administrators can remove a finance entry.");
    const result = await context.supabase.from("finance_entries").delete().eq("id", data.id);
    if (result.error) throw new Error("Could not remove the entry. Please try again.");
    return { removed: true };
  });
