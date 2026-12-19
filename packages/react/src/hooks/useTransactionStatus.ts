import type { TransactionDetail, TransactionResult } from "@wompikit/types";
import { useCallback, useEffect, useRef, useState } from "react";
import { useWompiClient } from "../context/WompiContext.js";
import { normalizeResultadoTransaccion } from "../utils/transaction-status.js";

export interface UseTransactionStatusOptions {
  idTransaccion?: string | undefined;
  /**
   * If set to a number > 0, polls every X ms until a final state is reached.
   */
  pollIntervalMs?: number | undefined;
  onSuccess?: ((tx: TransactionDetail) => void) | undefined;
  onDecline?: ((tx: TransactionDetail) => void) | undefined;
}

export interface UseTransactionStatusReturn {
  transaction: TransactionDetail | null;
  status: TransactionResult | null;
  isApproved: boolean;
  isDeclined: boolean;
  isPending: boolean;
  isLoading: boolean;
  error: Error | null;
  refetch: () => Promise<TransactionDetail>;
}

const FINAL_STATUSES: TransactionResult[] = ["ExitosaAprobada", "ExitosaDeclinada", "Fallida"];

export function useTransactionStatus(
  options?: UseTransactionStatusOptions
): UseTransactionStatusReturn {
  const client = useWompiClient();
  const [transaction, setTransaction] = useState<TransactionDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const idTransaccion = options?.idTransaccion;
  const pollIntervalMs = options?.pollIntervalMs;

  const refetch = useCallback(async (): Promise<TransactionDetail> => {
    if (!idTransaccion) {
      throw new Error("No idTransaccion provided to useTransactionStatus");
    }

    setIsLoading(true);
    setError(null);

    try {
      const result = await client.transactions.get(idTransaccion);
      setTransaction(result);

      const status = normalizeResultadoTransaccion(result.resultadoTransaccion);
      if (status === "ExitosaAprobada") {
        optionsRef.current?.onSuccess?.(result);
      } else if (status === "ExitosaDeclinada" || status === "Fallida") {
        optionsRef.current?.onDecline?.(result);
      }

      return result;
    } catch (err: unknown) {
      const errorObj = err instanceof Error ? err : new Error(String(err));
      setError(errorObj);
      throw errorObj;
    } finally {
      setIsLoading(false);
    }
  }, [client, idTransaccion]);

  useEffect(() => {
    if (!idTransaccion) return;

    void refetch();

    if (!pollIntervalMs || pollIntervalMs <= 0) return;

    const interval = setInterval(async () => {
      try {
        const tx = await client.transactions.get(idTransaccion);
        setTransaction(tx);
        const status = normalizeResultadoTransaccion(tx.resultadoTransaccion);
        if (FINAL_STATUSES.includes(status)) {
          clearInterval(interval);
          if (status === "ExitosaAprobada") {
            optionsRef.current?.onSuccess?.(tx);
          } else if (status === "ExitosaDeclinada" || status === "Fallida") {
            optionsRef.current?.onDecline?.(tx);
          }
        }
      } catch (err: unknown) {
        clearInterval(interval);
      }
    }, pollIntervalMs);

    return () => clearInterval(interval);
  }, [idTransaccion, pollIntervalMs, client, refetch]);

  const status = transaction
    ? normalizeResultadoTransaccion(transaction.resultadoTransaccion)
    : null;
  const isApproved = status === "ExitosaAprobada";
  const isDeclined = status === "ExitosaDeclinada" || status === "Fallida";
  const isPending = status === "Pendiente";

  return {
    transaction,
    status,
    isApproved,
    isDeclined,
    isPending,
    isLoading,
    error,
    refetch,
  };
}
