import type React from "react";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type {
  CartItem,
  CheckoutStep,
  CheckoutSummaryData,
  Coupon,
  CustomerInfo,
  ShippingOption,
} from "../types.js";
import { calculateCheckoutSummary } from "../utils/calculator.js";

export interface CheckoutContextValue {
  items: CartItem[];
  addItem: (item: CartItem) => void;
  removeItem: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  clearCart: () => void;
  coupon: Coupon | null;
  couponError: string | null;
  applyCoupon: (coupon: Coupon) => boolean;
  removeCoupon: () => void;
  shippingOptions: ShippingOption[];
  selectedShipping: ShippingOption | null;
  selectShipping: (optionId: string) => void;
  taxRate: number;
  customerInfo: CustomerInfo;
  updateCustomerInfo: (partial: Partial<CustomerInfo>) => void;
  step: CheckoutStep;
  setStep: (step: CheckoutStep) => void;
  nextStep: () => void;
  prevStep: () => void;
  summary: CheckoutSummaryData;
  isProcessing: boolean;
  setIsProcessing: (processing: boolean) => void;
}

const CheckoutContext = createContext<CheckoutContextValue | null>(null);

export interface CheckoutProviderProps {
  initialItems?: CartItem[] | undefined;
  shippingOptions?: ShippingOption[] | undefined;
  taxRate?: number | undefined;
  currency?: string | undefined;
  initialCustomerInfo?: Partial<CustomerInfo> | undefined;
  children: React.ReactNode;
}

export function CheckoutProvider({
  initialItems = [],
  shippingOptions = [],
  taxRate = 0,
  currency = "USD",
  initialCustomerInfo = {},
  children,
}: CheckoutProviderProps) {
  const [items, setItems] = useState<CartItem[]>(initialItems);
  const [coupon, setCoupon] = useState<Coupon | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [selectedShippingId, setSelectedShippingId] = useState<string | null>(
    shippingOptions[0]?.id ?? null
  );
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo>({
    name: initialCustomerInfo.name ?? "",
    email: initialCustomerInfo.email ?? "",
    phone: initialCustomerInfo.phone ?? "",
    address: initialCustomerInfo.address ?? "",
    city: initialCustomerInfo.city ?? "",
    department: initialCustomerInfo.department ?? "San Salvador",
    notes: initialCustomerInfo.notes ?? "",
  });
  const [step, setStep] = useState<CheckoutStep>("shipping");
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const addItem = useCallback((item: CartItem) => {
    setItems((prev) => {
      const existing = prev.find((i) => i.id === item.id);
      if (existing) {
        return prev.map((i) =>
          i.id === item.id ? { ...i, quantity: i.quantity + item.quantity } : i
        );
      }
      return [...prev, item];
    });
  }, []);

  const removeItem = useCallback((itemId: string) => {
    setItems((prev) => prev.filter((i) => i.id !== itemId));
  }, []);

  const updateQuantity = useCallback((itemId: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.id !== itemId));
    } else {
      setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, quantity } : i)));
    }
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const selectedShipping = useMemo(() => {
    return shippingOptions.find((opt) => opt.id === selectedShippingId) ?? null;
  }, [shippingOptions, selectedShippingId]);

  const selectShipping = useCallback((optionId: string) => {
    setSelectedShippingId(optionId);
  }, []);

  const updateCustomerInfo = useCallback((partial: Partial<CustomerInfo>) => {
    setCustomerInfo((prev) => ({ ...prev, ...partial }));
  }, []);

  // Recalculate summary dynamically
  const summary = useMemo(() => {
    return calculateCheckoutSummary({
      items,
      coupon,
      shipping: selectedShipping,
      taxRate,
      currency,
    });
  }, [items, coupon, selectedShipping, taxRate, currency]);

  const applyCoupon = useCallback(
    (newCoupon: Coupon): boolean => {
      if (newCoupon.minOrderAmount && summary.subtotal < newCoupon.minOrderAmount) {
        setCouponError(
          `Este cupón requiere una compra mínima de $${newCoupon.minOrderAmount.toFixed(2)}.`
        );
        return false;
      }
      setCoupon(newCoupon);
      setCouponError(null);
      return true;
    },
    [summary.subtotal]
  );

  const removeCoupon = useCallback(() => {
    setCoupon(null);
    setCouponError(null);
  }, []);

  const nextStep = useCallback(() => {
    setStep((current) => {
      if (current === "cart") return "shipping";
      if (current === "shipping") return "payment";
      if (current === "payment") return "confirmation";
      return current;
    });
  }, []);

  const prevStep = useCallback(() => {
    setStep((current) => {
      if (current === "confirmation") return "payment";
      if (current === "payment") return "shipping";
      if (current === "shipping") return "cart";
      return current;
    });
  }, []);

  const value = useMemo<CheckoutContextValue>(
    () => ({
      items,
      addItem,
      removeItem,
      updateQuantity,
      clearCart,
      coupon,
      couponError,
      applyCoupon,
      removeCoupon,
      shippingOptions,
      selectedShipping,
      selectShipping,
      taxRate,
      customerInfo,
      updateCustomerInfo,
      step,
      setStep,
      nextStep,
      prevStep,
      summary,
      isProcessing,
      setIsProcessing,
    }),
    [
      items,
      addItem,
      removeItem,
      updateQuantity,
      clearCart,
      coupon,
      couponError,
      applyCoupon,
      removeCoupon,
      shippingOptions,
      selectedShipping,
      selectShipping,
      taxRate,
      customerInfo,
      updateCustomerInfo,
      step,
      nextStep,
      prevStep,
      summary,
      isProcessing,
    ]
  );

  return <CheckoutContext.Provider value={value}>{children}</CheckoutContext.Provider>;
}

export function useWompiCheckout(): CheckoutContextValue {
  const context = useContext(CheckoutContext);
  if (!context) {
    throw new Error("useWompiCheckout must be used within a <CheckoutProvider>");
  }
  return context;
}
