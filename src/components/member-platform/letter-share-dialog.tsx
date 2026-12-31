import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, FileDown, Link2, MessagesSquare, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { createLetterShare, revokeLetterShare } from "@/lib/letter-shares.functions";
import { letterShareLink, letterShareMarker } from "@/lib/letter-shares";
import { chatGroupsQuery } from "./chat-groups.query";
import { SearchableSelect } from "@/components/searchable-select";
import type { LetterFields } from "@/lib/letters";
import "./letter-share.css";

// Sharing a letter: one link for people outside the platform, and the same
// letter posted into a chat so members read it without leaving the app.
export function LetterShareDialog({
  letter,
  open,
  onOpenChange,
}: {
  letter: LetterFields & { id: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const client = useQueryClient();
  const groups = useQuery({ ...chatGroupsQuery, enabled: open });
  const [stopped, setStopped] = useState(false);
  const share = useQuery({
    queryKey: ["letter-share", letter.id],
    enabled: open && !stopped,
    staleTime: 5 * 60 * 1000,
    queryFn: () => createLetterShare({ data: { letterId: letter.id } }),
  });
  const [copied, setCopied] = useState(false);
  const [groupId, setGroupId] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");

  const link = share.data ? letterShareLink(share.data.token) : "";

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Share link copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Copy the link from the field above.");
    }
  }

  async function stopSharing() {
    if (!share.data) return;
    setError("");
    setReceipt("");
    try {
      await revokeLetterShare({ data: { id: share.data.id } });
      setStopped(true);
      client.removeQueries({ queryKey: ["letter-share", letter.id] });
      setReceipt("Sharing stopped. The link no longer opens this letter.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not stop sharing this letter.");
    }
  }

  async function savePdf() {
    setError("");
    try {
      const { downloadLetterPdf } = await import("@/lib/letter-pdf");
      await downloadLetterPdf(letter);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not prepare the PDF.");
    }
  }

  async function sendToChat() {
    if (!share.data || !groupId) return;
    setSending(true);
    setError("");
    setReceipt("");
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in again to share this letter.");
      const { error: insertError } = await (supabase as any).from("network_group_messages").insert({
        group_id: groupId,
        user_id: user.id,
        body: letterShareMarker(share.data.token),
      });
      if (insertError) throw insertError;
      await client.invalidateQueries({ queryKey: ["chat-groups"] });
      await client.invalidateQueries({ queryKey: ["chat-messages", groupId] });
      const name = groups.data?.find((group) => group.id === groupId)?.name;
      setReceipt(`Shared in ${name ?? "the chat"}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not share this letter in the chat.");
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="mp-modal-content sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="mp-dialog-title">Share this letter</DialogTitle>
          <DialogDescription>
            “{letter.subject}” — send the link to anyone, or post it in a chat so members can
            preview it and keep the PDF.
          </DialogDescription>
        </DialogHeader>

        <div className="mp-form-stack">
          <div className="mp-field">
            <Label htmlFor="letter-share-link">
              <Link2 size={13} /> Share link
            </Label>
            <Input
              id="letter-share-link"
              readOnly
              value={stopped ? "Sharing stopped" : share.isPending ? "Preparing the link…" : link}
              onFocus={(event) => event.currentTarget.select()}
            />
          </div>

          <div className="letter-share-dialog-actions">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mp-btn-small"
              disabled={!link}
              onClick={() => void copyLink()}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy link"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mp-btn-small"
              onClick={() => void savePdf()}
            >
              <FileDown size={14} /> Download PDF
            </Button>
          </div>

          {share.data && !stopped && (
            <button type="button" className="letter-share-stop" onClick={() => void stopSharing()}>
              Stop sharing this link
            </button>
          )}

          <div className="mp-field">
            <Label htmlFor="letter-share-group">
              <MessagesSquare size={13} /> Post in a chat
            </Label>
            <SearchableSelect
              id="letter-share-group"
              ariaLabel="Chat"
              placeholder={groups.isPending ? "Loading chats…" : "Choose a chat"}
              searchPlaceholder="Search chats"
              className="mp-select"
              value={groupId}
              onChange={setGroupId}
              options={[
                { value: "", label: groups.isPending ? "Loading chats…" : "Choose a chat" },
                ...(groups.data ?? []).map((group) => ({ value: group.id, label: group.name })),
              ]}
            />
          </div>

          {receipt && (
            <p className="mp-form-success" role="status">
              {receipt}
            </p>
          )}
          {error && (
            <p className="mp-form-error" role="alert">
              {error}
            </p>
          )}
          {share.isError && (
            <p className="mp-form-error" role="alert">
              {share.error instanceof Error ? share.error.message : "Could not prepare the link."}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            type="button"
            className="mp-btn-primary"
            disabled={!groupId || !share.data || sending}
            onClick={() => void sendToChat()}
          >
            <Send size={14} /> {sending ? "Sharing…" : "Send to chat"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
