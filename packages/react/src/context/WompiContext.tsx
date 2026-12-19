import { WompiClient, type WompiRegion } from "@wompikit/core";
import React, { createContext, useContext, useMemo, type ReactNode } from "react";

export interface WompiContextValue {
  client: WompiClient;
  region: WompiRegion;
  locale: "es" | "en";
}

export interface WompiProviderProps {
  /**
   * Existing WompiClient instance. If provided, clientId and clientSecret are ignored.
   */
  client?: WompiClient;
  /**
   * Client ID from Wompi merchant portal.
   */
  clientId?: string;
  /**
   * Client Secret from Wompi merchant portal (server-side/client use).
   */
  clientSecret?: string;
  /**
   * Region (defaults to 'sv').
   */
  region?: WompiRegion;
  /**
   * Display language for form inputs and accessible labels (defaults to 'es').
   */
  locale?: "es" | "en";
  children: ReactNode;
}

const WompiContext = createContext<WompiContextValue | null>(null);

export function WompiProvider({
  client: providedClient,
  clientId,
  clientSecret,
  region = "sv",
  locale = "es",
  children,
}: WompiProviderProps) {
  const client = useMemo(() => {
    if (providedClient) {
      return providedClient;
    }
    return new WompiClient({
      clientId: clientId ?? "",
      clientSecret: clientSecret ?? "",
      region,
    });
  }, [providedClient, clientId, clientSecret, region]);

  const value = useMemo<WompiContextValue>(
    () => ({
      client,
      region,
      locale,
    }),
    [client, region, locale]
  );

  return <WompiContext.Provider value={value}>{children}</WompiContext.Provider>;
}

export function useWompiContext(): WompiContextValue {
  const context = useContext(WompiContext);
  if (!context) {
    throw new Error(
      "useWompiContext must be used within a <WompiProvider>. Wrap your component tree with <WompiProvider>."
    );
  }
  return context;
}

export function useWompiClient(): WompiClient {
  return useWompiContext().client;
}
