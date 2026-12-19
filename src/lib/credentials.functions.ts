import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "@/lib/events";
import { sendPlatformEmail } from "@/lib/platform-email";
import {
  certificateEmailHtml,
  certificatePdfBase64,
  certificateSchema,
  courseReportSchema,
  newsletterEmailHtml,
  newsletterSchema,
  richTextToPlain,
  sanitizeRichText,
  type Certificate,
  type CourseReport,
  type MemberOption,
  type Newsletter,
} from "@/lib/credentials";

type MemberRow = MemberOption & { approval_status: string; email_verified_at: string | null };

async function requireAdmin(context: any) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  assertAdmin(!error && data === true);
}

async function loadProfile(supabase: any, userId: string) {
  const { data, error } = await supabase
    .from("member_profiles")
    .select("user_id,first_name,last_name,email,approval_status,email_verified_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Could not load this member profile.");
  return data as MemberRow | null;
}

async function requireApprovedMember(context: any) {
  const profile = await loadProfile(context.supabase, context.userId);
  if (!profile?.email_verified_at) throw new Error("Verify your email address before continuing.");
  if (profile.approval_status !== "approved") {
    throw new Error("Your account is awaiting administrator approval.");
  }
  return profile;
}

function certificateDetails(certificate: Certificate) {
  return {
    recipientName: certificate.recipient_name,
    courseTitle: certificate.course_title,
    achievement: certificate.achievement,
    certificateNumber: certificate.certificate_number,
    issuedOn: certificate.issued_on,
  };
}

// ---- Member records -------------------------------------------------------

export const getMemberRecords = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireApprovedMember(context);
    const client = context.supabase as any;
    const [reportResult, certificateResult, newsletterResult, courseResult] = await Promise.all([
      client
        .from("course_reports")
        .select("*")
        .eq("user_id", context.userId)
        .order("created_at", { ascending: false }),
      client
        .from("certificates")
        .select("*")
        .eq("user_id", context.userId)
        .order("issued_on", { ascending: false }),
      client
        .from("newsletters")
        .select("*")
        .eq("status", "sent")
        .order("sent_at", { ascending: false }),
      context.supabase.from("courses").select("id,title"),
    ]);
    if (
      reportResult.error ||
      certificateResult.error ||
      newsletterResult.error ||
      courseResult.error
    ) {
      throw new Error("Could not load your reports, certificates and newsletters.");
    }
    const courseTitles = new Map(
      (courseResult.data ?? []).map((course: any) => [course.id, course.title]),
    );
    return {
      reports: (reportResult.data as CourseReport[]).map((report) => ({
        ...report,
        course_title: report.course_id ? (courseTitles.get(report.course_id) ?? null) : null,
      })),
      certificates: certificateResult.data as Certificate[],
      newsletters: newsletterResult.data as Newsletter[],
    };
  });

// ---- Administration -------------------------------------------------------

export const getAdminCredentials = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const client = context.supabase as any;
    const [profileResult, courseResult, reportResult, certificateResult, newsletterResult] =
      await Promise.all([
        context.supabase
          .from("member_profiles")
          .select("user_id,first_name,last_name,email,approval_status,email_verified_at")
          .eq("approval_status", "approved")
          .order("first_name", { ascending: true }),
        context.supabase
          .from("courses")
          .select("id,title,is_active")
          .order("title", { ascending: true }),
        client.from("course_reports").select("*").order("created_at", { ascending: false }),
        client.from("certificates").select("*").order("created_at", { ascending: false }),
        client.from("newsletters").select("*").order("created_at", { ascending: false }),
      ]);
    if (
      profileResult.error ||
      courseResult.error ||
      reportResult.error ||
      certificateResult.error ||
      newsletterResult.error
    ) {
      throw new Error("Could not load reports, certificates and newsletters.");
    }
    const members = (profileResult.data ?? []) as MemberRow[];
    const memberById = new Map(members.map((member) => [member.user_id, member]));
    const courseTitles = new Map(
      (courseResult.data ?? []).map((course: any) => [course.id, course.title]),
    );
    const withMember = <T extends { user_id: string; course_id: string | null }>(record: T) => {
      const member = memberById.get(record.user_id);
      return {
        ...record,
        member: member
          ? {
              user_id: member.user_id,
              first_name: member.first_name,
              last_name: member.last_name,
              email: member.email,
            }
          : null,
        course_title: record.course_id ? (courseTitles.get(record.course_id) ?? null) : null,
      };
    };
    return {
      members: members.map((member) => ({
        user_id: member.user_id,
        first_name: member.first_name,
        last_name: member.last_name,
        email: member.email,
      })),
      courses: (courseResult.data ?? []) as Array<{
        id: string;
        title: string;
        is_active: boolean;
      }>,
      reports: (reportResult.data as CourseReport[]).map(withMember),
      certificates: (certificateResult.data as Certificate[]).map(withMember),
      newsletters: newsletterResult.data as Newsletter[],
    };
  });

export const saveCourseReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => courseReportSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const client = context.supabase as any;
    const values = {
      user_id: data.user_id,
      course_id: data.course_id ?? null,
      title: data.title,
      summary: data.summary,
      body: sanitizeRichText(data.body),
      performance: data.performance,
    };
    const result = data.id
      ? await client.from("course_reports").update(values).eq("id", data.id).select("*").single()
      : await client
          .from("course_reports")
          .insert({ ...values, created_by: context.userId })
          .select("*")
          .single();
    if (result.error) throw new Error("Could not save this performance report.");
    return result.data as CourseReport;
  });

