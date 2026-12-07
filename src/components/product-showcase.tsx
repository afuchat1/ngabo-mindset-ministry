import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { Button } from "./ui/button";
import { ProductCover } from "./product-cover";
import { productsOptions } from "@/lib/products.query";
import {
  chooseProductPreviews,
  selectProductPreview,
  productsForPlacement,
  type Product,
} from "@/lib/products";


function recycleProductStrip(container: HTMLDivElement) {
  const styles = window.getComputedStyle(container);
  const gap = Number.parseFloat(styles.columnGap || styles.gap) || 0;
  const viewport = container.getBoundingClientRect();

  const spacer = container.lastElementChild as HTMLElement | null;

  // Auto/manual movement to the left: recycle cards that leave the left edge.
  while (container.firstElementChild && container.firstElementChild !== spacer) {
    const first = container.firstElementChild as HTMLElement;
    if (first.getBoundingClientRect().right > viewport.left) break;
    const shift = first.getBoundingClientRect().width + gap;
    container.insertBefore(first, spacer);
    container.scrollLeft -= shift;
  }

  // Manual movement to the right: bring the last real card around before
  // the first card, keeping the invisible buffer at the end.
  while (container.scrollLeft <= 0) {
    const lastCard = container.children.item(container.children.length - 2) as HTMLElement | null;
    if (!lastCard || lastCard === spacer) break;
    const shift = lastCard.getBoundingClientRect().width + gap;
    container.insertBefore(lastCard, container.firstElementChild);
    container.scrollLeft += shift;
  }
}

export function ProductShowcase() {
  const { data, isError, isPending } = useQuery(productsOptions);
  const products = useMemo(() => data?.products ?? [], [data?.products]);
  const [previews, setPreviews] = useState<Product[]>([]);
  const [autoScrollPaused, setAutoScrollPaused] = useState(false);
  const [motionAllowed, setMotionAllowed] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const resumeTimer = useRef<number | null>(null);
  const topProducts = useMemo(() => productsForPlacement(products, "top"), [products]);

  useEffect(() => {
    setPreviews(chooseProductPreviews(data?.products ?? []));
    setAutoScrollPaused(false);
  }, [data?.products]);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => setMotionAllowed(!preference.matches);
    updateMotionPreference();
    preference.addEventListener("change", updateMotionPreference);
    return () => preference.removeEventListener("change", updateMotionPreference);
  }, []);

  // Scroll a single set of unique products. As each card leaves the
  // viewport, move that same DOM node to the end and compensate scrollLeft.
  // This creates an endless belt without rendering duplicate products.
  useEffect(() => {
    if (autoScrollPaused || !motionAllowed || topProducts.length < 2) return;

    let frame = 0;
    let previousTime = 0;
    const scroll = (time: number) => {
      if (!previousTime) previousTime = time;
      const elapsed = Math.min(time - previousTime, 40);
      previousTime = time;

      const container = strip.current;
      if (container) {
        container.scrollLeft += elapsed * 0.025;

        recycleProductStrip(container);
      }

      frame = window.requestAnimationFrame(scroll);
    };

    frame = window.requestAnimationFrame(scroll);
    return () => window.cancelAnimationFrame(frame);
  }, [autoScrollPaused, motionAllowed, topProducts.length]);

  const pauseAutoScroll = () => {
    setAutoScrollPaused(true);
    if (resumeTimer.current !== null) window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(() => {
      setAutoScrollPaused(false);
      resumeTimer.current = null;
    }, 2500);
  };

  useEffect(() => {
    return () => {
      if (resumeTimer.current !== null) window.clearTimeout(resumeTimer.current);
    };
  }, []);

  if (isPending) {
    return (
      <section
        aria-busy="true"
        aria-labelledby="products-heading"
        className="mx-auto w-full max-w-6xl px-6 pb-16 pt-8 md:px-12"
      >
        <h2 id="products-heading" className="mb-6 text-3xl font-extrabold">
          Our products
        </h2>
        <p role="status" className="text-sm text-muted-foreground">
          Loading product highlights…
        </p>
      </section>
    );
  }

  if (isError) {
    return (
      <section
        aria-labelledby="products-heading"
        className="mx-auto w-full max-w-6xl px-6 pb-16 pt-8 md:px-12"
      >
        <h2 id="products-heading" className="mb-6 text-3xl font-extrabold">
          Our products
        </h2>
        <p role="status" className="text-sm text-muted-foreground">
          Product highlights are temporarily unavailable.
        </p>
      </section>
    );
  }

  if (!data || !products.length || data.unavailable) return null;

  const selectedPreviews = previews.length ? previews : chooseProductPreviews(products);
  const visible = selectedPreviews.map(
    (product) => products.find((current) => current.id === product.id) ?? product,
  );
  return (
    <section
      aria-labelledby="products-heading"
      className="mx-auto w-full max-w-6xl px-6 pb-16 pt-8 md:px-12"
    >
      <div className="mb-6">
        <h2 id="products-heading" className="text-3xl font-extrabold">
          Our products
        </h2>
      </div>

      {topProducts.length > 0 && (
        <div
          ref={strip}
          role="region"
          aria-roledescription="carousel"
          aria-label="Product covers"
          tabIndex={0}
          onPointerDown={pauseAutoScroll}
          onWheel={pauseAutoScroll}
          onTouchStart={pauseAutoScroll}
          onKeyDown={pauseAutoScroll}
          onFocusCapture={pauseAutoScroll}
          onScroll={() => {
            if (strip.current) recycleProductStrip(strip.current);
          }}
          className="flex gap-3 overflow-x-auto overscroll-x-contain scroll-auto pb-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {topProducts.map((product) => (
            <Button
              key={product.id}
              variant="ghost"
              title={product.title}
              aria-label={`Preview ${product.title}`}
              onClick={() => {
                pauseAutoScroll();
                setPreviews((current) =>
                  selectProductPreview(
                    current.length ? current : chooseProductPreviews(data.products),
                    product,
                  ),
                );
              }}
              className="h-auto w-24 shrink-0 overflow-hidden rounded-lg border-0 bg-transparent p-0 shadow-none hover:bg-transparent focus-visible:ring-2 focus-visible:ring-primary sm:w-28"
            >
              <ProductCover
                key={product.cover_url}
                src={product.cover_url}
                alt={product.title}
                fit="contain"
                className="aspect-[4/5] w-full"
              />
            </Button>
          ))}
          <div aria-hidden="true" className="w-full shrink-0 pointer-events-none" />
        </div>
      )}

      <div className="mt-3 grid items-start gap-6" aria-label="Featured products">
        {visible.map((product, index) => (
          <article
            key={`${index}-${product.id}`}
            className="min-w-0 overflow-hidden rounded-t-3xl rounded-b-none border border-b-0 bg-card text-card-foreground motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300"
          >
            <ProductCover
              key={product.cover_url}
              src={product.cover_url}
              alt={product.title}
              autoAspect
              className="aspect-square w-full"
            />
            <div className="p-5 md:p-6">
              <h3 className="break-words text-xl font-bold">{product.title}</h3>
              <p className="mt-3 break-words text-sm leading-relaxed text-muted-foreground">
                {product.description}
              </p>
              <Button asChild className="mt-5">
                <a href={product.destination_url} target="_blank" rel="noopener noreferrer">
                  Find out more
                  <ArrowUpRight />
                </a>
              </Button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
