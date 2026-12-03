"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProductDetails } from "@/lib/tools";

function StockBadge({ stock }: { stock: ProductDetails["stock"] }) {
  if (!stock) return <Badge variant="outline">Stock unavailable</Badge>;
  if (!stock.inStock) return <Badge variant="destructive">Out of stock</Badge>;
  if (stock.lowStock) {
    return <Badge variant="secondary">Only {stock.quantity} left</Badge>;
  }
  return <Badge variant="secondary">In stock</Badge>;
}

/** Richer card for a single `getProductDetails` result. */
export function ProductDetail({ product }: { product: ProductDetails }) {
  const images = product.images.length
    ? product.images
    : product.image
      ? [product.image]
      : [];
  const [active, setActive] = useState(0);

  return (
    <Card className="gap-0 overflow-hidden py-0">
      {images.length > 0 && (
        <div className="relative aspect-[4/3] bg-secondary">
          <Image
            src={images[active] ?? images[0]}
            alt={`${product.name}, image ${active + 1} of ${images.length}`}
            fill
            sizes="(min-width: 640px) 360px, 90vw"
            className="object-cover"
          />
        </div>
      )}
      {images.length > 1 && (
        <div
          role="group"
          aria-label="Product images"
          className="flex gap-2 overflow-x-auto border-b border-border p-2"
        >
          {images.map((src, i) => (
            <button
              key={`${src}-${i}`}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show image ${i + 1}`}
              aria-pressed={i === active}
              className={cn(
                "relative size-12 shrink-0 overflow-hidden rounded-md border bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                i === active ? "border-foreground" : "border-border opacity-70",
              )}
            >
              <Image src={src} alt="" fill sizes="48px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold leading-tight">
              {product.name}
            </h3>
            <p className="mt-0.5 text-xs capitalize text-muted-foreground">
              {product.category}
            </p>
          </div>
          <p className="shrink-0 text-base font-semibold">
            {formatPrice(product.price, product.currency)}
          </p>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {product.description}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <StockBadge stock={product.stock} />
          {product.tags.slice(0, 4).map((t) => (
            <Badge key={t} variant="outline">
              {t}
            </Badge>
          ))}
        </div>
        <Button asChild size="sm" className="w-full">
          <Link href={`/products/${product.slug}`}>
            View product page
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
