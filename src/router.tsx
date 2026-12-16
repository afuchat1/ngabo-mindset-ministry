import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } } });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // Preload every link that scrolls into view (mobile has no hover to trigger
    // an intent preload) and keep the preloaded result usable, so a tap opens
    // the page immediately instead of re-running guards and loaders.
    defaultPreload: "viewport",
    defaultPreloadStaleTime: 30_000,
    defaultPendingMs: 300,
    defaultPendingMinMs: 200,
  });

  return router;
};
