"use client";

import type React from "react";
import { useCallback, useState } from "react";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";

export function CloudShell({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  return (
    <div className="cloud-layout">
      <Sidebar open={menuOpen} onClose={closeMenu} />
      {menuOpen && (
        <button
          type="button"
          className="cloud-overlay"
          aria-label="Cerrar menú"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <div className="cloud-main">
        <Header onOpenMenu={() => setMenuOpen(true)} />
        <main className="cloud-content">{children}</main>
      </div>
    </div>
  );
}
