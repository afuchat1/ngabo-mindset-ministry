import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  saveQuiz: vi.fn(),
  saveBank: vi.fn(),
  admin: null as unknown,
}));

vi.mock("@/components/member-platform/use-platform", () => ({
  useAdminPlatformData: () => ({
    data: fixture.admin,
    isPending: false,
    isError: false,
    error: null,
    refetch: () => {},
  }),
  useArchiveAdminCourse: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useArchiveAdminQuiz: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteAdminBankQuestion: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteAdminCourse: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteAdminQuiz: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReplyToSupportTicketAsAdmin: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReviewMemberApproval: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSaveAdminBankQuestion: () => ({ mutateAsync: fixture.saveBank, isPending: false }),
  useSaveAdminQuiz: () => ({ mutateAsync: fixture.saveQuiz, isPending: false }),
}));

vi.mock("@/components/member-platform/shared", () => ({
  EmptyState: ({ title }: { title: string }) => title,
  ErrorState: ({ message }: { message?: string }) => message ?? "error",
  LoadingState: ({ label }: { label: string }) => label,
  SectionHeading: ({ title }: { title: string }) => title,
  StatusPill: ({ status }: { status: string }) => status,
}));

import { AdminLearningSection } from "@/components/member-platform/admin-learning-section";

function adminData() {
  return {
    profiles: [],
    roles: [],
    approvals: [],
    tickets: [],
    enrollments: 0,
    counts: { pendingApprovals: 0, openTickets: 0, activeCourses: 1, activeQuizzes: 1, members: 4 },
    courses: [
      {
        id: "c1",
        title: "Foundations",
        description: "Start here",
        price: 0,
        currency: "UGX",
        is_active: true,
        created_at: "2026-01-01T00:00:00.000Z",
      },
    ],
    quizzes: [
      {
        id: "q1",
        course_id: "c1",
        title: "Reflection",
        description: "Check your understanding",
        is_active: true,
      },
    ],
    quizQuestions: [
      {
        id: "qq1",
        quiz_id: "q1",
        prompt: "Existing question?",
        choices: ["Yes", "No"],
        correct_index: 0,
        position: 0,
        bank_question_id: null,
      },
    ],
    questionBank: [
      {
        id: "b1",
        prompt: "Bank question?",
        choices: ["A", "B"],
        correct_index: 1,
      },
    ],
  };
}

beforeEach(() => {
  fixture.admin = adminData();
  fixture.saveQuiz.mockReset().mockResolvedValue({ id: "q1" });
  fixture.saveBank.mockReset().mockResolvedValue({ id: "b2" });
});

afterEach(cleanup);

describe("Admin quiz editing and question bank", () => {
  it("loads an existing quiz's questions and links a saved bank question", async () => {
    render(<AdminLearningSection fixedSection="quizzes" />);

    expect(screen.getByText("Bank question?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /edit reflection/i }));

    expect(await screen.findByDisplayValue("Existing question?")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/link a saved question/i), {
      target: { value: "b1" },
    });
    expect(await screen.findByDisplayValue("Bank question?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /save quiz/i }));

    await waitFor(() => expect(fixture.saveQuiz).toHaveBeenCalled());
    const payload = fixture.saveQuiz.mock.calls[0]?.[0];
    expect(payload.questions).toHaveLength(2);
    expect(payload.questions[0].prompt).toBe("Existing question?");
    expect(payload.questions[1]).toMatchObject({
      prompt: "Bank question?",
      bank_question_id: "b1",
      correct_index: 1,
    });
  });

  it("saves a question to the bank and links it back into the draft", async () => {
    render(<AdminLearningSection fixedSection="quizzes" />);
    fireEvent.click(screen.getByRole("button", { name: /edit reflection/i }));

    await screen.findByDisplayValue("Existing question?");
    fireEvent.click(screen.getByRole("button", { name: /save to bank/i }));

    await waitFor(() =>
      expect(fixture.saveBank).toHaveBeenCalledWith({
        id: undefined,
        prompt: "Existing question?",
        choices: ["Yes", "No"],
        correct_index: 0,
      }),
    );
    expect(await screen.findByText(/linked to question bank/i)).toBeInTheDocument();
  });
});
