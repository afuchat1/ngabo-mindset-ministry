import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { assertAdmin } from '@/lib/events';
import {
  bankQuestionSchema,
  courseSchema,
  memberProfileSchema,
  quizSchema,
  chatAttachmentSchema,
  supportReplySchema,
  supportTicketSchema,
  type BankQuestion,
  type Course,
  type CourseComment,
  type MemberProfile,
  type SupportMessage,
  type SupportTicket,
} from '@/lib/member-platform';
import { sendPlatformEmail, sendSupportTeamEmail } from '@/lib/platform-email';
import { sanitizeRichText } from '@/lib/credentials';

// Attachment values are written to the message row; a message may be a file alone.
function attachmentParams(attachment?: { path: string; name: string; mime: string; size: number } | null) {
  return {
    p_attachment_path: attachment?.path ?? null,
    p_attachment_name: attachment?.name ?? null,
    p_attachment_mime: attachment?.mime ?? null,
    p_attachment_size: attachment?.size ?? null,
  };
}

// Emails and previews still need words for a file-only message.
function messageSummary(message: string, attachment?: { name: string } | null) {
  return message.trim() || (attachment ? `Shared a file: ${attachment.name}` : '');
}

async function loadProfile(supabase: any, userId: string) {
  const { data, error } = await supabase
    .from('member_profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error('Could not load member profile.');
  return data as MemberProfile | null;
}

async function requireAdmin(context: any) {
  const { data, error } = await context.supabase.rpc('has_role', {
    _user_id: context.userId,
    _role: 'admin',
  });
  assertAdmin(!error && data === true);
}

async function requireApprovedMember(context: any) {
  const profile = await loadProfile(context.supabase, context.userId);
  if (!profile?.email_verified_at) throw new Error('Verify your email address before continuing.');
  if (profile.approval_status !== 'approved') {
    throw new Error('Your account is awaiting administrator approval.');
  }
  return profile;
}

async function requireMemberSupportAccess(context: any) {
  const profile = await loadProfile(context.supabase, context.userId);
  if (!profile) throw new Error('Member profile not found.');
  return profile;
}

// Administrator inbox: show the latest messages submitted by members.
 // This is deliberately separate from member_inbox_list(), which is member-scoped.
export const getAdminInbox = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const { data: tickets, error: ticketsError } = await context.supabase
      .from('support_tickets')
      .select('id,ticket_number,subject,status,user_id,updated_at')
      .neq('status', 'resolved')
      .order('updated_at', { ascending: false })
      .limit(50);
    if (ticketsError) throw new Error('Could not load the administrator inbox.');
    const ticketIds = (tickets ?? []).map((ticket: any) => ticket.id);
    if (!ticketIds.length) return { unread_count: 0, unread_ticket_ids: [], items: [] };

    const [messagesResult, profilesResult] = await Promise.all([
      context.supabase.from('support_messages')
        .select('id,ticket_id,body,attachment_name,created_at,sender_role')
        .in('ticket_id', ticketIds)
        .order('created_at', { ascending: false })
        .limit(500),
      context.supabase.from('member_profiles')
        .select('user_id,first_name,last_name,email')
        .in('user_id', [...new Set((tickets ?? []).map((ticket: any) => ticket.user_id))]),
    ]);
    if (messagesResult.error || profilesResult.error) {
      throw new Error('Could not load administrator inbox messages.');
    }
    const latestByTicket = new Map<string, any>();
    for (const message of messagesResult.data ?? []) {
      if (!latestByTicket.has(message.ticket_id)) latestByTicket.set(message.ticket_id, message);
    }
    const profileByUser = new Map<string, any>((profilesResult.data ?? []).map((profile: any): [string, any] => [profile.user_id, profile]));
    const items = (tickets ?? []).flatMap((ticket: any) => {
      const message = latestByTicket.get(ticket.id);
      // A conversation is unread for the team only while the latest reply is from a member.
      if (!message || message.sender_role !== 'member') return [];
      const profile = profileByUser.get(ticket.user_id) as any;
      const reference = `#${String(ticket.ticket_number).padStart(6, '0')}`;
      return [{
        id: message.id,
        ticket_id: ticket.id,
        subject: ticket.subject,
        body: `${profile ? `${profile.first_name} ${profile.last_name}`.trim() : 'Member'} · ${reference}: ${messageSummary(message.body, message.attachment_name ? { name: message.attachment_name } : null)}`,
        created_at: message.created_at,
        is_unread: true,
      }];
    }).sort((left: any, right: any) => Date.parse(right.created_at) - Date.parse(left.created_at)).slice(0, 30);
    const unreadTicketIds = [...new Set(items.map((item: any) => item.ticket_id))];
    return { unread_count: unreadTicketIds.length, unread_ticket_ids: unreadTicketIds, items };
  });

