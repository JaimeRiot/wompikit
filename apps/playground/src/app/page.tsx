"use client";

import type { KeyboardEvent } from "react";
import { useState } from "react";
import { CheckoutTab } from "../components/CheckoutTab";
import { LinkIcon, LockIcon, SendIcon, ShieldIcon, ShoppingBagIcon } from "../components/icons";
import { PaymentLinksTab } from "../components/PaymentLinksTab";
import { ThreeDsTab } from "../components/ThreeDsTab";
import { TokenizationTab } from "../components/TokenizationTab";
import { WebhooksTab } from "../components/WebhooksTab";

const TABS = [
  { key: "checkout", label: "Pago guiado", icon: ShoppingBagIcon },
  { key: "links", label: "Enlaces de pago", icon: LinkIcon },
  { key: "tokenization", label: "Tokenización", icon: LockIcon },
  { key: "webhooks", label: "Notificaciones", icon: SendIcon },
  { key: "threeds", label: "3D Secure", icon: ShieldIcon },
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
    <div className="tabs-container">
      <div className="hero">
        <h1 className="hero-title">Playground de WompiKit</h1>
        <p className="hero-subtitle">
          Prueba los componentes de WompiKit. El pago guiado y la tokenización usan datos de
          ejemplo; los enlaces de pago usan la API real si hay credenciales configuradas.
        </p>
      </div>

      <div className="tab-buttons" role="tablist" aria-label="Secciones del playground">
        {TABS.map((tab, index) => {
          const Icon = tab.icon;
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
              className="tab-btn"
              onClick={() => setActiveTab(tab.key)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              <Icon size={17} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <section
        id={`panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`tab-${activeTab}`}
        className="panel"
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
