"use client";

import type React from "react";
import { useState } from "react";
import { CopyIcon, DownloadIcon, PlusIcon, QrCodeIcon, Share2Icon } from "../../components/icons";
import { useCloud } from "../../context/CloudContext";

interface PaymentLinkItem {
  id: string;
  name: string;
  amountCents: number;
  slug: string;
  status: "Activo" | "Pagado" | "Expirado";
  clicks: number;
  paidCount: number;
  createdAt: string;
}

const INITIAL_LINKS: PaymentLinkItem[] = [
  {
    id: "pl_98314",
    name: "Licencia anual Cloud",
    amountCents: 12000,
    slug: "https://pagos.wompi.sv/l/licencia-anual-98314",
    status: "Activo",
    clicks: 42,
    paidCount: 14,
    createdAt: "15 mar 2026",
  },
  {
    id: "pl_98290",
    name: "Consultoría técnica (paquete de 5 horas)",
    amountCents: 25000,
    slug: "https://pagos.wompi.sv/l/consultoria-5h-98290",
    status: "Activo",
    clicks: 18,
    paidCount: 5,
    createdAt: "12 mar 2026",
  },
  {
    id: "pl_97110",
    name: "Taller de facturación electrónica",
    amountCents: 4500,
    slug: "https://pagos.wompi.sv/l/taller-dte-97110",
    status: "Expirado",
    clicks: 120,
    paidCount: 38,
    createdAt: "01 mar 2026",
  },
];

