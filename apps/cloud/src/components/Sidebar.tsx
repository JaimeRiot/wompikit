"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCloud } from "../context/CloudContext";
import {
  CreditCardIcon,
  FileCheckIcon,
  GlobeIcon,
  HomeIcon,
  LinkIcon,
  RepeatIcon,
  ShieldKeyIcon,
  XIcon,
} from "./icons";

const LINKS = [
  { href: "/", label: "Resumen", icon: HomeIcon, group: "operacion" },
  { href: "/links", label: "Enlaces de pago", icon: LinkIcon, group: "operacion" },
  { href: "/transactions", label: "Transacciones", icon: CreditCardIcon, group: "operacion" },
  { href: "/cards", label: "Tarjetas guardadas", icon: CreditCardIcon, group: "operacion" },
  { href: "/subscriptions", label: "Suscripciones", icon: RepeatIcon, group: "operacion" },
  { href: "/reconciliation", label: "Conciliación", icon: FileCheckIcon, group: "operacion" },
  { href: "/credentials", label: "Credenciales", icon: ShieldKeyIcon, group: "configuracion" },
] as const;

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { orgName } = useCloud();

  const renderLinks = (group: "operacion" | "configuracion") =>
    LINKS.filter((item) => item.group === group).map((item) => {
      const Icon = item.icon;
      const isActive = pathname === item.href;
      return (
        <Link
          key={item.href}
          href={item.href}
          className={`nav-link ${isActive ? "active" : ""}`}
          aria-current={isActive ? "page" : undefined}
          onClick={onClose}
        >
          <Icon size={18} />
          <span>{item.label}</span>
        </Link>
      );
    });

  return (
    <aside className={`cloud-sidebar ${open ? "is-open" : ""}`} aria-label="Navegación principal">
      <div className="sidebar-brand">
        <div className="brand-icon">W</div>
        <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span className="brand-title">WompiKit</span>
            <span className="brand-badge">Cloud</span>
          </div>
          <span className="org-name">{orgName}</span>
        </div>
        <button type="button" className="sidebar-close" onClick={onClose} aria-label="Cerrar menú">
          <XIcon size={18} />
        </button>
      </div>

      <nav className="sidebar-nav">
        <span className="nav-section-label">Operación</span>
        {renderLinks("operacion")}
        <span className="nav-section-label">Configuración</span>
        {renderLinks("configuracion")}
      </nav>

      <div className="sidebar-footer">
        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
          <GlobeIcon size={14} />
          El Salvador
        </span>
      </div>
    </aside>
  );
}
