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

  // Keep the viewport inside the middle of three identical runs. Recycling the
  // scroll position by exactly one run makes the motion appear endless.
  useEffect(() => {
    if (autoScrollPaused || !motionAllowed || topProducts.length < 2) return;

    let frame = 0;
    let previousTime = 0;
    const scroll = (time: number) => {
      if (!previousTime) previousTime = time;
      const elapsed = Math.min(time - previousTime, 40);
      previousTime = time;

      const container = strip.current;
      const firstItem = container?.children.item(0) as HTMLElement | null;
      const nextRunFirstItem = container?.children.item(topProducts.length) as HTMLElement | null;
      const loopWidth = firstItem && nextRunFirstItem
        ? nextRunFirstItem.offsetLeft - firstItem.offsetLeft
        : 0;

      if (container && loopWidth > 0) {
        // Begin one full run into the strip, so neither end of the track is
        // ever approached. The third run provides room past the recycle point.
        if (container.scrollLeft < loopWidth) container.scrollLeft += loopWidth;
        if (container.scrollLeft >= loopWidth * 2) container.scrollLeft -= loopWidth;
        container.scrollLeft += elapsed * 0.025;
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
  const scrollingProducts = [...topProducts, ...topProducts, ...topProducts];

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
          className="flex gap-3 overflow-x-auto overscroll-x-contain scroll-auto pb-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {scrollingProducts.map((product, index) => (
            <Button
              key={`${product.id}-${index}`}
              variant="ghost"
              title={product.title}
              aria-label={`Preview ${product.title}`}
              aria-hidden={index >= topProducts.length}
              tabIndex={index >= topProducts.length ? -1 : 0}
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
