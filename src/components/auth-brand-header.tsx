import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import logoImage from "@/assets/ngabo-logo.jpg";

export function AuthBrandHeader() {
  return (
    <header className="border-b border-border/70 bg-background/90 backdrop-blur">
      <div className="mx-auto flex min-h-[76px] max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <img
            src={logoImage}
            alt=""
            className="size-11 shrink-0 rounded-full object-cover shadow-sm"
          />
          <span className="min-w-0">
            <span className="block truncate text-base font-black leading-tight tracking-wide text-primary sm:text-lg">
              NGABO (MMA)
            </span>
            <span className="block truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground sm:text-[11px]">
              Network &amp; Ministries
            </span>
          </span>
        </Link>

        <Link
          to="/"
          className="inline-flex shrink-0 items-center gap-2 rounded-lg px-2 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-3 sm:text-sm"
        >
          <ArrowLeft className="size-4" />
          <span>Back to website</span>
        </Link>
      </div>
    </header>
  );
}
