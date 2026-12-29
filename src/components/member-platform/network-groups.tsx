import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Lock, MessageCircle, Plus, Search, Send, UsersRound, Archive, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { GroupChatWorkspace } from "./chat-kit";
import { AttachmentPicker, MessageAttachment } from "./chat-attachment";
import type { ChatAttachment, ChatAttachmentMeta } from "./chat-attachments";
import { MemberPicker, useApprovedMembers } from "./private-group-picker";

type Group = { id: string; name: string; description: string; is_active: boolean; created_at: string; is_private?: boolean; member_count?: number; joined?: boolean };
type Message = { id: string; group_id: string; user_id: string; body: string; created_at: string; sender_name?: string } & ChatAttachmentMeta;

const db = supabase as any;

export function AdminNetworkGroups() {
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [isPrivate, setIsPrivate] = useState(false);
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [editingGroup, setEditingGroup] = useState<string | null>(null);
  const [editingMembers, setEditingMembers] = useState<string[]>([]);
  const [groupSearch, setGroupSearch] = useState("");
  const directory = useApprovedMembers();
  const groups = useQuery({ queryKey: ["network-groups-admin"], queryFn: async () => { const { data, error } = await db.from("network_groups").select("*").order("created_at", { ascending: false }); if (error) throw error; return data as Group[]; }, refetchInterval: 15000 });
  const members = useQuery({ queryKey: ["network-group-members-admin"], queryFn: async (): Promise<Record<string, string[]>> => { const { data, error } = await db.from("network_group_members").select("group_id,user_id"); if (error) return {}; const byGroup: Record<string, string[]> = {}; for (const row of data ?? []) (byGroup[row.group_id] ??= []).push(row.user_id); return byGroup; }, refetchInterval: 30000 });
  async function refreshGroups() { await Promise.all([client.invalidateQueries({ queryKey: ["network-groups-admin"] }), client.invalidateQueries({ queryKey: ["network-group-members-admin"] }), client.invalidateQueries({ queryKey: ["chat-kit-groups"] })]); }
  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in again.");
      // A private group is only written as private; public creation stays untouched.
      const { data: created, error } = await db.from("network_groups")
        .insert({ name: name.trim(), description: description.trim(), created_by: user.id, ...(isPrivate ? { is_private: true } : {}) })
        .select("id").single();
      if (error) throw new Error(/is_private/i.test(error.message) ? "Private groups need the newest database migration applied." : error.message);
      if (isPrivate && selectedMembers.length) {
        const rows = [user.id, ...selectedMembers].map(user_id => ({ group_id: created.id, user_id }));
        const { error: memberError } = await db.from("network_group_members").insert(rows);
        if (memberError) throw new Error("Group created, but its members could not be added: " + memberError.message);
      }
      setName(""); setDescription(""); setIsPrivate(false); setSelectedMembers([]);
      await refreshGroups();
    } catch (e) { window.alert(e instanceof Error ? e.message : "Could not create group."); } finally { setBusy(false); }
  }
  async function toggle(group: Group) { const { error } = await db.from("network_groups").update({ is_active: !group.is_active, updated_at: new Date().toISOString() }).eq("id", group.id); if (error) { window.alert(error.message); return; } await refreshGroups(); }
  async function saveMembers(groupId: string) {
    const current = members.data?.[groupId] ?? [];
    const toAdd = editingMembers.filter(id => !current.includes(id));
    const toRemove = current.filter(id => !editingMembers.includes(id));
    try {
      if (toAdd.length) { const { error } = await db.from("network_group_members").insert(toAdd.map(user_id => ({ group_id: groupId, user_id }))); if (error) throw error; }
      if (toRemove.length) { const { error } = await db.from("network_group_members").delete().eq("group_id", groupId).in("user_id", toRemove); if (error) throw error; }
      setEditingGroup(null);
      await refreshGroups();
    } catch (e) { window.alert(e instanceof Error ? e.message : "Could not update the members of this group."); }
  }

  // An administrator running many groups finds one by name or description.
  const groupTerm = groupSearch.trim().toLowerCase();
  const visibleGroups = groupTerm
    ? (groups.data ?? []).filter(group =>
        [group.name, group.description].filter(Boolean).join(" ").toLowerCase().includes(groupTerm),
      )
    : (groups.data ?? []);

  const manage = <section className="chat-manage">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h3>Manage groups</h3><p>Create a group, or archive one that has finished.</p></div>
      <Button size="sm" variant="outline" onClick={() => setManageOpen(value => !value)}>{manageOpen ? "Hide" : "Manage"}</Button>
    </div>
    {manageOpen && <>
      <form onSubmit={create} className="mt-3 grid max-w-2xl gap-3">
        <Input value={name} onChange={event => setName(event.target.value)} placeholder="Group name" maxLength={100} required />
        <Textarea value={description} onChange={event => setDescription(event.target.value)} placeholder="What is this group about?" maxLength={500} />
        <label className="chat-picker-toggle">
          <input type="checkbox" checked={isPrivate} onChange={event => { setIsPrivate(event.target.checked); if (!event.target.checked) setSelectedMembers([]); }} />
          <span><strong>Private group</strong><span>Only the people you select can find and read this group.</span></span>
        </label>
        {isPrivate && <div className="chat-picker-box">
          <p className="chat-picker-note">Choose who takes part. You are added automatically.</p>
          <MemberPicker members={directory.data ?? []} value={selectedMembers} onChange={setSelectedMembers} pending={directory.isPending} />
        </div>}
        <Button className="w-fit" disabled={busy || !name.trim()}><Plus size={16} />{busy ? "Creating…" : isPrivate ? "Create private group" : "Create group"}</Button>
      </form>
      {(groups.data?.length ?? 0) > 0 && (
        <label className="mp-members-search mt-3">
          <Search size={16} />
          <input aria-label="Search groups" placeholder="Search groups" value={groupSearch} onChange={event => setGroupSearch(event.target.value)} />
          {groupSearch && <button type="button" aria-label="Clear search" onClick={() => setGroupSearch("")}><X size={14} /></button>}
        </label>
      )}
      <div className="chat-manage-list">
        {groups.isPending ? <p className="text-sm text-muted-foreground">Loading groups…</p>
          : groups.isError ? <p role="alert" className="text-sm text-destructive">Could not load groups.</p>
          : visibleGroups.length ? visibleGroups.map(group => {
              const memberIds = members.data?.[group.id] ?? [];
              return (
                <div className="chat-manage-group" key={group.id}>
                  <div className="chat-manage-row">
                    <div>
                      <strong>{group.name}{group.is_private && <span className="chat-private-tag"><Lock size={10} />Private</span>}</strong>
                      <span>
                        {group.description || (group.is_private ? "Private group chat" : "Community discussion group")} · {group.is_private ? `${memberIds.length} ${memberIds.length === 1 ? "member" : "members"}` : group.is_active ? "Visible to members" : "Archived"}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {group.is_private && <Button size="sm" variant="outline" onClick={() => { setEditingGroup(editingGroup === group.id ? null : group.id); setEditingMembers(memberIds); }}>{editingGroup === group.id ? "Close" : "Members"}</Button>}
                      <Button size="sm" variant="outline" onClick={() => void toggle(group)}><Archive size={14} />{group.is_active ? "Archive" : "Restore"}</Button>
                    </div>
                  </div>
                  {editingGroup === group.id && <div className="chat-picker-box">
                    <MemberPicker members={directory.data ?? []} value={editingMembers} onChange={setEditingMembers} pending={directory.isPending} />
                    <div className="mt-2 flex justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => setEditingGroup(null)}>Cancel</Button>
                      <Button size="sm" onClick={() => void saveMembers(group.id)}>Save members</Button>
                    </div>
                  </div>}
                </div>
              );
            })
          : groups.data?.length ? <p className="text-sm text-muted-foreground">No groups match “{groupSearch}”.</p>
          : <p className="text-sm text-muted-foreground">No groups yet. Create the first community group above.</p>}
      </div>
    </>}
  </section>;

  return <section className="mt-6 space-y-6">
    <div><h2 className="text-lg font-bold">Community network groups</h2><p className="mt-1 text-sm text-muted-foreground">Members, administrators and support staff share these group conversations; only administrators can create groups, including private groups for selected members.</p></div>
    <GroupChatWorkspace heading="Group chats" detail="Community and private conversations" manage={manage} />
  </section>;
}

