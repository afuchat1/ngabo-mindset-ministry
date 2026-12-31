import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Archive,
  BookOpen,
  Check,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  LifeBuoy,
  Link2,
  Network,
  MailCheck,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Send,
  Share2,
  Trash2,
  UsersRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useAdminPlatformData,
  useArchiveAdminCourse,
  useArchiveAdminQuiz,
  useDeleteAdminBankQuestion,
  useDeleteAdminCourse,
  useDeleteAdminQuiz,
  useReplyToSupportTicketAsAdmin,
  useReviewMemberApproval,
  useSaveAdminBankQuestion,
  useSaveAdminQuiz,
} from "./use-platform";
import { SearchableSelect } from "@/components/searchable-select";
import { EmptyState, ErrorState, LoadingState, SectionHeading, StatusPill } from "./shared";
import { formatCoursePrice, type BankQuestion, type Course, type MemberProfile, type SupportTicket } from "@/lib/member-platform";
import { courseFormatLabelFor } from "@/lib/course-media";
import { CourseSharePanel, CourseStudio } from "./course-studio";
import { supabase } from "@/integrations/supabase/client";
import "./workspace.css";
import { AdminNetworkGroups } from "./network-groups";
import { SupportChatWorkspace } from "./support-chat";
import { DeveloperCredit } from '@/components/developer-credit';
import { MemberSupportButton, MemberAccountActivity } from './member-account-activity';

type AdminTicket = SupportTicket & {
  member: MemberProfile | null;
  messages: Array<{ id: string; sender_role: string; body: string; created_at: string }>;
};
type AdminQuiz = {
  id: string;
  course_id: string;
  title: string;
  description: string;
  is_active: boolean;
};
type AdminQuizQuestion = {
  id: string;
  quiz_id: string;
  prompt: string;
  choices: string[];
  correct_index: number;
  position: number;
  bank_question_id?: string | null;
};
type ApprovalMember = MemberProfile & { approval: { status: string; rejection_reason: string | null } | null; role: "admin" | "user" | "staff" | "support" };
type AdminData = {
  profiles: MemberProfile[];
  roles: Array<{ user_id: string; role: "admin" | "user" | "staff" | "support" }>;
  approvals: ApprovalMember[];
  courses: Course[];
  quizzes: AdminQuiz[];
  quizQuestions: AdminQuizQuestion[];
  questionBank: BankQuestion[];
  enrollments: number;
  tickets: AdminTicket[];
  counts: {
    pendingApprovals: number;
    openTickets: number;
    activeCourses: number;
    activeQuizzes: number;
    members: number;
  };
};
type Section = "members" | "support" | "courses" | "quizzes" | "network";
type QuizQuestionDraft = { prompt: string; choices: string[]; correct_index: number; bank_question_id?: string | null };

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function memberName(member?: Pick<MemberProfile, "first_name" | "last_name"> | null) {
  return member ? [member.first_name, member.last_name].filter(Boolean).join(" ") || "Member" : "Member";
}

function memberInitials(member?: Pick<MemberProfile, "first_name" | "last_name"> | null) {
  return `${(member?.first_name?.[0] ?? "M").toUpperCase()}${(member?.last_name?.[0] ?? "").toUpperCase()}`;
}

function roleLabel(role: ApprovalMember["role"]) {
  return role === "admin" ? "Admin" : role === "staff" ? "Staff" : role === "support" ? "Support" : "Member";
}

