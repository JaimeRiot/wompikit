import { toDecimal } from "@wompikit/core";
import { nanoid } from "nanoid";
import type { Invoice, InvoiceLineItem, InvoiceStatus } from "./types.js";

export interface CreateInvoiceOptions {
  customerId: string;
  subscriptionId?: string | undefined;
  correlativeNumber: string;
  lineItems: Array<Omit<InvoiceLineItem, "id"> & { id?: string | undefined }>;
  currency?: string | undefined;
  status?: InvoiceStatus | undefined;
  dueDate?: Date | string | undefined;
  paymentIntentId?: string | undefined;
}

/**
 * Formats a sequential correlative number into the standard format:
 * INV-YYYY-XXXXX (e.g. INV-2026-00042)
 */
export function formatCorrelativeNumber(sequence: number, year = new Date().getFullYear()): string {
  const padded = String(sequence).padStart(5, "0");
  return `INV-${year}-${padded}`;
}

/**
 * Creates a valid Invoice entity with exact integer cents arithmetic.
 */
export function createInvoice(options: CreateInvoiceOptions): Invoice {
  const now = new Date();
  const currency = options.currency ?? "USD";
  const status = options.status ?? "draft";
  const dueDate = options.dueDate ? new Date(options.dueDate).toISOString() : now.toISOString();

  let totalCents = 0;
  const processedItems: InvoiceLineItem[] = options.lineItems.map((item) => {
    const itemCents = item.amountCents ?? Math.round(item.amount * 100);
    const lineTotalCents = itemCents * item.quantity;
    totalCents += lineTotalCents;

    return {
      id: item.id ?? `li_${nanoid(12)}`,
      description: item.description,
      amount: toDecimal(itemCents),
      amountCents: itemCents,
      quantity: item.quantity,
      proration: item.proration,
      periodStart: item.periodStart,
      periodEnd: item.periodEnd,
    };
  });

  return {
    id: `inv_${nanoid(16)}`,
    customerId: options.customerId,
    subscriptionId: options.subscriptionId,
    correlativeNumber: options.correlativeNumber,
    amount: toDecimal(totalCents),
    amountCents: totalCents,
    currency,
    status,
    dueDate,
    lineItems: processedItems,
    paymentIntentId: options.paymentIntentId,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

/**
 * Marks an invoice as paid.
 */
export function markInvoiceAsPaid(invoice: Invoice, paymentIntentId?: string | undefined): Invoice {
  const now = new Date().toISOString();
  return {
    ...invoice,
    status: "paid",
    paidAt: now,
    paymentIntentId: paymentIntentId ?? invoice.paymentIntentId,
    updatedAt: now,
  };
}
