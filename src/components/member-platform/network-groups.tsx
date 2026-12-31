import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Lock, Plus, Settings2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { GroupChatWorkspace } from "./chat-kit";
import { MemberPicker, useApprovedMembers } from "./private-group-picker";
import "./credentials.css";

type Group = {
  id: string;
  name: string;
  description: string;
  is_active: boolean;
  created_at: string;
  is_private?: boolean;
  member_count?: number;
  joined?: boolean;
};

const db = supabase as any;

export function AdminNetworkGroups() {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [isPrivate, setIsPrivate] = useState(false);
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [settingsGroup, setSettingsGroup] = useState<Group | null>(null);
  const [deleting, setDeleting] = useState<Group | null>(null);
  const [editingMembers, setEditingMembers] = useState<string[]>([]);
  const directory = useApprovedMembers();
  const groups = useQuery({
    queryKey: ["network-groups-admin"],
    queryFn: async () => {
      const { data, error } = await db
        .from("network_groups")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Group[];
    },
    refetchInterval: 15000,
  });
  const members = useQuery({
    queryKey: ["network-group-members-admin"],
    queryFn: async (): Promise<Record<string, string[]>> => {
      const { data, error } = await db.from("network_group_members").select("group_id,user_id");
      if (error) return {};
      const byGroup: Record<string, string[]> = {};
      for (const row of data ?? []) (byGroup[row.group_id] ??= []).push(row.user_id);
      return byGroup;
    },
    refetchInterval: 30000,
  });
  async function refreshGroups() {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["network-groups-admin"] }),
      client.invalidateQueries({ queryKey: ["network-group-members-admin"] }),
      client.invalidateQueries({ queryKey: ["chat-kit-groups"] }),
    ]);
  }
  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in again.");
      // A private group is only written as private; public creation stays untouched.
      const { data: created, error } = await db
        .from("network_groups")
        .insert({
          name: name.trim(),
          description: description.trim(),
          created_by: user.id,
          ...(isPrivate ? { is_private: true } : {}),
        })
        .select("id")
        .single();
      if (error)
        throw new Error(
          /is_private/i.test(error.message)
            ? "Private groups need the newest database migration applied."
            : error.message,
        );
      if (isPrivate && selectedMembers.length) {
        const rows = [user.id, ...selectedMembers].map((user_id) => ({
          group_id: created.id,
          user_id,
        }));
        const { error: memberError } = await db.from("network_group_members").insert(rows);
        if (memberError)
          throw new Error(
            "Group created, but its members could not be added: " + memberError.message,
          );
      }
      setName("");
      setDescription("");
      setIsPrivate(false);
      setSelectedMembers([]);
      setOpen(false);
      await refreshGroups();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Could not create group.");
    } finally {
      setBusy(false);
    }
  }
  async function toggle(group: Group) {
    const { error } = await db
      .from("network_groups")
      .update({ is_active: !group.is_active, updated_at: new Date().toISOString() })
      .eq("id", group.id);
    if (error) {
      window.alert(error.message);
      return;
    }
    await refreshGroups();
  }
  async function saveMembers(groupId: string) {
    const current = members.data?.[groupId] ?? [];
    const toAdd = editingMembers.filter((id) => !current.includes(id));
    const toRemove = current.filter((id) => !editingMembers.includes(id));
    try {
      if (toAdd.length) {
        const { error } = await db
          .from("network_group_members")
          .insert(toAdd.map((user_id) => ({ group_id: groupId, user_id })));
        if (error) throw error;
      }
      if (toRemove.length) {
        const { error } = await db
          .from("network_group_members")
          .delete()
          .eq("group_id", groupId)
          .in("user_id", toRemove);
        if (error) throw error;
      }
      setSettingsGroup(null);
      await refreshGroups();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Could not update the members of this group.");
    }
  }

  async function deleteGroup(group: Group) {
    try {
      const { error } = await db.rpc("admin_delete_network_group", { p_group_id: group.id });
      if (error) {
        throw new Error(
          /function|schema cache|does not exist/i.test(error.message)
            ? "Deleting groups needs the newest database migration applied."
            : error.message,
        );
      }
      setDeleting(null);
      await refreshGroups();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Could not delete this group.");
    }
  }

  function openSettings(group: Group) {
    setEditingMembers(members.data?.[group.id] ?? []);
    setSettingsGroup(group);
  }

  const archived = (groups.data ?? []).filter((group) => !group.is_active);

  return (
    <>
      <GroupChatWorkspace
        heading="Group chats"
        detail="Community and private conversations"
        actions={
          <button type="button" className="chat-new" onClick={() => setOpen(true)}>
            <Plus size={17} aria-hidden="true" />
            <span>New group</span>
          </button>
        }
        roomActions={(group) => {
          const full = (groups.data ?? []).find((item) => item.id === group.id);
          if (!full) return null;
          return (
            <button type="button" className="chat-close-button" onClick={() => openSettings(full)}>
              <Settings2 size={15} aria-hidden="true" />
              <span>Settings</span>
            </button>
          );
        }}
      />

      {archived.length > 0 && (
        <section className="chat-manage">
          <h3>Archived groups</h3>
          <p>Restore a group to make it visible to members again.</p>
          <div className="chat-manage-list">
            {archived.map((group) => (
              <div className="chat-manage-row" key={group.id}>
                <div>
                  <strong>
                    {group.name}
                    {group.is_private && (
                      <span className="chat-private-tag">
                        <Lock size={10} />
                        Private
                      </span>
                    )}
                  </strong>
                  <span>
                    {group.description ||
                      (group.is_private ? "Private group chat" : "Community discussion group")}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => void toggle(group)}>
                    <Archive size={14} />
                    Restore
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={`Delete ${group.name}`}
                    onClick={() => setDeleting(group)}
                  >
                    <Trash2 size={14} />
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="mp-modal-content">
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">New group</DialogTitle>
            <DialogDescription>
              Members join a community group themselves; a private group is only for the people you
              pick.
            </DialogDescription>
          </DialogHeader>
          <form className="mp-form-stack" onSubmit={create}>
            <div className="mp-field">
              <label htmlFor="group-name">Group name</label>
              <Input
                id="group-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Prayer and fasting"
                maxLength={100}
                required
              />
            </div>
            <div className="mp-field">
              <label htmlFor="group-description">What is this group about?</label>
              <Textarea
                id="group-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="A short line members see before they join."
                maxLength={500}
              />
            </div>
            <label className="chat-picker-toggle">
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(event) => {
                  setIsPrivate(event.target.checked);
                  if (!event.target.checked) setSelectedMembers([]);
                }}
              />
              <span>
                <strong>Private group</strong>
                <span>Only the people you select can find and read this group.</span>
              </span>
            </label>
            {isPrivate && (
              <div className="chat-picker-box">
                <p className="chat-picker-note">
                  Choose who takes part. You are added automatically.
                </p>
                <MemberPicker
                  members={directory.data ?? []}
                  value={selectedMembers}
                  onChange={setSelectedMembers}
                  pending={directory.isPending}
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button className="mp-btn-primary" disabled={busy || !name.trim()}>
                {busy ? "Creating…" : isPrivate ? "Create private group" : "Create group"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(settingsGroup)}
        onOpenChange={(value) => {
          if (!value) setSettingsGroup(null);
        }}
      >
        <DialogContent className="mp-modal-content">
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">
              {settingsGroup?.name ?? "Group"} settings
            </DialogTitle>
            <DialogDescription>
              {settingsGroup?.is_private
                ? "Only the people ticked here can find and read this private group."
                : "Every approved member can find this group and join it."}
            </DialogDescription>
          </DialogHeader>
          {settingsGroup?.is_private && (
            <>
              <div className="chat-picker-box">
                <MemberPicker
                  members={directory.data ?? []}
                  value={editingMembers}
                  onChange={setEditingMembers}
                  pending={directory.isPending}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setSettingsGroup(null)}>
                  Cancel
                </Button>
                <Button
                  className="mp-btn-primary"
                  onClick={() => void saveMembers(settingsGroup.id)}
                >
                  Save members
                </Button>
              </div>
            </>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <Button
              variant="outline"
              onClick={() => {
                if (settingsGroup) void toggle(settingsGroup);
                setSettingsGroup(null);
              }}
            >
              <Archive size={14} />
              Archive group
            </Button>
            <Button variant="outline" onClick={() => setSettingsGroup(null)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleting)}
        onOpenChange={(value) => {
          if (!value) setDeleting(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="mp-dialog-title">Delete this group permanently?</DialogTitle>
            <DialogDescription>
              <strong>{deleting?.name}</strong> and every message in it will be removed. This
              cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Keep group
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (deleting) void deleteGroup(deleting);
              }}
            >
              <Trash2 size={14} />
              Delete group
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
