import type { ReactNode } from "react";
import {
  ArrowRight,
  BookOpen,
  CircleHelp,
  Compass,
  GraduationCap,
  LayoutDashboard,
  LifeBuoy,
  UsersRound,
  Menu,
  Inbox,
  Settings2,
  UserRound,
  X,
  LogOut,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useMemberDashboard, useMemberSupportTickets } from "./use-platform";
import { prefetchMemberRoute } from "./prefetch";
import { SupportFab } from "./support-fab";
import { isTeamRole, loadChatReads, onChatReadsChange, supportTicketReadKey, supportTicketUnread } from "./chat-reads";
import {
  useGroupUnreadItems,
  useMemberReportUnreadItems,
  useRecordUnreadItems,
} from "./inbox-unread";
import { displayName } from "@/lib/member-platform";
import { supabase } from "@/integrations/supabase/client";
import logoImage from "@/assets/ngabo-logo.jpg";
import { DeveloperCredit } from '@/components/developer-credit';
import "./workspace.css";

// Short tag shown beside each inbox item, keyed by member_notifications.notification_type.
const inboxTypeLabels: Record<string, string> = {
  member_reminder: "Reminder",
  course_report: "Report",
  report_reply: "Report",
  certificate: "Certificate",
  newsletter: "Newsletter",
  group_message: "Group chat",
  group: "Group chat",
  support: "Support",
  report: "Report",
  course_comment: "Course",
  member_approval: "Account",
  letter: "Letter",
};

const memberNavigation = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/dashboard/courses", label: "Courses", icon: BookOpen },
  { to: "/dashboard/quizzes", label: "Quizzes", icon: CircleHelp },
  { to: "/dashboard/records", label: "Reports & certificates", icon: GraduationCap },
  { to: "/dashboard/support", label: "Support", icon: LifeBuoy },
  { to: "/dashboard/profile", label: "My profile", icon: UserRound },
] as const;

type WorkspaceProps = {
  active: string;
  title: string;
  description?: string | undefined;
  pendingAccess?: boolean;
  children: ReactNode;
};

