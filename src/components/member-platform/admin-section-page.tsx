import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, ArrowUpRight, Award, BookOpen, CalendarDays, CircleHelp, Images, LayoutDashboard, Network, Newspaper, Package, UsersRound, LifeBuoy, ClipboardList, MessageCircle, Menu, X, UserRound, ShieldCheck, Mail, Phone, MapPin, CalendarClock, BadgeCheck, LogOut, Compass, Inbox, Settings2, ChevronDown, Wallet, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import logoImage from "@/assets/ngabo-logo.jpg";
import { AdminLearningSection } from "@/components/member-platform/admin-learning-section";
import { AdminProducts } from "@/components/admin-products";
import { AdminHeroImages } from "@/components/admin-hero-images";
import { AdminUpdatesAds } from "@/components/admin-updates-ads";
import "@/components/member-platform/workspace.css";
import { supabase } from "@/integrations/supabase/client";
import { useAdminPlatformData } from "@/components/member-platform/use-platform";
import { AdminEventsPage } from "@/components/member-platform/admin-events-page";
import { AdminRemindersPage } from "@/components/member-platform/admin-reminders-page";
import { AdminReportsPage } from "@/components/member-platform/admin-reports-page";
import { AdminCertificatesPage } from "@/components/member-platform/admin-certificates-page";
import { AdminNewslettersPage } from "@/components/member-platform/admin-newsletters-page";
import { AdminLettersPage } from "@/components/member-platform/admin-letters-page";
import { AdminFinancePage } from "@/components/member-platform/admin-finance-page";
import { FinanceSummaryAutoSend } from "@/components/member-platform/finance-summary-email";
import { getAdminInbox } from "@/lib/member-platform.functions";
import { loadAdminInboxReads, onAdminInboxReadsChange, type AdminInboxReads } from "@/components/member-platform/inbox-reads";
import { useAdminReportUnreadItems, useGroupUnreadItems } from "@/components/member-platform/inbox-unread";
import { adminProfileQuery } from "@/components/member-platform/dashboard-queries";
import { prefetchAdminSection } from "@/components/member-platform/prefetch";

type AdminSection = "overview" | "events" | "reminders" | "members" | "support" | "finance" | "courses" | "quizzes" | "reports" | "certificates" | "newsletters" | "letters" | "network" | "products" | "photos" | "updates" | "profile";
const items: Array<{ id: AdminSection; label: string; icon: typeof LayoutDashboard; href: string }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, href: "/admin/overview" },
  { id: "events", label: "Events", icon: CalendarDays, href: "/admin/events" },
  { id: "reminders", label: "Reminders", icon: CalendarClock, href: "/admin/reminders" },
  { id: "members", label: "Members", icon: UsersRound, href: "/admin/members" },
  { id: "support", label: "Support", icon: LifeBuoy, href: "/admin/support" },
  { id: "finance", label: "Finance", icon: Wallet, href: "/admin/finance" },
  { id: "courses", label: "Courses", icon: BookOpen, href: "/admin/courses" },
  { id: "quizzes", label: "Quizzes", icon: CircleHelp, href: "/admin/quizzes" },
  { id: "reports", label: "Report tickets", icon: ClipboardList, href: "/admin/reports" },
  { id: "certificates", label: "Certificates", icon: Award, href: "/admin/certificates" },
  { id: "newsletters", label: "Newsletters", icon: Newspaper, href: "/admin/newsletters" },
  { id: "letters", label: "Letters", icon: PenLine, href: "/admin/letters" },
  { id: "network", label: "Network", icon: Network, href: "/admin/network" },
  { id: "products", label: "Products", icon: Package, href: "/admin/products" },
  { id: "updates", label: "Updates & Ads", icon: Images, href: "/admin/updates" },
  { id: "photos", label: "Homepage photos", icon: Images, href: "/admin/photos" },
  { id: "profile", label: "My profile", icon: UserRound, href: "/admin/profile" },
];

