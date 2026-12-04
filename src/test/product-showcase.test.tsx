import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Product } from "@/lib/products";

const fixture = vi.hoisted(() => ({ products: [] as Product[] }));
const resizeObserverFixture = vi.hoisted(() => ({ notify: null as (() => void) | null }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({
    data: { products: fixture.products, unavailable: false },
    isPending: false,
    isError: false,
  }),
}));
vi.mock("@/lib/products.query", () => ({ productsOptions: {} }));
vi.mock("@/lib/products", () => ({
  chooseProductPreviews: (products: Product[]) =>
    (["top", "bottom"] as const).flatMap((placement) => {
      const group = products.filter((product) => product.placement === placement);
      const selected = group[Math.min(group.length - 1, Math.floor(Math.random() * group.length))];
      return selected ? [selected] : [];
    }),
  selectProductPreview: (previews: Product[], product: Product) => [
    product,
    ...previews.filter((preview) => preview.placement === "bottom"),
  ],
  productsForPlacement: (products: Product[], placement: "top" | "bottom") =>
    products.filter((product) => product.placement === placement),
}));
import { ProductShowcase } from "@/components/product-showcase";

class TestResizeObserver {
  constructor(callback: ResizeObserverCallback) {
    resizeObserverFixture.notify = () => callback([], this as unknown as ResizeObserver);
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resizeObserverFixture.notify = null;
});
describe("product showcase interaction", () => {
  it("keeps the second preview unchanged after selecting a cover and retains external links", () => {
    fixture.products = ["One", "Two", "Three"].map((title, index) => ({
      id: String(index),
      placement: index === 1 ? "bottom" : "top",
      title,
      description: `${title} description`,
      cover_url: `https://example.com/${index}.jpg`,
      destination_url: `https://example.com/product/${index}`,
      created_at: "",
      updated_at: "",
    }));
    vi.spyOn(Math, "random").mockReturnValue(0);
    render(<ProductShowcase />);
    const previews = screen.getByLabelText("Featured products");
    expect(screen.queryByRole("button", { name: "Preview Two" })).not.toBeInTheDocument();
    expect(
      within(previews)
        .getAllByRole("heading")
        .map((h) => h.textContent),
    ).toEqual(["One", "Two"]);
    fireEvent.click(screen.getByRole("button", { name: "Preview Three" }));
    expect(
      within(previews)
        .getAllByRole("heading")
        .map((h) => h.textContent),
    ).toEqual(["Three", "Two"]);
    expect(within(previews).getAllByRole("link")[0]).toHaveAttribute(
      "href",
      "https://example.com/product/2",
    );
  });
  it("shows bottom-only products without a slider", () => {
    fixture.products = [
      {
        id: "bottom",
        placement: "bottom",
        title: "Bottom only",
        description: "Independent product",
        cover_url: "https://example.com/bottom.jpg",
        destination_url: "https://example.com/bottom",
        created_at: "",
        updated_at: "",
      },
    ];
    render(<ProductShowcase />);
    expect(screen.getByRole("heading", { name: "Bottom only" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Product covers")).not.toBeInTheDocument();
  });
  it("does not render an empty showcase", () => {
    fixture.products = [];
    render(<ProductShowcase />);
    expect(screen.queryByRole("region", { name: "Our products" })).not.toBeInTheDocument();
  });
  it("cycles featured products and scrolls overflowing covers until a product is selected", () => {
    fixture.products = Array.from({ length: 6 }, (_, index) => ({
      id: String(index),
      placement: "top",
      title: `Product ${index + 1}`,
      description: `Description ${index + 1}`,
      cover_url: `https://example.com/${index}.jpg`,
      destination_url: `https://example.com/product/${index}`,
      created_at: "",
      updated_at: "",
    }));
    vi.spyOn(Math, "random").mockReturnValue(0);
    vi.useFakeTimers();
    vi.stubGlobal("ResizeObserver", TestResizeObserver);
    render(<ProductShowcase />);
    const strip = screen.getByRole("region", { name: "Product covers" });
    const scrollBy = vi.fn();
    const scrollTo = vi.fn();
    Object.defineProperties(strip, {
      clientWidth: { configurable: true, value: 180 },
      scrollWidth: { configurable: true, value: 720 },
      scrollLeft: { configurable: true, value: 0 },
      scrollBy: { configurable: true, value: scrollBy },
      scrollTo: { configurable: true, value: scrollTo },
    });
    vi.spyOn(strip, "getBoundingClientRect").mockReturnValue({
      left: 0,
      right: 180,
      width: 180,
      top: 0,
      bottom: 120,
      height: 120,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    vi.spyOn(strip.children.item(1)!, "getBoundingClientRect").mockReturnValue({
      left: 100,
      right: 196,
      width: 96,
      top: 0,
      bottom: 120,
      height: 120,
      x: 100,
      y: 0,
      toJSON: () => ({}),
    });
    act(() => resizeObserverFixture.notify?.());
    act(() => vi.advanceTimersByTime(3000));
    expect(scrollTo).toHaveBeenCalledWith({ left: 16, behavior: "smooth" });
    expect(
      within(screen.getByLabelText("Featured products")).getByRole("heading"),
    ).toHaveTextContent("Product 2");

    fireEvent.click(screen.getByRole("button", { name: "Preview Product 3" }));
    expect(scrollTo).toHaveBeenCalledWith({ left: 0, behavior: "instant" });
    act(() => vi.advanceTimersByTime(6000));
    expect(
      within(screen.getByLabelText("Featured products")).getByRole("heading"),
    ).toHaveTextContent("Product 3");

    fireEvent.click(screen.getByRole("button", { name: "Next covers" }));
    expect(scrollBy).toHaveBeenCalledTimes(1);
  });

  it("loops through every featured product even when the thumbnail strip fits", () => {
    fixture.products = Array.from({ length: 3 }, (_, index) => ({
      id: String(index),
      placement: "top",
      title: `Product ${index + 1}`,
      description: `Description ${index + 1}`,
      cover_url: `https://example.com/${index}.jpg`,
      destination_url: `https://example.com/product/${index}`,
      created_at: "",
      updated_at: "",
    }));
    vi.spyOn(Math, "random").mockReturnValue(0);
    vi.useFakeTimers();
    render(<ProductShowcase />);
    const featured = screen.getByLabelText("Featured products");

    for (const title of ["Product 2", "Product 3", "Product 1"]) {
      act(() => vi.advanceTimersByTime(3000));
      expect(within(featured).getByRole("heading")).toHaveTextContent(title);
    }
  });
});