export function MemberWorkspace({ active, title, description, pendingAccess = false, children }: WorkspaceProps) {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const avatarMenuRef = useRef<HTMLDivElement>(null);
  const inboxTriggerRef = useRef<HTMLButtonElement>(null);
  const [inboxTop, setInboxTop] = useState(80);
  const [chatReads, setChatReads] = useState(() => loadChatReads());
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const profileQuery = useMemberDashboard();
  const supportQuery = useMemberSupportTickets();
  useEffect(() => {
    setChatReads(loadChatReads());
    return onChatReadsChange(() => setChatReads(loadChatReads()));
  }, []);
  const notificationsQuery = useQuery({
    queryKey: ["member-notifications"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("member_notifications")
        .select("id,title,body,created_at,read_at,entity_type,entity_id,notification_type")
        .order("created_at", { ascending: false }).limit(12);
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: 30000,
  });
  const groupUnread = useGroupUnreadItems();
  const reportUnread = useMemberReportUnreadItems();
  const recordUnread = useRecordUnreadItems();
  // Support replies stay counted until the member answers or opens the ticket;
  // closed tickets never count as unread.
  const supportUnreadItems = (supportQuery.data ?? []).flatMap(ticket => {
    const unread = supportTicketUnread(ticket, "member", chatReads[supportTicketReadKey("member", ticket.id)]);
    if (!unread) return [];
    const latest = [...(ticket.messages ?? [])].reverse().find(message => isTeamRole(message.sender_role));
    return [{
      id: `support-${ticket.id}`,
      kind: "support" as const,
      subject: ticket.subject,
      body: latest?.body?.trim() || (latest?.attachment_name ? `Shared a file: ${latest.attachment_name}` : ""),
      created_at: latest?.created_at ?? ticket.updated_at,
      count: unread,
      ticketId: ticket.id,
    }];
  });
  const unreadSupportCount = supportUnreadItems.reduce((total, item) => total + item.count, 0);
  // Everything unread stays in the inbox until it is answered or opened.
  const unreadNotifications = (notificationsQuery.data ?? []).filter((item: any) => !item.read_at);
  const inboxItems = [
    ...supportUnreadItems,
    ...groupUnread.items,
    ...reportUnread.items,
    ...recordUnread.items,
    ...unreadNotifications.map((item: any) => ({
      id: item.id, kind: "notification" as const, subject: item.title, body: item.body,
      notification_type: item.notification_type as string | null,
      created_at: item.created_at, is_unread: !item.read_at, notification: item,
    })),
  ].sort((left, right) => Date.parse(right.created_at) - Date.parse(left.created_at)).slice(0, 12);
  const unreadInboxCount = unreadSupportCount + groupUnread.count + reportUnread.count + recordUnread.count + unreadNotifications.length;
  const inboxPending = supportQuery.isPending || notificationsQuery.isPending || groupUnread.isPending || reportUnread.isPending || recordUnread.isPending;
  const inboxError = notificationsQuery.isError || groupUnread.isError || reportUnread.isError || recordUnread.isError;
  async function openInboxItem(item: { kind: string; ticketId?: string; groupId?: string }) {
    setOpenMenu(null);
    if (item.kind === "support" && item.ticketId) await navigate({ to: "/dashboard/support", search: { ticket: item.ticketId } });
    else if (item.kind === "group" && item.groupId) await navigate({ to: "/dashboard/network/$groupId", params: { groupId: item.groupId } });
    else await navigate({ to: "/dashboard/records" });
  }
  async function openNotification(item: { id: string; read_at: string | null; entity_type: string | null; entity_id: string | null }) {
    if (!item.read_at) {
      const { error } = await (supabase as any).from("member_notifications").update({ read_at: new Date().toISOString() }).eq("id", item.id);
      if (!error) {
        await queryClient.invalidateQueries({ queryKey: ["member-notifications"] });
        await queryClient.invalidateQueries({ queryKey: ["member-inbox"] });
      }
    }
    setOpenMenu(null);
    const id = item.entity_id;
    if (!id) return;
    switch (item.entity_type) {
      case "member_reminder":
        await navigate({ to: "/dashboard/reminders/$reminderId", params: { reminderId: id } });
        break;
      case "network_group_message":
        await navigate({ to: "/dashboard/network/$groupId", params: { groupId: id } });
        break;
      case "course_report":
      case "certificate":
      case "newsletter":
        await navigate({ to: "/dashboard/records" });
        break;
      case "course_comment":
        await navigate({ to: "/dashboard/courses" });
        break;
      case "member_approval":
        await navigate({ to: "/dashboard" });
        break;
      default:
        break;
    }
  }

  useEffect(() => {
    if (!openMenu) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target instanceof Element ? event.target : null;
      const clickedMenu = target?.closest<HTMLElement>(".mp-nav-dropdown[data-menu-key]");
      if (clickedMenu?.dataset['menuKey'] !== openMenu) {
        setOpenMenu(null);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenMenu(null);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);
  useEffect(() => {
    if (openMenu !== "Inbox") return;
    const updatePosition = () => {
      const rect = inboxTriggerRef.current?.getBoundingClientRect();
      if (rect) setInboxTop(Math.max(12, rect.bottom + 8));
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => { window.removeEventListener("resize", updatePosition); window.removeEventListener("scroll", updatePosition, true); };
  }, [openMenu]);
  function toggleInbox() {
    setOpenMenu(openMenu === "Inbox" ? null : "Inbox");
  }
  const profile = profileQuery.data?.profile;
  const name = profile ? displayName(profile) : "Member";
  const initials = profile ? `${profile.first_name?.[0] ?? ""}${profile.last_name?.[0] ?? ""}`.toUpperCase() : "N";
  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }
  const groups = [
    { label: "Learning", icon: BookOpen, items: [{ to: "/dashboard/courses", label: "Courses", icon: BookOpen }, { to: "/dashboard/quizzes", label: "Quizzes", icon: CircleHelp }, { to: "/dashboard/records", label: "Reports & certificates", icon: GraduationCap }] },
    { label: "Community", icon: UsersRound, items: [{ to: "/dashboard/network", label: "Groups", icon: UsersRound, count: groupUnread.count }, { to: "/dashboard/support", label: "Support", icon: LifeBuoy, count: unreadSupportCount }] },
  ] as const;
  return (
    <div className="mp-workspace min-h-[100dvh]">
      <main className="mp-main">
        {!pendingAccess && <header className="mp-topbar mp-member-header">
          <Link to="/dashboard" className="mp-brand mp-header-brand">
            <img src={logoImage} alt="NGABO (MMA) Network & Ministries" className="mp-brand-logo" />
            <span><p className="mp-brand-name">NGABO</p><p className="mp-brand-subtitle">Member space</p></span>
          </Link>
          <nav className="mp-header-navigation" aria-label="Member navigation">
            <Link to="/dashboard" onMouseEnter={() => prefetchMemberRoute(queryClient, "/dashboard")} onFocus={() => prefetchMemberRoute(queryClient, "/dashboard")} onTouchStart={() => prefetchMemberRoute(queryClient, "/dashboard")} className={`mp-header-link ${active === "/dashboard" ? "is-active" : ""}`}><Compass size={16}/> Overview</Link>
            {groups.map(group => <div className="mp-nav-dropdown" data-menu-key={group.label} key={group.label}>
              <button type="button" className={`mp-header-link ${group.items.some(item => active === item.to) ? "is-active" : ""}`} aria-expanded={openMenu === group.label} onClick={() => {
                const opening = openMenu !== group.label;
                setOpenMenu(opening ? group.label : null);
                // Opening the menu is the intent signal on touch screens, where links never hover.
                if (opening) group.items.forEach(item => prefetchMemberRoute(queryClient, item.to));
              }}>
                <group.icon size={16}/>{group.label}
              </button>
              {openMenu === group.label && <div className="mp-dropdown-panel">{group.items.map(item=><Link key={item.to} to={item.to} onClick={()=>setOpenMenu(null)} onMouseEnter={() => prefetchMemberRoute(queryClient, item.to)} onFocus={() => prefetchMemberRoute(queryClient, item.to)} onTouchStart={() => prefetchMemberRoute(queryClient, item.to)} className={`mp-dropdown-item ${active === item.to ? "is-active" : ""}`}><item.icon size={16}/><span>{item.label}</span>{("count" in item && item.count && item.count>0) ? <span className="mp-dropdown-count">{item.count}</span> : null}</Link>)}</div>}
            </div>)}

          </nav>
          <div className="mp-header-utilities">
            <div className="mp-nav-dropdown mp-inbox-menu" data-menu-key="Inbox">
              <button type="button" ref={inboxTriggerRef} className="mp-header-utility-button mp-inbox-trigger" aria-label={unreadInboxCount ? `Inbox, ${unreadInboxCount} unread messages` : "Open inbox"} aria-expanded={openMenu === "Inbox"} onClick={() => void toggleInbox()}>
                <Inbox size={18}/>
                <span>Inbox</span>
                {unreadInboxCount > 0 && <span className="mp-inbox-badge">{unreadInboxCount > 99 ? "99+" : unreadInboxCount}</span>}
              </button>
              {openMenu === "Inbox" && <div className="mp-dropdown-panel mp-inbox-panel" style={{ top: inboxTop }}>
                <div className="mp-inbox-heading"><strong>Inbox</strong><span>{unreadInboxCount} unread</span></div>{inboxError && inboxItems.length > 0 && <p className="mp-inbox-empty" role="status">Some inbox items could not be loaded. The available items are shown below.</p>}
                {inboxPending ? <p className="mp-inbox-empty">Loading inbox…</p>
                  : inboxError && !inboxItems.length ? <p className="mp-inbox-empty" role="status">Some inbox items could not be loaded. Close and retry to refresh.</p>
                  : inboxItems.length ? inboxItems.map(item => item.kind === "notification"
                    ? <button key={`notification-${item.id}`} type="button" onClick={() => void openNotification(item.notification)} className={`mp-inbox-item w-full text-left ${item.is_unread ? "is-unread" : ""}`}>
                        <span className="mp-inbox-item-title">{item.subject}<span className="ml-2 text-[13px] font-semibold uppercase tracking-wide text-primary">{inboxTypeLabels[item.notification_type ?? ""] ?? "Update"}</span>{item.is_unread && <span className="mp-inbox-item-unread">Unread</span>}</span>
                        <span className="mp-inbox-item-preview">{item.body}</span>
                        <span className="mp-inbox-item-date">{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.created_at))}</span>
                      </button>
                    : <button key={`item-${item.id}`} type="button" onClick={() => void openInboxItem(item)} className="mp-inbox-item w-full text-left is-unread">
                        <span className="mp-inbox-item-title">{item.subject}<span className="ml-2 text-[13px] font-semibold uppercase tracking-wide text-primary">{inboxTypeLabels[item.kind] ?? "Update"}</span><span className="mp-inbox-item-unread">{item.count > 1 ? `${item.count} unread` : "Unread"}</span></span>
                        <span className="mp-inbox-item-preview">{item.body}</span>
                        <span className="mp-inbox-item-date">{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.created_at))}</span>
                      </button>)
                  : <p className="mp-inbox-empty">You’re all caught up. New messages, reminders and updates will appear here.</p>}
                <Link to="/dashboard/support" onClick={() => setOpenMenu(null)} className="mp-inbox-footer">Open support conversations <ArrowRight size={14}/></Link>
              </div>}
            </div>
            <div ref={avatarMenuRef} className="mp-nav-dropdown mp-header-user-menu" data-menu-key="Menu">
              <button type="button" className="mp-header-utility-button" aria-label="Open menu" aria-expanded={openMenu === "Menu"} onClick={() => setOpenMenu(openMenu === "Menu" ? null : "Menu")}>
                <Menu size={20}/>
              </button>
              {openMenu === "Menu" && <div className="mp-dropdown-panel mp-avatar-dropdown">
                <div className="mp-avatar-menu-name">{name}</div>
                <Link to="/dashboard/profile" onClick={() => setOpenMenu(null)} className="mp-dropdown-item"><Settings2 size={16}/>My profile</Link>
                <button type="button" onClick={() => void signOut()} className="mp-dropdown-item"><LogOut size={16}/>Sign out</button>
              </div>}
            </div>
          </div>
        </header>}
        {pendingAccess && <header className="mp-topbar"><div className="mp-breadcrumb"><Link to="/pending-approval" className="inline-flex items-center gap-1 text-primary">Back to status</Link></div></header>}
        <div className="mp-content">
          <div className="mp-page-heading"><div><h1>{title}</h1>{description && <p className="mp-page-description">{description}</p>}</div></div>
          {children}
          <footer className="mp-footer"><span>NGABO Ministries &amp; Missions of Africa</span><DeveloperCredit /></footer>
        </div>
      </main>
      {!pendingAccess && active !== "/dashboard/support" && !active.startsWith("/dashboard/network/") && <SupportFab unreadCount={unreadSupportCount} onClick={()=>void navigate({to:"/dashboard/support"})}/>}
    </div>
  );
}

