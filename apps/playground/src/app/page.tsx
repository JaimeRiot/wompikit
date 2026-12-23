"use client";

import type { KeyboardEvent } from "react";
import { useState } from "react";
import { CheckoutTab } from "../components/CheckoutTab";
import { FlaskIcon } from "../components/icons";
import { PaymentLinksTab } from "../components/PaymentLinksTab";
import { ThreeDsTab } from "../components/ThreeDsTab";
import { TokenizationTab } from "../components/TokenizationTab";
import { WebhooksTab } from "../components/WebhooksTab";

const TABS = [
  { key: "checkout", label: "Pago guiado" },
  { key: "links", label: "Enlaces de pago" },
  { key: "tokenization", label: "Tokenización" },
  { key: "webhooks", label: "Notificaciones" },
  { key: "threeds", label: "3D Secure" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default function PlaygroundPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("checkout");

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % TABS.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + TABS.length) % TABS.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = TABS.length - 1;
    if (nextIndex === null) return;

    event.preventDefault();
    const nextTab = TABS[nextIndex];
    setActiveTab(nextTab.key);
    document.getElementById(`tab-${nextTab.key}`)?.focus();
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Playground</h1>
          <p className="page-desc">
            Prueba los componentes de WompiKit con datos de ejemplo. Ningún pago mueve dinero real.
          </p>
        </div>
        <span className="sim-chip">
          <FlaskIcon size={14} />
          Datos de ejemplo
        </span>
      </div>

      <div className="tabs" role="tablist" aria-label="Secciones del playground">
        {TABS.map((tab, index) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              id={`tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`panel-${tab.key}`}
              tabIndex={selected ? 0 : -1}
              className="tab"
              onClick={() => setActiveTab(tab.key)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <section
        id={`panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`tab-${activeTab}`}
        className="tab-panel"
      >
        {activeTab === "checkout" && <CheckoutTab />}
        {activeTab === "links" && <PaymentLinksTab />}
        {activeTab === "tokenization" && <TokenizationTab />}
        {activeTab === "webhooks" && <WebhooksTab />}
        {activeTab === "threeds" && <ThreeDsTab />}
      </section>
    </div>
  );
}
