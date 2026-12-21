import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, CalendarDays, CheckCircle2, LifeBuoy, LogOut, MessageCircle, RefreshCw, UsersRound, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getSupportTeamDashboard, replyToSupportTeamTicket, type SupportTeamTicket } from "@/lib/member-platform.functions";
import logoImage from "@/assets/ngabo-logo.jpg";
import "./workspace.css";
import { DeveloperCredit } from '@/components/developer-credit';
import { TeamMemberDirectory } from './member-account-activity';
import { SupportChatWorkspace } from "./support-chat";
import { GroupChatWorkspace } from "./chat-kit";
import { AdminEventsPage } from "./admin-events-page";
import { AdminRemindersPage } from "./admin-reminders-page";
import { AdminFinancePage } from "./admin-finance-page";
import type { ChatAttachment } from "./chat-attachments";

type StaffTab = "support" | "groups" | "reminders" | "events" | "members" | "finance";

const staffTabs: Array<{ key: StaffTab; label: string; icon: typeof LifeBuoy }> = [
  { key: "support", label: "Support", icon: LifeBuoy },
  { key: "groups", label: "Groups", icon: MessageCircle },
  { key: "reminders", label: "Reminders", icon: CalendarClock },
  { key: "events", label: "Events", icon: CalendarDays },
  { key: "members", label: "Members", icon: UsersRound },
  { key: "finance", label: "Finance", icon: Wallet },
];

export function SupportTeamDashboard() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [tab, setTab] = useState<StaffTab>("support");
  const query = useQuery({ queryKey: ["support-team", "tickets"], queryFn: () => getSupportTeamDashboard(), refetchInterval: 15000 });
  const reply = useMutation({
    mutationFn: (input: { ticket_id: string; message: string; resolve: boolean; attachment?: ChatAttachment | null; reply_to?: string | null }) => replyToSupportTeamTicket({ data: input }),
    onSuccess: async () => { await client.invalidateQueries({ queryKey: ["support-team", "tickets"] }); },
  });
  const tickets = (query.data ?? []) as SupportTeamTicket[];
  const openCount = tickets.filter(ticket => ticket.status !== "resolved").length;

  async function signOut() {
    await client.cancelQueries();
    client.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  return <main className="mp-admin-shell min-h-screen">
    <header className="ngabo-admin-header"><div className="ngabo-admin-header-inner">
      <Link to="/" aria-label="NGABO home" className="inline-flex items-center"><img src={logoImage} alt="NGABO (MMA)" className="mp-brand-logo mp-brand-logo-events" /></Link>
      <div className="ngabo-admin-header-actions"><span className="text-sm font-semibold text-primary">Team workspace</span><Button className="ngabo-admin-signout" variant="outline" onClick={signOut}><LogOut />Sign out</Button></div>
    </div></header>
    <div className="mp-admin-inner">
      <nav className="mp-tabs" role="tablist" aria-label="Team workspace">
        {staffTabs.map(({ key, label, icon: Icon }) => (
          <button type="button" key={key} role="tab" aria-selected={tab === key} className="mp-tab" onClick={() => setTab(key)}>
            <Icon className="mr-1 inline-block align-[-3px]" size={14} /> {label}
          </button>
        ))}
      </nav>
      {tab === "support" && <>
        <div className="mp-admin-title"><div><h1>Support workspace</h1></div></div>
        <div className="mp-admin-stats">
          <div className="mp-admin-stat"><div className="mb-2 flex items-center justify-between"><span>All requests</span><LifeBuoy size={15} /></div><strong>{tickets.length}</strong></div>
          <div className="mp-admin-stat"><div className="mb-2 flex items-center justify-between"><span>Needs attention</span><MessageCircle size={15} /></div><strong>{openCount}</strong></div>
          <div className="mp-admin-stat"><div className="mb-2 flex items-center justify-between"><span>Resolved</span><CheckCircle2 size={15} /></div><strong>{tickets.length - openCount}</strong></div>
        </div>
        {query.isError && <div role="alert" className="py-12 text-center"><p className="font-semibold">Support requests could not be loaded.</p><p className="mt-2 text-sm text-muted-foreground">{query.error instanceof Error ? query.error.message : "Try again."}</p><Button className="mt-4" variant="outline" onClick={() => void query.refetch()}><RefreshCw size={15} />Try again</Button></div>}
        <SupportChatWorkspace
          viewer="staff"
          tickets={tickets}
          isPending={query.isPending}
          sending={reply.isPending}
          onSend={async input => { await reply.mutateAsync({ ticket_id: input.ticket_id, message: input.message, resolve: input.resolve ?? false, attachment: input.attachment ?? null, reply_to: input.reply_to ?? null }); }}
        />
      </>}
      {tab === "groups" && <div className="mt-6"><GroupChatWorkspace heading="Network conversations" detail="Shared group chats with members" /></div>}
      {tab === "reminders" && <AdminRemindersPage limited />}
      {tab === "events" && <AdminEventsPage limited />}
      {tab === "members" && <div className="mt-6"><TeamMemberDirectory /></div>}
      {tab === "finance" && <AdminFinancePage />}
      <footer className="mp-footer"><span>NGABO (MMA) · Team workspace</span><DeveloperCredit /></footer>
    </div>
  </main>;
}
