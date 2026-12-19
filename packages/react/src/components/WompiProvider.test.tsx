import { render, renderHook } from "@testing-library/react";
import type React from "react";
import { describe, expect, it } from "vitest";
import { WompiProvider, useWompiClient, useWompiContext } from "../context/WompiContext.js";

describe("WompiProvider & Context", () => {
  it("throws error if useWompiContext is called outside WompiProvider", () => {
    expect(() => renderHook(() => useWompiContext())).toThrow(
      "useWompiContext must be used within a <WompiProvider>"
    );
  });

  it("provides client and regional settings within WompiProvider", () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <WompiProvider clientId="test_client" clientSecret="test_secret" region="sv" locale="es">
        {children}
      </WompiProvider>
    );

    const { result } = renderHook(() => useWompiContext(), { wrapper });

    expect(result.current.region).toBe("sv");
    expect(result.current.locale).toBe("es");
    expect(result.current.client).toBeDefined();
  });

  it("useWompiClient returns WompiClient instance", () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <WompiProvider clientId="test_client" clientSecret="test_secret">
        {children}
      </WompiProvider>
    );

    const { result } = renderHook(() => useWompiClient(), { wrapper });
    expect(result.current.paymentLinks).toBeDefined();
    expect(result.current.transactions).toBeDefined();
  });
});
