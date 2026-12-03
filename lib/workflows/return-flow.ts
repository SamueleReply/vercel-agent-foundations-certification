import { FatalError } from "workflow";
import {
  createReturn,
  notifyReturnInProcess,
  preauthorizeRefund,
} from "@/lib/api";
import { rethrowForRetry } from "@/lib/tool-result";

export type ReturnWorkflowInput = {
  orderId: string;
  reason: string;
  items: { productId: string; quantity: number }[];
};

export type ReturnWorkflowResult = {
  returnId: string;
  orderId: string;
  status: string;
  refundAmount: number | null;
  preauthorizedAmount: number;
  currency: string;
};

/**
 * Each side effect is its own step. The workflow runtime records a step's
 * result once it succeeds and replays it from the log, so when a later step
 * fails and is retried, the steps that already completed are not run again
 * (the customer is not notified twice, the refund is not pre-authorized
 * twice).
 */
async function notifyCustomerStep(orderId: string): Promise<void> {
  "use step";
  try {
    await notifyReturnInProcess(orderId);
  } catch (err) {
    rethrowForRetry(err);
  }
}
notifyCustomerStep.maxRetries = 4;

async function preauthorizeRefundStep(orderId: string) {
  "use step";
  try {
    return await preauthorizeRefund(orderId);
  } catch (err) {
    rethrowForRetry(err);
  }
}
preauthorizeRefundStep.maxRetries = 4;

async function fileReturnStep(input: ReturnWorkflowInput) {
  "use step";
  try {
    return await createReturn({
      orderId: input.orderId,
      items: input.items,
      reason: input.reason,
    });
  } catch (err) {
    rethrowForRetry(err);
  }
}
fileReturnStep.maxRetries = 4;

export async function returnWorkflow(
  input: ReturnWorkflowInput,
): Promise<ReturnWorkflowResult> {
  "use workflow";

  if (input.items.length === 0) {
    throw new FatalError("The order has no items to return.");
  }

  await notifyCustomerStep(input.orderId);
  const preauth = await preauthorizeRefundStep(input.orderId);
  const filed = await fileReturnStep(input);

  return {
    returnId: filed.id,
    orderId: filed.orderId,
    status: filed.status,
    refundAmount: filed.refundAmount,
    preauthorizedAmount: preauth.amount,
    currency: preauth.currency,
  };
}
