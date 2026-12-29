import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  letter: {
    id: "l1",
    subject: "Course completion",
    recipient: "All members",
    letter_date: "2026-12-01",
    body: "<p>The ministry is pleased to report steady progress.</p>",
    signatories: [],
  } as Record<string, unknown> | null,
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: fixture.letter, isPending: false, isError: false, error: null }),
}));

vi.mock("@/lib/letter-share.query", () => ({ sharedLetterQuery: () => ({}) }));

// The full document brings the PDF letterhead; the card only needs to hand it the letter.
vi.mock("@/components/member-platform/letter-document", () => ({
  LetterDocument: ({ letter }: { letter: { subject: string } }) => (
    <p>Letter document: {letter.subject}</p>
  ),
}));

import { LetterShareCard } from "@/components/member-platform/letter-share-card";

afterEach(cleanup);

describe("Shared letter in a chat", () => {
  it("opens the whole letter when the card is clicked", () => {
    render(<LetterShareCard token="token-1" />);

    expect(screen.getByText("Course completion")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open the shared letter “Course completion”" }));

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Letter document: Course completion");
  });

  it("keeps the preview and PDF actions on the card", () => {
    render(<LetterShareCard token="token-1" />);

    expect(screen.getByRole("button", { name: /Preview/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /PDF/ })).toBeInTheDocument();
  });
});
