import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  save: vi.fn(),
  send: vi.fn(),
  remove: vi.fn(),
  invalidate: vi.fn(),
}));

vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useQuery: () => ({ data: [], isPending: false, isError: false }),
    useQueryClient: () => ({ invalidateQueries: fixture.invalidate }),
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

vi.mock("@/components/member-platform/letter-document", () => ({
  LetterDocument: () => <div data-testid="letter-preview" />,
}));

vi.mock("@/components/member-platform/letter-share-dialog", () => ({
  LetterShareDialog: () => null,
}));

import { AdminLettersPage } from "@/components/member-platform/admin-letters-page";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  delete (document as unknown as { execCommand?: unknown }).execCommand;
});

describe("letter composer editing tools", () => {
  it("offers a formatting toolbar for the letter body", () => {
    render(<AdminLettersPage />);
    fireEvent.click(screen.getByRole("button", { name: "New letter" }));

    const toolbar = screen.getByRole("toolbar", { name: "Letter body formatting" });
    for (const tool of [
      "Bold",
      "Italic",
      "Underline",
      "Heading",
      "Subheading",
      "Body text",
      "Bulleted list",
      "Numbered list",
      "Add link",
      "Add image",
      "Clear formatting",
    ]) {
      expect(within(toolbar).getByRole("button", { name: tool })).toBeInTheDocument();
    }
  });

  it("runs the formatting command when a tool is pressed", () => {
    const execCommand = vi.fn();
    (document as unknown as { execCommand: unknown }).execCommand = execCommand;
    render(<AdminLettersPage />);
    fireEvent.click(screen.getByRole("button", { name: "New letter" }));

    const toolbar = screen.getByRole("toolbar", { name: "Letter body formatting" });
    fireEvent.mouseDown(within(toolbar).getByRole("button", { name: "Bold" }));
    expect(execCommand).toHaveBeenCalledWith("bold", false, undefined);

    fireEvent.mouseDown(within(toolbar).getByRole("button", { name: "Bulleted list" }));
    expect(execCommand).toHaveBeenCalledWith("insertUnorderedList", false, undefined);
  });

  it("turns a pasted image link into a picture in the letter body", () => {
    const execCommand = vi.fn();
    (document as unknown as { execCommand: unknown }).execCommand = execCommand;
    render(<AdminLettersPage />);
    fireEvent.click(screen.getByRole("button", { name: "New letter" }));

    const surface = screen.getByRole("textbox", { name: "Letter body" });
    fireEvent.paste(surface, {
      clipboardData: {
        getData: (type: string) =>
          type === "text/plain" ? "https://example.com/pasted-photo.png" : "",
      },
    });

    expect(execCommand).toHaveBeenCalledTimes(1);
    const [command, , html] = execCommand.mock.calls[0]!;
    expect(command).toBe("insertHTML");
    expect(String(html)).toContain('src="https://example.com/pasted-photo.png"');
    expect(String(html)).toContain("<img");
  });

  it("leaves ordinary pasted text alone", () => {
    const execCommand = vi.fn();
    (document as unknown as { execCommand: unknown }).execCommand = execCommand;
    render(<AdminLettersPage />);
    fireEvent.click(screen.getByRole("button", { name: "New letter" }));

    const surface = screen.getByRole("textbox", { name: "Letter body" });
    fireEvent.paste(surface, {
      clipboardData: {
        getData: (type: string) => (type === "text/plain" ? "Grace and peace to you." : ""),
      },
    });

    expect(execCommand).not.toHaveBeenCalled();
  });

  it("writes an image link into the letter body as a picture", () => {
    const execCommand = vi.fn();
    (document as unknown as { execCommand: unknown }).execCommand = execCommand;
    const prompt = vi.spyOn(window, "prompt").mockReturnValue("https://example.com/photo.jpg");
    render(<AdminLettersPage />);
    fireEvent.click(screen.getByRole("button", { name: "New letter" }));

    const toolbar = screen.getByRole("toolbar", { name: "Letter body formatting" });
    fireEvent.mouseDown(within(toolbar).getByRole("button", { name: "Add image" }));

    expect(prompt).toHaveBeenCalled();
    const [command, , html] = execCommand.mock.calls[0]!;
    expect(command).toBe("insertHTML");
    expect(String(html)).toContain('src="https://example.com/photo.jpg"');
    expect(String(html)).toContain("<img");
    prompt.mockRestore();
  });
});
