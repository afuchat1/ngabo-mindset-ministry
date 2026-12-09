import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import { Button } from './ui/button';
import { ProductCover } from './product-cover';
import { updateAdsOptions } from '@/lib/updates-ads.query';
import { chooseUpdateAd, isUpdateAdActive, type UpdateAd } from '@/lib/updates-ads';

export function UpdatesAds() {
  const query = useQuery(updateAdsOptions);
  const [selected, setSelected] = useState<UpdateAd | null>(null);
  useEffect(() => {
    const posts = query.data?.posts ?? [];
    setSelected(current => {
      const refreshed = posts.find(post => post.id === current?.id);
      return refreshed && isUpdateAdActive(refreshed) ? refreshed : chooseUpdateAd(posts);
    });
  }, [query.data?.posts]);
  useEffect(() => {
    if (!selected) return;
    const remaining = Date.parse(selected.ends_at) - Date.now();
    const timer = window.setTimeout(() => {
      setSelected(chooseUpdateAd(query.data?.posts ?? []));
      void query.refetch();
    }, Math.max(0, Math.min(remaining, 2147483647)));
    return () => window.clearTimeout(timer);
  }, [selected, query.data?.posts, query.refetch]);
  if (!selected || !isUpdateAdActive(selected)) return null;
  return <section id="updates-ads" aria-labelledby="updates-ads-heading" className="mx-auto w-full max-w-6xl scroll-mt-32 px-6 pb-16 pt-8 md:px-12">
    <h2 id="updates-ads-heading" className="mb-8 text-3xl font-extrabold md:text-4xl">Updates &amp; Ads</h2>
    <article className="overflow-hidden rounded-lg border bg-card">
      <ProductCover key={selected.image_url} src={selected.image_url} alt={selected.title} fit="contain" className="aspect-[4/3] w-full md:aspect-[16/9]" />
      <div className="p-6 md:p-8"><h3 className="break-words text-2xl font-bold md:text-3xl">{selected.title}</h3>
        <p className="mt-4 max-w-3xl whitespace-pre-wrap break-words leading-relaxed text-muted-foreground">{selected.description}</p>
        <Button asChild className="mt-6"><a href={selected.destination_url} target="_blank" rel="noopener noreferrer">Find out more<ArrowUpRight /></a></Button>
      </div>
    </article>
  </section>;
}
