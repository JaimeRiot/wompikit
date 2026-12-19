"use client";

import type { WompiRegion } from "@wompikit/types";
import type React from "react";
import { createContext, useContext, useEffect, useState } from "react";

export interface CloudContextType {
  region: WompiRegion;
  setRegion: (region: WompiRegion) => void;
  environment: "live" | "test";
  setEnvironment: (env: "live" | "test") => void;
  orgName: string;
  formatMoney: (cents: number, regionOverride?: WompiRegion) => string;
  getCurrencySymbol: (reg?: WompiRegion) => string;
}

const CloudContext = createContext<CloudContextType | null>(null);

export function CloudProvider({ children }: { children: React.ReactNode }) {
  const [region, setRegion] = useState<WompiRegion>("sv");
  const [environment, setEnvironment] = useState<"live" | "test">("live");
  const orgName = "Acme Central America S.A.";

  const getCurrencySymbol = (reg = region) => {
    switch (reg) {
      case "gt":
        return "Q";
      case "pa":
        return "B/.";
      default:
        return "$";
    }
  };

  const formatMoney = (cents: number, reg = region) => {
    const formatted = (cents / 100).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const sym = getCurrencySymbol(reg);
    const code = reg === "gt" ? "GTQ" : "USD";
    return `${sym}${formatted} ${code}`;
  };

  return (
    <CloudContext.Provider
      value={{
        region,
        setRegion,
        environment,
        setEnvironment,
        orgName,
        formatMoney,
        getCurrencySymbol,
      }}
    >
      {children}
    </CloudContext.Provider>
  );
}

export function useCloud() {
  const ctx = useContext(CloudContext);
  if (!ctx) {
    throw new Error("useCloud must be used within a CloudProvider");
  }
  return ctx;
}
