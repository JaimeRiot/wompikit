"use client";

import { useState } from "react";
import { CheckCircleIcon, CreditCardIcon, LockIcon, ShieldKeyIcon } from "../../components/icons";

interface SavedCard {
  id: string;
  brand: "Visa" | "Mastercard";
  last4: string;
  holder: string;
  expires: string;
  createdAt: string;
  status: "Activa" | "Vencida";
}

const INITIAL_CARDS: SavedCard[] = [
  {
    id: "tok_sv_9f3a21",
    brand: "Visa",
    last4: "4242",
    holder: "Carlos Mendoza",
    expires: "12/2028",
    createdAt: "14 feb 2026",
    status: "Activa",
  },
  {
    id: "tok_sv_7c8e10",
    brand: "Mastercard",
    last4: "1881",
    holder: "Elena Vásquez",
    expires: "06/2027",
    createdAt: "02 mar 2026",
    status: "Activa",
  },
  {
    id: "tok_sv_2b5d44",
    brand: "Visa",
    last4: "9012",
    holder: "Roberto Morales",
    expires: "01/2026",
    createdAt: "18 ene 2026",
    status: "Vencida",
  },
];

export default function SavedCardsPage() {
  const [cards, setCards] = useState(INITIAL_CARDS);
  const [notice, setNotice] = useState<string | null>(null);

  const handleRemove = (card: SavedCard) => {
    setCards((prev) => prev.filter((item) => item.id !== card.id));
    setNotice(`Se eliminó la tarjeta terminada en ${card.last4} de la demostración.`);
  };

  const activeCards = cards.filter((card) => card.status === "Activa").length;

  return (
    <div className="page">
      <div className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Tarjetas guardadas</h1>
          <p className="page-subtitle">
            Tarjetas tokenizadas para cobros posteriores. Solo se muestran los últimos cuatro
            dígitos.
          </p>
        </div>
      </div>

      <div className="notice notice-warning">
        <LockIcon size={18} />
        <p>
          Demostración: las tarjetas son datos de ejemplo. Eliminar una tarjeta no afecta ningún
          cobro ni servicio real.
        </p>
      </div>

      {notice && (
        <output className="notice notice-success">
          <CheckCircleIcon size={18} />
          <p>{notice}</p>
        </output>
      )}

      <div className="grid-metrics">
        <div className="metric-card">
          <div className="metric-header">
            <span>Tarjetas activas</span>
            <CreditCardIcon size={18} style={{ color: "var(--color-primary)" }} />
          </div>
          <div className="metric-value">{activeCards}</div>
          <div className="metric-subtext">
            <span>de {cards.length} tarjetas registradas</span>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-header">
            <span>Uso previsto</span>
            <ShieldKeyIcon size={18} style={{ color: "var(--color-wompi)" }} />
          </div>
          <div className="metric-value">Cobros</div>
          <div className="metric-subtext">
            <span>cada cobro solicita el código de seguridad</span>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Tarjetas registradas</h2>
            <p className="card-subtitle">
              El token reemplaza los datos de la tarjeta. El comercio nunca guarda el número
              completo.
            </p>
          </div>
        </div>

        {cards.length === 0 ? (
          <p className="page-subtitle">
            No quedan tarjetas en la lista. Recarga la página para restaurar los datos de ejemplo.
          </p>
        ) : (
          <div className="table-wrapper">
            <table className="cloud-table responsive">
              <thead>
                <tr>
                  <th>Tarjeta</th>
                  <th>Titular</th>
                  <th>Vencimiento</th>
                  <th>Token</th>
                  <th>Registrada</th>
                  <th>Estado</th>
                  <th style={{ textAlign: "right" }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {cards.map((card) => (
                  <tr key={card.id}>
                    <td data-label="Tarjeta">
                      <div className="token-card-brand">
                        <CreditCardIcon size={16} />
                        <span>
                          {card.brand} •••• {card.last4}
                        </span>
                      </div>
                    </td>
                    <td data-label="Titular">{card.holder}</td>
                    <td data-label="Vencimiento">{card.expires}</td>
                    <td data-label="Token">
                      <span className="mono" style={{ color: "var(--color-primary)" }}>
                        {card.id}
                      </span>
                    </td>
                    <td data-label="Registrada" style={{ color: "var(--text-muted)" }}>
                      {card.createdAt}
                    </td>
                    <td data-label="Estado">
                      <span
                        className={`badge ${card.status === "Activa" ? "badge-success" : "badge-neutral"}`}
                      >
                        {card.status}
                      </span>
                    </td>
                    <td data-label="Acciones" style={{ textAlign: "right" }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleRemove(card)}
                        aria-label={`Eliminar tarjeta terminada en ${card.last4}`}
                      >
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card card-subtle">
        <div className="card-header">
          <div>
            <h2 className="card-title">Cómo funciona la tokenización</h2>
            <p className="card-subtitle">Tres pasos, sin guardar datos sensibles.</p>
          </div>
        </div>
        <ol className="step-list">
          <li>El comprador ingresa los datos de la tarjeta en un formulario seguro.</li>
          <li>Wompi devuelve un token y una versión enmascarada del número.</li>
          <li>
            El comercio usa el token para cobrar. El código de seguridad se solicita en cada cobro.
          </li>
        </ol>
        <p className="cell-sub" style={{ marginTop: "0.75rem" }}>
          Los cobros con tarjeta guardada no permiten suscripciones automáticas sin intervención del
          comprador. Para cobros recurrentes se usa un enlace de pago recurrente.
        </p>
      </div>
    </div>
  );
}
