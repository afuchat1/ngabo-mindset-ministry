import { supabase } from "@/integrations/supabase/client";
import { getFinanceLedger } from "@/lib/finance.functions";

const db = supabase as any;

export type Reminder = {
  id: string;
  title: string;
  description: string;
  category: "birthday" | "anniversary" | "event" | "other";
  visibility: "public" | "member" | "admins";
  member_user_id: string | null;
  reminder_date: string;
  reminder_time: string | null;
  timezone: string;
  recurrence: "none" | "daily" | "weekly" | "monthly" | "yearly" | "custom";
  recurrence_interval: number;
  recurrence_days: number[];
  recurrence_until: string | null;
  notify_all_members: boolean;
  status: "active" | "paused" | "cancelled";
  created_at: string;
};

// Query definitions shared by the pages and the navigation prefetcher so a
// hovered link warms exactly the cache entry the page will read.
export const adminEventsQuery = {
  queryKey: ["admin-events"] as const,
  queryFn: async () => {
    const { data, error } = await db.from("events").select("*").order("created_at", { ascending: false }).order("id");
    if (error) throw error;
    return data ?? [];
  },
  refetchInterval: 15000,
};

export const adminMemberRemindersQuery = {
  queryKey: ["admin-member-reminders"] as const,
  queryFn: async (): Promise<Reminder[]> => {
    const { data, error } = await db
      .from("member_reminders")
      .select("*")
      .order("reminder_date")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data ?? [];
  },
  refetchInterval: 30000,
};

export const adminReminderDeliveriesQuery = {
  queryKey: ["admin-reminder-deliveries"] as const,
  queryFn: async () => {
    const { data, error } = await db
      .from("reminder_notification_deliveries")
      .select("id,recipient_user_id,occurrence_date,warning_level,delivered_at,member_reminders(title)")
      .order("delivered_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return data ?? [];
  },
  refetchInterval: 60000,
};

export const financeLedgerQuery = {
  queryKey: ["finance-ledger"] as const,
  queryFn: () => getFinanceLedger(),
  refetchInterval: 30000,
};

export const adminProfileQuery = {
  queryKey: ["admin-profile"] as const,
  queryFn: async () => {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error) throw error;
    if (!user) throw new Error("Your session could not be found. Please sign in again.");
    const [profileResult, rolesResult] = await Promise.all([
      supabase.from("member_profiles").select("*").eq("user_id", user.id).maybeSingle(),
      supabase.from("user_roles").select("role, created_at").eq("user_id", user.id).order("created_at", { ascending: true }),
    ]);
    if (profileResult.error) throw profileResult.error;
    if (rolesResult.error) throw rolesResult.error;
    return { user, profile: profileResult.data, roles: rolesResult.data ?? [] };
  },
};
