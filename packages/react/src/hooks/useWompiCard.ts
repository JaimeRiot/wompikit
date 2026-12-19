import type { TokenizeCardOutput } from "@wompikit/types";
import { useCallback, useMemo, useState } from "react";
import { useWompiClient, useWompiContext } from "../context/WompiContext.js";
import { type CardBrandInfo, detectCardBrand } from "../utils/card-brands.js";
import {
  formatCardNumber,
  formatExpiry,
  sanitizeDigits,
  validateExpiry,
} from "../utils/formatters.js";
import { validateLuhn } from "../utils/luhn.js";

export interface CardState {
  cardNumber: string;
  expiry: string;
  cvv: string;
  holderName: string;
}

export interface UseWompiCardReturn {
  // Raw inputs
  cardNumber: string;
  expiry: string;
  cvv: string;
  holderName: string;

  // Formatted display values
  formattedCardNumber: string;
  formattedExpiry: string;

  // Network & brand info
  brand: CardBrandInfo;

  // Validation flags
  isLuhnValid: boolean;
  isExpiryValid: boolean;
  isCvvValid: boolean;
  isHolderValid: boolean;
  isValid: boolean;

  // Errors
  errors: {
    cardNumber?: string | undefined;
    expiry?: string | undefined;
    cvv?: string | undefined;
    holderName?: string | undefined;
  };

  // State setters
  setCardNumber: (value: string) => void;
  setExpiry: (value: string) => void;
  setCvv: (value: string) => void;
  setHolderName: (value: string) => void;
  reset: () => void;

  // Tokenization runner
  tokenize: () => Promise<TokenizeCardOutput>;
  isLoading: boolean;
  error: Error | null;
}

export function useWompiCard(): UseWompiCardReturn {
  const { locale } = useWompiContext();
  const client = useWompiClient();

  const [cardNumber, setCardNumberRaw] = useState("");
  const [expiry, setExpiryRaw] = useState("");
  const [cvv, setCvvRaw] = useState("");
  const [holderName, setHolderName] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const setCardNumber = useCallback((val: string) => {
    setCardNumberRaw(sanitizeDigits(val).slice(0, 19));
  }, []);

  const setExpiry = useCallback((val: string) => {
    setExpiryRaw(sanitizeDigits(val).slice(0, 4));
  }, []);

  const setCvv = useCallback((val: string) => {
    setCvvRaw(sanitizeDigits(val).slice(0, 4));
  }, []);

  const reset = useCallback(() => {
    setCardNumberRaw("");
    setExpiryRaw("");
    setCvvRaw("");
    setHolderName("");
    setError(null);
    setIsLoading(false);
  }, []);

  const brand = useMemo(() => detectCardBrand(cardNumber), [cardNumber]);

  const formattedCardNumber = useMemo(() => formatCardNumber(cardNumber), [cardNumber]);
  const formattedExpiry = useMemo(() => formatExpiry(expiry), [expiry]);

  const isLuhnValid = useMemo(() => validateLuhn(cardNumber), [cardNumber]);
  const { isValid: isExpiryValid, month, year } = useMemo(() => validateExpiry(expiry), [expiry]);
  const isCvvValid = useMemo(() => cvv.length >= brand.cvvLength, [cvv, brand.cvvLength]);
  const isHolderValid = useMemo(() => holderName.trim().length >= 3, [holderName]);

  const isValid = isLuhnValid && isExpiryValid && isCvvValid && isHolderValid;

  const errors = useMemo(() => {
    const errs: {
      cardNumber?: string | undefined;
      expiry?: string | undefined;
      cvv?: string | undefined;
      holderName?: string | undefined;
    } = {};

    if (cardNumber.length >= 13 && !isLuhnValid) {
      errs.cardNumber = locale === "es" ? "Revisa el número de tarjeta." : "Check the card number.";
    }

    if (expiry.length >= 4 && !isExpiryValid) {
      errs.expiry =
        locale === "es"
          ? "Revisa la fecha de vencimiento (MM/AA)."
          : "Check the expiration date (MM/YY).";
    }

    if (cvv.length > 0 && !isCvvValid) {
      errs.cvv =
        locale === "es"
          ? `El código CVV debe tener ${brand.cvvLength} dígitos.`
          : `The CVV must be ${brand.cvvLength} digits.`;
    }

    if (holderName.length > 0 && !isHolderValid) {
      errs.holderName =
        locale === "es"
          ? "Escribe el nombre como aparece en la tarjeta."
          : "Enter the name as it appears on the card.";
    }

    return errs;
  }, [
    cardNumber,
    expiry,
    cvv,
    holderName,
    isLuhnValid,
    isExpiryValid,
    isCvvValid,
    isHolderValid,
    brand,
    locale,
  ]);

  const tokenize = useCallback(async (): Promise<TokenizeCardOutput> => {
    if (!isValid || month === undefined || year === undefined) {
      throw new Error(
        locale === "es"
          ? "Completa los datos de la tarjeta para continuar."
          : "Complete the card details to continue."
      );
    }

    setIsLoading(true);
    setError(null);

    try {
      const token = await client.tokenization.create({
        numeroTarjeta: cardNumber,
        cvv,
        mesVencimiento: month,
        anioVencimiento: year,
      });
      return token;
    } catch (err: unknown) {
      const errorObj = err instanceof Error ? err : new Error(String(err));
      setError(errorObj);
      throw errorObj;
    } finally {
      setIsLoading(false);
    }
  }, [isValid, month, year, client, cardNumber, cvv, locale]);

  return {
    cardNumber,
    expiry,
    cvv,
    holderName,
    formattedCardNumber,
    formattedExpiry,
    brand,
    isLuhnValid,
    isExpiryValid,
    isCvvValid,
    isHolderValid,
    isValid,
    errors,
    setCardNumber,
    setExpiry,
    setCvv,
    setHolderName,
    reset,
    tokenize,
    isLoading,
    error,
  };
}
