import { supabase } from "@/integrations/supabase/client";

const db = supabase as any;

export type ChatGroup = {
  id: string;
  name: string;
  description: string;
  is_private?: boolean;
  joined: boolean;
  last?: { body: string; attachment_name?: string | null; created_at: string };
  messages?: Array<{ body: string; attachment_name?: string | null; created_at: string; user_id: string }>;
};

export const chatGroupsQuery = {
  queryKey: ["chat-groups"],
  staleTime: 15_000,
  refetchInterval: 20_000,
  queryFn: async (): Promise<ChatGroup[]> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Sign in again.");
    const [{ data: all, error: a }, { data: mine, error: m }] = await Promise.all([
      db.from("network_groups").select("id,name,description,is_private").eq("is_active", true).order("name"),
      db.from("network_group_members").select("group_id").eq("user_id", user.id),
    ]);
    if (a || m) throw a || m;
    const joined = new Set((mine ?? []).map((x: any) => x.group_id));
    const ids = [...joined];
    const last = new Map<string, { body: string; attachment_name?: string | null; created_at: string }>();
    const byGroup = new Map<string, Array<{ body: string; attachment_name?: string | null; created_at: string; user_id: string }>>();
    if (ids.length) {
      const { data } = await db.from("network_group_messages").select("group_id,body,attachment_name,created_at,user_id").in("group_id", ids).order("created_at", { ascending: false }).limit(300);
      for (const r of data ?? []) {
        if (!last.has(r.group_id)) last.set(r.group_id, r);
        byGroup.set(r.group_id, [...(byGroup.get(r.group_id) ?? []), r]);
      }
    }
    return (all ?? []).map((g: any) => ({ ...g, joined: joined.has(g.id), last: last.get(g.id), messages: byGroup.get(g.id) ?? [] }))
      .sort((x: ChatGroup, y: ChatGroup) => Number(y.joined) - Number(x.joined) || (y.last?.created_at ?? "").localeCompare(x.last?.created_at ?? ""));
  },
};
