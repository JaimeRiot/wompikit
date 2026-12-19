import { act, renderHook } from "@testing-library/react";
import type React from "react";
import { describe, expect, it } from "vitest";
import type { CartItem, ShippingOption } from "../types.js";
import { CheckoutProvider, useWompiCheckout } from "./CheckoutContext.js";

describe("CheckoutContext", () => {
  const initialItems: CartItem[] = [{ id: "p1", name: "Producto 1", unitPrice: 10.0, quantity: 2 }];

  const shippingOptions: ShippingOption[] = [
    { id: "std", name: "Estándar", amount: 3.0 },
    { id: "express", name: "Express", amount: 6.0 },
  ];

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <CheckoutProvider initialItems={initialItems} shippingOptions={shippingOptions} taxRate={0.13}>
      {children}
    </CheckoutProvider>
  );

  it("initializes with initial items and smart default shipping", () => {
    const { result } = renderHook(() => useWompiCheckout(), { wrapper });

    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0]?.name).toBe("Producto 1");
    expect(result.current.selectedShipping?.id).toBe("std");
    expect(result.current.summary.subtotal).toBe(20.0);
    // 20 + 3 shipping + 2.60 tax (13% of 20 = 2.60) = 25.60
    expect(result.current.summary.total).toBe(25.6);
  });

  it("updates item quantity and removes item when quantity reaches 0", () => {
    const { result } = renderHook(() => useWompiCheckout(), { wrapper });

    act(() => {
      result.current.updateQuantity("p1", 5);
    });
    expect(result.current.items[0]?.quantity).toBe(5);
    expect(result.current.summary.subtotal).toBe(50.0);

    act(() => {
      result.current.updateQuantity("p1", 0);
    });
    expect(result.current.items).toHaveLength(0);
    expect(result.current.summary.subtotal).toBe(0);
  });

  it("applies and removes coupons", () => {
    const { result } = renderHook(() => useWompiCheckout(), { wrapper });

    act(() => {
      result.current.applyCoupon({
        code: "DESC10",
        type: "percentage",
        value: 10,
      });
    });

    expect(result.current.coupon?.code).toBe("DESC10");
    expect(result.current.summary.discount).toBe(2.0); // 10% of 20

    act(() => {
      result.current.removeCoupon();
    });
    expect(result.current.coupon).toBeNull();
    expect(result.current.summary.discount).toBe(0);
  });

  it("switches shipping options and recalculates total", () => {
    const { result } = renderHook(() => useWompiCheckout(), { wrapper });

    act(() => {
      result.current.selectShipping("express");
    });

    expect(result.current.selectedShipping?.id).toBe("express");
    expect(result.current.summary.shipping).toBe(6.0);
  });

  it("manages step navigation", () => {
    const { result } = renderHook(() => useWompiCheckout(), { wrapper });

    expect(result.current.step).toBe("shipping");

    act(() => {
      result.current.nextStep();
    });
    expect(result.current.step).toBe("payment");

    act(() => {
      result.current.prevStep();
    });
    expect(result.current.step).toBe("shipping");
  });
});
