import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, MessageCircle, Plus, Send, UsersRound, Archive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { StaffNetworkChat } from "./staff-network-chat";

type Group = { id: string; name: string; description: string; is_active: boolean; created_at: string; member_count?: number; joined?: boolean };
type Message = { id: string; group_id: string; user_id: string; body: string; created_at: string; sender_name?: string };

const db = supabase as any;

export function AdminNetworkGroups() {
  const client = useQueryClient();
  const [name,setName]=useState("");
  const [description,setDescription]=useState("");
  const [busy,setBusy]=useState(false);
  const groups=useQuery({queryKey:["network-groups-admin"],queryFn:async()=>{const {data,error}=await db.from("network_groups").select("id,name,description,is_active,created_at").order("created_at",{ascending:false});if(error)throw error;return data as Group[];},refetchInterval:15000});
  async function create(event:FormEvent){event.preventDefault();setBusy(true);try{const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error("Sign in again.");const {error}=await db.from("network_groups").insert({name:name.trim(),description:description.trim(),created_by:user.id});if(error)throw error;setName("");setDescription("");await client.invalidateQueries({queryKey:["network-groups-admin"]});}catch(e){window.alert(e instanceof Error?e.message:"Could not create group.");}finally{setBusy(false);}}
  async function toggle(group:Group){const {error}=await db.from("network_groups").update({is_active:!group.is_active,updated_at:new Date().toISOString()}).eq("id",group.id);if(error){window.alert(error.message);return;}await client.invalidateQueries({queryKey:["network-groups-admin"]});}
  return <section className="mt-6 space-y-6"><div><h2 className="text-lg font-bold">Community network groups</h2><p className="mt-1 text-sm text-muted-foreground">Create and manage public groups. Members, administrators and support staff can all take part in the shared group conversations; only administrators can create groups.</p></div><form onSubmit={create} className="max-w-2xl space-y-3"><Input value={name} onChange={e=>setName(e.target.value)} placeholder="Group name" maxLength={100} required/><Textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="What is this group about?" maxLength={500}/><Button disabled={busy||!name.trim()}><Plus size={16}/>{busy?"Creating…":"Create group"}</Button></form><div className="divide-y">{groups.isPending?<p className="py-6 text-sm text-muted-foreground">Loading groups…</p>:groups.isError?<p role="alert" className="py-6 text-sm text-destructive">Could not load groups.</p>:groups.data?.length?groups.data.map(g=><article key={g.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0"><h3 className="font-semibold">{g.name}</h3><p className="text-sm text-muted-foreground">{g.description||"Community discussion group"}</p><span className="text-xs text-muted-foreground">{g.is_active?"Visible to members":"Archived"}</span></div><Button variant="outline" size="sm" onClick={()=>void toggle(g)}><Archive size={14}/>{g.is_active?"Archive":"Restore"}</Button></article>):<p className="py-6 text-sm text-muted-foreground">No groups yet. Create the first community group above.</p>}</div><StaffNetworkChat /></section>;
}

export function MemberNetworkPage() {
  const client=useQueryClient();
  const [selected,setSelected]=useState<string|null>(null);
  const [draft,setDraft]=useState("");
  const [sending,setSending]=useState(false);
  const groups=useQuery({queryKey:["network-groups"],queryFn:async()=>{const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error("Sign in again.");const [{data:all,error:a},{data:mine,error:m}]=await Promise.all([db.from("network_groups").select("id,name,description,is_active,created_at").eq("is_active",true).order("name"),db.from("network_group_members").select("group_id").eq("user_id",user.id)]);if(a||m)throw a||m;const joined=new Set((mine??[]).map((x:any)=>x.group_id));return (all??[]).map((g:Group)=>({...g,joined:joined.has(g.id)})) as Group[];},refetchInterval:20000});
  const messages=useQuery({queryKey:["network-messages",selected],enabled:Boolean(selected),queryFn:async()=>{const {data,error}=await db.from("network_group_messages").select("id,group_id,user_id,body,created_at").eq("group_id",selected).order("created_at",{ascending:true}).limit(100);if(error)throw error;return data as Message[];},refetchInterval:5000});
  useEffect(()=>{if(!selected)return;const channel=supabase.channel("network-group-"+selected).on("postgres_changes",{event:"*",schema:"public",table:"network_group_messages",filter:"group_id=eq."+selected},()=>void client.invalidateQueries({queryKey:["network-messages",selected]})).subscribe();return()=>{void supabase.removeChannel(channel);};},[selected,client]);
  async function join(group:Group){const {data:{user}}=await supabase.auth.getUser();if(!user)return;const {error}=await db.from("network_group_members").insert({group_id:group.id,user_id:user.id});if(error&&error.code!=="23505"){window.alert(error.message);return;}await client.invalidateQueries({queryKey:["network-groups"]});setSelected(group.id);}
  async function leave(group:Group){const {data:{user}}=await supabase.auth.getUser();if(!user)return;const {error}=await db.from("network_group_members").delete().eq("group_id",group.id).eq("user_id",user.id);if(error){window.alert(error.message);return;}setSelected(null);await client.invalidateQueries({queryKey:["network-groups"]});}
  async function send(event:FormEvent){event.preventDefault();if(!selected||!draft.trim())return;setSending(true);const {data:{user}}=await supabase.auth.getUser();if(!user){setSending(false);return;}const {error}=await db.from("network_group_messages").insert({group_id:selected,user_id:user.id,body:draft.trim()});if(error)window.alert(error.message);else{setDraft("");await client.invalidateQueries({queryKey:["network-messages",selected]});}setSending(false);}
  const active=groups.data?.find(g=>g.id===selected);
  return (
    <div className="space-y-6">
      <div>
        <p className="mp-kicker">COMMUNITY</p>
        <h2 className="text-xl font-bold text-foreground">Network</h2>
        <p className="mt-1 text-sm text-muted-foreground">Join a community group, meet others and take part in conversations.</p>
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
                        <Button size="sm" onClick={() => setSelected(group.id)}><MessageCircle size={14} />Open chat</Button>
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
                  <p className="whitespace-pre-wrap break-words text-sm text-foreground">{message.body}</p>
                  <time className="mt-1 block text-[11px] text-muted-foreground">{new Date(message.created_at).toLocaleString()}</time>
                </article>
              ))
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">Start the conversation.</p>
            )}
          </div>
          <form onSubmit={send} className="flex min-w-0 gap-2">
            <Input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={3000} placeholder="Write a message…" aria-label="Group message" />
            <Button type="submit" size="icon" disabled={sending || !draft.trim()} aria-label="Send message"><Send size={16} /></Button>
          </form>
        </section>
      )}
       </div>
      )}
    </div>
  );
}