export const getMemberDashboard = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const profile = await requireApprovedMember(context);
    const [catalogue, enrollments, quizzes, tickets] = await Promise.all([
      (context.supabase as any).rpc('member_course_catalogue'),
      context.supabase.from('course_enrollments').select('id').eq('user_id', context.userId),
      context.supabase.from('quizzes').select('id').eq('is_active', true),
      context.supabase.from('support_tickets').select('id,status').eq('user_id', context.userId),
    ]);
    if (
      catalogue.error || !Array.isArray(catalogue.data)
      || enrollments.error || !enrollments.data
      || quizzes.error || !quizzes.data
      || tickets.error || !tickets.data
    ) throw new Error('Could not load dashboard summary.');
    return {
      profile,
      counts: {
        courses: catalogue.data.length,
        enrollments: enrollments.data.length,
        quizzes: quizzes.data.length,
        support: tickets.data.filter(ticket => ticket.status !== 'resolved').length,
      },
    };
  });

export const updateMemberProfile = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => memberProfileSchema.parse(input))
  .handler(async ({ data, context }) => {
    const profile = await loadProfile(context.supabase, context.userId);
    if (!profile) throw new Error('Member profile not found.');
    const result = await context.supabase.rpc('update_member_profile', {
      p_first_name: data.first_name,
      p_last_name: data.last_name,
      p_phone: data.phone,
      p_country: data.country,
      p_age: data.age,
      p_gender: data.gender,
    });
    if (result.error) throw new Error('Could not save your profile.');
    return result.data;
  });

export const getMemberCourses = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireApprovedMember(context);
    // The catalogue returns metadata for every active course, but lesson
    // content only for the courses this member has joined.
    const { data, error } = await (context.supabase as any).rpc('member_course_catalogue');
    if (error || !Array.isArray(data)) throw new Error('Could not load courses.');
    return (data as Array<Course & { enrolled: boolean }>).map(course => ({
      ...course,
      checkoutAvailable: false,
    }));
  });

export const enrollInFreeCourse = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ course_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireApprovedMember(context);
    const { data: existing, error: existingError } = await context.supabase
      .from('course_enrollments')
      .select('id')
      .eq('user_id', context.userId)
      .eq('course_id', data.course_id)
      .maybeSingle();
    if (existingError) throw new Error('Could not check your enrollment.');
    if (existing) return { enrolled: true, alreadyEnrolled: true };

    const { error } = await context.supabase.from('course_enrollments').insert({
      user_id: context.userId,
      course_id: data.course_id,
    });
    if (error) {
      if (error.message.includes('row-level security')) {
        throw new Error('Only free courses can be joined right now.');
      }
      throw new Error('Could not enroll in this course.');
    }
    return { enrolled: true, alreadyEnrolled: false };
  });

export const getMemberQuizzes = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireApprovedMember(context);
    const [quizzes, attempts] = await Promise.all([
      context.supabase.from('quizzes').select('id,course_id,title,description,is_active,created_at,updated_at').eq('is_active', true).order('created_at', { ascending: false }),
      context.supabase.from('quiz_attempts').select('id,quiz_id,score,total,submitted_at').eq('user_id', context.userId).order('submitted_at', { ascending: false }),
    ]);
    if (quizzes.error || attempts.error) throw new Error('Could not load quizzes.');
    const courseIds = [...new Set(quizzes.data.map(quiz => quiz.course_id))];
    const { data: courses, error: courseError } = courseIds.length
      ? await context.supabase.from('courses').select('id,title').in('id', courseIds)
      : { data: [], error: null };
    if (courseError) throw new Error('Could not load quiz courses.');
    const titles = new Map((courses ?? []).map(course => [course.id, course.title]));
    return {
      quizzes: quizzes.data.map(quiz => ({ ...quiz, course_title: titles.get(quiz.course_id) ?? 'Course' })),
      attempts: attempts.data,
    };
  });