export default function PaymentLinksPage() {
  const { formatMoney, getCurrencySymbol } = useCloud();

  const [productName, setProductName] = useState("Licencia anual Cloud");
  const [productDescription, setProductDescription] = useState(
    "Acceso completo a la plataforma para empresas."
  );
  const [amount, setAmount] = useState("120.00");
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [showQrModal, setShowQrModal] = useState<PaymentLinkItem | null>(null);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [qrNotice, setQrNotice] = useState<string | null>(null);
  const [links, setLinks] = useState<PaymentLinkItem[]>(INITIAL_LINKS);

  const handleCreateLink = (e: React.FormEvent) => {
    e.preventDefault();
    const cents = Math.round(Number.parseFloat(amount || "0") * 100);
    if (!productName.trim() || !Number.isFinite(cents) || cents <= 0) {
      setNotice("Revisa el nombre y el monto antes de generar el enlace.");
      return;
    }
    const newId = `pl_${Math.floor(10000 + Math.random() * 90000)}`;
    const slugName = productName
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const newLink: PaymentLinkItem = {
      id: newId,
      name: productName.trim(),
      amountCents: cents,
      slug: `https://pagos.wompi.sv/l/${slugName || "enlace"}-${newId}`,
      status: "Activo",
      clicks: 0,
      paidCount: 0,
      createdAt: "Hoy",
    };
    setLinks((prev) => [newLink, ...prev]);
    setNotice(
      `Enlace de pago creado en la demostración (vigencia: ${expiresInDays || "sin vencimiento"} días).`
    );
  };

  const handleCopy = async (url: string, id: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(id);
      setTimeout(() => setCopiedLink(null), 2500);
    } catch {
      setNotice("No se pudo copiar el enlace. Selecciónalo y cópialo manualmente.");
    }
  };

  const handleWhatsApp = (link: PaymentLinkItem) => {
    const text = encodeURIComponent(
      `Hola, puede pagar "${link.name}" por ${formatMoney(link.amountCents)} con este enlace de Wompi: ${link.slug}`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="page">
      <div className="page-header">
        <div className="page-heading">
          <h1 className="page-title">Enlaces de pago</h1>
          <p className="page-subtitle">
            Crea enlaces para cobrar con tarjeta, transferencia bancaria o billetera móvil.
          </p>
        </div>
      </div>

      {notice && (
        <output className="notice notice-success">
          <p>{notice}</p>
        </output>
      )}

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Nuevo enlace de pago</h2>
              <p className="card-subtitle">Define los datos que verá el comprador.</p>
            </div>
            <span className="badge badge-neutral">Valores sugeridos</span>
          </div>

          <form
            onSubmit={handleCreateLink}
            style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}
          >
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="link-product-name">
                Nombre del producto o servicio
              </label>
              <input
                id="link-product-name"
                type="text"
                className="form-input"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="link-description">
                Descripción (opcional)
              </label>
              <textarea
                id="link-description"
                className="form-textarea"
                rows={2}
                value={productDescription}
                onChange={(e) => setProductDescription(e.target.value)}
              />
            </div>

            <div className="form-row">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="link-amount">
                  Monto ({getCurrencySymbol()})
                </label>
                <input
                  id="link-amount"
                  type="number"
                  step="0.01"
                  min="0.50"
                  className="form-input"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="link-expiration">
                  Vigencia
                </label>
                <select
                  id="link-expiration"
                  className="form-select"
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(Number(e.target.value))}
                >
                  <option value={1}>24 horas</option>
                  <option value={3}>3 días</option>
                  <option value={7}>7 días (recomendado)</option>
                  <option value={30}>30 días</option>
                  <option value={0}>Sin vencimiento</option>
                </select>
              </div>
            </div>

            <button type="submit" className="btn btn-wompi" style={{ marginTop: "0.25rem" }}>
              <PlusIcon size={16} />
              <span>Generar enlace de pago</span>
            </button>
          </form>
        </div>

        <div
          className="card card-subtle"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <p className="cell-sub" style={{ fontWeight: 600, marginBottom: "1rem" }}>
            Vista previa del comprador
          </p>

          <div
            style={{
              width: "100%",
              maxWidth: "280px",
              backgroundColor: "#ffffff",
              color: "#0e2233",
              borderRadius: "20px",
              boxShadow: "0 12px 30px rgba(14, 34, 51, 0.14)",
              border: "1px solid var(--border-color)",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              style={{
                backgroundColor: "#102a83",
                color: "#ffffff",
                padding: "1rem",
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: "0.7rem", opacity: 0.85 }}>Pago con Wompi</div>
              <div style={{ fontSize: "0.95rem", fontWeight: 700 }}>Acme Central America</div>
            </div>

            <div
              style={{
                padding: "1.25rem",
                display: "flex",
                flexDirection: "column",
                gap: "0.75rem",
              }}
            >
              <div>
                <div style={{ fontSize: "0.72rem", color: "#5d7180" }}>Producto</div>
                <div style={{ fontSize: "0.95rem", fontWeight: 700 }}>
                  {productName || "Nombre del producto"}
                </div>
                <div style={{ fontSize: "0.74rem", color: "#5d7180", marginTop: "2px" }}>
                  {productDescription}
                </div>
              </div>

              <div
                style={{
                  borderTop: "1px dashed #cbd5e1",
                  paddingTop: "0.75rem",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  gap: "0.5rem",
                }}
              >
                <span style={{ fontSize: "0.8rem", color: "#5d7180" }}>Total a pagar</span>
                <span style={{ fontSize: "1.25rem", fontWeight: 800, color: "#102a83" }}>
                  {getCurrencySymbol()}
                  {Number.parseFloat(amount || "0").toFixed(2)}
                </span>
              </div>

              <div
                style={{
                  backgroundColor: "#00d084",
                  color: "#062b20",
                  padding: "0.65rem",
                  borderRadius: "8px",
                  textAlign: "center",
                  fontWeight: 700,
                  fontSize: "0.85rem",
                }}
              >
                Pagar con Wompi
              </div>

              <div style={{ fontSize: "0.68rem", color: "#5d7180", textAlign: "center" }}>
                Pago protegido con Wompi
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Enlaces generados</h2>
            <p className="card-subtitle">Visitas, cobros completados y código QR.</p>
          </div>
        </div>

        <div className="table-wrapper">
          <table className="cloud-table responsive">
            <thead>
              <tr>
                <th>Producto</th>
                <th>Monto</th>
                <th>Visitas</th>
                <th>Cobros</th>
                <th>Estado</th>
                <th>Fecha</th>
                <th style={{ textAlign: "right" }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {links.map((link) => (
                <tr key={link.id}>
                  <td data-label="Producto">
                    <div style={{ fontWeight: 600 }}>{link.name}</div>
                    <div
                      className="mono"
                      style={{ color: "var(--color-primary)", wordBreak: "break-all" }}
                    >
                      {link.slug}
                    </div>
                  </td>
                  <td data-label="Monto" style={{ fontWeight: 700 }}>
                    {formatMoney(link.amountCents)}
                  </td>
                  <td data-label="Visitas">{link.clicks}</td>
                  <td data-label="Cobros" style={{ color: "var(--color-wompi)", fontWeight: 650 }}>
                    {link.paidCount}
                  </td>
                  <td data-label="Estado">
                    <span
                      className={`badge ${
                        link.status === "Activo"
                          ? "badge-success"
                          : link.status === "Pagado"
                            ? "badge-neutral"
                            : "badge-warning"
                      }`}
                    >
                      {link.status}
                    </span>
                  </td>
                  <td data-label="Fecha" style={{ color: "var(--text-muted)" }}>
                    {link.createdAt}
                  </td>
                  <td data-label="Acciones" style={{ textAlign: "right" }}>
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        justifyContent: "flex-end",
                        gap: "0.4rem",
                      }}
                    >
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleCopy(link.slug, link.id)}
                        aria-label={`Copiar enlace de ${link.name}`}
                      >
                        <CopyIcon size={14} />
                        <span>{copiedLink === link.id ? "Copiado" : "Copiar"}</span>
                      </button>

                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleWhatsApp(link)}
                        aria-label={`Compartir ${link.name} por WhatsApp`}
                      >
                        <Share2Icon size={14} />
                        <span>WhatsApp</span>
                      </button>

                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setQrNotice(null);
                          setShowQrModal(link);
                        }}
                        aria-label={`Ver código QR de ${link.name}`}
                      >
                        <QrCodeIcon size={14} />
                        <span>QR</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showQrModal && (
        <dialog
          open
          className="modal-backdrop"
          aria-label={`Código QR de ${showQrModal.name}`}
          onClick={(e) => {
            // Only close when the backdrop itself is clicked, not the card inside it.
            if (e.target === e.currentTarget) setShowQrModal(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setShowQrModal(null);
          }}
        >
          <div className="modal-card" style={{ maxWidth: "380px", textAlign: "center" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "0.75rem",
                marginBottom: "1rem",
              }}
            >
              <h3 style={{ fontSize: "1.1rem", fontWeight: 700 }}>Código QR de cobro</h3>
              <button
                type="button"
                onClick={() => setShowQrModal(null)}
                className="icon-button"
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>

            <div
              style={{
                backgroundColor: "#ffffff",
                padding: "1.25rem",
                borderRadius: "12px",
                border: "1px solid var(--border-color)",
                display: "inline-block",
                margin: "0.5rem 0 1rem",
              }}
            >
              <svg
                width="180"
                height="180"
                viewBox="0 0 180 180"
                fill="none"
                role="img"
                aria-label="Código QR de ejemplo"
              >
                <title>Código QR de ejemplo</title>
                <rect width="180" height="180" fill="white" />
                <rect x="20" y="20" width="40" height="40" stroke="#0e2233" strokeWidth="8" />
                <rect x="32" y="32" width="16" height="16" fill="#0e2233" />
                <rect x="120" y="20" width="40" height="40" stroke="#0e2233" strokeWidth="8" />
                <rect x="132" y="32" width="16" height="16" fill="#0e2233" />
                <rect x="20" y="120" width="40" height="40" stroke="#0e2233" strokeWidth="8" />
                <rect x="32" y="132" width="16" height="16" fill="#0e2233" />
                <rect x="80" y="20" width="15" height="40" fill="#0e2233" />
                <rect x="20" y="80" width="40" height="15" fill="#0e2233" />
                <rect x="80" y="80" width="20" height="20" fill="#102a83" />
                <rect x="120" y="80" width="40" height="20" fill="#0e2233" />
                <rect x="80" y="120" width="25" height="40" fill="#0e2233" />
                <rect x="125" y="120" width="35" height="40" fill="#0e2233" />
              </svg>
            </div>

            <p className="cell-sub" style={{ marginBottom: "1rem" }}>
              Escanea el código con cualquier cámara o aplicación bancaria para abrir el enlace de
              pago.
            </p>

            {qrNotice && (
              <output
                className="notice notice-info"
                style={{ marginBottom: "1rem", textAlign: "left" }}
              >
                {qrNotice}
              </output>
            )}

            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                setQrNotice(
                  "Demostración: la descarga del código QR no está disponible en este panel."
                )
              }
            >
              <DownloadIcon size={14} />
              <span>Descargar QR</span>
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
