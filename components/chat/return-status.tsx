"use client";

import { CheckCircle2, Clock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { formatPrice } from "@/lib/format";

export function ReturnStatus({
  orderId,
  state,
  itemCount,
  orderTotal,
  currency,
}: {
  orderId: string;
  state: "started" | "already_filing";
  itemCount: number;
  orderTotal: number;
  currency: string;
}) {
  const started = state === "started";
  const Icon = started ? CheckCircle2 : Clock;
  return (
    <Card className="py-0">
      <CardContent className="flex items-start gap-3 p-4">
        <Icon className="mt-0.5 size-5 shrink-0 text-foreground" aria-hidden="true" />
        <div className="space-y-1 text-sm">
          <p className="font-medium">
            {started ? "Return filed" : "Return already in progress"}
          </p>
          <p className="text-muted-foreground">
            Order {orderId} · {itemCount} item{itemCount === 1 ? "" : "s"} ·{" "}
            {formatPrice(orderTotal, currency)}
          </p>
          <p className="text-xs text-muted-foreground">
            We are notifying you, pre-authorizing the refund and registering the
            return in the background.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