export function AdminSectionPage({ section, ticket }: { section: AdminSection; ticket?: string | undefined }) {
  return <main className="ng-admin-app">
    <div className="ng-admin-main">
      <AdminWorkspaceHeader active={section} />
      <FinanceSummaryAutoSend />
      <div className="ng-admin-page-content">{section === "overview" ? <AdminOverview/> : section === "profile" ? <AdminProfile/> : section === "events" ? <AdminEventsPage/> : section === "reminders" ? <AdminRemindersPage/> : section === "finance" ? <AdminFinancePage/> : section === "reports" ? <AdminReportsPage/> : section === "certificates" ? <AdminCertificatesPage/> : section === "newsletters" ? <AdminNewslettersPage/> : section === "letters" ? <AdminLettersPage/> : section === "products" ? <><AdminProducts placement="top"/><AdminProducts placement="bottom"/></> : section === "photos" ? <AdminHeroImages/> : section === "updates" ? <AdminUpdatesAds/> : <AdminLearningSection initialSection={section} fixedSection={section} supportTicketId={section === "support" ? ticket : undefined}/>}</div>
    </div>
  </main>;
}


function AdminWorkspaceHeader({ active }: { active: AdminSection }) {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const inboxTriggerRef = useRef<HTMLButtonElement>(null);
  const [inboxTop, setInboxTop] = useState(80);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const inboxQuery = useQuery({ queryKey: ["admin-inbox"], queryFn: () => getAdminInbox(), refetchInterval: 30000 });
  const notificationsQuery = useQuery({
    queryKey: ["member-notifications"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("member_notifications")
        .select("id,title,body,created_at,read_at,entity_type,entity_id")
        .order("created_at", { ascending: false }).limit(12);
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: 30000,
  });
  const [adminReads, setAdminReads] = useState<AdminInboxReads>({});
  useEffect(() => {
    setAdminReads(loadAdminInboxReads());
    return onAdminInboxReadsChange(() => setAdminReads(loadAdminInboxReads()));
  }, []);
  const groupUnread = useGroupUnreadItems();
  const reportUnread = useAdminReportUnreadItems();
  // Only unread items stay in the inbox: a conversation clears once the team replies to it.
  const unreadMessages = (inboxQuery.data?.items ?? []).filter(item => adminReads[item.ticket_id] !== item.id);
  const unreadNotifications = (notificationsQuery.data ?? []).filter((item: any) => !item.read_at);
  const inboxItems = [
    ...unreadMessages.map(item => ({ ...item, kind: "support" as const, ticketId: item.ticket_id, count: 1, is_unread: true })),
    ...groupUnread.items,
    ...reportUnread.items,
    ...unreadNotifications.map((item: any) => ({
      id: item.id, kind: "notification" as const, subject: item.title, body: item.body,
      created_at: item.created_at, is_unread: true, notification: item,
    })),
  ].sort((left, right) => Date.parse(right.created_at) - Date.parse(left.created_at)).slice(0, 12);
  const unreadCount = unreadMessages.length + groupUnread.count + reportUnread.count + unreadNotifications.length;
  const inboxPending = inboxQuery.isPending || notificationsQuery.isPending || groupUnread.isPending || reportUnread.isPending;
  const inboxError = inboxQuery.isError || notificationsQuery.isError || groupUnread.isError || reportUnread.isError;
  const inboxTypeLabels: Record<string, string> = { support: "Support", group: "Group chat", report: "Report" };
  function openInboxItem(item: { kind: string; ticketId?: string; groupId?: string }) {
    setOpenMenu(null);
    if (item.kind === "support" && item.ticketId) void navigate({ to: "/admin/$section", params: { section: "support" }, search: { ticket: item.ticketId } });
    else if (item.kind === "group") void navigate({ to: "/admin/$section", params: { section: "network" } });
    else void navigate({ to: "/admin/$section", params: { section: "reports" } });
  }
  async function openNotification(item: { id: string; read_at: string | null; entity_type: string | null; entity_id: string | null }) {
    if (!item.read_at) {
      const { error } = await (supabase as any).from("member_notifications").update({ read_at: new Date().toISOString() }).eq("id", item.id);
      if (!error) {
        await queryClient.invalidateQueries({ queryKey: ["member-notifications"] });
        await queryClient.invalidateQueries({ queryKey: ["admin-inbox"] });
      }
    }
    setOpenMenu(null);
    if (item.entity_type === "member_reminder" && item.entity_id) await navigate({ to: "/admin/$section", params: { section: "reminders" } });
  }

  useEffect(() => {
    if (!openMenu) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest(`[data-menu-key="${openMenu}"]`)) setOpenMenu(null);
    };
    const closeEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpenMenu(null); };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, [openMenu]);

  useEffect(() => {
    if (openMenu !== "Inbox") return;
    const update = () => {
      const rect = inboxTriggerRef.current?.getBoundingClientRect();
      if (rect) setInboxTop(Math.max(12, rect.bottom + 8));
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [openMenu]);

  return <div className="mp-workspace ng-admin-shared-header">
    <div className="mp-news-updates-top"><a href="/" className="mp-news-updates-banner" aria-label="Read our daily news and updates on the homepage"><span>Read our daily</span><span className="mp-news-updates-words" aria-hidden="true"><span>News</span><span>Updates</span></span><span className="sr-only">News and updates</span></a></div>
    <header className="mp-topbar mp-member-header ng-admin-compact-header">
      <Link to="/admin/$section" params={{ section: 'overview' }} className="mp-brand mp-header-brand"><img src={logoImage} alt="NGABO (MMA) Network & Ministries" className="mp-brand-logo"/><span><p className="mp-brand-name">NGABO</p><p className="mp-brand-subtitle">Administration</p></span></Link>
      <div className="mp-header-utilities">
        <div className="mp-nav-dropdown mp-inbox-menu" data-menu-key="Inbox">
          <button type="button" ref={inboxTriggerRef} className="mp-header-utility-button mp-inbox-trigger" aria-label={unreadCount ? `Inbox, ${unreadCount} unread messages` : "Open inbox"} aria-expanded={openMenu === "Inbox"} onClick={() => setOpenMenu(openMenu === "Inbox" ? null : "Inbox")}><Inbox size={18}/><span>Inbox</span>{unreadCount > 0 && <span className="mp-inbox-badge">{unreadCount > 99 ? "99+" : unreadCount}</span>}</button>
          {openMenu === "Inbox" && <div className="mp-dropdown-panel mp-inbox-panel" style={{ top: inboxTop }}><div className="mp-inbox-heading"><strong>Inbox</strong><span>{unreadCount} unread</span></div>{inboxError && inboxItems.length > 0 && <p className="mp-inbox-empty" role="status">Some inbox items could not be loaded. The available items are shown below.</p>}{inboxPending ? <p className="mp-inbox-empty">Loading inbox…</p> : inboxError && !inboxItems.length ? <p className="mp-inbox-empty" role="status">Some inbox items could not be loaded. Close and retry to refresh.</p> : inboxItems.length ? inboxItems.map(item => item.kind === "notification" ? <button key={`notification-${item.id}`} type="button" onClick={() => void openNotification(item.notification)} className={`mp-inbox-item w-full text-left ${item.is_unread ? "is-unread" : ""}`}><span className="mp-inbox-item-title">{item.subject}<span className="ml-2 text-[13px] font-semibold uppercase tracking-wide text-primary">Reminder</span>{item.is_unread && <span className="mp-inbox-item-unread">Unread</span>}</span><span className="mp-inbox-item-preview">{item.body}</span><span className="mp-inbox-item-date">{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.created_at))}</span></button> : <button key={`item-${item.id}`} type="button" onClick={() => openInboxItem(item)} className="mp-inbox-item w-full text-left is-unread"><span className="mp-inbox-item-title">{item.subject}<span className="ml-2 text-[13px] font-semibold uppercase tracking-wide text-primary">{inboxTypeLabels[item.kind] ?? "Update"}</span><span className="mp-inbox-item-unread">{item.count > 1 ? `${item.count} unread` : "Unread"}</span></span><span className="mp-inbox-item-preview">{item.body}</span><span className="mp-inbox-item-date">{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.created_at))}</span></button>) : <p className="mp-inbox-empty">You’re all caught up. New messages and reminders will appear here.</p>}<Link to="/admin/$section" params={{ section: "support" }} onClick={() => setOpenMenu(null)} className="mp-inbox-footer">Open support conversations <ArrowUpRight size={14}/></Link></div>}
        </div>
        <div className="mp-nav-dropdown ng-admin-menu-dropdown" data-menu-key="Menu">
          <button type="button" className="mp-header-utility-button ng-admin-menu-button" aria-label="Open administration menu" aria-expanded={openMenu === "Menu"} onClick={() => setOpenMenu(openMenu === "Menu" ? null : "Menu")}><Menu size={18}/><span>Menu</span></button>
          {openMenu === "Menu" && <div className="mp-dropdown-panel ng-admin-menu-panel">
            <div className="ng-admin-menu-heading"><strong>Administration</strong><span>{active}</span></div>
            <nav className="ng-admin-menu-links" aria-label="Administration pages">
              {items.map(({id,label,icon:Icon}) => <Link key={id} to="/admin/$section" params={{ section: id }} aria-current={active === id ? "page" : undefined} onClick={() => setOpenMenu(null)} onMouseEnter={() => prefetchAdminSection(queryClient, id)} onFocus={() => prefetchAdminSection(queryClient, id)} onTouchStart={() => prefetchAdminSection(queryClient, id)} className={`mp-dropdown-item ${active === id ? "is-active" : ""}`}><Icon size={16}/><span>{label}</span></Link>)}
            </nav>
            <div className="ng-admin-menu-footer"><Link to="/" onClick={() => setOpenMenu(null)} className="mp-dropdown-item"><ArrowUpRight size={16}/><span>View website</span></Link></div>
          </div>}
        </div>
      </div>
    </header>
  </div>;
}
function AdminProfile() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const query = useQuery(adminProfileQuery);
  async function signOut() {
    await client.cancelQueries();
    client.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }
  const user = query.data?.user;
  const profile = query.data?.profile;
  const roles = query.data?.roles ?? [];
  const metadata = user?.user_metadata ?? {};
  const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") || String(metadata['full_name'] ?? metadata['name'] ?? "Administrator");
  const value = (v: unknown) => v === null || v === undefined || v === "" ? "Not provided" : String(v);
  const date = (v?: string | null) => v ? new Date(v).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Not available";
  const fields = [
    ["Email address", profile?.email || user?.email, Mail],
    ["Phone number", profile?.phone, Phone],
    ["Country", profile?.country, MapPin],
    ["Age", profile?.age, CalendarClock],
    ["Gender", profile?.gender, UserRound],
    ["Member approval", profile?.approval_status, BadgeCheck],
    ["Email verification", profile?.email_verified_at ? `Verified · ${date(profile.email_verified_at)}` : user?.email_confirmed_at ? "Verified" : "Not verified", ShieldCheck],
    ["Account created", date(user?.created_at), CalendarClock],
    ["Last sign in", date(user?.last_sign_in_at), Activity],
    ["Profile last updated", date(profile?.updated_at), CalendarClock],
  ] as const;
  return <section className="ng-admin-profile">
    {query.isPending ? <p>Loading your account details…</p> : query.isError ? <p role="alert">Could not load your profile. {query.error.message}</p> : <>
      <div className="ng-admin-profile-heading">
        <div className="ng-admin-profile-avatar">{name.split(/\s+/).map(part=>part[0]).join("").slice(0,2).toUpperCase()}</div>
        <div className="ng-admin-profile-identity"><h2>{name}</h2><p>{value(user?.email)}</p></div>
        <span className="ng-admin-profile-role"><ShieldCheck size={15}/> Administrator</span>
      </div>
      <section className="ng-admin-profile-section"><div className="ng-admin-profile-section-heading"><div><h3>Personal and account information</h3><p>Details associated with your signed-in account.</p></div></div>
        <div className="ng-admin-profile-grid">{fields.map(([label,v,Icon])=><div className="ng-admin-profile-field" key={label}><span className="ng-admin-profile-field-icon"><Icon size={17}/></span><div><span>{label}</span><strong>{value(v)}</strong></div></div>)}</div>
      </section>
      <section className="ng-admin-profile-section"><div className="ng-admin-profile-section-heading"><div><h3>Access and security</h3><p>Roles and identifiers associated with this account.</p></div></div>
        <div className="ng-admin-profile-security"><div><span>Assigned roles</span><strong>{roles.length ? roles.map(item=>item.role).join(", ") : "No role records found"}</strong></div><div><span>Account user ID</span><strong className="ng-admin-profile-id">{value(user?.id)}</strong></div><div><span>Authentication provider</span><strong>{value(user?.app_metadata?.provider ?? "Email / password")}</strong></div></div>
      </section>
      {!profile && <p className="ng-admin-profile-note">No member profile record is linked to this account yet. Available authentication and role details are shown above.</p>}
      <div className="ng-admin-profile-actions"><Button variant="outline" onClick={() => void query.refetch()}>Refresh details</Button><Button onClick={() => void signOut()}><LogOut size={16}/>Sign out</Button></div>
    </>}
  </section>;
}

