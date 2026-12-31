import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SearchableSelect } from "@/components/searchable-select";

afterEach(cleanup);

const options = [
  { value: "1", label: "Alice Namutebi", keywords: "alice@example.com" },
  { value: "2", label: "Bob Okello", keywords: "bob@example.com" },
  { value: "3", label: "Carol Achieng" },
];

describe("SearchableSelect", () => {
  it("narrows a selection list with its own search box before picking", () => {
    const onChange = vi.fn();
    render(
      <SearchableSelect
        ariaLabel="Member"
        placeholder="Choose a member"
        searchPlaceholder="Search members"
        value=""
        onChange={onChange}
        options={options}
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Member" }));

    expect(screen.getAllByRole("option")).toHaveLength(3);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search members" }), {
      target: { value: "bob@example" },
    });

    expect(screen.getAllByRole("option")).toHaveLength(1);
    fireEvent.click(screen.getByRole("option", { name: "Bob Okello" }));

    expect(onChange).toHaveBeenCalledWith("2");
    expect(screen.queryByRole("searchbox", { name: "Search members" })).not.toBeInTheDocument();
  });

  it("shows the chosen label on the closed control", () => {
    render(
      <SearchableSelect
        ariaLabel="Member"
        placeholder="Choose a member"
        value="3"
        onChange={() => undefined}
        options={options}
      />,
    );

    expect(screen.getByRole("combobox", { name: "Member" })).toHaveTextContent("Carol Achieng");
  });
});