export const getMemberQuiz = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ quiz_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireApprovedMember(context);
    const { data: quiz, error } = await context.supabase.rpc('member_quiz_questions', { p_quiz_id: data.quiz_id });
    if (error) throw new Error('This quiz is unavailable. Join its free course first.');
    return quiz;
  });

export const submitMemberQuiz = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({
    quiz_id: z.string().uuid(),
    answers: z.record(z.string().uuid(), z.number().int().min(0).max(7)),
  }).parse(input))
  .handler(async ({ data, context }) => {
    await requireApprovedMember(context);
    const { data: result, error } = await context.supabase.rpc('submit_member_quiz', {
      p_quiz_id: data.quiz_id,
      p_answers: data.answers,
    });
    if (error || !result?.[0]) throw new Error('Could not submit quiz answers.');
    return result[0];
  });

export const getCourseComments = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ course_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: comments, error } = await (context.supabase as any).rpc('member_course_comments', {
      p_course_id: data.course_id,
    });
    if (error) throw new Error('Join this course to read its comments.');
    return (comments ?? []) as CourseComment[];
  });

export const addCourseComment = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({
    course_id: z.string().uuid(),
    body: z.string().trim().min(1).max(2000),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: comment, error } = await (context.supabase as any).rpc('member_add_course_comment', {
      p_course_id: data.course_id,
      p_body: data.body,
    });
    if (error) throw new Error(error.message || 'Could not post your comment.');
    return comment as CourseComment;
  });

export const deleteCourseComment = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ comment_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await (context.supabase as any).rpc('member_delete_course_comment', {
      p_comment_id: data.comment_id,
    });
    if (error) throw new Error('Could not delete this comment.');
    return { deleted: true };
  });

export const getMemberSupportTickets = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireMemberSupportAccess(context);
    const { data: tickets, error } = await context.supabase
      .from('support_tickets')
      .select('*')
      .eq('user_id', context.userId)
      .order('updated_at', { ascending: false });
    if (error) throw new Error('Could not load support tickets.');
    const ids = tickets.map(ticket => ticket.id);
    const { data: messages, error: messageError } = ids.length
      ? await context.supabase.from('support_messages').select('*').in('ticket_id', ids).order('created_at')
      : { data: [], error: null };
    if (messageError) throw new Error('Could not load support replies.');
    const grouped = new Map<string, SupportMessage[]>();
    for (const message of messages ?? []) grouped.set(message.ticket_id, [...(grouped.get(message.ticket_id) ?? []), message]);
    return (tickets as SupportTicket[]).map(ticket => ({ ...ticket, messages: grouped.get(ticket.id) ?? [] }));
  });


export const getMemberInbox = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireMemberSupportAccess(context);
    const { data, error } = await context.supabase.rpc('member_inbox_list');
    if (error) throw new Error('Could not load your inbox.');
    return data as { unread_count: number; unread_ticket_ids: string[]; items: { id: string; ticket_id: string; subject: string; body: string; created_at: string; is_unread: boolean }[] };
  });

export const markMemberInboxTicketRead = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ ticket_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireMemberSupportAccess(context);
    const { error } = await context.supabase.rpc('member_inbox_mark_ticket_read', {
      p_ticket_id: data.ticket_id,
    });
    if (error) throw new Error('Could not update this conversation.');
    return { success: true };
  });


