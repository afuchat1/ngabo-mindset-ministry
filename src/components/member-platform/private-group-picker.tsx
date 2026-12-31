import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const db = supabase as any;

export type PickableMember = {
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
};

export function memberLabel(member: PickableMember) {
  const name = [member.first_name, member.last_name].filter(Boolean).join(" ").trim();
  return name || member.email || "Member";
}

// Approved members an administrator can add to a private group chat.
export function useApprovedMembers() {
  return useQuery({
    queryKey: ["private-group-member-directory"],
    staleTime: 60_000,
    queryFn: async (): Promise<PickableMember[]> => {
      const { data, error } = await db
        .from("member_profiles")
        .select("user_id,first_name,last_name,email")
        .eq("approval_status", "approved")
        .order("first_name");
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function MemberPicker({
  members,
  value,
  onChange,
  pending = false,
}: {
  members: PickableMember[];
  value: string[];
  onChange: (next: string[]) => void;
  pending?: boolean | undefined;
}) {
  const [term, setTerm] = useState("");
  function toggle(userId: string) {
    onChange(value.includes(userId) ? value.filter((id) => id !== userId) : [...value, userId]);
  }
  if (pending) return <p className="chat-picker-note">Loading members…</p>;
  if (!members.length) return <p className="chat-picker-note">No approved members yet.</p>;
  const query = term.trim().toLowerCase();
  const visible = query
    ? members.filter((member) =>
        `${memberLabel(member)} ${member.email ?? ""}`.toLowerCase().includes(query),
      )
    : members;
  return (
    <>
    <label className="chat-picker-search">
      <Search size={14} aria-hidden="true" />
      <input
        type="search"
        aria-label="Search members"
        placeholder="Search members"
        value={term}
        onChange={(event) => setTerm(event.target.value)}
      />
    </label>
    <ul className="chat-picker">
      {!visible.length && (
        <li className="chat-picker-note">No member matches “{term.trim()}”.</li>
      )}
      {visible.map((member) => (
        <li key={member.user_id}>
          <label className="chat-picker-row">
            <input
              type="checkbox"
              checked={value.includes(member.user_id)}
              onChange={() => toggle(member.user_id)}
            />
            <span>
              <strong>{memberLabel(member)}</strong>
              {member.email && <span>{member.email}</span>}
            </span>
          </label>
        </li>
      ))}
    </ul>
    </>
  );
}
