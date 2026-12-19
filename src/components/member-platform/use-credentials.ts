import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteCertificate,
  deleteCourseReport,
  deleteNewsletter,
  emailCertificate,
  getAdminCredentials,
  getMemberRecords,
  issueCertificate,
  saveCourseReport,
  saveNewsletter,
  sendNewsletter,
} from "@/lib/credentials.functions";
import type { CertificateInput, CourseReportInput, NewsletterInput } from "@/lib/credentials";

export const credentialKeys = {
  member: ["member-credentials"] as const,
  admin: ["admin-credentials"] as const,
};

export function useMemberRecords() {
  return useQuery({ queryKey: credentialKeys.member, queryFn: () => getMemberRecords() });
}

export function useAdminCredentials() {
  return useQuery({
    queryKey: credentialKeys.admin,
    queryFn: () => getAdminCredentials(),
    refetchInterval: 30000,
  });
}

function useInvalidate() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: credentialKeys.admin }),
      client.invalidateQueries({ queryKey: credentialKeys.member }),
    ]);
}

export function useSaveCourseReport() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: CourseReportInput) => saveCourseReport({ data: input }),
    onSuccess: invalidate,
  });
}

export function useDeleteCourseReport() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => deleteCourseReport({ data: { id } }),
    onSuccess: invalidate,
  });
}

export function useIssueCertificate() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: CertificateInput) => issueCertificate({ data: input }),
    onSuccess: invalidate,
  });
}

export function useEmailCertificate() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => emailCertificate({ data: { id } }),
    onSuccess: invalidate,
  });
}

export function useDeleteCertificate() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => deleteCertificate({ data: { id } }),
    onSuccess: invalidate,
  });
}

export function useSaveNewsletter() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: NewsletterInput) => saveNewsletter({ data: input }),
    onSuccess: invalidate,
  });
}

export function useSendNewsletter() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => sendNewsletter({ data: { id } }),
    onSuccess: invalidate,
  });
}

export function useDeleteNewsletter() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => deleteNewsletter({ data: { id } }),
    onSuccess: invalidate,
  });
}