export const createMemberSupportTicket = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => supportTicketSchema.parse(input))
  .handler(async ({ data, context }) => {
    const profile = await requireMemberSupportAccess(context);
    const { data: ticketId, error } = await context.supabase.rpc('create_member_support_ticket', {
      p_subject: data.subject,
      p_message: data.message,
      ...attachmentParams(data.attachment),
    });
    if (error || !ticketId) throw new Error('Could not create support ticket.');
    const { data: ticket, error: ticketLookupError } = await context.supabase
      .from('support_tickets')
      .select('ticket_number,subject')
      .eq('id', ticketId)
      .single();
    if (ticketLookupError || !ticket) throw new Error('Your request was created, but its reference could not be loaded. Please check your support dashboard.');
    const ticketReference = `#${String(ticket.ticket_number).padStart(6, '0')}`;
    const [memberEmail, supportEmail] = await Promise.all([
      sendPlatformEmail(context.supabase, {
        to: profile.email,
        subject: `Support request received · ${ticketReference}`,
        message: `Hello ${profile.first_name},\n\nWe have received your support request and created ticket ${ticketReference}.\n\nSubject: ${ticket.subject}\n\nOur team will review it and reply in your NGABO member dashboard. We will email you when there is an update.`,
      }),
      sendSupportTeamEmail(context.supabase, ticketId,
        `New support request · ${ticketReference}`,
        `A member has created a support request.\n\nTicket: ${ticketReference}\nMember: ${profile.first_name} ${profile.last_name} (${profile.email})\nSubject: ${ticket.subject}\n\nMessage: ${messageSummary(data.message, data.attachment)}\n\nPlease sign in to the NGABO admin dashboard to respond.`,
      ),
    ]);
    return { ticket_id: ticketId, email: memberEmail, support_email: supportEmail };
  });

export const replyToMemberSupportTicket = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({
    ticket_id: z.string().uuid(),
    message: z.string().trim().max(5000).default(''),
    attachment: chatAttachmentSchema.nullish(),
    reply_to: z.string().uuid().nullish(),
  }).refine(input => input.message.length > 0 || Boolean(input.attachment), {
    message: 'Add a message or a file.',
    path: ['message'],
  }).parse(input))
  .handler(async ({ data, context }) => {
    const profile = await requireMemberSupportAccess(context);
    const { error } = await context.supabase.rpc('reply_to_member_support_ticket', {
      p_ticket_id: data.ticket_id,
      p_message: data.message,
      p_reply_to: data.reply_to ?? null,
      ...attachmentParams(data.attachment),
    });
    if (error) throw new Error('Could not send your reply.');
    const { data: ticket, error: ticketError } = await context.supabase
      .from('support_tickets')
      .select('ticket_number,subject')
      .eq('id', data.ticket_id)
      .eq('user_id', context.userId)
      .single();
    if (ticketError || !ticket) {
      return { sent: true, email: { sent: false as const, reason: 'recipient_not_found' as const } };
    }
    const ticketReference = `#${String(ticket.ticket_number).padStart(6, '0')}`;
    const [memberEmail, supportEmail] = await Promise.all([
      sendPlatformEmail(context.supabase, {
        to: profile.email,
        subject: `We received your update · ${ticketReference}`,
        message: `Hello ${profile.first_name},\n\nYour update on support ticket ${ticketReference} has been added to the conversation. The ticket is now back with our support team.\n\nSubject: ${ticket.subject}\n\nWe will email you when the team responds.`,
      }),
      sendSupportTeamEmail(context.supabase, data.ticket_id,
        `Member replied · ${ticketReference}`,
        `A member has replied to a support ticket.\n\nTicket: ${ticketReference}\nMember: ${profile.first_name} ${profile.last_name} (${profile.email})\nSubject: ${ticket.subject}\n\nReply: ${messageSummary(data.message, data.attachment)}\n\nPlease sign in to the NGABO admin dashboard to continue the conversation.`,
      ),
    ]);
    return { sent: true, email: memberEmail, support_email: supportEmail };
  });

