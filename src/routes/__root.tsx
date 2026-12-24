// Must load before the Supabase client: it moves a password-recovery token to the
// reset page before the auth client can clear it from the address bar.
import "@/lib/recovery-link";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import logoImage from "@/assets/ngabo-logo.jpg";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { supabase } from '@/integrations/supabase/client';
import { clearAccessCache } from '@/lib/access';
import { Toaster } from '@/components/ui/sonner';

const siteStructuredData = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://www.ngabomma.org/#organization",
      "name": "NGABO (MMA) Network & Ministries",
      "url": "https://www.ngabomma.org/",
    },
    {
      "@type": "Organization",
      "@id": "https://www.ngabomma.org/#developer",
      "name": "ATL Uganda",
      "url": "https://www.afuchat.com",
      "description": "ATL Uganda developed the NGABO (MMA) Network & Ministries website.",
    },
    {
      "@type": "WebSite",
      "@id": "https://www.ngabomma.org/#website",
      "url": "https://www.ngabomma.org/",
      "name": "NGABO (MMA) Network & Ministries",
      "publisher": { "@id": "https://www.ngabomma.org/#organization" },
      "creator": { "@id": "https://www.ngabomma.org/#developer" },
      "creditText": "Developed by ATL Uganda",
      "inLanguage": "en-UG",
    },
  ],
}).replace(/</g, "\\u003c");

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "NGABO (MMA) Network & Ministries | Apostle Ngabo Alex" },
      { name: "description", content: "Official website of Apostle Ngabo Alex and NGABO (MMA) Network & Ministries. Explore ministry, leadership coaching, teaching and conferences in Uganda and Sweden." },
      { name: "robots", content: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" },
      { name: "googlebot", content: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" },
      { name: "application-name", content: "NGABO (MMA) Network & Ministries" },
      { name: "author", content: "NGABO (MMA) Network & Ministries" },
      { name: "theme-color", content: "#fcf8ef" },
      { property: "og:title", content: "NGABO (MMA) Network & Ministries | Apostle Ngabo Alex" },
      { property: "og:description", content: "Official website of Apostle Ngabo Alex and NGABO (MMA) Network & Ministries. Ministry, leadership coaching, teaching and conferences in Uganda and Sweden." },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "NGABO (MMA) Network & Ministries" },
      { property: "og:locale", content: "en_UG" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "NGABO (MMA) Network & Ministries | Apostle Ngabo Alex" },
      { name: "twitter:description", content: "Official website of Apostle Ngabo Alex. Ministry, leadership coaching, teaching and conferences in Uganda and Sweden." },
      
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800;900&display=swap" },
      { rel: "icon", href: logoImage, type: "image/jpeg" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: siteStructuredData }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange(event => {
      if (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT' && event !== 'USER_UPDATED') return;
      clearAccessCache();
      router.invalidate();
      if (event !== 'SIGNED_OUT') queryClient.invalidateQueries();
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <Toaster />
    </QueryClientProvider>
  );
}
