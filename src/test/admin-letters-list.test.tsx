import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Letter } from "@/lib/letters";

const fixture = vi.hoisted(() => ({
  letters: [] as Letter[],
  profile: {
    user: { user_metadata: {} },
    profile: { first_name: "Barbara", last_name: "Ntege" },
  } as { user: { user_metadata: Record<string, unknown> }; profile: { first_name: string; last_name: string } | null },
  save: vi.fn(),
  send: vi.fn(),
  remove: vi.fn(),
  invalidate: vi.fn(),
}));

vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useQuery: (options: { queryKey?: unknown[] }) =>
      options?.queryKey?.[0] === "admin-profile"
        ? { data: fixture.profile, isPending: false, isError: false }
        : { data: fixture.letters, isPending: false, isError: false },
    useQueryClient: () => ({ invalidateQueries: fixture.invalidate }),
    // Each mutation calls the handler the page declared, so the test drives the
    // real payload the page builds.
    useMutation: (options: { mutationFn: (input: unknown) => unknown }) => ({
      mutateAsync: (input: unknown) => options.mutationFn(input),
      isPending: false,
    }),
  };
});

vi.mock("@/lib/letters.functions", () => ({
  getAdminLetters: vi.fn(),
  saveLetter: fixture.save,
  sendLetter: fixture.send,
  deleteLetter: fixture.remove,
}));

// The rich-text editor is a contenteditable surface; the test fills a plain field.
vi.mock("@/components/member-platform/rich-text-editor", () => ({
  RichTextEditor: ({
    label,
    value,
    onChange,
  }: {
    label?: string;
    value: string;
    onChange: (value: string) => void;
  }) => (
    <textarea
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

vi.mock("@/components/member-platform/letter-document", () => ({
  LetterDocument: () => <div data-testid="letter-preview" />,
}));

vi.mock("@/components/member-platform/letter-share-dialog", () => ({
  LetterShareDialog: () => null,
}));

import { AdminLettersPage } from "@/components/member-platform/admin-letters-page";

function letter(overrides: Partial<Letter> = {}): Letter {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    recipient: "To whom it may concern",
    subject: "First letter",
    body: "<p>First body</p>",
    closing: "With gratitude and blessings,",
    signers: "",
    signer_role: "",
    letter_date: "2026-12-20",
    status: "draft",
    sent_to: null,
    sent_at: null,
    created_by: null,
    created_at: "2026-12-20T09:00:00Z",
    updated_at: "2026-12-20T09:00:00Z",
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  fixture.letters = [];
  fixture.profile = {
    user: { user_metadata: {} },
    profile: { first_name: "Barbara", last_name: "Ntege" },
  };
});

describe("administration letters list", () => {
  it("shows every letter the server returns", () => {
    fixture.letters = [
      letter({ id: "11111111-1111-4111-8111-111111111111", subject: "First letter" }),
      letter({ id: "22222222-2222-4222-8222-222222222222", subject: "Second letter" }),
      letter({
        id: "33333333-3333-4333-8333-333333333333",
        subject: "Third letter",
        status: "sent",
        sent_to: "recipient@example.com",
        sent_at: "2026-12-21T09:00:00Z",
      }),
    ];
    render(<AdminLettersPage />);
    expect(screen.getByRole("heading", { name: "First letter" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Second letter" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Third letter" })).toBeInTheDocument();
  });

  it("saves a following letter as a new record instead of overwriting the one on screen", async () => {
    fixture.letters = [];
    fixture.save.mockImplementation(async (input: { data: Partial<Letter> }) =>
      letter({ ...input.data, id: input.data.id ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }),
    );
    render(<AdminLettersPage />);

    fireEvent.click(screen.getByRole("button", { name: "New letter" }));
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "First letter" } });
    fireEvent.change(screen.getByLabelText("Letter body"), { target: { value: "<p>First</p>" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    await waitFor(() => expect(fixture.save).toHaveBeenCalledTimes(1));
    expect("id" in (fixture.save.mock.calls[0]![0] as { data: Record<string, unknown> }).data).toBe(false);
    // The composer now edits the saved letter, so it says so.
    expect(await screen.findByRole("button", { name: "Update letter" })).toBeInTheDocument();

    // Writing another letter starts a fresh record rather than typing over this one.
    fireEvent.click(screen.getByRole("button", { name: "New letter" }));
    expect(screen.getByLabelText("Subject")).toHaveValue("");
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Second letter" } });
    fireEvent.change(screen.getByLabelText("Letter body"), { target: { value: "<p>Second</p>" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    await waitFor(() => expect(fixture.save).toHaveBeenCalledTimes(2));
    const second = (fixture.save.mock.calls[1]![0] as { data: Record<string, unknown> }).data;
    expect("id" in second).toBe(false);
    expect(second['subject']).toBe("Second letter");
  });

  it("narrows the list to the letters matching the search", () => {
    fixture.letters = [
      letter({ id: "11111111-1111-4111-8111-111111111111", subject: "Send-off for Apostle Alex" }),
      letter({
        id: "22222222-2222-4222-8222-222222222222",
        subject: "Recommendation for Sarah",
        body: "<p>She served as a youth leader.</p>",
      }),
    ];
    render(<AdminLettersPage />);

    fireEvent.change(screen.getByLabelText("Search letters"), { target: { value: "youth" } });
    expect(screen.getByRole("heading", { name: "Recommendation for Sarah" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Send-off for Apostle Alex" })).toBeNull();

    fireEvent.change(screen.getByLabelText("Search letters"), { target: { value: "nothing here" } });
    expect(screen.getByRole("status")).toHaveTextContent("No letters match");

    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByRole("heading", { name: "Send-off for Apostle Alex" })).toBeInTheDocument();
  });

  it("opens the drawing pad straight away on a draft without signer names", () => {
    fixture.letters = [letter({ signers: "" })];
    render(<AdminLettersPage />);

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("Signer names")).toHaveValue("Barbara Ntege");
    expect(screen.getByLabelText("Signature drawing area for Barbara Ntege")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Draw/ })).toHaveAttribute("aria-selected", "true");
  });

  it("shows a prompt when no signer name is known yet", () => {
    fixture.profile = { user: { user_metadata: {} }, profile: null };
    fixture.letters = [letter({ signers: "" })];
    render(<AdminLettersPage />);

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByText(/draw each signature here/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Signer names"), {
      target: { value: "Ap Ngabo" },
    });
    expect(screen.getByLabelText("Signature drawing area for Ap Ngabo")).toBeInTheDocument();
  });

  it("updates the letter opened for editing", async () => {
    fixture.letters = [letter()];
    fixture.save.mockImplementation(async (input: { data: Partial<Letter> }) =>
      letter({ ...input.data }),
    );
    render(<AdminLettersPage />);

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Revised letter" } });
    fireEvent.click(screen.getByRole("button", { name: "Update letter" }));

    await waitFor(() => expect(fixture.save).toHaveBeenCalledTimes(1));
    expect((fixture.save.mock.calls[0]![0] as { data: Record<string, unknown> }).data['id']).toBe(
      "11111111-1111-4111-8111-111111111111",
    );
  });
});
