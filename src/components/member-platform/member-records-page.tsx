import { useEffect, useState } from "react";
import {
  Award,
  ChevronDown,
  Download,
  Mail,
  Newspaper,
  ClipboardList,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState, MemberWorkspace } from "./shared";
import { useMemberRecords } from "./use-credentials";
import { ReportTicketWorkspace, useReportTicketUnreadCount } from "./report-ticket-chat";
import {
  loadRecordReads,
  markRecordRead,
  onRecordReadsChange,
  unreadRecords,
} from "./record-reads";
import {
  downloadCertificate,
  formatRecordDate,
  type Certificate,
  type CourseReport,
  type Newsletter,
} from "@/lib/credentials";
import "./credentials.css";

type Tab = "reports" | "certificates" | "newsletters";

type MemberReport = CourseReport & { course_title: string | null };

export function MemberRecords() {
  const query = useMemberRecords();
  const [tab, setTab] = useState<Tab>("reports");
  const [search, setSearch] = useState("");
  const [openCertificate, setOpenCertificate] = useState<string | null>(null);
  const [openNewsletter, setOpenNewsletter] = useState<string | null>(null);
  const [certificateReads, setCertificateReads] = useState(() => loadRecordReads("certificate"));
  const [newsletterReads, setNewsletterReads] = useState(() => loadRecordReads("newsletter"));
  const reports = (query.data?.reports ?? []) as MemberReport[];
  const certificates = query.data?.certificates ?? [];
  const newsletters = query.data?.newsletters ?? [];

  useEffect(
    () =>
      onRecordReadsChange(() => {
        setCertificateReads(loadRecordReads("certificate"));
        setNewsletterReads(loadRecordReads("newsletter"));
      }),
    [],
  );

  // A member with many records searches the list they are looking at.
  const term = search.trim().toLowerCase();
  const plain = (html: string) => html.replace(/<[^>]+>/g, " ");
  const matches = (parts: Array<string | null | undefined>) =>
    parts.filter(Boolean).join(" ").toLowerCase().includes(term);
  const certificateList = certificates as Certificate[];
  const visibleCertificates = !term
    ? certificateList
    : certificateList.filter((certificate) =>
        matches([
          certificate.course_title,
          certificate.achievement,
          certificate.certificate_number,
          certificate.recipient_name,
        ]),
      );
  const newsletterList = newsletters as Newsletter[];
  const visibleNewsletters = !term
    ? newsletterList
    : newsletterList.filter((newsletter) =>
        matches([newsletter.subject, plain(newsletter.body ?? "")]),
      );

  // Tab indicators show unread items only, not totals. Report tickets count
  // unread replies until the member answers; certificates and newsletters count
  // until the member opens them.
  const reportUnread = useReportTicketUnreadCount(reports);
  const certificateUnread = unreadRecords(certificateList, certificateReads);
  const newsletterUnread = unreadRecords(newsletterList, newsletterReads);

  const tabs: Array<{ key: Tab; label: string; icon: typeof ClipboardList; unread: number }> = [
    { key: "reports", label: "Report tickets", icon: ClipboardList, unread: reportUnread },
    { key: "certificates", label: "Certificates", icon: Award, unread: certificateUnread },
    { key: "newsletters", label: "Newsletters", icon: Newspaper, unread: newsletterUnread },
  ];

  function toggleCertificate(id: string) {
    setOpenCertificate((current) => {
      if (current === id) return null;
      markRecordRead("certificate", id);
      return id;
    });
  }

  function toggleNewsletter(id: string) {
    setOpenNewsletter((current) => {
      if (current === id) return null;
      markRecordRead("newsletter", id);
      return id;
    });
  }

  return (
    <MemberWorkspace
      active="/dashboard/records"
      title="Reports & certificates"
      description="Your progress reports, earned certificates and ministry newsletters."
    >
      <nav className="mp-tabs" role="tablist" aria-label="Records">
        {tabs.map(({ key, label, icon: Icon, unread }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className="mp-tab"
            onClick={() => {
              setTab(key);
              setSearch("");
            }}
          >
            <Icon className="mp-tab-icon" size={16} aria-hidden="true" />
            <span className="mp-tab-label">{label}</span>
            {unread > 0 && (
              <span
                className="mp-tab-badge"
                aria-label={`${unread} unread ${unread === 1 ? "item" : "items"}`}
              >
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </button>
        ))}
      </nav>

      {tab !== "reports" &&
        (tab === "certificates" ? certificates.length : newsletters.length) > 0 && (
          <label className="mp-members-search">
            <Search size={16} />
            <input
              aria-label="Search your records"
              placeholder="Search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {search && (
              <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>
                <X size={14} />
              </button>
            )}
          </label>
        )}

      {query.isPending ? (
        <LoadingState label="Loading your records" />
      ) : query.isError ? (
        <ErrorState
          message={query.error instanceof Error ? query.error.message : undefined}
          onRetry={() => void query.refetch()}
        />
      ) : tab === "reports" ? (
        <ReportTicketWorkspace viewer="member" tickets={reports} />
      ) : tab === "certificates" ? (
        !certificates.length ? (
          <EmptyState
            icon={Award}
            title="No certificates yet"
            detail="Finish a course and your certificate will appear here with a PDF you can download."
          />
        ) : !visibleCertificates.length ? (
          <p className="ng-cred-empty">No certificates match “{search}”.</p>
        ) : (
          <div className="ng-cred-list">
            {visibleCertificates.map((certificate) => {
              const open = openCertificate === certificate.id;
              const unread = !certificateReads[certificate.id];
              return (
                <article
                  className={`ng-cred-card${unread ? " is-unread" : ""}`}
                  key={certificate.id}
                >
                  <button
                    type="button"
                    className="ng-cred-open"
                    aria-expanded={open}
                    onClick={() => toggleCertificate(certificate.id)}
                  >
                    <span className="ng-cred-open-main">
                      <span className="ng-cred-title">{certificate.course_title}</span>
                      <span className="ng-cred-sub">
                        Issued {formatRecordDate(certificate.issued_on)} · Certificate no.{" "}
                        {certificate.certificate_number}
                      </span>
                    </span>
                    <span className="ng-cred-open-side">
                      {unread && <span className="ng-cred-new">New</span>}
                      <span className="ng-cred-tag ok">Certificate</span>
                      <ChevronDown
                        size={16}
                        className={`ng-cred-chevron${open ? " is-open" : ""}`}
                        aria-hidden="true"
                      />
                    </span>
                  </button>
                  {open && (
                    <div className="ng-cred-detail">
                      {certificate.achievement && (
                        <p className="ng-cred-note">{certificate.achievement}</p>
                      )}
                      <div className="ng-cred-actions">
                        <Button
                          size="sm"
                          className="mp-btn-primary mp-btn-small"
                          onClick={() => {
                            markRecordRead("certificate", certificate.id);
                            downloadCertificate({
                              recipientName: certificate.recipient_name,
                              courseTitle: certificate.course_title,
                              achievement: certificate.achievement,
                              certificateNumber: certificate.certificate_number,
                              issuedOn: certificate.issued_on,
                            });
                          }}
                        >
                          <Download size={13} /> Download PDF
                        </Button>
                        {certificate.emailed_at && (
                          <span className="ng-cred-tag">
                            Emailed to you {formatRecordDate(certificate.emailed_at)}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : !newsletters.length ? (
        <EmptyState
          icon={Mail}
          title="No newsletters yet"
          detail="Ministry newsletters sent to members will be kept here."
        />
      ) : !visibleNewsletters.length ? (
        <p className="ng-cred-empty">No newsletters match “{search}”.</p>
      ) : (
        <div className="ng-cred-list">
          {visibleNewsletters.map((newsletter) => {
            const open = openNewsletter === newsletter.id;
            const unread = !newsletterReads[newsletter.id];
            return (
              <article
                className={`ng-cred-card is-sent${unread ? " is-unread" : ""}`}
                key={newsletter.id}
              >
                <button
                  type="button"
                  className="ng-cred-open"
                  aria-expanded={open}
                  onClick={() => toggleNewsletter(newsletter.id)}
                >
                  <span className="ng-cred-open-main">
                    <span className="ng-cred-title">{newsletter.subject}</span>
                    <span className="ng-cred-sub">Sent {formatRecordDate(newsletter.sent_at)}</span>
                  </span>
                  <span className="ng-cred-open-side">
                    {unread && <span className="ng-cred-new">New</span>}
                    <span className="ng-cred-tag">Newsletter</span>
                    <ChevronDown
                      size={16}
                      className={`ng-cred-chevron${open ? " is-open" : ""}`}
                      aria-hidden="true"
                    />
                  </span>
                </button>
                {open && (
                  <div
                    className="ng-cred-text"
                    dangerouslySetInnerHTML={{ __html: newsletter.body }}
                  />
                )}
              </article>
            );
          })}
        </div>
      )}
    </MemberWorkspace>
  );
}
