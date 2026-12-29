import { useMemo, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Plus, Pencil, Trash2, Save, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { ProductCover } from './product-cover';
import { adminListUpdateAds, saveUpdateAd, deleteUpdateAd } from '@/lib/updates-ads.functions';
import { updateAdSchema, updateAdTimestamp, updateAdLocalTime, isUpdateAdActive, type UpdateAd } from '@/lib/updates-ads';

function statusOf(post: UpdateAd) { return isUpdateAdActive(post) ? 'Live' : Date.parse(post.starts_at) > Date.now() ? 'Scheduled' : 'Ended'; }

export function AdminUpdatesAds() {
  const client = useQueryClient();
  const list = useServerFn(adminListUpdateAds), save = useServerFn(saveUpdateAd), remove = useServerFn(deleteUpdateAd);
  const query = useQuery({ queryKey: ['admin-updates-ads'], queryFn: () => list(), refetchInterval: 60000 });
  const [open, setOpen] = useState(false), [editing, setEditing] = useState<UpdateAd | null>(null), [deleting, setDeleting] = useState<UpdateAd | null>(null);
  const [title, setTitle] = useState(''), [image, setImage] = useState(''), [description, setDescription] = useState(''), [url, setUrl] = useState('');
  const [start, setStart] = useState(''), [end, setEnd] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const posts = query.data ?? [];
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return posts;
    return posts.filter(post => [post.title, post.description, post.image_url, post.destination_url, statusOf(post)].filter(Boolean).join(' ').toLowerCase().includes(term));
  }, [posts, search]);
  function show(post: UpdateAd | null) {
    setEditing(post); setTitle(post?.title ?? ''); setImage(post?.image_url ?? ''); setDescription(post?.description ?? ''); setUrl(post?.destination_url ?? '');
    setStart(post ? updateAdLocalTime(post.starts_at) : ''); setEnd(post ? updateAdLocalTime(post.ends_at) : ''); setError(''); setOpen(true);
  }
  async function refresh() { await Promise.all([client.invalidateQueries({ queryKey: ['admin-updates-ads'] }), client.invalidateQueries({ queryKey: ['updates-ads'] })]); }
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const values = updateAdSchema.parse({ ...(editing ? { id: editing.id } : {}), title, description, image_url: image, destination_url: url, starts_at: updateAdTimestamp(start), ends_at: updateAdTimestamp(end) });
      await save({ data: values }); await refresh(); setOpen(false); toast.success('Update saved');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save the update.'); } finally { setBusy(false); }
  }
  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try { await remove({ data: { id: deleting.id } }); await refresh(); setDeleting(null); toast.success('Update removed'); }
    catch { toast.error('Could not remove the update.'); } finally { setBusy(false); }
  }
  const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Kampala' });
  return <section className="mx-auto max-w-5xl px-6 py-10" aria-labelledby="admin-updates-heading">
    <div className="flex flex-wrap items-center justify-between gap-4"><h2 id="admin-updates-heading" className="text-3xl font-extrabold">Updates &amp; Ads</h2><Button onClick={() => show(null)}><Plus />Add update or ad</Button></div>
    {posts.length > 0 && <label className="mp-members-search mt-6"><Search size={16} /><input aria-label="Search updates and ads" placeholder="Search updates and ads" value={search} onChange={e => setSearch(e.target.value)} />{search && <button type="button" aria-label="Clear search" onClick={() => setSearch('')}><X size={14} /></button>}</label>}
    {query.isPending ? <p className="py-10">Loading updates…</p> : query.isError ? <div role="alert" className="py-10"><p>Could not load updates.</p><Button variant="outline" className="mt-3" onClick={() => void query.refetch()}>Try again</Button></div> : !posts.length ? <p className="py-10 text-muted-foreground">No updates or ads yet.</p> : !filtered.length ? <p className="py-10 text-muted-foreground">No updates or ads match “{search}”.</p> : <div className="mt-6 space-y-4">{filtered.map(post => <article key={post.id} className="flex items-start gap-4 rounded-lg border bg-card p-4">
      <ProductCover key={post.image_url} src={post.image_url} alt={post.title} fit="contain" className="aspect-square w-16 shrink-0 rounded-md" />
      <div className="min-w-0 flex-1"><h3 className="break-words font-bold">{post.title}</h3><p className="mt-1 break-words text-sm text-muted-foreground">{post.description}</p><p className="mt-3 text-sm font-semibold text-primary">{statusOf(post)}</p><p className="mt-1 text-xs text-muted-foreground">{dateFormat.format(new Date(post.starts_at))} – {dateFormat.format(new Date(post.ends_at))} (Kampala)</p></div>
      <div className="flex shrink-0 flex-col sm:flex-row"><Button size="icon" variant="ghost" title={`Edit ${post.title}`} aria-label={`Edit ${post.title}`} onClick={() => show(post)}><Pencil /></Button><Button size="icon" variant="ghost" title={`Remove ${post.title}`} aria-label={`Remove ${post.title}`} onClick={() => setDeleting(post)}><Trash2 className="text-destructive" /></Button></div>
    </article>)}</div>}
    <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>{editing ? 'Edit update or ad' : 'Add update or ad'}</DialogTitle></DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2"><Label htmlFor="update-title">Title</Label><Input id="update-title" required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="update-image">Image URL</Label><Input id="update-image" type="url" required maxLength={2048} placeholder="https://" value={image} onChange={e => setImage(e.target.value)} /></div>
        {/^https:\/\//i.test(image) && <ProductCover key={image} src={image} alt="Update preview" fit="contain" className="aspect-video w-full rounded-md" />}
        <div className="space-y-2"><Label htmlFor="update-description">Description</Label><Textarea id="update-description" required maxLength={2000} value={description} onChange={e => setDescription(e.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="update-url">Find out more URL</Label><Input id="update-url" type="url" required maxLength={2048} placeholder="https://" value={url} onChange={e => setUrl(e.target.value)} /></div>
        <div className="grid gap-4 sm:grid-cols-2"><div className="min-w-0 space-y-2"><Label htmlFor="update-start">Appears at (Kampala)</Label><Input className="min-w-0 w-full" id="update-start" type="datetime-local" required value={start} onChange={e => setStart(e.target.value)} /></div><div className="min-w-0 space-y-2"><Label htmlFor="update-end">Disappears at (Kampala)</Label><Input className="min-w-0 w-full" id="update-end" type="datetime-local" required value={end} onChange={e => setEnd(e.target.value)} /></div></div>
        {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button><Button disabled={busy}><Save />{busy ? 'Saving…' : 'Save update'}</Button></div>
      </form>
    </DialogContent></Dialog>
    <Dialog open={Boolean(deleting)} onOpenChange={value => { if (!value && !busy) setDeleting(null); }}><DialogContent><DialogHeader><DialogTitle>Remove {deleting?.title}?</DialogTitle></DialogHeader><div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => setDeleting(null)}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={() => void confirmDelete()}><Trash2 />Remove update</Button></div></DialogContent></Dialog>
  </section>;
}
