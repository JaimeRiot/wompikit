import { useEffect, useMemo, useRef } from "react";
import { useWompiContext } from "../context/WompiContext.js";

export interface WompiThreeDsChallengeProps {
  /**
   * The 3DS challenge authentication URL returned by Wompi.
   */
  challengeUrl: string;
  isOpen: boolean;
  onSuccess: () => void;
  onFailure?: ((reason: string) => void) | undefined;
  onClose: () => void;
  title?: string | undefined;
  /**
   * Origin allowed to deliver the `WOMPI_3DS_COMPLETE` bridge message.
   *
   * Defaults to the origin of `challengeUrl` (relative URLs resolve against
   * the current page, so a same-origin challenge defaults to the app origin).
   * Messages from any other origin, or from a window other than this
   * component's iframe, are ignored.
   */
  expectedOrigin?: string | undefined;
}

export function WompiThreeDsChallenge({
  challengeUrl,
  isOpen,
  onSuccess,
  onFailure,
  onClose,
  title,
  expectedOrigin,
}: WompiThreeDsChallengeProps) {
  const { locale } = useWompiContext();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const allowedOrigin = useMemo(() => {
    if (expectedOrigin) return expectedOrigin;
    if (typeof window === "undefined") return null;
    try {
      return new URL(challengeUrl, window.location.href).origin;
    } catch {
      return window.location.origin;
    }
  }, [challengeUrl, expectedOrigin]);

  useEffect(() => {
    if (!isOpen) return;

    const handleMessage = (event: MessageEvent) => {
      // Only trust messages coming from the expected ACS origin AND from the
      // challenge iframe itself. Anything else could be a forged 3DS success.
      if (allowedOrigin === null || event.origin !== allowedOrigin) return;
      if (event.source !== iframeRef.current?.contentWindow) return;

      // Listen for iframe communication or redirect bridge
      if (event.data?.type === "WOMPI_3DS_COMPLETE") {
        if (event.data?.success) {
          onSuccess();
        } else {
          onFailure?.(event.data?.reason ?? "3DS authentication failed");
        }
        onClose();
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [isOpen, allowedOrigin, onSuccess, onFailure, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const defaultTitle =
    title ??
    (locale === "es"
      ? "Verificación de seguridad bancaria (3D Secure)"
      : "Bank security verification (3D Secure)");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wompi-3ds-title"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        backgroundColor: "rgba(15, 23, 42, 0.65)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 99999,
        padding: "16px",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          backgroundColor: "var(--wk-surface, #ffffff)",
          color: "var(--wk-text, #0c1b33)",
          borderRadius: "12px",
          width: "100%",
          maxWidth: "480px",
          height: "min(600px, calc(100vh - 32px))",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid var(--wk-border, #d5dfed)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <h2
            id="wompi-3ds-title"
            style={{
              margin: 0,
              fontSize: "1rem",
              fontWeight: 600,
              color: "var(--wk-text, #0c1b33)",
            }}
          >
            {defaultTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={locale === "es" ? "Cerrar verificación" : "Close verification"}
            style={{
              background: "none",
              border: "none",
              width: "44px",
              height: "44px",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "8px",
              fontSize: "1.25rem",
              cursor: "pointer",
              color: "var(--wk-text-muted, #566a85)",
              flexShrink: 0,
            }}
          >
            ×
          </button>
        </div>

        {/* 3DS Challenge Iframe */}
        <iframe
          ref={iframeRef}
          src={challengeUrl}
          title={defaultTitle}
          style={{
            flex: 1,
            width: "100%",
            border: "none",
          }}
        />
      </div>
    </div>
  );
}
