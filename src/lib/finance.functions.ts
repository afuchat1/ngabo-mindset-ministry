import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  financeEntrySchema,
  savingsGoalSchema,
  type FinanceEntry,
  type SavingsGoal,
} from "./finance";
import {
  financeSummaryEmail,
  monthKey,
  monthStartDate,
  nextMonthKey,
  previousMonthKey,
  summarizeMonth,
  type FinanceMonthSummary,
  type FinanceSummaryEmail,
} from "./finance-summary";
import { sendPlatformEmail } from "./platform-email";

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

async function requireAdmin(context: TeamContext): Promise<TeamRole> {
  const role = await requireTeam(context);
  if (role !== "admin") throw new Error("Administrator access required.");
  return role;
}

export type FinanceLedger = {
  entries: FinanceEntry[];
  goal: SavingsGoal | null;
  viewerId: string;
  isAdmin: boolean;
};

export const getFinanceLedger = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<FinanceLedger> => {
    const role = await requireTeam(context);
    // The savings goal rides along with the ledger, so the page needs one request.
    const [result, goal] = await Promise.all([
      context.supabase
        .from("finance_entries")
        .select("*")
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(2000),
      context.supabase.from("finance_savings_goal").select("*").maybeSingle(),
    ]);
    if (result.error) throw new Error("Could not load the finance records.");
    return {
      entries: result.data as FinanceEntry[],
      goal: (goal.data as SavingsGoal | null) ?? null,
      viewerId: context.userId,
      isAdmin: role === "admin",
    };
  });

// The team sets the goal and adds to it; the single row is created on first save.
export const saveSavingsGoal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => savingsGoalSchema.parse(input))
  .handler(async ({ data, context }): Promise<SavingsGoal> => {
    await requireTeam(context);
    const result = await context.supabase
      .from("finance_savings_goal")
      .upsert(
        {
          id: true,
          title: data.title,
          target_amount: data.target_amount,
          saved_amount: data.saved_amount,
          target_date: data.target_date,
          updated_by: context.userId,
        },
        { onConflict: "id" },
      )
      .select("*")
      .single();
    if (result.error) throw new Error("Could not save the savings goal. Please try again.");
    return result.data as SavingsGoal;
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

// ---------------------------------------------------------------------------
// Monthly finance summary email
// ---------------------------------------------------------------------------

const summaryMonthSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a month."),
});

type FinanceSummarySend = Tables<"finance_summary_sends">;

export type FinanceSummaryPreview = {
  summary: FinanceMonthSummary;
  email: FinanceSummaryEmail;
  recipientCount: number;
  lastSend: FinanceSummarySend | null;
};

export type FinanceSummaryDelivery = {
  month: string;
  sent: number;
  failed: number;
  total: number;
  skipped: "no_entries" | "already_sent" | null;
};

// The summary needs the chosen month and the one before it for the comparison.
async function loadSummaryEntries(context: TeamContext, month: string) {
  const result = await context.supabase
    .from("finance_entries")
    .select("*")
    .gte("occurred_on", monthStartDate(previousMonthKey(month)))
    .lt("occurred_on", monthStartDate(nextMonthKey(month)))
    .order("occurred_on", { ascending: false });
  if (result.error) throw new Error("Could not load the finance records.");
  return result.data as FinanceEntry[];
}

// Every administrator with a usable address receives the summary.
async function adminEmails(context: TeamContext): Promise<string[]> {
  const roles = await context.supabase.rpc("admin_list_user_roles");
  if (roles.error) throw new Error("Could not load the administrators.");
  const ids = (roles.data ?? []).filter((row) => row.role === "admin").map((row) => row.user_id);
  if (!ids.length) return [];
  const profiles = await context.supabase
    .from("member_profiles")
    .select("user_id,email")
    .in("user_id", ids);
  if (profiles.error) throw new Error("Could not load the administrator email addresses.");
  const emails = new Set<string>();
  for (const profile of profiles.data ?? []) {
    const email = (profile.email ?? "").trim().toLowerCase();
    if (email.includes("@")) emails.add(email);
  }
  return [...emails];
}

async function deliverSummary(
  context: TeamContext,
  month: string,
  trigger: "manual" | "automatic",
): Promise<FinanceSummaryDelivery> {
  const summary = summarizeMonth(await loadSummaryEntries(context, month), month);
  if (!summary.entryCount) {
    return { month, sent: 0, failed: 0, total: 0, skipped: "no_entries" };
  }
  const { subject, message, html } = financeSummaryEmail(summary);
  const recipients = await adminEmails(context);
  if (!recipients.length) {
    throw new Error("There are no administrator email addresses to send this summary to.");
  }

  const monthValue = monthStartDate(month);
  const staleCutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  // An interrupted send must not block this month for good, so an abandoned claim
  // is released before the new one is taken.
  await context.supabase
    .from("finance_summary_sends")
    .update({
      created_at: new Date().toISOString(),
      subject,
      trigger_source: trigger,
      sent_by: context.userId,
    })
    .eq("month", monthValue)
    .eq("status", "sending")
    .lt("created_at", staleCutoff);

  // The unique index makes this the single claim on the month: a second attempt
  // while one is running, or after a successful send, is refused here.
  const claim = await context.supabase
    .from("finance_summary_sends")
    .insert({
      month: monthValue,
      subject,
      trigger_source: trigger,
      status: "sending",
      sent_by: context.userId,
    })
    .select("id")
    .single();
  if (claim.error || !claim.data) {
    return { month, sent: 0, failed: 0, total: recipients.length, skipped: "already_sent" };
  }

  let sent = 0;
  let failed = 0;
  for (const to of recipients) {
    const result = await sendPlatformEmail(context.supabase, { to, subject, message, html });
    if (result.sent) sent += 1;
    else failed += 1;
  }

  await context.supabase
    .from("finance_summary_sends")
    .update({ recipient_count: sent, failed_count: failed, status: sent ? "sent" : "failed" })
    .eq("id", claim.data.id);

  return { month, sent, failed, total: recipients.length, skipped: null };
}

export const getFinanceMonthlySummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => summaryMonthSchema.parse(input))
  .handler(async ({ data, context }): Promise<FinanceSummaryPreview> => {
    await requireAdmin(context);
    const summary = summarizeMonth(await loadSummaryEntries(context, data.month), data.month);
    const [recipients, lastSend] = await Promise.all([
      adminEmails(context),
      context.supabase
        .from("finance_summary_sends")
        .select("*")
        .eq("month", monthStartDate(data.month))
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    return {
      summary,
      email: financeSummaryEmail(summary),
      recipientCount: recipients.length,
      lastSend: (lastSend.data ?? null) as FinanceSummarySend | null,
    };
  });

export const sendFinanceMonthlySummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => summaryMonthSchema.parse(input))
  .handler(async ({ data, context }): Promise<FinanceSummaryDelivery> => {
    await requireAdmin(context);
    return deliverSummary(context, data.month, "manual");
  });

// Runs when an administrator opens the finance workspace: the month that just
// ended is emailed once, and the recorded send keeps it from repeating.
export const sendDueFinanceMonthlySummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<FinanceSummaryDelivery> => {
    await requireAdmin(context);
    const month = previousMonthKey(monthKey());
    const entries = await loadSummaryEntries(context, month);
    if (!summarizeMonth(entries, month).entryCount) {
      return { month, sent: 0, failed: 0, total: 0, skipped: "no_entries" };
    }
    return deliverSummary(context, month, "automatic");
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