export const deleteCourseReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { error } = await (context.supabase as any)
      .from("course_reports")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error("Could not delete this report.");
    return { deleted: true };
  });

export const issueCertificate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => certificateSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const client = context.supabase as any;
    const result = await client
      .from("certificates")
      .insert({
        user_id: data.user_id,
        course_id: data.course_id ?? null,
        recipient_name: data.recipient_name,
        course_title: data.course_title,
        achievement: data.achievement,
        email_message: sanitizeRichText(data.email_message ?? ""),
        ...(data.issued_on ? { issued_on: data.issued_on } : {}),
        issued_by: context.userId,
      })
      .select("*")
      .single();
    if (result.error) throw new Error("Could not issue this certificate.");
    return result.data as Certificate;
  });

export const emailCertificate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const client = context.supabase as any;
    const { data: certificate, error } = await client
      .from("certificates")
      .select("*")
      .eq("id", data.id)
      .single();
    if (error || !certificate) throw new Error("Could not load this certificate.");
    const profile = await loadProfile(context.supabase, (certificate as Certificate).user_id);
    if (!profile?.email) {
      return { email: { sent: false as const, reason: "recipient_not_found" as const } };
    }
    const details = certificateDetails(certificate as Certificate);
    const email = await sendPlatformEmail(context.supabase, {
      to: profile.email,
      subject: `Your NGABO certificate · ${details.courseTitle}`,
      message: [
        `Hello ${profile.first_name || "there"},`,
        "",
        `Congratulations on completing ${details.courseTitle}.`,
        `Certificate number: ${details.certificateNumber}`,
        "",
        "Your certificate is attached to this email as a PDF and is also available in your NGABO member dashboard.",
        "",
        "Apostle Ngabo Alex",
        "NGABO (MMA) Network & Ministries",
      ].join("\n"),
      html: certificateEmailHtml(
        details,
        profile.first_name,
        (certificate as Certificate).email_message,
      ),
      attachments: [
        {
          filename: `NGABO-certificate-${details.certificateNumber}.pdf`,
          content: certificatePdfBase64(details),
        },
      ],
    });
    if (email.sent) {
      await client
        .from("certificates")
        .update({ emailed_at: new Date().toISOString() })
        .eq("id", data.id);
    }
    return { email };
  });

export const deleteCertificate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { error } = await (context.supabase as any)
      .from("certificates")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error("Could not delete this certificate.");
    return { deleted: true };
  });

export const saveNewsletter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => newsletterSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const client = context.supabase as any;
    const values = { subject: data.subject, body: sanitizeRichText(data.body) };
    if (!data.id) {
      const result = await client
        .from("newsletters")
        .insert({ ...values, created_by: context.userId })
        .select("*")
        .single();
      if (result.error) throw new Error("Could not save this newsletter.");
      return result.data as Newsletter;
    }
    const { data: existing, error: existingError } = await client
      .from("newsletters")
      .select("status")
      .eq("id", data.id)
      .single();
    if (existingError || !existing) throw new Error("Could not load this newsletter.");
    if (existing.status === "sent")
      throw new Error(
        "A newsletter that has been sent cannot be edited. Create a new one instead.",
      );
    const result = await client
      .from("newsletters")
      .update(values)
      .eq("id", data.id)
      .select("*")
      .single();
    if (result.error) throw new Error("Could not save this newsletter.");
    return result.data as Newsletter;
  });

export const sendNewsletter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const client = context.supabase as any;
    const { data: newsletter, error } = await client
      .from("newsletters")
      .select("*")
      .eq("id", data.id)
      .single();
    if (error || !newsletter) throw new Error("Could not load this newsletter.");
    if ((newsletter as Newsletter).status === "sent")
      throw new Error("This newsletter has already been sent.");

    const { data: profiles, error: profileError } = await context.supabase
      .from("member_profiles")
      .select("email,first_name")
      .eq("approval_status", "approved")
      .not("email_verified_at", "is", null);
    if (profileError) throw new Error("Could not load the member mailing list.");

    const recipients = (profiles ?? []).filter((profile) => profile.email?.includes("@"));
    if (!recipients.length)
      throw new Error("There are no approved members with a verified email address yet.");

    const record = newsletter as Newsletter;
    const plain = richTextToPlain(record.body);
    const html = newsletterEmailHtml(record.subject, record.body);
    let sent = 0;
    let failed = 0;
    for (const recipient of recipients) {
      const result = await sendPlatformEmail(context.supabase, {
        to: recipient.email,
        subject: record.subject,
        message: `${recipient.first_name ? `Hello ${recipient.first_name},` : "Hello,"}\n\n${plain}\n\nNGABO (MMA) Network & Ministries`,
        html,
      });
      if (result.sent) sent += 1;
      else failed += 1;
    }
    await client
      .from("newsletters")
      .update({ status: "sent", sent_at: new Date().toISOString(), recipient_count: sent })
      .eq("id", data.id);
    return { sent, failed, total: recipients.length };
  });

export const deleteNewsletter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { error } = await (context.supabase as any)
      .from("newsletters")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error("Could not delete this newsletter.");
    return { deleted: true };
  });