export const getAdminPlatformData = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const [profileResult, approvalResult, courseResult, quizResult, quizQuestionResult, bankResult, ticketResult, enrollmentResult, roleResult] = await Promise.all([
      context.supabase.from('member_profiles').select('*').order('created_at', { ascending: false }),
      context.supabase.from('member_approvals').select('*').order('created_at', { ascending: false }),
      context.supabase.from('courses').select('*').order('created_at', { ascending: false }),
      context.supabase.from('quizzes').select('*').order('created_at', { ascending: false }),
      (context.supabase as any).from('quiz_questions').select('*').order('position'),
      (context.supabase as any).from('quiz_question_bank').select('*').order('created_at', { ascending: false }),
      context.supabase.from('support_tickets').select('*').order('updated_at', { ascending: false }),
      context.supabase.from('course_enrollments').select('id'),
      context.supabase.rpc('admin_list_user_roles'),
    ]);
    if (
      profileResult.error || !profileResult.data
      || approvalResult.error || !approvalResult.data
      || courseResult.error || !courseResult.data
      || quizResult.error || !quizResult.data
      || quizQuestionResult.error || !quizQuestionResult.data
      || bankResult.error || !bankResult.data
      || ticketResult.error || !ticketResult.data
      || enrollmentResult.error || !enrollmentResult.data
      || roleResult.error || !roleResult.data
    ) {
      throw new Error('Could not load administration data.');
    }
    const approvalByUser = new Map(approvalResult.data.map(approval => [approval.user_id, approval]));
    const roleByUser = new Map(roleResult.data.map(role => [role.user_id, role.role]));
    const tickets = ticketResult.data as SupportTicket[];
    const ticketIds = tickets.map(ticket => ticket.id);
    const { data: messages, error: messagesError } = ticketIds.length
      ? await context.supabase.from('support_messages').select('*').in('ticket_id', ticketIds).order('created_at')
      : { data: [], error: null };
    if (messagesError) throw new Error('Could not load support conversations.');
    const grouped = new Map<string, SupportMessage[]>();
    for (const message of messages ?? []) grouped.set(message.ticket_id, [...(grouped.get(message.ticket_id) ?? []), message]);
    const profileByUser = new Map(profileResult.data.map(profile => [profile.user_id, profile]));
    return {
      profiles: profileResult.data,
      roles: roleResult.data,
      approvals: profileResult.data.map(profile => ({
        ...profile,
        approval: approvalByUser.get(profile.user_id) ?? null,
        role: roleByUser.get(profile.user_id) ?? 'user',
      })),
      courses: courseResult.data as Course[],
      quizzes: quizResult.data,
      quizQuestions: quizQuestionResult.data as Array<{
        id: string;
        quiz_id: string;
        prompt: string;
        choices: string[];
        correct_index: number;
        position: number;
        bank_question_id: string | null;
      }>,
      questionBank: bankResult.data as BankQuestion[],
      enrollments: enrollmentResult.data.length,
      tickets: tickets.map(ticket => ({
        ...ticket,
        member: profileByUser.get(ticket.user_id) ?? null,
        messages: grouped.get(ticket.id) ?? [],
      })),
      counts: {
        pendingApprovals: profileResult.data.filter(profile => profile.approval_status === 'pending').length,
        openTickets: tickets.filter(ticket => ticket.status === 'open').length,
        activeCourses: courseResult.data.filter(course => course.is_active).length,
        activeQuizzes: quizResult.data.filter(quiz => quiz.is_active).length,
        members: profileResult.data.length,
      },
    };
  });

function approvalEmail(
  status: 'approved' | 'rejected',
  firstName: string | null,
  reason: string | null,
): { subject: string; message: string } {
  const greeting = `Hello ${firstName?.trim() || 'there'},`;
  if (status === 'approved') {
    return {
      subject: 'Your NGABO account is approved',
      message: `${greeting}\n\nYour email is verified and your NGABO member account has been approved. Sign in to access your dashboard, courses, quizzes, and support.`,
    };
  }
  return {
    subject: 'Your NGABO account update',
    message: `${greeting}\n\nYour NGABO member account request was not approved.${reason ? `\n\nReason: ${reason}` : ''}\n\nPlease contact NGABO support if you need help or more information.`,
  };
}

