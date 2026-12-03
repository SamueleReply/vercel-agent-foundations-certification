"use client";

import Link from "next/link";
import type { Category } from "@/lib/types";

export function CategoriesList({ categories }: { categories: Category[] }) {
  if (categories.length === 0) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        The store has no categories right now.
      </p>
    );
  }
  return (
    <ul aria-label="Store categories" className="flex flex-wrap gap-1.5">
      {categories.map((c) => (
        <li key={c.slug}>
          <Link
            href={`/search?category=${encodeURIComponent(c.slug)}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs transition-colors hover:border-foreground/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {c.name}
            <span className="text-muted-foreground">{c.productCount}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
