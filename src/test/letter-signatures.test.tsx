import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SignaturePad } from "@/components/member-platform/signature-pad";
import { LetterDocument } from "@/components/member-platform/letter-document";

afterEach(cleanup);

const letter = {
  recipient: "To whom it may concern",
  subject: "Official notice",
  body: "<p>Greetings.</p>",
  closing: "With gratitude and blessings,",
  signers: "Barbara Ntege, Rebecca Tekyala",
  signer_role: "For and on behalf of NGABO (MMA) Network and Ministries",
  letter_date: "2026-12-31",
};

describe("letter signature pad", () => {
  it("types a signature in a script face and reports it to the letter", () => {
    const onChange = vi.fn();
    render(<SignaturePad name="Barbara Ntege" value={null} onChange={onChange} />);

    fireEvent.click(screen.getByRole("tab", { name: /Type/ }));
    fireEvent.change(screen.getByLabelText("Typed signature for Barbara Ntege"), {
      target: { value: "Barbara Ntege" },
    });

    expect(onChange).toHaveBeenLastCalledWith({
      mode: "type",
      value: "Barbara Ntege",
      color: "#1f1c18",
    });
  });

  it("clears a typed signature", () => {
    const onChange = vi.fn();
    render(
      <SignaturePad
        name="Barbara Ntege"
        value={{ mode: "type", value: "Barbara Ntege" }}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: /Type/ }));
    fireEvent.click(screen.getByRole("button", { name: /Clear/ }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("offers draw and type modes plus ink colours", () => {
    render(<SignaturePad name="Rebecca Tekyala" value={null} onChange={() => {}} />);

    expect(screen.getByRole("tab", { name: /Draw/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Type/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Navy ink" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Clear/ })).toBeInTheDocument();
  });

  it("shows each saved signature above its signer on the letter", () => {
    const drawn = "data:image/png;base64,iVBORw0KGgo=";
    render(
      <LetterDocument
        letter={{
          ...letter,
          signatures: {
            "Barbara Ntege": { mode: "type", value: "Barbara Ntege", color: "#343c6a" },
            "Rebecca Tekyala": { mode: "draw", value: drawn },
          },
        }}
      />,
    );

    expect(screen.getByText("Barbara Ntege", { selector: ".ng-letter-signature-script" })).toHaveStyle({
      color: "#343c6a",
    });
    expect(screen.getByAltText("Signature of Rebecca Tekyala")).toHaveAttribute("src", drawn);
  });
});