export const reviewMemberApproval = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({
    user_id: z.string().uuid(),
    status: z.enum(['approved', 'rejected']),
    rejection_reason: z.string().trim().max(500).optional(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const rejectionReason = data.status === 'rejected' ? data.rejection_reason?.trim() || null : null;
    const { data: approval, error } = await context.supabase
      .from('member_approvals')
      .update({ status: data.status, reviewed_by: context.userId, rejection_reason: rejectionReason })
      .eq('user_id', data.user_id)
      .select('user_id,status,rejection_reason')
      .single();
    if (error) {
      if (error.message.includes('verified')) throw new Error('Verify this member’s email before approving the account.');
      if (error.code === '42703' || error.message.includes('rejection_reason')) {
        throw new Error('Member approval emails need the latest database migration applied.');
      }
      throw new Error('Could not update member approval.');
    }
    // The approval email is sent from this administrator request: the edge
    // function needs a signed-in user token, which a database trigger cannot mint.
    const { data: profile } = await context.supabase
      .from('member_profiles')
      .select('email,first_name')
      .eq('user_id', data.user_id)
      .maybeSingle();
    const email = profile?.email
      ? await sendPlatformEmail(context.supabase, {
        to: profile.email,
        ...approvalEmail(data.status, profile.first_name, rejectionReason),
      })
      : { sent: false as const, reason: 'recipient_not_found' as const };
    return { ...approval, email };
  });

export const saveAdminCourse = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => courseSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    // Lesson notes are written in the editor as HTML and cleaned before they
    // are stored, so a member only ever renders the tags the editor produces.
    const { id, body_html, audio_station, ...rest } = data;
    // A station replaces any pasted audio link, so the stream address is never stored.
    const values = {
      ...rest,
      audio_url: audio_station ? null : rest.audio_url ?? null,
      audio_station: audio_station ?? null,
    };
    // Notes, an audio lesson and a video lesson are independent: the stored
    // format only files the course under the media it actually carries.
    const content_format = values.video_url ? 'video' : values.audio_url || values.audio_station ? 'audio' : 'text';
    const course = { ...values, content_format, body_html: sanitizeRichText(body_html ?? '') };
    const result = id
      ? await context.supabase.from('courses').update(course).eq('id', id).select('*').single()
      : await context.supabase.from('courses').insert({ ...course, created_by: context.userId }).select('*').single();
    if (result.error) throw new Error('Could not save course.');
    return result.data;
  });

export const archiveAdminCourse = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { error } = await context.supabase.from('courses').update({ is_active: false }).eq('id', data.id);
    if (error) throw new Error('Could not archive course.');
    return { archived: true };
  });

export const deleteAdminCourse = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    // Only an archived course can be removed; the row itself is what proves it.
    const { data: removed, error } = await context.supabase
      .from('courses')
      .delete()
      .eq('id', data.id)
      .eq('is_active', false)
      .select('id');
    if (error) throw new Error('Could not delete course.');
    if (!removed?.length) throw new Error('Only archived courses can be deleted.');
    return { deleted: true };
  });

export const saveAdminQuiz = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => quizSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { data: quizId, error } = await context.supabase.rpc('admin_save_quiz', {
      p_id: data.id ?? null as unknown as string,
      p_course_id: data.course_id,
      p_title: data.title,
      p_description: data.description,
      p_is_active: data.is_active,
      p_questions: data.questions,
    });
    if (error) throw new Error('Could not save quiz.');
    return { id: quizId };
  });

export const archiveAdminQuiz = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { error } = await context.supabase.from('quizzes').update({ is_active: false }).eq('id', data.id);
    if (error) throw new Error('Could not archive quiz.');
    return { archived: true };
  });

export const saveAdminBankQuestion = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => bankQuestionSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { id, ...values } = data;
    const client = context.supabase as any;
    const result = id
      ? await client.from('quiz_question_bank').update(values).eq('id', id).select('*').single()
      : await client.from('quiz_question_bank').insert({ ...values, created_by: context.userId }).select('*').single();
    if (result.error || !result.data) throw new Error('Could not save this question.');
    return result.data as BankQuestion;
  });

export const deleteAdminBankQuestion = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { error } = await (context.supabase as any).from('quiz_question_bank').delete().eq('id', data.id);
    if (error) throw new Error('Could not delete this question.');
    return { deleted: true };
  });


export const deleteAdminQuiz = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { data: removed, error } = await context.supabase
      .from('quizzes')
      .delete()
      .eq('id', data.id)
      .eq('is_active', false)
      .select('id');
    if (error) throw new Error('Could not delete quiz.');
    if (!removed?.length) throw new Error('Only archived quizzes can be deleted.');
    return { deleted: true };
  });