export function MemberNetworkPage() {
  const client=useQueryClient();
  const [selected,setSelected]=useState<string|null>(null);
  const [draft,setDraft]=useState("");
  const [attachment,setAttachment]=useState<ChatAttachment|null>(null);
  const [sending,setSending]=useState(false);
  const groups=useQuery({queryKey:["network-groups"],queryFn:async()=>{const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error("Sign in again.");const [{data:all,error:a},{data:mine,error:m}]=await Promise.all([db.from("network_groups").select("id,name,description,is_active,created_at").eq("is_active",true).order("name"),db.from("network_group_members").select("group_id").eq("user_id",user.id)]);if(a||m)throw a||m;const joined=new Set((mine??[]).map((x:any)=>x.group_id));return (all??[]).map((g:Group)=>({...g,joined:joined.has(g.id)})) as Group[];},refetchInterval:20000});
  const messages=useQuery({queryKey:["network-messages",selected],enabled:Boolean(selected),queryFn:async()=>{const {data,error}=await db.from("network_group_messages").select("id,group_id,user_id,body,created_at,attachment_path,attachment_name,attachment_mime,attachment_size").eq("group_id",selected).order("created_at",{ascending:true}).limit(100);if(error)throw error;return data as Message[];},refetchInterval:5000});
  useEffect(()=>{if(!selected)return;const channel=supabase.channel("network-group-"+selected).on("postgres_changes",{event:"*",schema:"public",table:"network_group_messages",filter:"group_id=eq."+selected},()=>void client.invalidateQueries({queryKey:["network-messages",selected]})).subscribe();return()=>{void supabase.removeChannel(channel);};},[selected,client]);
  async function join(group:Group){const {data:{user}}=await supabase.auth.getUser();if(!user)return;const {error}=await db.from("network_group_members").insert({group_id:group.id,user_id:user.id});if(error&&error.code!=="23505"){window.alert(error.message);return;}await client.invalidateQueries({queryKey:["network-groups"]});setSelected(group.id);}
  async function leave(group:Group){const {data:{user}}=await supabase.auth.getUser();if(!user)return;const {error}=await db.from("network_group_members").delete().eq("group_id",group.id).eq("user_id",user.id);if(error){window.alert(error.message);return;}setSelected(null);await client.invalidateQueries({queryKey:["network-groups"]});}
  async function send(event:FormEvent){event.preventDefault();if(!selected)return;const body=draft.trim();const files=attachment;if(!body&&!files)return;setSending(true);const {data:{user}}=await supabase.auth.getUser();if(!user){setSending(false);return;}const {error}=await db.from("network_group_messages").insert({group_id:selected,user_id:user.id,body,...(files?{attachment_path:files.path,attachment_name:files.name,attachment_mime:files.mime,attachment_size:files.size}:{})});if(error)window.alert(error.message);else{setDraft("");setAttachment(null);await client.invalidateQueries({queryKey:["network-messages",selected]});}setSending(false);}
  const active=groups.data?.find(g=>g.id===selected);
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">Network</h2>
      </div>
      {groups.isPending ? (
        <p className="py-8 text-sm text-muted-foreground">Loading community groups…</p>
      ) : groups.isError ? (
        <p role="alert" className="py-8 text-sm text-destructive">Groups could not be loaded. Refresh and try again.</p>
      ) : !groups.data?.length ? (
        <p className="py-8 text-sm text-muted-foreground">No community groups have been published yet. Check back soon.</p>
      ) : (
       <div className={`mp-network-layout ${selected ? "has-selected-thread" : ""}`}>
       <div className="mp-network-group-list grid gap-3 sm:grid-cols-2">
          {groups.data.map((group) => (
            <article key={group.id} className="min-w-0 border-b border-border py-4">
              <div className="flex items-start gap-3">
                <div className="rounded-full bg-brand-soft p-3 text-primary"><UsersRound size={18} /></div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-foreground">{group.name}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{group.description || "Community discussion group"}</p>
                  <div className="mt-3 flex gap-2">
                    {group.joined ? (
                      <>
                        <Button size="sm" onClick={() => { setSelected(group.id); setAttachment(null); }}><MessageCircle size={14} />Open chat</Button>
                        <Button size="sm" variant="outline" onClick={() => void leave(group)}>Leave</Button>
                      </>
                    ) : (
                      <Button size="sm" onClick={() => void join(group)}>Join group</Button>
                    )}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      {active && (
         <section className="mp-network-chat mt-6 min-w-0">
          <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
            <div>
              <h3 className="font-bold text-foreground">{active.name}</h3>
              <p className="text-xs text-muted-foreground">Group conversation</p>
            </div>
             <Button size="sm" variant="outline" className="mp-network-back" onClick={() => setSelected(null)}><ArrowLeft size={15}/>All groups</Button>
          </div>
          <div className="my-3 max-h-[55dvh] min-h-40 space-y-3 overflow-y-auto py-2" aria-live="polite">
            {messages.isPending ? (
              <p className="text-sm text-muted-foreground">Loading messages…</p>
            ) : messages.isError ? (
              <p className="text-sm text-destructive">Could not load messages.</p>
            ) : messages.data?.length ? (
              messages.data.map((message) => (
                <article key={message.id} className="max-w-[90%] rounded-lg bg-muted px-3 py-2">
                  {message.attachment_path && <MessageAttachment attachment={message} />}
                  {message.body.trim() && <p className="whitespace-pre-wrap break-words text-sm text-foreground">{message.body}</p>}
                  <time className="mt-1 block text-[13px] text-muted-foreground">{new Date(message.created_at).toLocaleString()}</time>
                </article>
              ))
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">Start the conversation.</p>
            )}
          </div>
          <form onSubmit={send} className="flex min-w-0 items-end gap-2">
            <AttachmentPicker scope={{ kind: "group", id: active.id }} value={attachment} onChange={setAttachment} disabled={sending} />
            <Input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={3000} placeholder="Write a message…" aria-label="Group message" />
            <Button type="submit" size="icon" disabled={sending || (!draft.trim() && !attachment)} aria-label="Send message"><Send size={16} /></Button>
          </form>
        </section>
      )}
       </div>
      )}
    </div>
  );
}
