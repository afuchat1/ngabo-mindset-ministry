import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "@/lib/events";
import { sendPlatformEmail } from "@/lib/platform-email";
import { sanitizeRichText } from "@/lib/credentials";
import { letterEmailHtml, letterPlainText, letterSchema, type Letter } from "@/lib/letters";

async function requireAdmin(context: any) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  assertAdmin(!error && data === true);
}

export const getAdminLetters = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const { data, error } = await (context.supabase as any)
      .from("letters")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw new Error("Could not load your letters.");
    return data as Letter[];
  });

export const saveLetter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => letterSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const client = context.supabase as any;
    const values = {
      recipient: data.recipient,
      subject: data.subject,
      body: sanitizeRichText(data.body),
      closing: data.closing,
      signers: data.signers,
      signer_role: data.signer_role,
      letter_date: data.letter_date,
      signatures: data.signatures ?? {},
    };
    if (!data.id) {
      const result = await client
        .from("letters")
        .insert({ ...values, created_by: context.userId })
        .select("*")
        .single();
      if (result.error) throw new Error("Could not save this letter.");
      return result.data as Letter;
    }
    const { data: existing, error: existingError } = await client
      .from("letters")
      .select("status")
      .eq("id", data.id)
      .single();
    if (existingError || !existing) throw new Error("Could not load this letter.");
    if (existing.status === "sent")
      throw new Error("A letter that has been sent cannot be edited. Duplicate it to write again.");
    const result = await client
      .from("letters")
      .update(values)
      .eq("id", data.id)
      .select("*")
      .single();
    if (result.error) throw new Error("Could not save this letter.");
    return result.data as Letter;
  });

export const sendLetter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        to: z.string().trim().email("Enter the recipient email address").max(320),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const client = context.supabase as any;
    const { data: letter, error } = await client
      .from("letters")
      .select("*")
      .eq("id", data.id)
      .single();
    if (error || !letter) throw new Error("Could not load this letter.");
    if ((letter as Letter).status === "sent") throw new Error("This letter has already been sent.");

    const record = letter as Letter;
    const result = await sendPlatformEmail(context.supabase, {
      to: data.to,
      subject: record.subject,
      message: letterPlainText(record),
      html: letterEmailHtml(record),
    });
    if (!result.sent) {
      throw new Error(
        result.reason === "missing_configuration"
          ? "Email delivery is not configured yet, so the letter was not sent. Save it and try again once email is set up."
          : "The email provider could not deliver this letter. Check the address and try again.",
      );
    }
    await client
      .from("letters")
      .update({ status: "sent", sent_to: data.to, sent_at: new Date().toISOString() })
      .eq("id", record.id);
    return { sent: true };
  });

export const deleteLetter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { error } = await (context.supabase as any).from("letters").delete().eq("id", data.id);
    if (error) throw new Error("Could not delete this letter.");
    return { deleted: true };
  });