export const replyToSupportTicketAsAdmin = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => supportReplySchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { data: messageId, error } = await context.supabase.rpc('admin_reply_to_support_ticket', {
      p_ticket_id: data.ticket_id,
      p_message: data.message,
      p_resolve: data.resolve ?? false,
      p_reply_to: data.reply_to ?? null,
      ...attachmentParams(data.attachment),
    });
    if (error) throw new Error('Could not send support reply.');

    const { data: ticket, error: ticketError } = await context.supabase
      .from('support_tickets')
      .select('user_id,subject,ticket_number,status')
      .eq('id', data.ticket_id)
      .single();
    if (ticketError || !ticket) {
      return { id: messageId, email: { sent: false as const, reason: 'recipient_not_found' as const } };
    }
    const profile = await loadProfile(context.supabase, ticket.user_id);
    if (!profile?.email) {
      return { id: messageId, email: { sent: false as const, reason: 'recipient_not_found' as const } };
    }
    const ticketReference = `#${String(ticket.ticket_number).padStart(6, '0')}`;
    const resolved = data.resolve ?? false;
    const email = await sendPlatformEmail(context.supabase, {
      to: profile.email,
      subject: resolved
        ? `Support ticket resolved · ${ticketReference}`
        : `New support reply · ${ticketReference}`,
      message: resolved
        ? `Hello ${profile.first_name},\n\nOur support team has marked ticket ${ticketReference} as resolved.\n\nSubject: ${ticket.subject}\n\nTeam response: ${messageSummary(data.message, data.attachment)}\n\nIf you still need help, reply from your NGABO member dashboard or open a new support request.`
        : `Hello ${profile.first_name},\n\nOur support team has replied to ticket ${ticketReference}.\n\nSubject: ${ticket.subject}\n\nTeam response: ${messageSummary(data.message, data.attachment)}\n\nSign in to your NGABO member dashboard to continue the conversation.`,
    });
    return { id: messageId, email };
  });


export type SupportTeamTicket = {
  id: string;
  ticket_number: number;
  subject: string;
  status: "open" | "awaiting_member" | "resolved";
  user_id: string;
  created_at: string;
  updated_at: string;
  member: { user_id: string; first_name: string; last_name: string; email: string };
  messages: Array<{
    id: string;
    sender_id?: string | null;
    sender_role: string;
    body: string;
    created_at: string;
    reply_to_id?: string | null;
  }>;
};

export const getSupportTeamDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isSupport, error: supportError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId, _role: "support",
    });
    const { data: isAdmin, error: adminError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId, _role: "admin",
    });
    const { data: isStaff, error: staffError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId, _role: "staff",
    });
    if (supportError || adminError || staffError || (!isSupport && !isAdmin && !isStaff)) {
      throw new Error("Support team access required.");
    }
    const { data, error } = await context.supabase.rpc("support_team_list_tickets");
    if (error) throw new Error("Could not load support conversations.");
    return data as SupportTeamTicket[];
  });

export const replyToSupportTeamTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({
    ticket_id: z.string().uuid(),
    message: z.string().trim().max(5000).default(''),
    resolve: z.boolean().optional(),
    attachment: chatAttachmentSchema.nullish(),
    reply_to: z.string().uuid().nullish(),
  }).refine(input => input.message.length > 0 || Boolean(input.attachment), {
    message: "Add a message or a file.",
    path: ["message"],
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: messageId, error } = await context.supabase.rpc("support_team_reply_to_ticket", {
      p_ticket_id: data.ticket_id,
      p_message: data.message,
      p_resolve: data.resolve ?? false,
      p_reply_to: data.reply_to ?? null,
      ...attachmentParams(data.attachment),
    });
    if (error) throw new Error("Could not send support reply.");
    const { data: tickets } = await context.supabase.rpc("support_team_list_tickets");
    const ticket = (tickets as SupportTeamTicket[] | null)?.find(item => item.id === data.ticket_id);
    const email = ticket?.member.email
      ? await sendPlatformEmail(context.supabase, {
          to: ticket.member.email,
          subject: data.resolve ? `Support ticket resolved · #${String(ticket.ticket_number).padStart(6, "0")}` : `New support reply · #${String(ticket.ticket_number).padStart(6, "0")}`,
          message: data.resolve
            ? `Hello ${ticket.member.first_name},\n\nOur support team has marked your request as resolved.\n\nSubject: ${ticket.subject}\n\nTeam response: ${messageSummary(data.message, data.attachment)}\n\nIf you still need help, reply from your NGABO member dashboard.`
            : `Hello ${ticket.member.first_name},\n\nOur support team has replied to your request.\n\nSubject: ${ticket.subject}\n\nTeam response: ${messageSummary(data.message, data.attachment)}\n\nSign in to your NGABO member dashboard to continue the conversation.`,
        })
      : { sent: false as const, reason: "recipient_not_found" as const };
    return { id: messageId, email };
  });