function AdminOverview() {
  const query = useAdminPlatformData();
  const queryClient = useQueryClient();
  const data = query.data as { counts?: { members: number; pendingApprovals: number; openTickets: number; activeCourses: number; activeQuizzes: number } } | undefined;
  const stats = [
    { label: "Registered members", value: data?.counts?.members ?? 0, icon: UsersRound, href: "/admin/members" },
    { label: "Awaiting review", value: data?.counts?.pendingApprovals ?? 0, icon: ClipboardList, href: "/admin/members" },
    { label: "Open support", value: data?.counts?.openTickets ?? 0, icon: MessageCircle, href: "/admin/support" },
    { label: "Active courses", value: data?.counts?.activeCourses ?? 0, icon: BookOpen, href: "/admin/courses" },
    { label: "Active quizzes", value: data?.counts?.activeQuizzes ?? 0, icon: CircleHelp, href: "/admin/quizzes" },
  ];
  return <section className="ng-admin-overview">
    <div className="ng-admin-overview-heading"><div><h2>Overview</h2></div><span className="ng-admin-refresh-note">{query.isFetching ? "Updating…" : ""}</span></div>
    {query.isError ? <p role="alert" className="py-8 text-sm text-destructive">Could not load administration metrics. Open a section to continue.</p> : <div className="ng-admin-metrics">{stats.map(({label,value,icon:Icon,href})=><Link key={label} to={href as any} onMouseEnter={() => prefetchAdminSection(queryClient, href.replace("/admin/", ""))} onFocus={() => prefetchAdminSection(queryClient, href.replace("/admin/", ""))} onTouchStart={() => prefetchAdminSection(queryClient, href.replace("/admin/", ""))} className="ng-admin-metric"><span className="ng-admin-metric-label">{label}<Icon size={17}/></span><strong>{query.isPending ? "—" : value}</strong><span className="ng-admin-metric-link">Open section <ArrowUpRight size={13}/></span></Link>)}</div>}
  </section>;
}
