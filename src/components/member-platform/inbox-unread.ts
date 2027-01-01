// Unread sources that feed the member and administrator inboxes. Everything is
// derived from the data itself (messages without a reply, unread notifications,
// records with no browser read marker), so conversations and records that
// existed before this feature show as unread without rewriting any stored data.
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { chatGroupsQuery } from "./chat-groups.query";
import { unreadUntilReply } from "./chat-reads";
import { loadRecordReads, onRecordReadsChange, type RecordReads } from "./record-reads";
import { useAdminCredentials, useMemberRecords } from "./use-credentials";
import { useReportTicketUnreadItems } from "./report-ticket-chat";

export type InboxUnreadItem = {
  id: string;
  kind: "group" | "report" | "certificate" | "newsletter";
  subject: string;
  body: string;
  created_at: string;
  count: number;
  groupId?: string;
  ticketId?: string;
};

export function useCurrentUserId() {
  const [me, setMe] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    try {
      const getUser = (supabase as any)?.auth?.getUser;
      if (typeof getUser !== "function") return;
      void Promise.resolve(getUser())
        .then((result: any) => {
          if (alive) setMe(result?.data?.user?.id ?? null);
        })
        .catch(() => undefined);
    } catch {
      // Auth can be unavailable in a test or signed-out render.
    }
    return () => {
      alive = false;
    };
  }, []);
  return me;
}

/** Unread messages across the group chats the viewer has joined, counted until they reply. */
export function useGroupUnreadItems() {
  const me = useCurrentUserId();
  const query = useQuery(chatGroupsQuery);
  const groups = Array.isArray(query.data) ? query.data : [];
  const items: InboxUnreadItem[] = [];
  if (me) {
    for (const group of groups) {
      if (!group.joined) continue;
      const messages = group.messages ?? [];
      const unread = unreadUntilReply(messages, (message) => message.user_id === me);
      if (!unread) continue;
      const latest = messages.find((message) => message.user_id !== me);
      items.push({
        id: `group-${group.id}`,
        kind: "group",
        subject: group.name,
        body:
          latest?.body?.trim() ||
          (latest?.attachment_name ? `Shared a file: ${latest.attachment_name}` : ""),
        created_at: latest?.created_at ?? "",
        count: unread,
        groupId: group.id,
      });
    }
  }
  return {
    items,
    count: items.reduce((total, item) => total + item.count, 0),
    isPending: query.isPending,
    isError: query.isError,
  };
}

function reportItems(
  reports: Array<{ id: string; title?: string | null; created_at?: string | null }>,
) {
  return useReportTicketUnreadItems(reports).map(
    (item): InboxUnreadItem => ({
      id: `report-${item.ticketId}`,
      kind: "report",
      subject: item.title,
      body: item.body,
      created_at: item.created_at,
      count: item.unread,
      ticketId: item.ticketId,
    }),
  );
}

/** Unread replies on the member's own report tickets, counted until they reply. */
export function useMemberReportUnreadItems() {
  const query = useMemberRecords();
  const reports = (query.data?.reports ?? []) as Array<{
    id: string;
    title?: string | null;
    created_at?: string | null;
  }>;
  const items = reportItems(reports);
  return {
    items,
    count: items.reduce((total, item) => total + item.count, 0),
    isPending: query.isPending,
    isError: query.isError,
  };
}

/** Unread replies on report tickets the administration team has not answered yet. */
export function useAdminReportUnreadItems() {
  const query = useAdminCredentials();
  const reports = (query.data?.reports ?? []) as Array<{
    id: string;
    title?: string | null;
    created_at?: string | null;
  }>;
  const items = reportItems(reports);
  return {
    items,
    count: items.reduce((total, item) => total + item.count, 0),
    isPending: query.isPending,
    isError: query.isError,
  };
}

/** Certificates and newsletters the member has not opened yet. */
export function useRecordUnreadItems() {
  const query = useMemberRecords();
  const [reads, setReads] = useState<{ certificate: RecordReads; newsletter: RecordReads }>(() => ({
    certificate: loadRecordReads("certificate"),
    newsletter: loadRecordReads("newsletter"),
  }));
  useEffect(
    () =>
      onRecordReadsChange(() =>
        setReads({
          certificate: loadRecordReads("certificate"),
          newsletter: loadRecordReads("newsletter"),
        }),
      ),
    [],
  );
  const certificates = (query.data?.certificates ?? []) as Array<{
    id: string;
    course_title?: string | null;
    achievement?: string | null;
    created_at?: string | null;
  }>;
  const newsletters = (query.data?.newsletters ?? []) as Array<{
    id: string;
    subject?: string | null;
    body?: string | null;
    sent_at?: string | null;
    created_at?: string | null;
  }>;
  const items: InboxUnreadItem[] = [];
  for (const certificate of certificates) {
    if (reads.certificate[certificate.id]) continue;
    items.push({
      id: `certificate-${certificate.id}`,
      kind: "certificate",
      subject: certificate.course_title || "Certificate",
      body: certificate.achievement || "Your certificate is ready to view.",
      created_at: certificate.created_at ?? "",
      count: 1,
    });
  }
  for (const newsletter of newsletters) {
    if (reads.newsletter[newsletter.id]) continue;
    items.push({
      id: `newsletter-${newsletter.id}`,
      kind: "newsletter",
      subject: newsletter.subject || "Newsletter",
      body: (newsletter.body ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
      created_at: newsletter.sent_at ?? newsletter.created_at ?? "",
      count: 1,
    });
  }
  return {
    items,
    count: items.length,
    isPending: query.isPending,
    isError: query.isError,
  };
}
