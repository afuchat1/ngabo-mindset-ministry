import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: "admin-1" } } }) },
    from: () => ({}),
  },
}));
vi.mock("@/lib/member-platform.functions", () => ({
  getAdminPlatformData: vi.fn(async () => ({ counts: {} })),
  getMemberDashboard: vi.fn(async () => ({ profile: null })),
  getMemberCourses: vi.fn(async () => []),
  getMemberQuizzes: vi.fn(async () => []),
  getMemberSupportTickets: vi.fn(async () => []),
}));
vi.mock("@/lib/credentials.functions", () => ({
  getAdminCredentials: vi.fn(async () => ({})),
  getMemberRecords: vi.fn(async () => ({})),
}));
vi.mock("@/lib/finance.functions", () => ({
  getFinanceLedger: vi.fn(async () => ({ entries: [] })),
}));
vi.mock("@/lib/products.functions", () => ({
  listProducts: vi.fn(async () => ({ products: [], unavailable: false })),
}));
vi.mock("@/lib/hero-images.functions", () => ({
  listHeroImages: vi.fn(async () => ({ images: [], unavailable: false })),
}));
vi.mock("@/lib/updates-ads.functions", () => ({
  listUpdateAds: vi.fn(async () => ({ posts: [], unavailable: false })),
}));

import { getFinanceLedger } from "@/lib/finance.functions";
import { getMemberCourses } from "@/lib/member-platform.functions";
import { listProducts } from "@/lib/products.functions";
import { prefetchAdminSection, prefetchMemberRoute } from "@/components/member-platform/prefetch";

// Mirrors the router's client defaults so a warmed entry counts as fresh.
function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("dashboard navigation prefetching", () => {
  it("warms the finance ledger before the finance link is opened", async () => {
    const client = makeClient();

    prefetchAdminSection(client, "finance");

    await vi.waitFor(() => expect(client.getQueryState(["finance-ledger"])?.status).toBe("success"));
    expect(getFinanceLedger).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(["finance-ledger"])).toEqual({ entries: [] });
  });

  it("does not refetch an entry that is still fresh", async () => {
    const client = makeClient();

    prefetchAdminSection(client, "finance");
    await vi.waitFor(() => expect(client.getQueryState(["finance-ledger"])?.status).toBe("success"));
    prefetchAdminSection(client, "finance");

    expect(getFinanceLedger).toHaveBeenCalledTimes(1);
  });

  it("warms the product catalogue with the key the products page reads", async () => {
    const client = makeClient();

    prefetchAdminSection(client, "products");

    await vi.waitFor(() => expect(client.getQueryState(["products"])?.status).toBe("success"));
    expect(listProducts).toHaveBeenCalledTimes(1);
  });

  it("warms member pages with their own query keys", async () => {
    const client = makeClient();

    prefetchMemberRoute(client, "/dashboard/courses");

    await vi.waitFor(() => expect(client.getQueryState(["member-platform", "courses"])?.status).toBe("success"));
    expect(getMemberCourses).toHaveBeenCalledTimes(1);
    expect(client.getQueryState(["member-platform", "dashboard"])).toBeUndefined();
  });

  it("ignores destinations it has nothing to warm", () => {
    const client = makeClient();

    prefetchAdminSection(client, "not-a-section");
    prefetchMemberRoute(client, "/dashboard/not-a-page");

    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });
});
