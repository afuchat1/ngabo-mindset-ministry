import { useState } from "react";
import { Award, Download, Mail, Newspaper, ClipboardList, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState, MemberWorkspace } from "./shared";
import { useMemberRecords } from "./use-credentials";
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
  const reports = (query.data?.reports ?? []) as MemberReport[];
  const certificates = query.data?.certificates ?? [];
  const newsletters = query.data?.newsletters ?? [];

  // A member with many records searches the list they are looking at.
  const term = search.trim().toLowerCase();
  const plain = (html: string) => html.replace(/<[^>]+>/g, " ");
  const matches = (parts: Array<string | null | undefined>) =>
    parts.filter(Boolean).join(" ").toLowerCase().includes(term);
  const visibleReports = !term
    ? reports
    : reports.filter((report) =>
        matches([
          report.title,
          report.course_title,
          report.summary,
          report.performance,
          plain(report.body ?? ""),
        ]),
      );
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

  const tabs: Array<{ key: Tab; label: string; icon: typeof ClipboardList; count: number }> = [
    { key: "reports", label: "Reports", icon: ClipboardList, count: reports.length },
    { key: "certificates", label: "Certificates", icon: Award, count: certificates.length },
    { key: "newsletters", label: "Newsletters", icon: Newspaper, count: newsletters.length },
  ];

  return (
    <MemberWorkspace
      active="/dashboard/records"
      title="Reports & certificates"
      description="Your progress reports, earned certificates and ministry newsletters."
    >
      <nav className="mp-tabs" role="tablist" aria-label="Records">
        {tabs.map(({ key, label, icon: Icon, count }) => (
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
            <Icon className="mr-1 inline-block align-[-3px]" size={14} /> {label}
            {count > 0 && (
              <span className="ml-1 rounded-full bg-brand-soft px-1.5 py-0.5 text-[13px] text-primary">
                {count}
              </span>
            )}
          </button>
        ))}
      </nav>

      {(tab === "reports"
        ? reports.length
        : tab === "certificates"
          ? certificates.length
          : newsletters.length) > 0 && (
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
        !reports.length ? (
          <EmptyState
            icon={ClipboardList}
            title="No reports yet"
            detail="When you complete a course, the NGABO team writes a report ticket for you here."
          />
        ) : !visibleReports.length ? (
          <p className="ng-cred-empty">No report tickets match “{search}”.</p>
        ) : (
          <div className="ng-cred-list">
            {visibleReports.map((report) => (
              <article className="ng-cred-card" key={report.id}>
                <div className="ng-cred-top">
                  <div>
                    <h3 className="ng-cred-title" style={{ marginTop: 0 }}>
                      {report.title}
                    </h3>
                    <p className="ng-cred-sub">
                      {report.course_title ?? "General progress"} ·{" "}
                      {formatRecordDate(report.created_at)}
                    </p>
                  </div>
                  {report.performance && (
                    <span className="ng-cred-tag accent">{report.performance}</span>
                  )}
                </div>
                {report.summary && <p className="ng-cred-note">{report.summary}</p>}
                {report.body && (
                  <div className="ng-cred-text" dangerouslySetInnerHTML={{ __html: report.body }} />
                )}
              </article>
            ))}
          </div>
        )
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
            {visibleCertificates.map((certificate) => (
              <article className="ng-cred-card" key={certificate.id}>
                <div className="ng-cred-top">
                  <div>
                    <h3 className="ng-cred-title" style={{ marginTop: 0 }}>
                      {certificate.course_title}
                    </h3>
                    <p className="ng-cred-sub">
                      Issued {formatRecordDate(certificate.issued_on)} · Certificate no.{" "}
                      {certificate.certificate_number}
                    </p>
                  </div>
                  <span className="ng-cred-tag ok">Certificate</span>
                </div>
                {certificate.achievement && (
                  <p className="ng-cred-note">{certificate.achievement}</p>
                )}
                <div className="ng-cred-actions">
                  <Button
                    size="sm"
                    className="mp-btn-primary mp-btn-small"
                    onClick={() =>
                      downloadCertificate({
                        recipientName: certificate.recipient_name,
                        courseTitle: certificate.course_title,
                        achievement: certificate.achievement,
                        certificateNumber: certificate.certificate_number,
                        issuedOn: certificate.issued_on,
                      })
                    }
                  >
                    <Download size={13} /> Download PDF
                  </Button>
                  {certificate.emailed_at && (
                    <span className="ng-cred-tag">
                      Emailed to you {formatRecordDate(certificate.emailed_at)}
                    </span>
                  )}
                </div>
              </article>
            ))}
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
          {visibleNewsletters.map((newsletter) => (
            <article className="ng-cred-card is-sent" key={newsletter.id}>
              <div className="ng-cred-top">
                <div>
                  <h3 className="ng-cred-title" style={{ marginTop: 0 }}>
                    {newsletter.subject}
                  </h3>
                  <p className="ng-cred-sub">Sent {formatRecordDate(newsletter.sent_at)}</p>
                </div>
                <span className="ng-cred-tag">Newsletter</span>
              </div>
              <div className="ng-cred-text" dangerouslySetInnerHTML={{ __html: newsletter.body }} />
            </article>
          ))}
        </div>
      )}
    </MemberWorkspace>
  );
}
