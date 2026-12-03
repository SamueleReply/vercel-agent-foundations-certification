"use client";

import Image from "next/image";
import Link from "next/link";
import { SearchX } from "lucide-react";
import { formatPrice } from "@/lib/format";
import type { ProductSummary } from "@/lib/tools";

/** Browsable product cards for `searchProducts` results. */
export function ProductResults({
  products,
  query,
  category,
}: {
  products: ProductSummary[];
  query: string | null;
  category: string | null;
}) {
  const scope = [query && `"${query}"`, category && `in ${category}`]
    .filter(Boolean)
    .join(" ");

  if (products.length === 0) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-lg border border-dashed border-border bg-muted/40 px-3 py-3 text-sm text-muted-foreground"
      >
        <SearchX className="size-4 shrink-0" aria-hidden="true" />
        <span>No products found{scope ? ` for ${scope}` : ""}.</span>
      </div>
    );
  }

  return (
    <section
      aria-label={`${products.length} product${products.length === 1 ? "" : "s"}${scope ? ` for ${scope}` : ""}`}
      className="space-y-1.5"
    >
      <p className="text-xs text-muted-foreground">
        {products.length} product{products.length === 1 ? "" : "s"}
        {scope ? ` · ${scope}` : ""}
      </p>
      <ul className="-mx-1 flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto px-1 pb-2">
        {products.map((p) => (
          <li key={p.id} className="flex w-36 shrink-0 snap-start sm:w-40">
            <Link
              href={`/products/${p.slug}`}
              className="group block w-full overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-foreground/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <div className="relative aspect-square bg-secondary">
                {p.image && (
                  <Image
                    src={p.image}
                    alt=""
                    fill
                    sizes="160px"
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                )}
              </div>
              <div className="p-2.5">
                <p className="line-clamp-2 text-sm font-medium leading-snug">
                  {p.name}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatPrice(p.price, p.currency)}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
