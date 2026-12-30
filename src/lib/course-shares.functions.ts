import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "@/lib/events";

async function requireAdmin(context: any) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  assertAdmin(!error && data === true);
}

function newToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

// One live share per course: asking again returns the link that is already out,
// so a course shared twice does not leave two addresses behind.
export const createCourseShare = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ courseId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const client = context.supabase as any;
    const { data: existing, error: existingError } = await client
      .from("course_shares")
      .select("id, token")
      .eq("course_id", data.courseId)
      .is("revoked_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existingError) throw new Error("Could not prepare a share link.");
    if (existing) return existing as { id: string; token: string };

    const { data: created, error } = await client
      .from("course_shares")
      .insert({ course_id: data.courseId, token: newToken(), created_by: context.userId })
      .select("id, token")
      .single();
    if (error) throw new Error("Could not create a share link for this course.");
    return created as { id: string; token: string };
  });

export const revokeCourseShare = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { error } = await (context.supabase as any)
      .from("course_shares")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error("Could not stop sharing this course.");
    return { revoked: true };
  });
