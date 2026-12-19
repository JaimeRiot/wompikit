import type {
  CreatePaymentLinkInput,
  CreatePaymentLinkOutput,
  PaymentLinkOutput,
} from "@wompikit/types";
import { useCallback, useEffect, useState } from "react";
import { useWompiClient } from "../context/WompiContext.js";

export interface UsePaymentLinkOptions {
  /**
   * Optional initial Payment Link ID to fetch immediately on mount.
   */
  idEnlace?: string | undefined;
}

export interface UsePaymentLinkReturn {
  link: PaymentLinkOutput | null;
  isLoading: boolean;
  error: Error | null;
  /**
   * Creates a link. The API returns only the created link's identifiers and
   * URLs (`CreatePaymentLinkOutput`), not the full link, so `link` is not
   * updated here; call `fetchLink()` with the returned `idEnlace` if needed.
   */
  createLink: (input: CreatePaymentLinkInput) => Promise<CreatePaymentLinkOutput>;
  fetchLink: (id: string) => Promise<PaymentLinkOutput>;
}

export function usePaymentLink(options?: UsePaymentLinkOptions): UsePaymentLinkReturn {
  const client = useWompiClient();
  const [link, setLink] = useState<PaymentLinkOutput | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchLink = useCallback(
    async (id: string): Promise<PaymentLinkOutput> => {
      setIsLoading(true);
      setError(null);
      try {
        const result = await client.paymentLinks.get(id);
        setLink(result);
        return result;
      } catch (err: unknown) {
        const errorObj = err instanceof Error ? err : new Error(String(err));
        setError(errorObj);
        throw errorObj;
      } finally {
        setIsLoading(false);
      }
    },
    [client]
  );

  const createLink = useCallback(
    async (input: CreatePaymentLinkInput): Promise<CreatePaymentLinkOutput> => {
      setIsLoading(true);
      setError(null);
      try {
        return await client.paymentLinks.create(input);
      } catch (err: unknown) {
        const errorObj = err instanceof Error ? err : new Error(String(err));
        setError(errorObj);
        throw errorObj;
      } finally {
        setIsLoading(false);
      }
    },
    [client]
  );

  useEffect(() => {
    if (options?.idEnlace) {
      void fetchLink(options.idEnlace);
    }
  }, [options?.idEnlace, fetchLink]);

  return {
    link,
    isLoading,
    error,
    createLink,
    fetchLink,
  };
}
