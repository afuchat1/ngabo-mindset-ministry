import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  letter: {
    recipient: "All members",
    subject: "Course completion",
    body: "<p>Steady progress.</p>",
    closing: "With gratitude and blessings,",
    signers: "Barbara Ntege, Rebecca Tekyala",
    signer_role: "For and on behalf of NGABO (MMA) Network and Ministries",
    letter_date: "2026-12-01",
    signatures: {
      "Barbara Ntege": { mode: "type", value: "Barbara Ntege", color: "#343c6a" },
      "Rebecca Tekyala": {
        mode: "draw",
        value: "data:image/png;base64,iVBORw0KGgo=",
      },
    },
  },
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: fixture.letter, isPending: false, isError: false, error: null }),
}));

vi.mock("@/lib/letter-share.query", () => ({ sharedLetterQuery: () => ({}) }));

import { SharedLetterPage } from "@/components/member-platform/shared-letter-page";

afterEach(cleanup);

describe("Shared letter link", () => {
  it("shows each signer's signature on the shared letter preview", () => {
    render(<SharedLetterPage token="token-1" />);

    expect(
      screen.getByText("Barbara Ntege", { selector: ".ng-letter-signature-script" }),
    ).toHaveStyle({ color: "#343c6a" });
    expect(screen.getByAltText("Signature of Rebecca Tekyala")).toHaveAttribute(
      "src",
      "data:image/png;base64,iVBORw0KGgo=",
    );
  });
});
