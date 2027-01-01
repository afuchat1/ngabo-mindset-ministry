import { z } from 'zod';
import type { Tables } from '@/integrations/supabase/types';

export const genderOptions = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'non_binary', label: 'Non-binary' },
  { value: 'other', label: 'Other' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
] as const;

export const memberProfileSchema = z.object({
  first_name: z.string().trim().min(1, 'Enter your first name').max(100),
  last_name: z.string().trim().min(1, 'Enter your last name').max(100),
  phone: z.string().trim().min(5, 'Enter a valid phone number').max(40),
  country: z.string().trim().min(2, 'Enter your country').max(100),
  age: z.coerce.number().int().min(1).max(120),
  gender: z.enum(['female', 'male', 'non_binary', 'other', 'prefer_not_to_say']),
});
export type MemberProfileInput = z.infer<typeof memberProfileSchema>;

export const signupSchema = memberProfileSchema.extend({
  email: z.string().trim().email().max(254),
  password: z.string().min(10, 'Use at least 10 characters').max(128),
});

// A course banner, audio lesson and video lesson are always secure links; an
// empty field is stored as nothing rather than an empty address.
const courseLink = z
  .string()
  .trim()
  .max(600)
  .refine((value) => !value || /^https:\/\/\S+$/i.test(value), {
    message: 'Use a secure https:// link',
  })
  .optional()
  .transform((value) => (value ? value : null));

// An audio lesson can stream from MMRadio UG instead of a pasted link. The
// station name is stored; its stream address stays on the server. Luganda is
// listed but cannot be used until it is marked available.
const courseAudioStation = z
  .union([z.literal('english'), z.literal('luganda'), z.literal(''), z.null()])
  .optional()
  .transform((value) => (value === 'english' || value === 'luganda' ? value : null))
  .refine((value) => value !== 'luganda', {
    message: 'The Luganda stream is coming soon.',
  });

export const courseSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1200),
  price: z.coerce.number().min(0).max(999999999),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  is_active: z.boolean(),
  banner_url: courseLink,
  content_format: z.enum(['text', 'audio', 'video']).default('text'),
  audio_url: courseLink,
  audio_station: courseAudioStation,
  video_url: courseLink,
  body_html: z.string().trim().max(40000).optional().default(''),
});
export type CourseInput = z.infer<typeof courseSchema>;

export const quizQuestionSchema = z.object({
  prompt: z.string().trim().min(1).max(1000),
  choices: z.array(z.string().trim().min(1).max(300)).min(2).max(8),
  correct_index: z.number().int().min(0).max(7),
  bank_question_id: z.string().uuid().nullish(),
}).refine(question => question.correct_index < question.choices.length, {
  message: 'Choose a correct answer from the options',
  path: ['correct_index'],
});

export const bankQuestionSchema = z.object({
  id: z.string().uuid().optional(),
  prompt: z.string().trim().min(1).max(1000),
  choices: z.array(z.string().trim().min(1).max(300)).min(2).max(8),
  correct_index: z.number().int().min(0).max(7),
}).refine(question => question.correct_index < question.choices.length, {
  message: 'Choose a correct answer from the options',
  path: ['correct_index'],
});
export type BankQuestionInput = z.infer<typeof bankQuestionSchema>;

export const quizSchema = z.object({
  id: z.string().uuid().optional(),
  course_id: z.string().uuid(),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1200),
  is_active: z.boolean(),
  questions: z.array(quizQuestionSchema).min(1).max(100),
});
export type QuizInput = z.infer<typeof quizSchema>;

export const chatAttachmentSchema = z.object({
  path: z.string().trim().min(1).max(600),
  name: z.string().trim().min(1).max(160),
  mime: z.string().trim().min(1).max(160),
  size: z.number().int().positive(),
});

export const supportTicketSchema = z.object({
  subject: z.string().trim().min(1).max(160),
  message: z.string().trim().max(5000).default(''),
  attachment: chatAttachmentSchema.nullish(),
}).refine(input => input.message.length > 0 || Boolean(input.attachment), {
  message: 'Add a message or a file.',
  path: ['message'],
});

export const supportReplySchema = z.object({
  ticket_id: z.string().uuid(),
  message: z.string().trim().max(5000).default(''),
  resolve: z.boolean().optional(),
  attachment: chatAttachmentSchema.nullish(),
  // The message this reply answers, when it was chosen by swiping it.
  reply_to: z.string().uuid().nullish(),
}).refine(input => input.message.length > 0 || Boolean(input.attachment), {
  message: 'Add a message or a file.',
  path: ['message'],
});

export type MemberProfile = Tables<'member_profiles'>;
export type Course = Tables<'courses'>;
export type Quiz = Tables<'quizzes'>;
export type SupportTicket = Tables<'support_tickets'>;
export type SupportMessage = Tables<'support_messages'>;

export type PublicQuizQuestion = {
  id: string;
  prompt: string;
  choices: string[];
  position: number;
};

export type CourseComment = {
  id: string;
  course_id: string;
  user_id: string;
  author_name: string;
  body: string;
  created_at: string;
  can_delete: boolean;
};

export type BankQuestion = {
  id: string;
  prompt: string;
  choices: string[];
  correct_index: number;
  created_at?: string;
  updated_at?: string;
};

export function displayName(profile: Pick<MemberProfile, 'first_name' | 'last_name'>) {
  return [profile.first_name, profile.last_name].filter(Boolean).join(' ').trim() || 'Member';
}

export function formatCoursePrice(price: number, currency: string) {
  if (price === 0) return 'Free';
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(price);
  } catch {
    return `${currency} ${price.toLocaleString()}`;
  }
}

export function assertApprovedProfile(profile: Pick<MemberProfile, 'approval_status' | 'email_verified_at'> | null) {
  if (!profile?.email_verified_at) throw new Error('Verify your email address before continuing.');
  if (profile.approval_status !== 'approved') throw new Error('Your account is awaiting administrator approval.');
}
