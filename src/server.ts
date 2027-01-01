import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { radioStreamResponse } from "./lib/radio-stream";

type WorkerEnv = { TURNSTILE_SECRET_KEY?: string };

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}


const HUMAN_COOKIE_NAME = "ng_human_verified";
const HUMAN_SESSION_SECONDS = 30 * 60;

function toBase64Url(bytes: ArrayBuffer): string {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function humanSessionSignature(secret: string, expires: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`human-verified:${expires}`));
  return toBase64Url(signature);
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

async function hasVerifiedHumanSession(request: Request, secret: string): Promise<boolean> {
  const raw = readCookie(request, HUMAN_COOKIE_NAME);
  if (!raw) return false;
  const [expires, signature] = raw.split(".");
  if (!expires || !signature) return false;
  const expiresAt = Number(expires);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;
  const expected = await humanSessionSignature(secret, expires);
  if (signature.length !== expected.length) return false;
  let mismatch = 0;
  for (let index = 0; index < signature.length; index += 1) {
    mismatch |= signature.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return mismatch === 0;
}

async function createHumanSessionCookie(secret: string): Promise<string> {
  const expires = String(Date.now() + HUMAN_SESSION_SECONDS * 1000);
  const signature = await humanSessionSignature(secret, expires);
  return `${HUMAN_COOKIE_NAME}=${expires}.${signature}; Path=/; Max-Age=${HUMAN_SESSION_SECONDS}; HttpOnly; Secure; SameSite=Lax`;
}

export async function verifyHumanRequest(request: Request, env: WorkerEnv): Promise<Response> {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
  }
  if (!env.TURNSTILE_SECRET_KEY) {
    return Response.json({ error: "Human verification is not configured." }, { status: 503 });
  }

  // One successful check marks this browser as human for the rest of the sign-in
  // session, so later attempts do not ask for a fresh Turnstile token.
  if (await hasVerifiedHumanSession(request, env.TURNSTILE_SECRET_KEY)) {
    return Response.json({ success: true }, { headers: { "cache-control": "no-store" } });
  }

  let payload: { token?: unknown };
  try {
    payload = (await request.json()) as { token?: unknown };
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  if (typeof payload.token !== "string" || payload.token.length < 10 || payload.token.length > 2048) {
    return Response.json({ error: "A valid verification token is required." }, { status: 400 });
  }

  const form = new FormData();
  form.set("secret", env.TURNSTILE_SECRET_KEY);
  form.set("response", payload.token);
  const clientIp = request.headers.get("CF-Connecting-IP");
  if (clientIp) form.set("remoteip", clientIp);

  try {
    const verificationResponse = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { method: "POST", body: form },
    );
    if (!verificationResponse.ok) {
      return Response.json({ error: "Verification service unavailable." }, { status: 502 });
    }
    const verification = (await verificationResponse.json()) as {
      success?: boolean;
      hostname?: string;
      action?: string;
    };
    const allowedHosts = new Set(["ngabomma.org", "www.ngabomma.org"]);
    if (!verification.success || verification.action !== "auth" || !verification.hostname || !allowedHosts.has(verification.hostname)) {
      return Response.json({ error: "Human verification failed." }, { status: 403 });
    }
    return Response.json(
      { success: true },
      {
        headers: {
          "cache-control": "no-store",
          "set-cookie": await createHumanSessionCookie(env.TURNSTILE_SECRET_KEY),
        },
      },
    );
  } catch (error) {
    console.error("Turnstile verification failed", error);
    return Response.json({ error: "Verification service unavailable." }, { status: 502 });
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: unknown) {
    const url = new URL(request.url);
    if (url.pathname === "/api/verify-human") return verifyHumanRequest(request, env);
    if (url.pathname === "/api/radio-stream") return radioStreamResponse(request);
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
