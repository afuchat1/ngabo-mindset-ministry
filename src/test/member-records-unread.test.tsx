import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  records: {
    reports: [],
    certificates: [
      {
        id: "cert-1",
        user_id: "me",
        course_id: null,
        certificate_number: "NG-001",
        recipient_name: "Member One",
        course_title: "Foundations",
        achievement: "Excellent",
        issued_on: "2026-12-20",
        email_message: "",
        emailed_at: null,
        created_at: "2026-12-20T09:00:00.000Z",
      },
    ],
    newsletters: [
      {
        id: "news-1",
        subject: "New year newsletter",
        body: "<p>Hello members</p>",
        status: "sent",
        recipient_count: 10,
        sent_at: "2026-12-30T09:00:00.000Z",
        created_at: "2026-12-30T09:00:00.000Z",
        updated_at: "2026-12-30T09:00:00.000Z",
      },
    ],
  },
}));

vi.mock("@/components/member-platform/use-credentials", () => ({
  useMemberRecords: () => ({ data: fixture.records, isPending: false, isError: false }),
}));

vi.mock("@/components/member-platform/report-ticket-chat", () => ({
  ReportTicketWorkspace: () => <div>Report tickets workspace</div>,
  useReportTicketUnreadCount: () => 0,
}));

vi.mock("@/components/member-platform/shared", () => ({
  MemberWorkspace: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  LoadingState: () => <p>Loading</p>,
  ErrorState: () => <p>Error</p>,
  EmptyState: ({ title }: { title: string }) => <p>{title}</p>,
}));

vi.mock("@/lib/credentials", () => ({
  formatRecordDate: (value?: string | null) => value ?? "—",
  downloadCertificate: vi.fn(),
}));

import { MemberRecords } from "@/components/member-platform/member-records-page";

beforeEach(() => window.localStorage.clear());
afterEach(() => cleanup());

describe("records tab indicators", () => {
  it("shows unread counts instead of totals and clears them once opened", () => {
    render(<MemberRecords />);

    const tabs = screen.getAllByRole("tab");
    const certificatesTab = tabs.find((tab) => tab.textContent?.includes("Certificates"))!;
    const newslettersTab = tabs.find((tab) => tab.textContent?.includes("Newsletters"))!;

    expect(within(certificatesTab).getByLabelText("1 unread item")).toHaveTextContent("1");
    expect(within(newslettersTab).getByLabelText("1 unread item")).toHaveTextContent("1");
    // Report tickets have no unread replies, so their tab carries no badge.
    const reportsTab = tabs.find((tab) => tab.textContent?.includes("Report tickets"))!;
    expect(within(reportsTab).queryByText("1")).toBeNull();

    // Opening a newsletter reveals it and clears its unread badge.
    fireEvent.click(newslettersTab);
    fireEvent.click(screen.getByRole("button", { name: /New year newsletter/ }));
    expect(screen.getByText("Hello members")).toBeInTheDocument();
    expect(within(newslettersTab).queryByLabelText("1 unread item")).toBeNull();

    // Opening a certificate clears its unread badge too.
    fireEvent.click(certificatesTab);
    fireEvent.click(screen.getByRole("button", { name: /Foundations/ }));
    expect(screen.getByText("Excellent")).toBeInTheDocument();
    expect(within(certificatesTab).queryByLabelText("1 unread item")).toBeNull();
  });
});
