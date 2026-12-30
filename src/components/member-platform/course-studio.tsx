import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Download,
  Headphones,
  Link2,
  PlayCircle,
  Send,
  Share2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { uploadImageToAfuCloud } from "@/lib/afucloud";
import { courseFormats, courseFormatOf, videoPlayer, type CourseFormat } from "@/lib/course-media";
import { courseShareLink, courseShareMarker } from "@/lib/course-shares";
import { createCourseShare } from "@/lib/course-shares.functions";
import type { CourseDocument } from "@/lib/course-pdf";
import type { Course, MemberProfile } from "@/lib/member-platform";
import { useReplyToSupportTicketAsAdmin, useSaveAdminCourse } from "./use-platform";
import { chatGroupsQuery } from "./chat-groups.query";
import { CoursePreview } from "./course-preview";
import { RichTextEditor } from "./rich-text-editor";
import "./course-studio.css";

// Two steps, the way a course is actually made: describe it, then look at what
// a member will see and share it. The second step is also where the banner, the
// audio lesson and the video lesson are checked against their players.

export type CourseDraft = {
  id?: string;
  title: string;
  description: string;
  price: string;
  currency: string;
  is_active: boolean;
  banner_url: string;
  content_format: CourseFormat;
  audio_url: string;
  video_url: string;
  body_html: string;
};

export const blankCourseDraft: CourseDraft = {
  title: "",
  description: "",
  price: "0",
  currency: "UGX",
  is_active: true,
  banner_url: "",
  content_format: "text",
  audio_url: "",
  video_url: "",
  body_html: "",
};

export function draftFromCourse(course: Course): CourseDraft {
  return {
    id: course.id,
    title: course.title ?? "",
    description: course.description ?? "",
    price: String(course.price ?? 0),
    currency: course.currency ?? "UGX",
    is_active: course.is_active,
    banner_url: course.banner_url ?? "",
    content_format: courseFormatOf(course.content_format),
    audio_url: course.audio_url ?? "",
    video_url: course.video_url ?? "",
    body_html: course.body_html ?? "",
  };
}

function draftDocument(draft: CourseDraft): CourseDocument {
  return {
    title: draft.title,
    description: draft.description,
    banner_url: draft.banner_url.trim() || null,
    content_format: draft.content_format,
    audio_url: draft.audio_url.trim() || null,
    video_url: draft.video_url.trim() || null,
    body_html: draft.body_html,
    price: Number(draft.price) || 0,
    currency: draft.currency || "UGX",
  };
}

function courseDocument(course: Course): CourseDocument {
  return {
    title: course.title,
    description: course.description ?? "",
    banner_url: course.banner_url ?? null,
    content_format: course.content_format ?? "text",
    audio_url: course.audio_url ?? null,
    video_url: course.video_url ?? null,
    body_html: course.body_html ?? "",
    price: course.price ?? 0,
    currency: course.currency ?? "UGX",
  };
}

type ShareTicket = { id: string; subject: string };

function FormatButton({
  format,
  active,
  onSelect,
}: {
  format: (typeof courseFormats)[number];
  active: boolean;
  onSelect: () => void;
}) {
  const Icon = format.key === "audio" ? Headphones : format.key === "video" ? PlayCircle : BookOpen;
  return (
    <button
      type="button"
      className={`course-format-option ${active ? "is-active" : ""}`}
      aria-pressed={active}
      onClick={onSelect}
    >
      <Icon size={16} aria-hidden="true" />
      <strong>{format.label}</strong>
      <span>{format.hint}</span>
    </button>
  );
}