export function AdminLearningSection({ initialSection = "members", fixedSection, supportTicketId }: { initialSection?: Section; fixedSection?: Section; supportTicketId?: string | undefined }) {
  const query = useAdminPlatformData();
  const [section, setSection] = useState<Section>(fixedSection ?? initialSection);
  const [search, setSearch] = useState("");
  useEffect(() => { if (fixedSection) setSection(fixedSection); else if (initialSection === "support") setSection("support"); }, [initialSection, fixedSection]);
  const data = query.data as AdminData | undefined;
  const chatOnly = fixedSection === "support";
  const sectionLabels: Array<{ key: Section; label: string; icon: typeof UsersRound }> = [
    { key: "members", label: "Members", icon: UsersRound },
    { key: "support", label: "Support", icon: LifeBuoy },
    { key: "courses", label: "Courses", icon: BookOpen },
    { key: "quizzes", label: "Quizzes", icon: CircleHelp },
    { key: "network", label: "Network", icon: Network },
  ];


  return (
    <main className={`mp-admin-shell ${section === "members" ? "mp-admin-overview" : ""}`}>
      <div className="mp-admin-inner">
        {!chatOnly && <div className="mp-admin-title">
          <div><h1>{fixedSection ? sectionLabels.find((item) => item.key === fixedSection)?.label ?? "Administration" : "Learning administration"}</h1></div>
        </div>}
        {query.isPending ? (
          <LoadingState label="Loading learning administration" />
        ) : query.isError ? (
          <ErrorState title="Administration data is unavailable" message={query.error instanceof Error ? query.error.message : "Please refresh and try again."} onRetry={() => void query.refetch()} />
        ) : data ? (
          <>
            {!fixedSection && <div className="mp-admin-stats">
              <AdminStat icon={UsersRound} value={data.counts.members} label="Members" />
              <AdminStat icon={ClipboardList} value={data.counts.pendingApprovals} label="Awaiting review" warm />
              <AdminStat icon={MessageCircle} value={data.counts.openTickets} label="Open support" />
              <AdminStat icon={BookOpen} value={data.counts.activeCourses} label="Active courses" warm />
              <AdminStat icon={CircleHelp} value={data.counts.activeQuizzes} label="Active quizzes" />
            </div>}
            {!fixedSection && <nav className="mp-tabs" role="tablist" aria-label="Admin learning sections">
              {sectionLabels.map(({ key, label, icon: Icon }) => {
                const count = key === "members"
                  ? data.counts.pendingApprovals
                  : key === "support"
                    ? data.counts.openTickets
                    : key === "courses"
                      ? data.counts.activeCourses
                       : key === "quizzes" ? data.counts.activeQuizzes : 0;
                return (
                <button type="button" key={key} role="tab" aria-selected={section === key} className="mp-tab" onClick={() => setSection(key)}>
                  <Icon className="mr-1 inline-block align-[-3px]" size={14} /> {label}
                  {count > 0 ? <span className="ml-1 rounded-full bg-brand-soft px-1.5 py-0.5 text-[13px] text-primary" aria-label={`${count} ${label.toLowerCase()}`}>{count > 99 ? "99+" : count}</span> : null}
                </button>
              );})}
            </nav>}
            
            {section === "members" && <MemberReview data={data} search={search} setSearch={setSearch} />}
            {section === "support" && <AdminSupport tickets={data.tickets} initialTicketId={supportTicketId} />}
            {section === "courses" && (
              <CourseManagement
                courses={data.courses}
                members={data.approvals}
                tickets={data.tickets.map((ticket) => ({ id: ticket.id, subject: ticket.subject }))}
              />
            )}
            {section === "quizzes" && (
              <QuizManagement
                quizzes={data.quizzes}
                courses={data.courses}
                questions={data.quizQuestions ?? []}
                questionBank={data.questionBank ?? []}
              />
            )}
            {section === "network" && <AdminNetworkGroups />}
          </>
        ) : null}
        {!chatOnly && <footer className="mp-footer"><span>NGABO (MMA)</span><DeveloperCredit /></footer>}
      </div>
    </main>
  );
}

function AdminStat({ icon: Icon, value, label, warm = false }: { icon: typeof UsersRound; value: number; label: string; warm?: boolean }) {
  return <div className="mp-admin-stat"><div className="mb-2 flex items-center justify-between"><span>{label}</span><Icon size={15} className="text-[#DE3F20]" /></div><strong>{value}</strong></div>;
}


