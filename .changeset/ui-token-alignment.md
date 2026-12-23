---
"@wompikit/react": patch
"@wompikit/checkout": patch
---

Alineación de estilos con los tokens de diseño `--wk-*` y mejoras de accesibilidad y claridad visual (#37, #39).

- **Tokens compartidos.** `wompi-theme.css` y `checkout.css` ahora derivan sus variables `--wompi-*` y `--wompi-checkout-*` de `--wk-*` con valores de respaldo, sin inyectar reglas globales de elemento en el host.
- **Accesibilidad.** Se añadieron estados `:focus-visible` y soporte para `prefers-reduced-motion` en ambos paquetes.
- **Interfaz.** Se ajustaron componentes y textos para mejorar la legibilidad y el contraste; la lógica de pagos y las firmas públicas no cambian.