export function SectionHeading({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mp-section-heading">
      <div>
        <h2>{title}</h2>
        {detail && <p>{detail}</p>}
      </div>
      {action}
    </div>
  );
}

export function LoadingState({ label = "Loading your learning space" }: { label?: string }) {
  return (
    <div className="mp-skeleton-wrap" role="status" aria-label={label}>
      <span className="sr-only">{label}</span>
      <div className="mp-skeleton mp-skeleton-hero" />
      <div className="mp-skeleton-row">
        <div className="mp-skeleton mp-skeleton-card" />
        <div className="mp-skeleton mp-skeleton-card" />
        <div className="mp-skeleton mp-skeleton-card" />
      </div>
      <div className="mp-skeleton mp-skeleton-lines" />
    </div>
  );
}

export function ErrorState({
  title = "We couldn’t load this just now",
  message = "Your work is safe. Try again in a moment.",
  onRetry,
}: {
  title?: string | undefined;
  message?: string | undefined;
  onRetry: () => void;
}) {
  return (
    <div className="mp-state-card" role="alert">
      <div className="mp-state-symbol mp-state-error"><LifeBuoy size={21} /></div>
      <h2>{title}</h2>
      <p>{message}</p>
      <Button variant="outline" onClick={onRetry}>Try again <ArrowRight size={15} /></Button>
    </div>
  );
}

export function EmptyState({
  icon: Icon = GraduationCap,
  title,
  detail,
  action,
}: {
  icon?: typeof GraduationCap;
  title: string;
  detail: string;
  action?: ReactNode;
}) {
  return (
    <div className="mp-empty-state">
      <div className="mp-empty-art"><Icon size={25} strokeWidth={1.6} /></div>
      <h3>{title}</h3>
      <p>{detail}</p>
      {action}
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const friendly = normalized.replaceAll("_", " ");
  return <span className={`mp-status mp-status-${normalized.replaceAll("_", "-")}`}>{friendly}</span>;
}

export function PageLink({
  to,
  children,
  className = "",
}: {
  to: "/dashboard" | "/dashboard/courses" | "/dashboard/quizzes" | "/dashboard/support" | "/dashboard/profile";
  children: ReactNode;
  className?: string;
}) {
  return <Link to={to} className={`mp-text-link ${className}`}>{children}<ArrowRight size={15} /></Link>;
}
