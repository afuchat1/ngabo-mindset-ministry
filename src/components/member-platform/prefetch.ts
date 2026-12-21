import type { QueryClient } from "@tanstack/react-query";
import {
  getAdminPlatformData,
  getMemberCourses,
  getMemberDashboard,
  getMemberQuizzes,
  getMemberSupportTickets,
} from "@/lib/member-platform.functions";
import { getAdminCredentials, getMemberRecords } from "@/lib/credentials.functions";
import { productsOptions } from "@/lib/products.query";
import { heroImagesOptions } from "@/lib/hero-images.query";
import { updateAdsOptions } from "@/lib/updates-ads.query";
import { credentialKeys } from "./use-credentials";
import { platformKeys } from "./use-platform";
import { chatGroupsQuery } from "./chat-groups.query";
import {
  adminEventsQuery,
  adminMemberRemindersQuery,
  adminProfileQuery,
  adminReminderDeliveriesQuery,
  financeLedgerQuery,
} from "./dashboard-queries";

type WarmQuery = {
  queryKey: readonly unknown[];
  // Matches every queryOptions/useQuery definition this module warms, whose
  // context types differ per key, without narrowing any of them.
  queryFn?: (context: any) => unknown;
};

// Warm the cache without blocking or surfacing errors: a failed prefetch just
// leaves the page to load normally when the link is opened.
function warm(client: QueryClient, queries: WarmQuery[]) {
  for (const query of queries) void client.prefetchQuery(query);
}

// Defined as factories so nothing is read from the query modules until a link
// is actually pointed at, which keeps page imports side-effect free.
const adminPlatform = (): WarmQuery => ({ queryKey: platformKeys.admin, queryFn: () => getAdminPlatformData() });
const adminCredentials = (): WarmQuery => ({ queryKey: credentialKeys.admin, queryFn: () => getAdminCredentials() });
const memberDashboard = (): WarmQuery => ({ queryKey: platformKeys.dashboard, queryFn: () => getMemberDashboard() });
const memberCourses = (): WarmQuery => ({ queryKey: platformKeys.courses, queryFn: () => getMemberCourses() });
const memberQuizzes = (): WarmQuery => ({ queryKey: platformKeys.quizzes, queryFn: () => getMemberQuizzes() });
const memberSupport = (): WarmQuery => ({ queryKey: platformKeys.support, queryFn: () => getMemberSupportTickets() });
const memberRecords = (): WarmQuery => ({ queryKey: credentialKeys.member, queryFn: () => getMemberRecords() });

const adminSectionQueries: Record<string, () => WarmQuery[]> = {
  overview: () => [adminPlatform()],
  events: () => [adminEventsQuery],
  reminders: () => [adminMemberRemindersQuery, adminReminderDeliveriesQuery, adminPlatform()],
  members: () => [adminPlatform()],
  support: () => [adminPlatform()],
  finance: () => [financeLedgerQuery],
  courses: () => [adminPlatform()],
  quizzes: () => [adminPlatform()],
  reports: () => [adminCredentials()],
  certificates: () => [adminCredentials()],
  newsletters: () => [adminCredentials()],
  network: () => [adminPlatform()],
  products: () => [productsOptions],
  photos: () => [heroImagesOptions],
  updates: () => [updateAdsOptions],
  profile: () => [adminProfileQuery],
};

const memberRouteQueries: Record<string, () => WarmQuery[]> = {
  "/dashboard": () => [memberDashboard(), memberCourses()],
  "/dashboard/courses": () => [memberCourses()],
  "/dashboard/quizzes": () => [memberQuizzes()],
  "/dashboard/records": () => [memberRecords()],
  "/dashboard/support": () => [memberSupport()],
  "/dashboard/profile": () => [memberDashboard()],
  "/dashboard/network": () => [chatGroupsQuery],
};

/** Warms the data an administration section needs before its link is opened. */
export function prefetchAdminSection(client: QueryClient, section: string) {
  const queries = adminSectionQueries[section];
  if (queries) warm(client, queries());
}

/** Warms the data a member dashboard page needs before its link is opened. */
export function prefetchMemberRoute(client: QueryClient, to: string) {
  const queries = memberRouteQueries[to];
  if (queries) warm(client, queries());
}
