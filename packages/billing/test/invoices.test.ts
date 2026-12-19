import { describe, expect, it } from "vitest";
import { createInvoice, formatCorrelativeNumber, markInvoiceAsPaid } from "../src/invoices.js";

describe("Billing Invoice Generator", () => {
  it("formats correlative number with 5 digits padded", () => {
    expect(formatCorrelativeNumber(1, 2026)).toBe("INV-2026-00001");
    expect(formatCorrelativeNumber(42, 2026)).toBe("INV-2026-00042");
    expect(formatCorrelativeNumber(99999, 2026)).toBe("INV-2026-99999");
  });

  it("calculates total amount in integer cents from multiple line items", () => {
    const invoice = createInvoice({
      customerId: "cus_123",
      correlativeNumber: "INV-2026-00001",
      lineItems: [
        {
          description: "SaaS Pro Plan",
          amount: 49.99,
          amountCents: 4999,
          quantity: 1,
        },
        {
          description: "Additional Seat",
          amount: 10.0,
          amountCents: 1000,
          quantity: 3,
        },
      ],
    });

    // 4999 * 1 + 1000 * 3 = 7999 cents ($79.99)
    expect(invoice.amountCents).toBe(7999);
    expect(invoice.amount).toBe(79.99);
    expect(invoice.status).toBe("draft");
    expect(invoice.lineItems).toHaveLength(2);
  });

  it("marks invoice as paid with timestamp and transaction reference", () => {
    const invoice = createInvoice({
      customerId: "cus_123",
      correlativeNumber: "INV-2026-00002",
      lineItems: [
        {
          description: "One-off charge",
          amount: 25.0,
          amountCents: 2500,
          quantity: 1,
        },
      ],
    });

    const paidInvoice = markInvoiceAsPaid(invoice, "txn_wompi_98765");
    expect(paidInvoice.status).toBe("paid");
    expect(paidInvoice.paymentIntentId).toBe("txn_wompi_98765");
    expect(paidInvoice.paidAt).toBeDefined();
  });
});
