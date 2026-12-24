import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

// https://astro.build/config
export default defineConfig({
  site: "https://wompikit.dev",
  integrations: [
    starlight({
      title: "WompiKit",
      description:
        "Documentación del SDK comunitario WompiKit para integrar pagos con Wompi El Salvador.",
      logo: {
        src: "./src/assets/logo.svg",
        alt: "WompiKit",
      },
      customCss: ["./src/styles/custom.css"],
      defaultLocale: "es",
      locales: {
        es: {
          label: "Español",
          lang: "es",
        },
        en: {
          label: "English",
          lang: "en",
        },
      },
      sidebar: [
        {
          label: "Primeros Pasos",
          translations: { es: "Primeros Pasos", en: "Getting Started" },
          items: [
            {
              label: "Instalación",
              translations: { es: "Instalación", en: "Installation" },
              link: "/getting-started/installation",
            },
            {
              label: "Inicio Rápido",
              translations: { es: "Inicio Rápido", en: "Quick Start" },
              link: "/getting-started/quickstart",
            },
            {
              label: "Conceptos Clave",
              translations: { es: "Conceptos Clave", en: "Key Concepts" },
              link: "/getting-started/concepts",
            },
          ],
        },
        {
          label: "Guías",
          translations: { es: "Guías", en: "Guides" },
          items: [
            {
              label: "Autenticación",
              translations: { es: "Autenticación", en: "Authentication" },
              link: "/guides/authentication",
            },
            {
              label: "Enlaces de Pago",
              translations: { es: "Enlaces de Pago", en: "Payment Links" },
              link: "/guides/payment-links",
            },
            {
              label: "Transacciones",
              translations: { es: "Transacciones", en: "Transactions" },
              link: "/guides/transactions",
            },
            {
              label: "Tokenización de tarjetas",
              translations: { es: "Tokenización de tarjetas", en: "Card tokenization" },
              link: "/guides/tokenization",
            },
            {
              label: "Componentes de React",
              translations: { es: "Componentes de React", en: "React components" },
              link: "/guides/react",
            },
            {
              label: "Checkout",
              translations: { es: "Checkout", en: "Checkout" },
              link: "/guides/checkout",
            },
            {
              label: "CLI y create-wompikit",
              translations: { es: "CLI y create-wompikit", en: "CLI and create-wompikit" },
              link: "/guides/cli",
            },
            {
              label: "Notificaciones y firma",
              translations: { es: "Notificaciones y firma", en: "Webhooks and signatures" },
              link: "/guides/webhooks",
            },
            {
              label: "Pagos Recurrentes",
              translations: { es: "Pagos Recurrentes", en: "Recurring Payments" },
              link: "/guides/recurring",
            },
            {
              label: "Limitaciones de la API",
              translations: { es: "Limitaciones de la API", en: "API Limitations" },
              link: "/guides/limitations",
            },
            {
              label: "Integration Lab SV (experimental)",
              translations: {
                es: "Integration Lab SV (experimental)",
                en: "Integration Lab SV (experimental)",
              },
              link: "/guides/integration-lab",
            },
            {
              label: "Sistema de diseño y apariencia",
              translations: {
                es: "Sistema de diseño y apariencia",
                en: "Design system and appearance",
              },
              link: "/guides/design-system",
            },
          ],
        },
        {
          label: "Referencia de API",
          translations: { es: "Referencia de API", en: "API Reference" },
          items: [
            {
              label: "@wompikit/core",
              translations: { es: "@wompikit/core", en: "@wompikit/core" },
              link: "/api-reference/core",
            },
            {
              label: "@wompikit/webhooks",
              translations: { es: "@wompikit/webhooks", en: "@wompikit/webhooks" },
              link: "/api-reference/webhooks",
            },
            {
              label: "@wompikit/types",
              translations: { es: "@wompikit/types", en: "@wompikit/types" },
              link: "/api-reference/types",
            },
          ],
        },
        {
          label: "Comunidad",
          translations: { es: "Comunidad", en: "Community" },
          items: [
            {
              label: "Contribuir",
              translations: { es: "Contribuir", en: "Contributing" },
              link: "/community/contributing",
            },
            {
              label: "Patrocinadores",
              translations: { es: "Patrocinadores", en: "Sponsors" },
              link: "/community/sponsors",
            },
            {
              label: "Código de Conducta",
              translations: { es: "Código de Conducta", en: "Code of Conduct" },
              link: "/community/code-of-conduct",
            },
            {
              label: "Seguridad y Divulgación Responsable",
              translations: {
                es: "Seguridad y Divulgación Responsable",
                en: "Security and Responsible Disclosure",
              },
              link: "/community/security",
            },
          ],
        },
        {
          label: "Changelog",
          translations: { es: "Changelog", en: "Changelog" },
          link: "/changelog",
        },
      ],
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/JaimeRiot/wompikit",
        },
      ],
    }),
  ],
});
