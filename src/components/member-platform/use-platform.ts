import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ChatAttachment } from "./chat-attachments";
import {
  addCourseComment,
  archiveAdminCourse,
  archiveAdminQuiz,
  createMemberSupportTicket,
  deleteAdminBankQuestion,
  deleteAdminCourse,
  deleteAdminQuiz,
  deleteCourseComment,
  enrollInFreeCourse,
  getAdminPlatformData,
  getCourseComments,
  getMemberCourses,
  getMemberDashboard,
  markMemberInboxTicketRead,
  getMemberQuiz,
  getMemberQuizzes,
  getMemberSupportTickets,
  replyToMemberSupportTicket,
  replyToSupportTicketAsAdmin,
  reviewMemberApproval,
  saveAdminBankQuestion,
  saveAdminCourse,
  saveAdminQuiz,
  submitMemberQuiz,
  updateMemberProfile,
} from "@/lib/member-platform.functions";
import type { BankQuestionInput, CourseInput, MemberProfileInput, QuizInput } from "@/lib/member-platform";

export const platformKeys = {
  dashboard: ["member-platform", "dashboard"] as const,
  courses: ["member-platform", "courses"] as const,
  quizzes: ["member-platform", "quizzes"] as const,
  quiz: (id: string) => ["member-platform", "quiz", id] as const,
  courseComments: (courseId: string) => ["member-platform", "course-comments", courseId] as const,
  courseCommentsRoot: ["member-platform", "course-comments"] as const,
  support: ["member-platform", "support"] as const,
  admin: ["member-platform", "admin"] as const,
};

export function useMemberDashboard() {
  return useQuery({ queryKey: platformKeys.dashboard, queryFn: () => getMemberDashboard() });
}

export function useMemberCourses() {
  return useQuery({ queryKey: platformKeys.courses, queryFn: () => getMemberCourses() });
}

export function useMemberQuizzes() {
  return useQuery({ queryKey: platformKeys.quizzes, queryFn: () => getMemberQuizzes() });
}

export function useMemberQuiz(id: string, enabled = true) {
  return useQuery({
    queryKey: platformKeys.quiz(id),
    queryFn: () => getMemberQuiz({ data: { quiz_id: id } }),
    enabled: Boolean(id) && enabled,
  });
}

export function useCourseComments(courseId: string, enabled = true) {
  return useQuery({
    queryKey: platformKeys.courseComments(courseId),
    queryFn: () => getCourseComments({ data: { course_id: courseId } }),
    enabled: Boolean(courseId) && enabled,
  });
}

export function useAddCourseComment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { course_id: string; body: string }) => addCourseComment({ data: input }),
    onSuccess: async (_comment, input) => {
      await client.invalidateQueries({ queryKey: platformKeys.courseComments(input.course_id) });
    },
  });
}

export function useDeleteCourseComment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) => deleteCourseComment({ data: { comment_id: commentId } }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: platformKeys.courseCommentsRoot });
    },
  });
}

export function useMemberSupportTickets() {
  return useQuery({ queryKey: platformKeys.support, queryFn: () => getMemberSupportTickets(), refetchInterval: 15000 });
}

export function useAdminPlatformData(enabled = true) {
  return useQuery({ queryKey: platformKeys.admin, queryFn: () => getAdminPlatformData(), refetchInterval: 15000, enabled });
}

export function useUpdateMemberProfile() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data: MemberProfileInput) =>
      updateMemberProfile({ data }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: platformKeys.dashboard });
    },
  });
}

export function useEnrollInFreeCourse() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (course_id: string) => enrollInFreeCourse({ data: { course_id } }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: platformKeys.courses }),
        client.invalidateQueries({ queryKey: platformKeys.dashboard }),
      ]);
    },
  });
}

export function useSubmitMemberQuiz() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { quiz_id: string; answers: Record<string, number> }) =>
      submitMemberQuiz({ data: input }),
    onSuccess: async (_result, input) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: platformKeys.quizzes }),
        client.invalidateQueries({ queryKey: platformKeys.quiz(input.quiz_id) }),
      ]);
    },
  });
}

export function useCreateMemberSupportTicket() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { subject: string; message: string; attachment?: ChatAttachment | null }) =>
      createMemberSupportTicket({ data: input }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: platformKeys.support }),
        client.invalidateQueries({ queryKey: platformKeys.dashboard }),
      ]);
    },
  });
}

export function useReplyToMemberSupportTicket() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { ticket_id: string; message: string; attachment?: ChatAttachment | null; reply_to?: string | null }) =>
      replyToMemberSupportTicket({ data: input }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: platformKeys.support }),
        client.invalidateQueries({ queryKey: ["member-inbox"] }),
      ]);
    },
  });
}

export function useReviewMemberApproval() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { user_id: string; status: "approved" | "rejected"; rejection_reason?: string | undefined }) =>
      reviewMemberApproval({ data: input }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: platformKeys.admin }),
        client.invalidateQueries({ queryKey: platformKeys.dashboard }),
      ]);
    },
  });
}

export function useSaveAdminCourse() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CourseInput) =>
      saveAdminCourse({ data: input }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: platformKeys.admin }),
        client.invalidateQueries({ queryKey: platformKeys.courses }),
      ]);
    },
  });
}

export function useArchiveAdminCourse() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => archiveAdminCourse({ data: { id } }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: platformKeys.admin }),
        client.invalidateQueries({ queryKey: platformKeys.courses }),
      ]);
    },
  });
}

export function useDeleteAdminCourse() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteAdminCourse({ data: { id } }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: platformKeys.admin }),
        client.invalidateQueries({ queryKey: platformKeys.courses }),
        client.invalidateQueries({ queryKey: platformKeys.quizzes }),
      ]);
    },
  });
}

export function useDeleteAdminQuiz() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteAdminQuiz({ data: { id } }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: platformKeys.admin }),
        client.invalidateQueries({ queryKey: platformKeys.quizzes }),
      ]);
    },
  });
}

export function useSaveAdminQuiz() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: QuizInput) =>
      saveAdminQuiz({ data: input }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: platformKeys.admin }),
        client.invalidateQueries({ queryKey: platformKeys.quizzes }),
      ]);
    },
  });
}

export function useArchiveAdminQuiz() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => archiveAdminQuiz({ data: { id } }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: platformKeys.admin }),
        client.invalidateQueries({ queryKey: platformKeys.quizzes }),
      ]);
    },
  });
}

export function useSaveAdminBankQuestion() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: BankQuestionInput) => saveAdminBankQuestion({ data: input }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: platformKeys.admin });
    },
  });
}

export function useDeleteAdminBankQuestion() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteAdminBankQuestion({ data: { id } }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: platformKeys.admin });
    },
  });
}

export function useReplyToSupportTicketAsAdmin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { ticket_id: string; message: string; resolve?: boolean; attachment?: ChatAttachment | null; reply_to?: string | null }) =>
      replyToSupportTicketAsAdmin({ data: input }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: platformKeys.admin }),
        client.invalidateQueries({ queryKey: platformKeys.support }),
      ]);
    },
  });
}

export function useMarkMemberInboxTicketRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (ticket_id: string) => markMemberInboxTicketRead({ data: { ticket_id } }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["member-inbox"] });
    },
  });
}
