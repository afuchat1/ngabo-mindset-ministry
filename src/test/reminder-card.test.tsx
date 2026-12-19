import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ReminderCard, type ReminderCardItem } from "@/components/member-platform/reminder-card";

const reminder: ReminderCardItem = {
  title: "Sarah Nakato's birthday",
  description: "Celebrate with Sarah after the Sunday service.",
  category: "birthday",
  visibility: "public",
  status: "active",
  reminder_time: "09:30:00",
  recurrence: "yearly",
};

afterEach(cleanup);

it("renders a rich card with date, urgency, tags and labelled actions", () => {
  const onEdit = vi.fn();
  const onToggle = vi.fn();
  const onDelete = vi.fn();
  render(
    <ReminderCard
      reminder={reminder}
      nextDate={new Date("2026-12-19T09:30:00")}
      urgency={{ label: "Today", tone: "today" }}
      onEdit={onEdit}
      onToggle={onToggle}
      onDelete={onDelete}
    />,
  );
  expect(screen.getByRole("heading", { name: "Sarah Nakato's birthday" })).toBeInTheDocument();
  expect(screen.getByText("Today")).toHaveClass("rem-badge", "is-today");
  expect(screen.getByText("Birthday")).toBeInTheDocument();
  expect(screen.getByText("All members")).toBeInTheDocument();
  expect(screen.getByText("Every year")).toBeInTheDocument();
  expect(screen.getByText("09:30")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Edit Sarah Nakato's birthday" }));
  fireEvent.click(screen.getByRole("button", { name: "Pause Sarah Nakato's birthday" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete Sarah Nakato's birthday" }));
  expect(onEdit).toHaveBeenCalledOnce();
  expect(onToggle).toHaveBeenCalledOnce();
  expect(onDelete).toHaveBeenCalledOnce();
});

it("shows the member name, paused state and a resume action", () => {
  render(
    <ReminderCard
      reminder={{ ...reminder, visibility: "member", status: "paused" }}
      nextDate={new Date("2026-12-24T12:00:00")}
      urgency={{ label: "5 days left", tone: "soon" }}
      memberName="Daniel Muwanga"
      onEdit={vi.fn()}
      onToggle={vi.fn()}
      onDelete={vi.fn()}
    />,
  );
  expect(screen.getByText("One member")).toBeInTheDocument();
  expect(screen.getByText("Daniel Muwanga")).toBeInTheDocument();
  expect(screen.getByText("Paused")).toHaveClass("rem-badge", "is-muted");
  expect(
    screen.getByRole("button", { name: "Resume Sarah Nakato's birthday" }),
  ).toBeInTheDocument();
  expect(screen.queryByText("Today")).not.toBeInTheDocument();
});

it("hides the pause action for a cancelled reminder", () => {
  render(
    <ReminderCard
      reminder={{ ...reminder, status: "cancelled" }}
      nextDate={new Date("2026-12-19T09:30:00")}
      urgency={{ label: "Today", tone: "today" }}
      onEdit={vi.fn()}
      onToggle={vi.fn()}
      onDelete={vi.fn()}
    />,
  );
  expect(screen.getByText("Cancelled")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Pause|Resume/ })).not.toBeInTheDocument();
});
