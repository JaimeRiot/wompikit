/**
 * Core types for @wompikit/checkout
 */

export interface CartItem {
  id: string;
  name: string;
  unitPrice: number;
  quantity: number;
  description?: string | undefined;
  imageUrl?: string | undefined;
  sku?: string | undefined;
  metadata?: Record<string, unknown> | undefined;
}

export type CouponType = "percentage" | "fixed";

export interface Coupon {
  code: string;
  type: CouponType;
  value: number;
  minOrderAmount?: number | undefined;
  maxDiscount?: number | undefined;
  description?: string | undefined;
}

export interface ShippingOption {
  id: string;
  name: string;
  amount: number;
  estimatedDays?: string | undefined;
  description?: string | undefined;
}

export interface CustomerInfo {
  name: string;
  email: string;
  phone?: string | undefined;
  address?: string | undefined;
  city?: string | undefined;
  department?: string | undefined;
  notes?: string | undefined;
}

export interface CheckoutSummaryData {
  subtotal: number;
  subtotalCents: number;
  discount: number;
  discountCents: number;
  shipping: number;
  shippingCents: number;
  tax: number;
  taxCents: number;
  total: number;
  totalCents: number;
  currency: string;
}

export type CheckoutSummaryType = CheckoutSummaryData;

export type CheckoutStep = "cart" | "shipping" | "payment" | "confirmation";
