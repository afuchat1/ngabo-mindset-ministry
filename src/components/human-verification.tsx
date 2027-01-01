import { useEffect, useRef } from "react";

import {
  HUMAN_VERIFICATION_DEV_TOKEN,
  humanVerificationRequired,
} from "@/lib/human-verification-mode";

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: {
        sitekey: string;
        action: string;
        callback: (token: string) => void;
        "expired-callback": () => void;
        "error-callback": () => void;
        theme: "light" | "dark" | "auto";
      }) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

const TURNSTILE_SITE_KEY = "0x4AAAAAAGQPavBqJ3b2PFS3";

export function HumanVerification({ onToken, resetSignal }: {
  onToken: (token: string) => void;
  resetSignal: number;
}) {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);

  // Development preview: no widget, no third-party script, forms stay usable.
  useEffect(() => {
    if (!humanVerificationRequired) onToken(HUMAN_VERIFICATION_DEV_TOKEN);
  }, [onToken]);

  useEffect(() => {
    if (!humanVerificationRequired) return undefined;
    let script = document.querySelector<HTMLScriptElement>(
      'script[src^="https://challenges.cloudflare.com/turnstile/v0/api.js"]',
    );
    const renderWidget = () => {
      if (!container.current || !window.turnstile || widgetId.current) return;
      widgetId.current = window.turnstile.render(container.current, {
        sitekey: TURNSTILE_SITE_KEY,
        action: "auth",
        callback: onToken,
        "expired-callback": () => onToken(""),
        "error-callback": () => onToken(""),
        theme: "light",
      });
    };

    if (script) {
      if (window.turnstile) renderWidget();
      else script.addEventListener("load", renderWidget);
    } else {
      script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.addEventListener("load", renderWidget);
      document.head.appendChild(script);
    }

    return () => {
      script?.removeEventListener("load", renderWidget);
      if (widgetId.current && window.turnstile) {
        window.turnstile.remove(widgetId.current);
        widgetId.current = null;
      }
    };
  }, [onToken]);

  useEffect(() => {
    if (resetSignal > 0 && widgetId.current && window.turnstile) {
      window.turnstile.reset(widgetId.current);
    }
  }, [resetSignal]);

  if (!humanVerificationRequired) return null;

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">Verify you're human</p>
      <div ref={container} className="min-h-[65px]" />
      <p className="text-xs text-muted-foreground">
        Protected by Cloudflare. You only need to complete this check once per sign-in session.
      </p>
    </div>
  );
}
