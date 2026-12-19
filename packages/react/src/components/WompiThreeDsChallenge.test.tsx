import { render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { WompiProvider } from "../context/WompiContext.js";
import { WompiThreeDsChallenge } from "./WompiThreeDsChallenge.js";

const ACS_ORIGIN = "https://acs.bank.example";
const CHALLENGE_URL = `${ACS_ORIGIN}/challenge/abc123`;

function renderChallenge(props: { challengeUrl?: string; expectedOrigin?: string } = {}) {
  const onSuccess = vi.fn();
  const onFailure = vi.fn();
  const onClose = vi.fn();

  render(
    <WompiProvider clientId="test_client" clientSecret="test_secret">
      <WompiThreeDsChallenge
        challengeUrl={props.challengeUrl ?? CHALLENGE_URL}
        isOpen
        onSuccess={onSuccess}
        onFailure={onFailure}
        onClose={onClose}
        {...(props.expectedOrigin ? { expectedOrigin: props.expectedOrigin } : {})}
      />
    </WompiProvider>
  );

  const iframe = screen.getByTitle(/3D Secure/) as HTMLIFrameElement;
  return { onSuccess, onFailure, onClose, iframe };
}

function dispatchBridgeMessage(options: {
  origin: string;
  source: Window | null;
  data?: unknown;
}) {
  const event = new MessageEvent("message", {
    data: options.data ?? { type: "WOMPI_3DS_COMPLETE", success: true },
    origin: options.origin,
    source: options.source as MessageEventSource | null,
  });
  window.dispatchEvent(event);
}

describe("WompiThreeDsChallenge postMessage origin validation", () => {
  it("accepts a WOMPI_3DS_COMPLETE message from the challenge origin and iframe", () => {
    const { onSuccess, onFailure, onClose, iframe } = renderChallenge();

    dispatchBridgeMessage({ origin: ACS_ORIGIN, source: iframe.contentWindow });

    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onFailure).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ignores a forged success message coming from a foreign origin", () => {
    const { onSuccess, onFailure, onClose, iframe } = renderChallenge();

    dispatchBridgeMessage({
      origin: "https://evil.example",
      source: iframe.contentWindow,
      data: { type: "WOMPI_3DS_COMPLETE", success: true },
    });

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onFailure).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("ignores matching-origin messages that do not come from the challenge iframe", () => {
    const { onSuccess, onClose, iframe } = renderChallenge();

    // Message from the top window instead of the iframe.
    dispatchBridgeMessage({ origin: ACS_ORIGIN, source: window });
    // Message with no source at all.
    dispatchBridgeMessage({ origin: ACS_ORIGIN, source: null });

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(iframe.contentWindow).not.toBeNull();
  });

  it("honors the expectedOrigin prop for out-of-iframe redirect bridges", () => {
    const bridgeOrigin = "https://bridge.myapp.example";
    const { onSuccess, iframe } = renderChallenge({ expectedOrigin: bridgeOrigin });

    // The ACS origin is no longer trusted once expectedOrigin is provided.
    dispatchBridgeMessage({ origin: ACS_ORIGIN, source: iframe.contentWindow });
    expect(onSuccess).not.toHaveBeenCalled();

    dispatchBridgeMessage({ origin: bridgeOrigin, source: iframe.contentWindow });
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it("defaults to the app origin for relative challenge URLs", () => {
    const { onSuccess, iframe } = renderChallenge({ challengeUrl: "/3ds/challenge" });

    dispatchBridgeMessage({ origin: window.location.origin, source: iframe.contentWindow });

    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it("reports failures coming from the trusted iframe", () => {
    const { onSuccess, onFailure, onClose, iframe } = renderChallenge();

    dispatchBridgeMessage({
      origin: ACS_ORIGIN,
      source: iframe.contentWindow,
      data: { type: "WOMPI_3DS_COMPLETE", success: false, reason: "OTP incorrecto" },
    });

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onFailure).toHaveBeenCalledWith("OTP incorrecto");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
