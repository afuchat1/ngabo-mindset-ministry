import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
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
  const products = data?.products ?? [];
  const [previews, setPreviews] = useState<Product[]>([]);
  const [canAutoScroll, setCanAutoScroll] = useState(false);
  const [autoScrollPaused, setAutoScrollPaused] = useState(false);
  const [motionAllowed, setMotionAllowed] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const topProducts = productsForPlacement(products, "top");
  useEffect(() => {
    setPreviews(chooseProductPreviews(data?.products ?? []));
  }, [data?.products]);
  useEffect(() => {
    const container = strip.current;
    if (!container) return;
    const updateOverflow = () =>
      setCanAutoScroll(container.scrollWidth > container.clientWidth + 1);
    updateOverflow();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateOverflow);
    observer.observe(container);
    return () => observer.disconnect();
  }, [topProducts.length]);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => setMotionAllowed(!preference.matches);
    updateMotionPreference();
    preference.addEventListener("change", updateMotionPreference);
    return () => preference.removeEventListener("change", updateMotionPreference);
  }, []);
  useEffect(() => {
    if (!canAutoScroll || autoScrollPaused || !motionAllowed || topProducts.length < 2) return;
    const interval = window.setInterval(() => {
      const container = strip.current;
      const firstCover = container?.firstElementChild;
      if (!container || !firstCover) return;
      const maxScroll = container.scrollWidth - container.clientWidth;
      const nextScroll = container.scrollLeft + firstCover.getBoundingClientRect().width + 12;
      if (nextScroll >= maxScroll - 2) {
        container.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        container.scrollBy({
          left: firstCover.getBoundingClientRect().width + 12,
          behavior: "smooth",
        });
      }
    }, 3000);
    return () => window.clearInterval(interval);
  }, [autoScrollPaused, canAutoScroll, motionAllowed, topProducts.length]);
  const pauseAutoScroll = () => {
    setAutoScrollPaused(true);
    const container = strip.current;
    container?.scrollTo?.({ left: container.scrollLeft, behavior: "instant" });
  };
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
      <div className="mb-6 flex items-center justify-between gap-4">
        <h2 id="products-heading" className="text-3xl font-extrabold">
          Our products
        </h2>
        {topProducts.length > 0 && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon"
              title="Previous covers"
              aria-label="Previous covers"
              onClick={() => {
                pauseAutoScroll();
                strip.current?.scrollBy({ left: -280, behavior: "smooth" });
              }}
            >
              <ArrowLeft />
            </Button>
            <Button
              variant="outline"
              size="icon"
              title="Next covers"
              aria-label="Next covers"
              onClick={() => {
                pauseAutoScroll();
                strip.current?.scrollBy({ left: 280, behavior: "smooth" });
              }}
            >
              <ArrowRight />
            </Button>
          </div>
        )}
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
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-5"
        >
          {topProducts.map((product) => (
            <Button
              key={product.id}
              variant="ghost"
              title={product.title}
              aria-label={`Preview ${product.title}`}
              aria-pressed={visible[0]?.id === product.id}
              onClick={() => {
                pauseAutoScroll();
                setPreviews((current) =>
                  selectProductPreview(
                    current.length ? current : chooseProductPreviews(data.products),
                    product,
                  ),
                );
              }}
              className={`h-auto w-24 shrink-0 snap-start overflow-hidden rounded-lg border-2 p-0 sm:w-28 ${visible[0]?.id === product.id ? "border-primary" : "border-transparent"}`}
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