// The share half of the preview step: one link for people outside the platform,
// the PDF a recipient can keep, and the same course posted into a chat, a
// support ticket or straight to a member.
export function CourseSharePanel({
  course,
  members = [],
  tickets = [],
}: {
  course: Course;
  members?: MemberProfile[];
  tickets?: ShareTicket[];
}) {
  const client = useQueryClient();
  const groups = useQuery({ ...chatGroupsQuery, enabled: true });
  const share = useQuery({
    queryKey: ["course-share", course.id],
    staleTime: 5 * 60 * 1000,
    queryFn: () => createCourseShare({ data: { courseId: course.id } }),
  });
  const replyToTicket = useReplyToSupportTicketAsAdmin();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const [groupId, setGroupId] = useState("");
  const [memberId, setMemberId] = useState("");
  const [ticketId, setTicketId] = useState("");

  const link = share.data ? courseShareLink(share.data.token) : "";
  const document = useMemo(() => courseDocument(course), [course]);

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

  async function shareExternally() {
    if (!link) return;
    if (typeof navigator.share !== "function") {
      await copyLink();
      return;
    }
    try {
      await navigator.share({ title: course.title, text: document.description, url: link });
    } catch {
      // The person closed the share sheet; nothing to report.
    }
  }

  async function savePdf() {
    setError("");
    try {
      const { downloadCoursePdf } = await import("@/lib/course-pdf");
      await downloadCoursePdf(document);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not prepare the PDF.");
    }
  }

  async function postInChat() {
    if (!share.data || !groupId) return;
    setBusy("chat");
    setError("");
    setReceipt("");
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in again to share this course.");
      const { error: insertError } = await (supabase as any).from("network_group_messages").insert({
        group_id: groupId,
        user_id: user.id,
        body: courseShareMarker(share.data.token),
      });
      if (insertError) throw insertError;
      await client.invalidateQueries({ queryKey: ["chat-groups"] });
      await client.invalidateQueries({ queryKey: ["chat-messages", groupId] });
      const name = groups.data?.find((group) => group.id === groupId)?.name;
      setReceipt(`Shared in ${name ?? "the chat"}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not share this course in the chat.");
    } finally {
      setBusy("");
    }
  }

  async function sendToMember() {
    if (!share.data || !memberId) return;
    setBusy("member");
    setError("");
    setReceipt("");
    try {
      const { error: rpcError } = await supabase.rpc("team_create_member_ticket", {
        p_user_id: memberId,
        p_subject: `Course: ${course.title}`.slice(0, 160),
        p_message: `${course.title}\n\n${link}`,
      });
      if (rpcError) throw rpcError;
      const name = members.find((member) => member.user_id === memberId);
      const who = name ? [name.first_name, name.last_name].filter(Boolean).join(" ") : "the member";
      setReceipt(`Sent to ${who} in their messages.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send this course to that member.");
    } finally {
      setBusy("");
    }
  }

  async function sendToTicket() {
    if (!share.data || !ticketId) return;
    setBusy("ticket");
    setError("");
    setReceipt("");
    try {
      await replyToTicket.mutateAsync({
        ticket_id: ticketId,
        message: `${course.title}\n\n${link}`,
        resolve: false,
        attachment: null,
        reply_to: null,
      });
      setReceipt("Shared in the support ticket.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not share this course in that ticket.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="course-share-panel" aria-label="Share this course">
      <h2 className="course-share-title">
        <Share2 size={16} aria-hidden="true" /> Share this course
      </h2>

      <div className="mp-field">
        <Label htmlFor="course-share-link">
          <Link2 size={13} /> Share link
        </Label>
        <Input
          id="course-share-link"
          readOnly
          value={share.isPending ? "Preparing the link…" : link}
          onFocus={(event) => event.currentTarget.select()}
        />
      </div>

      <div className="course-share-actions">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!link}
          onClick={() => void copyLink()}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy link"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!link}
          onClick={() => void shareExternally()}
        >
          <Share2 size={14} /> Share
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => void savePdf()}>
          <Download size={14} /> Download PDF
        </Button>
      </div>

      <div className="mp-form-grid">
        <div className="mp-field">
          <Label htmlFor="course-share-group">Post in a chat</Label>
          <div className="course-share-row">
            <select
              id="course-share-group"
              className="mp-select"
              value={groupId}
              onChange={(event) => setGroupId(event.target.value)}
            >
              <option value="">{groups.isPending ? "Loading chats…" : "Choose a chat"}</option>
              {(groups.data ?? []).map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              className="mp-btn-primary"
              disabled={!groupId || !share.data || busy === "chat"}
              onClick={() => void postInChat()}
            >
              <Send size={14} /> {busy === "chat" ? "Sending…" : "Send"}
            </Button>
          </div>
        </div>

        <div className="mp-field">
          <Label htmlFor="course-share-member">Send to a member</Label>
          <div className="course-share-row">
            <select
              id="course-share-member"
              className="mp-select"
              value={memberId}
              onChange={(event) => setMemberId(event.target.value)}
            >
              <option value="">Choose a member</option>
              {members.map((member) => (
                <option key={member.user_id} value={member.user_id}>
                  {[member.first_name, member.last_name].filter(Boolean).join(" ") ||
                    member.email ||
                    "Member"}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              className="mp-btn-primary"
              disabled={!memberId || !share.data || busy === "member"}
              onClick={() => void sendToMember()}
            >
              <Send size={14} /> {busy === "member" ? "Sending…" : "Send"}
            </Button>
          </div>
        </div>
      </div>

      {tickets.length > 0 && (
        <div className="mp-field">
          <Label htmlFor="course-share-ticket">Answer a support ticket with it</Label>
          <div className="course-share-row">
            <select
              id="course-share-ticket"
              className="mp-select"
              value={ticketId}
              onChange={(event) => setTicketId(event.target.value)}
            >
              <option value="">Choose a ticket</option>
              {tickets.map((ticket) => (
                <option key={ticket.id} value={ticket.id}>
                  {ticket.subject}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              className="mp-btn-primary"
              disabled={!ticketId || !share.data || busy === "ticket"}
              onClick={() => void sendToTicket()}
            >
              <Send size={14} /> {busy === "ticket" ? "Sending…" : "Send"}
            </Button>
          </div>
        </div>
      )}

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
          {share.error instanceof Error ? share.error.message : "Could not prepare the share link."}
        </p>
      )}
    </section>
  );
}

export function CourseStudio({
  open,
  onOpenChange,
  course,
  members = [],
  tickets = [],
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  course?: Course | null;
  members?: MemberProfile[];
  tickets?: ShareTicket[];
}) {
  const save = useSaveAdminCourse();
  const [step, setStep] = useState<"details" | "preview">("details");
  const [draft, setDraft] = useState<CourseDraft>(blankCourseDraft);
  const [saved, setSaved] = useState<Course | null>(null);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep("details");
    setSaved(null);
    setError("");
    setDraft(course ? draftFromCourse(course) : { ...blankCourseDraft });
  }, [open, course]);

  async function uploadBanner(file: File) {
    if (!file.type.startsWith("image/")) return;
    setUploading(true);
    setError("");
    try {
      const url = await uploadImageToAfuCloud(file);
      setDraft((current) => ({ ...current, banner_url: url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload that banner.");
    } finally {
      setUploading(false);
    }
  }

  async function toPreview() {
    setError("");
    if (!draft.title.trim()) {
      setError("Give the course a title before previewing it.");
      return;
    }
    try {
      const result = (await save.mutateAsync({
        id: draft.id,
        title: draft.title.trim(),
        description: draft.description.trim(),
        price: Number(draft.price) || 0,
        currency: draft.currency.trim().toUpperCase(),
        is_active: draft.is_active,
        banner_url: draft.banner_url.trim() || null,
        content_format: draft.content_format,
        audio_url: draft.audio_url.trim() || null,
        video_url: draft.video_url.trim() || null,
        body_html: draft.body_html,
      })) as Course;
      setSaved(result);
      setStep("preview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this course.");
    }
  }

  const banner = draft.banner_url.trim();
  const audioPreview = draft.content_format === "audio" ? draft.audio_url.trim() : "";
  const videoPreview = draft.content_format === "video" ? videoPlayer(draft.video_url) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="mp-modal-content course-studio-dialog sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="mp-dialog-title">
            {step === "details"
              ? draft.id
                ? "Edit course"
                : "Create a course"
              : "Preview and share"}
          </DialogTitle>
          <DialogDescription>
            {step === "details"
              ? "Step 1 of 2 — the details a member sees first."
              : "Step 2 of 2 — this is what a member opens. Share it when it reads well."}
          </DialogDescription>
        </DialogHeader>

        <div className="course-studio-steps" aria-hidden="true">
          <span className={step === "details" ? "is-current" : "is-done"}>1 · Details</span>
          <span className={step === "preview" ? "is-current" : ""}>2 · Preview & share</span>
        </div>

        {step === "details" ? (
          <form
            className="mp-form-stack"
            onSubmit={(event) => {
              event.preventDefault();
              void toPreview();
            }}
          >
            <div className="mp-field">
              <Label htmlFor="course-title">Course title</Label>
              <Input
                id="course-title"
                required
                maxLength={160}
                value={draft.title}
                onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                placeholder="Walking in purpose"
              />
            </div>

            <div className="mp-field">
              <Label htmlFor="course-summary">Short summary</Label>
              <Textarea
                id="course-summary"
                maxLength={1200}
                rows={3}
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                placeholder="One or two lines that tell a member why this course matters."
              />
            </div>

            <div className="mp-field">
              <span className="mp-label">How is this course taught?</span>
              <div className="course-format-grid" role="group" aria-label="Course format">
                {courseFormats.map((format) => (
                  <FormatButton
                    key={format.key}
                    format={format}
                    active={draft.content_format === format.key}
                    onSelect={() => setDraft({ ...draft, content_format: format.key })}
                  />
                ))}
              </div>
            </div>

            <div className="mp-field">
              <Label htmlFor="course-banner">Course banner</Label>
              <div className="course-share-row">
                <Input
                  id="course-banner"
                  inputMode="url"
                  value={draft.banner_url}
                  onChange={(event) => setDraft({ ...draft, banner_url: event.target.value })}
                  placeholder="https://…"
                />
                <label className="course-upload-button">
                  <Upload size={14} /> {uploading ? "Uploading…" : "Upload"}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={uploading}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void uploadBanner(file);
                    }}
                  />
                </label>
              </div>
              {banner ? (
                /^https:\/\/\S+$/i.test(banner) ? (
                  <div className="course-banner-preview">
                    <img src={banner} alt="Course banner preview" />
                  </div>
                ) : (
                  <p className="mp-field-hint">
                    Paste a secure https:// image link to see it here.
                  </p>
                )
              ) : (
                <p className="mp-field-hint">Paste an image link or upload a picture.</p>
              )}
            </div>

            {draft.content_format === "audio" && (
              <div className="mp-field">
                <Label htmlFor="course-audio">Audio lesson link</Label>
                <Input
                  id="course-audio"
                  inputMode="url"
                  value={draft.audio_url}
                  onChange={(event) => setDraft({ ...draft, audio_url: event.target.value })}
                  placeholder="https://…/lesson.mp3"
                />
                {audioPreview && /^https:\/\/\S+$/i.test(audioPreview) ? (
                  <audio controls preload="none" src={audioPreview} className="course-audio" />
                ) : (
                  <p className="mp-field-hint">
                    A direct link to an MP3 or M4A file plays for members.
                  </p>
                )}
              </div>
            )}

            {draft.content_format === "video" && (
              <div className="mp-field">
                <Label htmlFor="course-video">Video lesson link</Label>
                <Input
                  id="course-video"
                  inputMode="url"
                  value={draft.video_url}
                  onChange={(event) => setDraft({ ...draft, video_url: event.target.value })}
                  placeholder="https://youtube.com/watch?v=… or https://…/lesson.mp4"
                />
                {videoPreview ? (
                  <p className="mp-field-hint">This link will play inside the course.</p>
                ) : (
                  <p className="mp-field-hint">
                    A YouTube, Vimeo or video file link plays inside the course.
                  </p>
                )}
              </div>
            )}

            <div className="mp-field">
              <span className="mp-label">Lesson notes</span>
              <RichTextEditor
                value={draft.body_html}
                onChange={(value) => setDraft({ ...draft, body_html: value })}
                label="Lesson notes"
                placeholder="Write the lesson. Add links, pictures and a video with the toolbar."
                mediaTools
              />
            </div>

            <div className="mp-form-grid">
              <div className="mp-field">
                <Label htmlFor="course-price">Price</Label>
                <Input
                  id="course-price"
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.price}
                  onChange={(event) => setDraft({ ...draft, price: event.target.value })}
                />
              </div>
              <div className="mp-field">
                <Label htmlFor="course-currency">Currency code</Label>
                <Input
                  id="course-currency"
                  required
                  minLength={3}
                  maxLength={3}
                  value={draft.currency}
                  onChange={(event) =>
                    setDraft({ ...draft, currency: event.target.value.toUpperCase() })
                  }
                />
              </div>
            </div>

            <label className="mp-check-row">
              <input
                type="checkbox"
                checked={draft.is_active}
                onChange={(event) => setDraft({ ...draft, is_active: event.target.checked })}
              />
              Available to members
            </label>

            {error && (
              <p className="mp-form-error" role="alert">
                {error}
              </p>
            )}

            <div className="course-studio-foot">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button className="mp-btn-primary" disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Save & preview"} <ArrowRight size={14} />
              </Button>
            </div>
          </form>
        ) : (
          <div className="course-studio-preview">
            <CoursePreview course={saved ? courseDocument(saved) : draftDocument(draft)} />
            {saved && <CourseSharePanel course={saved} members={members} tickets={tickets} />}
            <div className="course-studio-foot">
              <Button type="button" variant="outline" onClick={() => setStep("details")}>
                <ArrowLeft size={14} /> Back to edit
              </Button>
              <Button className="mp-btn-primary" onClick={() => onOpenChange(false)}>
                Done <Check size={14} />
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