function MemberReview({ data, search, setSearch }: { data: AdminData; search: string; setSearch: (value: string) => void }) {
  const review = useReviewMemberApproval();
  const queryClient = useQueryClient();
  const [roleBusy, setRoleBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);
  const [declineReason, setDeclineReason] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const filteredMembers = useMemo(() => {
    const term = search.toLowerCase().trim();
    return data.approvals.filter((member) => {
      const haystack = [member.first_name, member.last_name, member.email, member.country, member.phone].filter(Boolean).join(" ").toLowerCase();
      return haystack.includes(term) && (statusFilter === "all" || member.approval_status === statusFilter);
    });
  }, [data.approvals, search, statusFilter]);
  const active = data.approvals.find((member) => member.user_id === selectedId) ?? null;
  const filters = [
    { key: "all" as const, label: "All members", count: data.approvals.length },
    { key: "pending" as const, label: "Pending", count: data.approvals.filter((member) => member.approval_status === "pending").length },
    { key: "approved" as const, label: "Approved", count: data.approvals.filter((member) => member.approval_status === "approved").length },
    { key: "rejected" as const, label: "Declined", count: data.approvals.filter((member) => member.approval_status === "rejected").length },
  ];
  async function setRole(user_id: string, role: "admin" | "user" | "staff" | "support") {
    setError(""); setRoleBusy(true);
    try {
      const { error: roleError } = await supabase.rpc("admin_set_user_role", { p_user_id: user_id, p_role: role });
      if (roleError) throw roleError;
      await queryClient.invalidateQueries({ queryKey: ["member-platform", "admin"] });
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update this user role."); }
    finally { setRoleBusy(false); }
  }
  async function setStatus(user_id: string, status: "approved" | "rejected", reason?: string) {
    setError(""); setReceipt("");
    try {
      const result = await review.mutateAsync({ user_id, status, rejection_reason: reason });
      const member = data.approvals.find((entry) => entry.user_id === user_id);
      const name = member ? memberName(member) : "This member";
      const outcome = status === "approved" ? "approved" : "declined";
      const address = member?.email ?? "the member";
      const delivery = result.email.sent
        ? `A confirmation email was sent to ${address}.`
        : `The confirmation email could not be sent. Check the email setup.`;
      setReceipt(`${name} was ${outcome}. ${delivery}`);
      setDeclining(false);
      setDeclineReason("");
    }
    catch (err) { setError(err instanceof Error ? err.message : "Could not update member access."); }
  }
  return (
    <section className="mp-admin-panel mp-members">
      <div className="mp-members-top">
        <label className="mp-members-search">
          <Search size={16} />
          <input aria-label="Search members" placeholder="Search members" value={search} onChange={(event) => setSearch(event.target.value)} />
          {search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")}><X size={14} /></button>}
        </label>
      </div>
      <div className="mp-members-filters" role="tablist" aria-label="Filter members by approval status">
        {filters.map((filter) => <button key={filter.key} type="button" role="tab" aria-selected={statusFilter === filter.key} className="mp-members-chip" onClick={() => setStatusFilter(filter.key)}>{filter.label}<span>{filter.count}</span></button>)}
      </div>
      {!filteredMembers.length ? (
        <EmptyState icon={UsersRound} title="No members found" detail={search ? "Try another search or clear the filter." : "There are no members in this category yet."} action={search ? <Button size="sm" variant="outline" onClick={() => setSearch("")}>Clear search</Button> : undefined} />
      ) : (
        <ul className="mp-members-list" aria-label="Registered users">
          {filteredMembers.map((member) => (
            <li key={member.user_id}>
              <button type="button" className="mp-member-card" onClick={() => { setSelectedId(member.user_id); setError(""); setReceipt(""); setDeclining(false); setDeclineReason(""); }}>
                <span className="mp-member-card-avatar" aria-hidden="true">{memberInitials(member)}</span>
                <span className="mp-member-card-body">
                  <strong className="mp-member-card-name">{memberName(member)}</strong>
                  <span className="mp-member-card-email">{member.email || "No email on file"}</span>
                  <span className="mp-member-card-meta">
                    <StatusPill status={member.approval_status} />
                    <span>{member.country || "Country not set"}</span>
                    <span aria-hidden="true">·</span>
                    <span>Joined {formatDate(member.created_at)}</span>
                    {member.role !== "user" && <span className="mp-member-card-role">{roleLabel(member.role)}</span>}
                  </span>
                </span>
                <ChevronRight size={18} className="mp-member-card-chevron" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!active} onOpenChange={(open) => { if (!open) { setSelectedId(null); setError(""); setReceipt(""); setDeclining(false); setDeclineReason(""); } }}>
        <DialogContent className="mp-modal-content mp-member-sheet sm:max-w-xl">
          {active && <>
            <DialogHeader className="mp-member-sheet-head">
              <span className="mp-member-card-avatar mp-member-sheet-avatar" aria-hidden="true">{memberInitials(active)}</span>
              <div className="mp-member-sheet-identity">
                <DialogTitle>{memberName(active)}</DialogTitle>
                <DialogDescription>{active.email || "No email on file"}</DialogDescription>
                <StatusPill status={active.approval_status} />
              </div>
            </DialogHeader>
            <div className="mp-member-sheet-actions">
              {active.approval_status !== "approved" && <Button className="mp-btn-primary mp-member-action" disabled={!active.email_verified_at || review.isPending} onClick={() => void setStatus(active.user_id, "approved")} title={!active.email_verified_at ? "Member must verify email before approval" : "Approve member"}><Check size={16} />{review.isPending ? "Updating…" : "Approve access"}</Button>}
              <div className="mp-member-sheet-secondary">
                <MemberSupportButton member={active} />
                {active.approval_status !== "rejected" && !declining && <Button variant="outline" disabled={review.isPending} onClick={() => { setDeclining(true); setError(""); setReceipt(""); }}>Decline application</Button>}
              </div>
            </div>
            {declining && (
              <div className="mp-member-sheet-decline">
                <Label htmlFor="member-decline-reason">Reason for declining</Label>
                <textarea id="member-decline-reason" className="mp-textarea" maxLength={500} value={declineReason} onChange={(event) => setDeclineReason(event.target.value)} placeholder="What should the member correct?" />
                <div className="mp-member-sheet-secondary">
                  <Button className="mp-btn-small" disabled={!declineReason.trim() || review.isPending} onClick={() => void setStatus(active.user_id, "rejected", declineReason.trim())}>{review.isPending ? "Updating…" : "Confirm decline"}</Button>
                  <Button variant="outline" className="mp-btn-small" disabled={review.isPending} onClick={() => { setDeclining(false); setDeclineReason(""); }}>Cancel</Button>
                </div>
              </div>
            )}
            {receipt && <p className="mp-member-sheet-note" role="status">{receipt}</p>}
            {error && <p className="mp-form-error" role="alert">{error}</p>}
            <div className="mp-member-role-row">
              <Label htmlFor="member-role">Role</Label>
              <SearchableSelect
                id="member-role"
                ariaLabel="Role"
                searchPlaceholder="Search roles"
                className="mp-select"
                wrapperClassName="mp-member-role-select"
                value={active.role}
                disabled={roleBusy}
                onChange={(next) => void setRole(active.user_id, next as "admin" | "user" | "staff" | "support")}
                options={[
                  { value: "user", label: "Member" },
                  { value: "support", label: "Support team" },
                  { value: "staff", label: "Staff" },
                  { value: "admin", label: "Admin" },
                ]}
              />
            </div>
            <dl className="mp-member-facts">
              <div className="mp-member-fact"><dt>Phone</dt><dd>{active.phone || "—"}</dd></div>
              <div className="mp-member-fact"><dt>Country</dt><dd>{active.country || "—"}</dd></div>
              <div className="mp-member-fact"><dt>Age</dt><dd>{active.age ?? "—"}</dd></div>
              <div className="mp-member-fact"><dt>Gender</dt><dd>{active.gender ? active.gender.replaceAll("_", " ").replace(/^./, (character) => character.toUpperCase()) : "—"}</dd></div>
              <div className="mp-member-fact"><dt>Email verification</dt><dd>{active.email_verified_at ? "Verified" : "Not verified"}</dd></div>
              <div className="mp-member-fact"><dt>Joined</dt><dd>{formatDate(active.created_at)}</dd></div>
              {active.approval?.rejection_reason && <div className="mp-member-fact"><dt>Decline reason</dt><dd>{active.approval.rejection_reason}</dd></div>}
            </dl>
            <MemberAccountActivity key={active.user_id} userId={active.user_id} />
          </>}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function AdminSupport({ tickets, initialTicketId }: { tickets: AdminTicket[]; initialTicketId?: string | undefined }) {
  const reply = useReplyToSupportTicketAsAdmin();
  return (
    <SupportChatWorkspace
      viewer="staff"
      tickets={tickets}
      sending={reply.isPending}
      initialTicketId={initialTicketId}
      onSend={async input => { await reply.mutateAsync({ ticket_id: input.ticket_id, message: input.message, resolve: input.resolve ?? false, attachment: input.attachment ?? null, reply_to: input.reply_to ?? null }); }}
    />
  );
}

function CourseManagement({
  courses,
  members,
  tickets,
}: {
  courses: Course[];
  members: MemberProfile[];
  tickets: Array<{ id: string; subject: string }>;
}) {
  const archive = useArchiveAdminCourse();
  const remove = useDeleteAdminCourse();
  const [studioOpen, setStudioOpen] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [sharing, setSharing] = useState<Course | null>(null);
  const [confirming, setConfirming] = useState<Course | null>(null);
  const [deleting, setDeleting] = useState<Course | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const activeCourses = courses.filter((course) => course.is_active);
  const archivedCourses = courses.filter((course) => !course.is_active);
  const freeCourses = courses.filter((course) => course.price === 0);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return courses;
    return courses.filter((course) => `${course.title ?? ""} ${course.description ?? ""}`.toLowerCase().includes(term));
  }, [courses, search]);

  function show(course?: Course) {
    setError("");
    setEditing(course ?? null);
    setStudioOpen(true);
  }

  async function confirmArchive() {
    if (!confirming) return;
    setError("");
    try {
      await archive.mutateAsync(confirming.id);
      setConfirming(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not archive this course.");
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setError("");
    try {
      await remove.mutateAsync(deleting.id);
      setDeleting(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this course.");
    }
  }

  return (
    <section className="mp-admin-panel">
      <SectionHeading
        title="Course catalogue"
        detail={`${activeCourses.length} active · ${archivedCourses.length} archived · archiving hides a course from members.`}
        action={<Button size="sm" className="mp-btn-primary mp-btn-small" onClick={() => show()}><Plus size={14} /> Add course</Button>}
      />
      {!courses.length ? (
        <EmptyState icon={BookOpen} title="Your catalogue is ready for its first course" detail="Create a learning path to make it available to approved NGABO members." action={<Button className="mp-btn-primary" onClick={() => show()}>Create a course</Button>} />
      ) : (
        <>
          <div className="mp-admin-stats">
            <AdminStat icon={BookOpen} value={activeCourses.length} label="Active courses" />
            <AdminStat icon={Archive} value={archivedCourses.length} label="Archived" />
            <AdminStat icon={BookOpen} value={freeCourses.length} label="Free courses" />
          </div>
          <label className="mp-members-search mb-3.5">
            <Search size={16} />
            <input aria-label="Search courses" placeholder="Search courses" value={search} onChange={(event) => setSearch(event.target.value)} />
            {search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")}><X size={14} /></button>}
          </label>
          {!filtered.length ? (
            <p className="mp-course-empty">No course matches “{search.trim()}”.</p>
          ) : (
            <div className="mp-course-manage-grid">
              {filtered.map((course) => (
                <article className="mp-course-manage-card" key={course.id}>
                  {course.banner_url && (
                    <div className="course-manage-banner"><img src={course.banner_url} alt="" loading="lazy" /></div>
                  )}
                  <div className="mp-course-manage-head">
                    <h3>{course.title}</h3>
                    <StatusPill status={course.is_active ? "active" : "archived"} />
                  </div>
                  <div className="course-manage-flags">
                    <span className={`course-format is-${course.content_format ?? "text"}`}>{courseFormatLabelFor(course)}</span>
                    <span className="mp-course-manage-price">{formatCoursePrice(course.price, course.currency)}</span>
                  </div>
                  <p>{course.description || "No description added yet."}</p>
                  <div className="mp-course-manage-meta">
                    <span>Created {formatDate(course.created_at)}</span>
                    <div className="mp-admin-actions">
                      <button type="button" className="mp-admin-action" aria-label={`Share ${course.title}`} title={`Share ${course.title}`} onClick={() => setSharing(course)}><Share2 size={14} /></button>
                      <button type="button" className="mp-admin-action" aria-label={`Edit ${course.title}`} title={`Edit ${course.title}`} onClick={() => show(course)}><Pencil size={14} /></button>
                      {course.is_active && <button type="button" className="mp-admin-action danger" aria-label={`Archive ${course.title}`} title={`Archive ${course.title}`} onClick={() => setConfirming(course)}><Archive size={14} /></button>}
                      {!course.is_active && <button type="button" className="mp-admin-action danger" aria-label={`Delete ${course.title}`} title={`Delete ${course.title}`} onClick={() => setDeleting(course)}><Trash2 size={14} /></button>}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
      {error && <p className="mp-form-error mt-3" role="alert">{error}</p>}
      <CourseStudio
        open={studioOpen}
        onOpenChange={(value) => { setStudioOpen(value); if (!value) setEditing(null); }}
        course={editing}
        members={members}
        tickets={tickets}
      />
      <Dialog open={Boolean(sharing)} onOpenChange={(value) => { if (!value) setSharing(null); }}>
        <DialogContent className="mp-modal-content course-studio-dialog sm:max-w-lg">
          <DialogHeader><DialogTitle className="mp-dialog-title">Share “{sharing?.title}”</DialogTitle><DialogDescription>Send the link to anyone, post it in a chat, or hand it to a member.</DialogDescription></DialogHeader>
          {sharing && <CourseSharePanel course={sharing} members={members} tickets={tickets} />}
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(confirming)} onOpenChange={(openValue) => { if (!openValue) setConfirming(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle className="mp-dialog-title">Archive this course?</DialogTitle><DialogDescription><strong>{confirming?.title}</strong> will no longer appear in the member catalogue. This does not remove existing enrollment records.</DialogDescription></DialogHeader>
          {error && <p className="mp-form-error" role="alert">{error}</p>}
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setConfirming(null)}>Keep course</Button><Button variant="destructive" disabled={archive.isPending} onClick={() => void confirmArchive()}>{archive.isPending ? "Archiving…" : "Archive course"}</Button></div>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(deleting)} onOpenChange={(openValue) => { if (!openValue) setDeleting(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle className="mp-dialog-title">Delete this course permanently?</DialogTitle><DialogDescription><strong>{deleting?.title}</strong> and its enrollments, quizzes, quiz attempts and share links will be removed. This cannot be undone.</DialogDescription></DialogHeader>
          {error && <p className="mp-form-error" role="alert">{error}</p>}
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setDeleting(null)}>Keep course</Button><Button variant="destructive" disabled={remove.isPending} onClick={() => void confirmDelete()}>{remove.isPending ? "Deleting…" : "Delete course"}</Button></div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

type QuizDraft = {
  id?: string;
  title: string;
  description: string;
  course_id: string;
  is_active: boolean;
  questions: QuizQuestionDraft[];
};
function freshQuestion(): QuizQuestionDraft { return { prompt: "", choices: ["", ""], correct_index: 0 }; }
const blankQuiz = (): QuizDraft => ({ title: "", description: "", course_id: "", is_active: true, questions: [freshQuestion()] });

function QuizManagement({
  quizzes,
  courses,
  questions,
  questionBank,
}: {
  quizzes: AdminQuiz[];
  courses: Course[];
  questions: AdminQuizQuestion[];
  questionBank: BankQuestion[];
}) {
  const save = useSaveAdminQuiz();
  const archive = useArchiveAdminQuiz();
  const saveBank = useSaveAdminBankQuestion();
  const removeBank = useDeleteAdminBankQuestion();
  const remove = useDeleteAdminQuiz();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<QuizDraft>(blankQuiz());
  const [confirming, setConfirming] = useState<AdminQuiz | null>(null);
  const [deleting, setDeleting] = useState<AdminQuiz | null>(null);
  const [error, setError] = useState("");
  const activeCourses = courses.filter((course) => course.is_active);
  const courseName = (courseId: string) => courses.find((course) => course.id === courseId)?.title ?? "Course not found";

  function show(quiz?: AdminQuiz) {
    setError("");
    if (quiz) {
      const existing = questions
        .filter((question) => question.quiz_id === quiz.id)
        .sort((left, right) => left.position - right.position)
        .map((question) => ({
          prompt: question.prompt ?? "",
          choices: Array.isArray(question.choices) ? question.choices.map(String) : [],
          correct_index: question.correct_index ?? 0,
          bank_question_id: question.bank_question_id ?? null,
        }));
      setDraft({
        id: quiz.id,
        title: quiz.title ?? "",
        description: quiz.description ?? "",
        course_id: quiz.course_id,
        is_active: quiz.is_active,
        questions: existing.length ? existing : [freshQuestion()],
      });
    } else {
      setDraft({ ...blankQuiz(), course_id: activeCourses[0]?.id ?? "" });
    }
    setOpen(true);
  }

  function updateQuestion(index: number, update: Partial<QuizQuestionDraft>) {
    setDraft((current) => ({ ...current, questions: current.questions.map((question, position) => position === index ? { ...question, ...update } : question) }));
  }

  function updateChoice(questionIndex: number, choiceIndex: number, value: string) {
    setDraft((current) => ({ ...current, questions: current.questions.map((question, position) => {
      if (position !== questionIndex) return question;
      return { ...question, choices: question.choices.map((choice, index) => index === choiceIndex ? value : choice) };
    }) }));
  }

  function addChoice(questionIndex: number) {
    setDraft((current) => ({ ...current, questions: current.questions.map((question, index) => index === questionIndex && question.choices.length < 8 ? { ...question, choices: [...question.choices, ""] } : question) }));
  }

  function removeChoice(questionIndex: number, choiceIndex: number) {
    setDraft((current) => ({ ...current, questions: current.questions.map((question, index) => {
      if (index !== questionIndex || question.choices.length <= 2) return question;
      const choices = question.choices.filter((_, choiceIndexValue) => choiceIndexValue !== choiceIndex);
      const correct_index = question.correct_index === choiceIndex ? 0 : question.correct_index > choiceIndex ? question.correct_index - 1 : question.correct_index;
      return { ...question, choices, correct_index };
    }) }));
  }

  function linkBankQuestion(bankId: string) {
    const saved = questionBank.find((question) => question.id === bankId);
    if (!saved) return;
    setDraft((current) => ({
      ...current,
      questions: [
        ...current.questions,
        {
          prompt: saved.prompt,
          choices: Array.isArray(saved.choices) ? saved.choices.map(String) : [],
          correct_index: saved.correct_index,
          bank_question_id: saved.id,
        },
      ],
    }));
  }

  async function saveQuestionToBank(questionIndex: number) {
    const question = draft.questions[questionIndex];
    if (!question) return;
    setError("");
    if (!question.prompt.trim() || question.choices.length < 2 || !question.choices.every((choice) => choice.trim())) {
      setError("Complete this question and its answer choices before saving it to the bank.");
      return;
    }
    try {
      const saved = await saveBank.mutateAsync({
        id: question.bank_question_id ?? undefined,
        prompt: question.prompt.trim(),
        choices: question.choices.map((choice) => choice.trim()),
        correct_index: question.correct_index,
      });
      updateQuestion(questionIndex, { bank_question_id: saved.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this question to the bank.");
    }
  }

  async function deleteBankQuestion(id: string) {
    setError("");
    try {
      await removeBank.mutateAsync(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this saved question.");
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!draft.course_id) {
      setError("Choose a course for this quiz.");
      return;
    }
    if (!draft.questions.every((question) => question.prompt.trim() && question.choices.length >= 2 && question.choices.every((choice) => choice.trim()))) {
      setError("Complete every question and answer choice before saving.");
      return;
    }
    try {
      await save.mutateAsync({
        id: draft.id,
        title: draft.title.trim(),
        description: draft.description.trim(),
        course_id: draft.course_id,
        is_active: draft.is_active,
        questions: draft.questions.map((question) => ({
          prompt: question.prompt.trim(),
          choices: question.choices.map((choice) => choice.trim()),
          correct_index: question.correct_index,
          bank_question_id: question.bank_question_id ?? null,
        })),
      });
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this quiz.");
    }
  }

  async function confirmArchive() {
    if (!confirming) return;
    setError("");
    try {
      await archive.mutateAsync(confirming.id);
      setConfirming(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not archive this quiz.");
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setError("");
    try {
      await remove.mutateAsync(deleting.id);
      setDeleting(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this quiz.");
    }
  }

  return (
    <section className="mp-admin-panel">
      <SectionHeading
        title="Quiz library"
        action={<Button size="sm" className="mp-btn-primary mp-btn-small" onClick={() => show()} disabled={!activeCourses.length} title={!activeCourses.length ? "Add an active course first" : "Add quiz"}><Plus size={14} /> Add quiz</Button>}
      />
      {!quizzes.length ? (
        <EmptyState icon={CircleHelp} title="No quizzes yet" detail={activeCourses.length ? "Add a quiz to help members reflect on a course." : "Create an active course before adding a quiz."} action={activeCourses.length ? <Button className="mp-btn-primary" onClick={() => show()}>Create a quiz</Button> : undefined} />
      ) : (
        <div className="mp-admin-table-wrap">
          <table className="mp-admin-table">
            <thead><tr><th>Quiz</th><th>Course</th><th>Member visibility</th><th>Created</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{quizzes.map((quiz) => (
              <tr key={quiz.id}>
                <td><strong>{quiz.title}</strong><div className="mt-1 max-w-sm truncate text-[13px] text-muted-foreground">{quiz.description}</div></td>
                <td>{courseName(quiz.course_id)}</td>
                <td><StatusPill status={quiz.is_active ? "active" : "archived"} /></td>
                <td>{formatDate((quiz as AdminQuiz & { created_at?: string }).created_at)}</td>
                <td><div className="mp-admin-actions">
                  <button type="button" className="mp-admin-action" aria-label={`Edit ${quiz.title}`} title={`Edit ${quiz.title}`} onClick={() => show(quiz)}><Pencil size={14} /></button>
                  {quiz.is_active && <button type="button" className="mp-admin-action danger" aria-label={`Archive ${quiz.title}`} title={`Archive ${quiz.title}`} onClick={() => setConfirming(quiz)}><Archive size={14} /></button>}
                  {!quiz.is_active && <button type="button" className="mp-admin-action danger" aria-label={`Delete ${quiz.title}`} title={`Delete ${quiz.title}`} onClick={() => setDeleting(quiz)}><Trash2 size={14} /></button>}
                </div></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <section className="mp-panel mt-4" aria-label="Question bank">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <strong className="text-sm">Question bank</strong>
            <p className="m-0 text-[13px] text-muted-foreground">
              Save a question once and link it into any quiz.
            </p>
          </div>
          <span className="mp-card-meta">{questionBank.length} saved</span>
        </div>
        {questionBank.length === 0 ? (
          <p className="course-comments-muted mt-2">
            No saved questions yet. Save a question from a quiz to reuse it here.
          </p>
        ) : (
          <div className="course-bank-list">
            {questionBank.map((question) => (
              <div className="course-bank-item" key={question.id}>
                <div className="course-bank-item-body">
                  <strong>{question.prompt}</strong>
                  <span>
                    {Array.isArray(question.choices) ? question.choices.length : 0} choices · correct:{" "}
                    {Array.isArray(question.choices)
                      ? question.choices[question.correct_index] ?? "—"
                      : "—"}
                  </span>
                </div>
                <button
                  type="button"
                  className="mp-icon-button"
                  aria-label={`Delete saved question ${question.prompt}`}
                  title="Delete saved question"
                  onClick={() => void deleteBankQuestion(question.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
      {error && !open && <p className="mp-form-error mt-3" role="alert">{error}</p>}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="mp-modal-content sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">{draft.id ? "Edit quiz" : "Create a quiz"}</DialogTitle>
            <DialogDescription>{draft.id ? "Update the quiz and its questions. Saving replaces the quiz’s questions with the set below." : "Create a short reflection connected to one of your courses."}</DialogDescription>
          </DialogHeader>
          <form className="mp-form-stack" onSubmit={submit}>
            <div className="mp-form-grid">
              <div className="mp-field"><Label htmlFor="admin-quiz-title">Quiz title</Label><Input id="admin-quiz-title" required maxLength={160} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></div>
              <div className="mp-field"><Label htmlFor="admin-quiz-course">Course</Label><SearchableSelect id="admin-quiz-course" ariaLabel="Course" placeholder="Choose a course" searchPlaceholder="Search courses" className="mp-select" value={draft.course_id} onChange={(next) => setDraft({ ...draft, course_id: next })} options={[{ value: "", label: "Choose a course" }, ...activeCourses.map((course) => ({ value: course.id, label: course.title }))]} /></div>
            </div>
            <div className="mp-field"><Label htmlFor="admin-quiz-description">Description</Label><Textarea id="admin-quiz-description" maxLength={1200} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></div>
            <div className="flex items-center justify-between gap-3"><span className="mp-label">Questions</span><Button type="button" variant="outline" size="sm" className="mp-btn-small" onClick={() => setDraft((current) => ({ ...current, questions: [...current.questions, freshQuestion()] }))}><Plus size={13} /> Add question</Button></div>
            {questionBank.length > 0 && (
              <div className="course-bank-link-row">
                <Label htmlFor="admin-quiz-link-question" className="mp-label">
                  <span className="inline-flex items-center gap-1"><Link2 size={13} /> Link a saved question</span>
                </Label>
                <select
                  id="admin-quiz-link-question"
                  className="mp-select"
                  value=""
                  onChange={(event) => {
                    const value = event.target.value;
                    event.target.value = "";
                    if (value) linkBankQuestion(value);
                  }}
                >
                  <option value="">Choose from the question bank…</option>
                  {questionBank.map((question) => (
                    <option key={question.id} value={question.id}>
                      {question.prompt.slice(0, 90)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid gap-3">
              {draft.questions.map((question, questionIndex) => (
                <fieldset className="mp-question-editor" key={questionIndex}>
                  <legend className="sr-only">Question {questionIndex + 1}</legend>
                  <div className="mp-question-editor-header">
                    <span>
                      Question {questionIndex + 1}
                      {question.bank_question_id ? " · linked to question bank" : ""}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="text-[12.5px] font-bold text-primary"
                        disabled={saveBank.isPending}
                        onClick={() => void saveQuestionToBank(questionIndex)}
                      >
                        {question.bank_question_id ? "Update saved question" : "Save to bank"}
                      </button>
                      {draft.questions.length > 1 && <button className="mp-icon-button" type="button" aria-label={`Remove question ${questionIndex + 1}`} onClick={() => setDraft((current) => ({ ...current, questions: current.questions.filter((_, index) => index !== questionIndex) }))}><X size={14} /></button>}
                    </div>
                  </div>
                  <div className="mp-field"><Label htmlFor={`quiz-prompt-${questionIndex}`}>Prompt</Label><Textarea id={`quiz-prompt-${questionIndex}`} required maxLength={1000} value={question.prompt} onChange={(event) => updateQuestion(questionIndex, { prompt: event.target.value })} placeholder="What would you like members to reflect on?" /></div>
                  <div className="mt-3 flex items-center justify-between gap-3"><span className="mp-label">Answer choices <span className="font-normal text-muted-foreground">· mark the correct answer</span></span>{question.choices.length < 8 && <button type="button" className="text-[13px] font-bold text-primary" onClick={() => addChoice(questionIndex)}>Add choice</button>}</div>
                  {question.choices.map((choice, choiceIndex) => (
                    <div className="mp-question-choice" key={choiceIndex}>
                      <label className="mp-radio-label"><input type="radio" name={`correct-${questionIndex}`} checked={question.correct_index === choiceIndex} onChange={() => updateQuestion(questionIndex, { correct_index: choiceIndex })} aria-label={`Mark choice ${choiceIndex + 1} correct`} /> Correct</label>
                      <div className="flex gap-2"><Input required maxLength={300} aria-label={`Question ${questionIndex + 1}, choice ${choiceIndex + 1}`} placeholder={`Choice ${choiceIndex + 1}`} value={choice} onChange={(event) => updateChoice(questionIndex, choiceIndex, event.target.value)} />{question.choices.length > 2 && <button type="button" className="mp-icon-button" aria-label={`Remove choice ${choiceIndex + 1}`} onClick={() => removeChoice(questionIndex, choiceIndex)}><X size={13} /></button>}</div>
                    </div>
                  ))}
                </fieldset>
              ))}
            </div>
            <label className="mp-check-row"><input type="checkbox" checked={draft.is_active} onChange={(event) => setDraft({ ...draft, is_active: event.target.checked })} /> Available to enrolled members</label>
            {error && <p className="mp-form-error" role="alert">{error}</p>}
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button className="mp-btn-primary" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save quiz"} <Check size={14} /></Button></div>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(confirming)} onOpenChange={(openValue) => { if (!openValue) setConfirming(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle className="mp-dialog-title">Archive this quiz?</DialogTitle><DialogDescription><strong>{confirming?.title}</strong> will no longer appear as an available quiz to members.</DialogDescription></DialogHeader>
          {error && <p className="mp-form-error" role="alert">{error}</p>}
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setConfirming(null)}>Keep quiz</Button><Button variant="destructive" disabled={archive.isPending} onClick={() => void confirmArchive()}>{archive.isPending ? "Archiving…" : "Archive quiz"}</Button></div>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(deleting)} onOpenChange={(openValue) => { if (!openValue) setDeleting(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle className="mp-dialog-title">Delete this quiz permanently?</DialogTitle><DialogDescription><strong>{deleting?.title}</strong> and its questions and member attempts will be removed. This cannot be undone.</DialogDescription></DialogHeader>
          {error && <p className="mp-form-error" role="alert">{error}</p>}
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setDeleting(null)}>Keep quiz</Button><Button variant="destructive" disabled={remove.isPending} onClick={() => void confirmDelete()}>{remove.isPending ? "Deleting…" : "Delete quiz"}</Button></div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
