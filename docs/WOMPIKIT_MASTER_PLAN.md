# DOCUMENTO MAESTRO — WompiKit
## Plataforma de infraestructura genérica para Wompi Centroamérica

**Versión:** 0.1.0 (Borrador fundacional)
**Fecha:** 16 de septiembre de 2026
**Estado:** READ-ONLY — Aprobación pendiente
**Autor del análisis:** Agente de planificación
**Ejecutor previsto:** Agente implementador + dev solo
**Licencia objetivo:** MIT

---

## 0. Tabla de contenidos

1. Resumen ejecutivo
2. Contexto y motivación
3. Análisis del estado actual de Wompi
4. Visión del producto WompiKit
5. Principios rectores no negociables
6. Decisiones técnicas fundacionales (con justificación)
7. Convenciones del proyecto
8. Arquitectura modular
9. Especificación por fases
   - Fase 0 — Bootstrap
   - Fase 1 — Foundation
   - Fase 2 — Developer Experience
   - Fase 3 — Business Logic Core
   - Fase 4 — Backend multi-tenant opcional (autoalojado)
   - Fase 5 — Módulos de operación
   - Fase 6 — Comunidad
10. Especificación detallada de cada paquete
11. Estrategia de testing
12. Estrategia de documentación
13. Estrategia de distribución y comunidad
14. Riesgos y mitigaciones
15. Métricas y criterios de éxito por fase
16. Glosario
17. Referencias externas
18. Apéndice A — Mapa endpoint-por-endpoint de Wompi SV
19. Apéndice B — Estado geográfico de Wompi CA
20. Apéndice C — Anti-patrones prohibidos

---

## 1. Resumen ejecutivo

WompiKit es una plataforma open source, modular y extensible, construida para solventar las limitaciones documentadas del API de Wompi en El Salvador (y progresivamente Guatemala, Panamá y Colombia).

Wompi ofrece pagos básicos: enlaces, transacciones con tarjeta, suscripciones simples, tokenización y webhooks. **No ofrece** SDKs mantenidos, componentes embebidos, suscripciones avanzadas (trial, prorrateo, dunning), split payments multi-vendor, analytics profundo, ni gestión de reembolsos.

WompiKit rellena esos vacíos con una arquitectura de paquetes independientes bajo un monorepo, publicada con licenciamiento MIT. Cada paquete resuelve un problema específico y puede usarse de forma aislada o combinada.

**El modelo es:**
- Capa baja (Foundation): SDK, validación de webhooks, CLI → gratuito, MIT.
- Capa media (DX + Business): componentes React, billing, checkout → gratuito, MIT.
- Capa alta (operación): backend multi-tenant autoalojado y módulos de operación → gratuito, MIT.

Todo el proyecto es open source bajo licencia MIT. No hay planes de pago, tiers, módulos premium ni marketplace.

**El mercado objetivo son los desarrolladores de El Salvador, Guatemala, Panamá y resto de LATAM que ya usan o quieren usar Wompi y necesitan herramientas que Wompi no provee.**

---

## 2. Contexto y motivación

### 2.1 Por qué existe este proyecto

- Wompi SV provee un API REST con 40+ endpoints documentados, autenticación OAuth2 Client Credentials, soporte para tarjetas (Visa/Mastercard), Bitcoin, Quick Pay, Mpos, Tap on Phone, suscripciones simples y webhook de notificación.
- Wompi **no provee** un SDK oficial TypeScript, Python, PHP, Go ni otros lenguajes. Los ejemplos de la documentación están en cURL, PHP, Java y C# crudos.
- Wompi **no provee** componentes UI embebidos tipo Stripe Elements.
- Wompi **no provee** lógica de negocio para suscripciones avanzadas (Stripe Billing-like).
- Wompi **no provee** analytics ni reconciliación.

Esto fuerza a cada merchant en SV a reinventar OAuth2, retry, idempotencia, validación de webhooks, manejo de 3DS y demás. La fricción resultante reduce la adopción del API entre devs que prefieren Stripe Elements o Stripe Billing.

### 2.2 Por qué un dev solo puede ejecutarlo

- El núcleo técnico es alcanzable: SDK + CLI + componentes UI en 4-6 semanas full-time.
- La audiencia meta es pequeña pero bien definida: devs en SV/GT/PA que ya usan Wompi.
- El ecosistema open source en LATAM para pagos es escaso; el vacío es real.
- La arquitectura modular permite contribuir incrementalmente sin bloquearse.

### 2.3 Por qué open source primero

- Genera confianza con devs que adoptarán WompiKit sobre Stripe/Braintree.
- Permite construir comunidad antes de necesitar fondos.
- Permite validar la API contra uso real antes de comprometerse a SLA comercial.
- Reduce el riesgo: si el proyecto no despega, no hay pérdida financiera.

---

## 3. Análisis del estado actual de Wompi

### 3.1 Capacidades confirmadas en docs.wompi.sv

| Categoría | Endpoints / Capacidades |
|---|---|
| Autenticación | `POST https://id.wompi.sv/connect/token` (OAuth2 Client Credentials) |
| Enlaces de pago | Crear, listar, obtener por Id, actualizar, desactivar, activar, gestionar imágenes |
| Suscripciones | `EnlacePagoRecurrente`: crear, obtener, listar, desactivar, actualizar, gestionar imágenes, listar suscriptores |
| Transacciones de compra | Crear (con/sin 3DS), obtener listado, obtener por Id, estadísticas diarias, comprobante |
| Métodos de pago | Tarjeta (Visa/MC), Bitcoin, Quick Pay, QR Wompi, Mpos, Tap on Phone, Banda |
| Tokenización | `POST /Tokenizacion` para guardar tarjeta y reutilizar con solo CVV |
| Webhooks | Notificación HTTP POST con: `IdCuenta`, `FechaTransaccion`, `Monto`, `FormaPagoUtilizada`, `ResultadoTransaccion`, `CodigoAutorizacion`, `IdTransaccion`, `Aplicativo`, `EnlacePago`, `cliente` |
| Redirect URL | Parámetros de retorno después del checkout |
| Gestión de cuenta | Obtener cuenta, eliminar cuenta, actualizar dirección, obtener regiones ISO |
| Gestión de negocios | Obtener datos, obtener por Id, registrar Tap on Phone, registrar/activar/desactivar Mpos, solicitar Mpos |
| Plugins oficiales | WooCommerce, Shopify |

### 3.2 Comisiones y condiciones

- 3.50% por transacción normal.
- Sin cuota mensual.
- Sin costo de implementación.
- Pago diario.
- Comisiones especiales para cuotas con tarjetas Banco Agrícola.
- Bitcoin: se acepta BTC, se recibe USD.

### 3.3 Limitaciones estructurales detectadas

1. **Sin SDK oficial mantenido.**
2. **Sin componentes UI embebidos.**
3. **Suscripciones limitadas:** solo día fijo del mes, monto fijo, sin trial, sin prorrateo, sin dunning, sin customer portal.
4. **Sin reembolsos documentados como endpoint explícito.**
5. **Sin endpoint de payouts ni conciliación.**
6. **Sin multi-vendor / split payments.**
7. **Sin analytics avanzado:** solo `montoTotalDiario`, `transaccionesAprobadasDelDia`, `transaccionesDeclinadasDelDia`. Sin series temporales, cohortes, LTV, churn.
8. **Sin endpoint de disputas / chargebacks.**
9. **Catálogo:** 1 producto por enlace, sin carrito.
10. **Sin notificaciones a clientes finales:** el webhook llega al comercio, no al pagador.
11. **Sin DTE / facturación electrónica fiscal.**
12. **Sin fraud rules custom expuestos.**

### 3.4 Geografía confirmada

| País | Estado |
|---|---|
| El Salvador (wompi.sv) | ✅ Operativo, docs públicas completas |
| Guatemala (wompi.gt) | ✅ Operativo, docs no consolidadas públicamente |
| Panamá (wompi.pa) | ✅ Operativo |
| Colombia (wompi.co) | ✅ Operativo, fuera del scope CA |
| Honduras, Nicaragua, Costa Rica, Belice, RD | ❌ No operados por Wompi |

**Decisión:** el primer alcance es El Salvador. Guatemala y Panamá se abordan en Fase 3 cuando la API SV esté estable. Colombia queda fuera del scope por idioma/región diferente.

---

## 4. Visión del producto WompiKit

### 4.1 Visión a 3 años

> "Ser la capa de infraestructura open source sobre la que se construyen todos los productos de pago en Centroamérica que usan Wompi."

### 4.2 Visión a 1 año

> "Tener un SDK TypeScript estable, componentes React listos para producción, un CLI de developer experience y al menos un módulo de billing funcional, usado por 100+ merchants reales en El Salvador."

### 4.3 Lo que WompiKit NO será

- **No competirá con Wompi.** No procesará pagos directamente. Wompi es el motor; WompiKit es la capa de DX y lógica de negocio.
- **No será un procesador de pagos.** No tendrá licencia de adquirencia.
- **No será un banco ni una fintech regulada.** No custodiará fondos.
- **No será vertical.** No se enfocará en restaurants, escuelas, clínicas. Será horizontal.
- **No será un producto de pago.** Todo es open source MIT y gratuito: sin planes, suscripciones de pago, módulos premium ni marketplace. Quien quiera usar el backend lo autoaloja.

---

## 5. Principios rectores no negociables

Estos principios rigen todas las decisiones. Un agente implementador NO puede violarlos.

### P1 — Open source por defecto
- Todo paquete bajo licencia MIT.
- Repos públicos desde el primer commit.
- No hay código "premium open source" escondido.

### P2 — Modularidad estricta
- Cada paquete es instalable y publicable de forma independiente.
- Ningún paquete del monorepo debe depender de más de lo estrictamente necesario.
- Ningún paquete debe asumir que otro está instalado.

### P3 — Tipado fuerte
- TypeScript strict en todos los paquetes.
- `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`.
- Tipos exportados como API pública; cualquier cambio rompe-versionado.

### P4 — Documentación como código
- Toda API pública tiene JSDoc/TSDoc con al menos un ejemplo ejecutable.
- `wompikit.dev` se genera automáticamente desde código y comentarios.
- README, CHANGELOG y ejemplos son obligatorios para publicar.

### P5 — Idempotencia y reintento seguro
- Toda operación de escritura acepta un `Idempotency-Key` opcional.
- El cliente reintenta automáticamente errores 5xx y de red con backoff exponencial (máx. 3 intentos).
- Errores 4xx no se reintentan salvo `429`.

### P6 — Validación de webhooks estricta
- Toda notificación se valida con HMAC antes de procesarse.
- Cualquier desviación se registra como evento de seguridad.
- Hay un endpoint de replay para depuración.

### P7 — Sin manipulación ni oscuros patrones
- WompiKit no introduce oscuridad, urgencia falsa ni sesgos oscuros.
- Documentado en `CODE_OF_CONDUCT.md` y `ETHICS.md`.
- Cualquier PR que introduzca estos patrones se rechaza.

### P8 — Region-aware desde el inicio
- La primera línea de código del SDK acepta un parámetro de región.
- Cero hardcoded URLs `api.wompi.sv`.
- Auto-detección opcional vía variable de entorno.

### P9 — Test-first donde sea posible
- Cobertura mínima 80% en paquetes `@wompikit/core`.
- Webhooks se prueban con fixtures reales anonimizados.
- Componentes UI se prueban con Vitest + Testing Library.

### P10 — Bilingüe progresivo
- Código, comentarios, commits: inglés.
- Documentación pública: bilingüe (ES primary, EN secondary).
- Mensajes de error: inglés con `message` y campo opcional `messageLocalized` para ES.

---

## 6. Decisiones técnicas fundacionales (con justificación)

| Decisión | Elección | Justificación | Alternativas descartadas |
|---|---|---|---|
| Lenguaje SDK principal | TypeScript | Ecosistema más amplio en LATAM, mismos tipos para React/Next/Nuxt | Python (menos devs frontend), Go (poco ecosistema) |
| Lenguaje adicional SDK | Python (Fase 2), PHP (Fase 3) | Demanda confirmada en docs Wompi | Ruby, Java (mercado LATAM menor) |
| Estructura repo | Monorepo con pnpm workspaces + Turborepo | Estándar moderno, builds incrementales, fácil de separar luego | Polyrepo (pérdida de atomicidad), Nx (más complejo) |
| Build | tsup por paquete | Simple, genera ESM+CJS+types sin config | Rollup directo (más boilerplate), tshy (menos maduro) |
| Testing | Vitest + MSW | Rápido, mismo runner para unit e integration | Jest (más lento), Mocha (sin types nativos) |
| Documentación | Astro + Starlight + Fumadocs | MDX, search, i18n, themes oscuros | Docusaurus (más pesado), MkDocs (Python-only) |
| Hosting docs | Cloudflare Pages | Gratis, CDN global, deploy por git | Vercel (vinculación Next), Netlify (similar) |
| Versionado | Changesets | Semver automático, changelogs | release-please (Google-specific), manual (errores) |
| Estilo código | Biome | Más rápido que ESLint+Prettier, sin conflictos | ESLint+Prettier (doble config), dprint (menos adopción) |
| CLI | Commander.js + tsup | Maduro, pequeño, fácil | yargs (más viejo), Citty (Deno-only) |
| Linter | Biome (lint+format) | Un solo binario, sin configs duplicadas | ESLint + Prettier |
| Runtime mínimo | Node 20 LTS | Soporte actual, AbortController estable | Node 18 (EOL pronto), Bun (no estable en servers) |
| Package manager | pnpm | Eficiente en disco, estricto con deps no declaradas | npm (lento), yarn (clásico) |

---

## 7. Convenciones del proyecto

### 7.1 Naming

- **Scope npm:** `@wompikit/*` (si está disponible; fallback al nombre de usuario `@jaimeflores/wompikit-*` si no).
- **Paquetes:** kebab-case (`@wompikit/webhooks`, `@wompikit/react-checkout`).
- **Archivos:** kebab-case para archivos normales, PascalCase para componentes React.
- **Funciones exportadas:** camelCase.
- **Tipos exportados:** PascalCase.
- **Constantes globales:** SCREAMING_SNAKE_CASE.
- **Variables de entorno:** `WOMPIKIT_*` para config del SDK, `WOMPI_*` para credenciales.

### 7.2 Estructura de cada paquete

```
packages/@wompikit-[nombre]/
├── src/
│   ├── index.ts              # API pública
│   ├── types.ts              # Tipos exportados
│   ├── [recurso].ts          # Módulo principal
│   ├── [recurso].test.ts     # Tests del módulo
│   ├── errors.ts             # Errores específicos
│   ├── internal/             # NO exportado, lógica privada
│   └── __fixtures__/         # Datos de prueba anonimizados
├── package.json
├── tsconfig.json             # Extiende de ../../tsconfig.base.json
├── README.md                 # Bilingüe ES/EN
├── CHANGELOG.md              # Auto-generado por Changesets
├── LICENSE                   # MIT
└── biome.json                # Si difiere del root
```

### 7.3 Commits

- Conventional Commits obligatorios (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`, `perf:`, `build:`, `ci:`).
- Mensaje en inglés, descripción concisa.
- Un commit por cambio lógico.
- No commits directo a `main`; PR + review de CODEOWNERS.

### 7.4 Branches

- `main` → estable, sólo merges de PR.
- `feat/[nombre]` → features nuevas.
- `fix/[nombre]` → bugfixes.
- `chore/[nombre]` → mantenimiento.
- `release/[version]` → preparación de release.

### 7.5 Versionado

- Semver estricto.
- Breaking change → bump major + changelog marcado `⚠️ BREAKING`.
- Nueva funcionalidad backward-compatible → bump minor.
- Bugfix → bump patch.
- Cambios generados por Changesets; el bot publica a npm con tag `latest` por defecto.

### 7.6 Mensajes de error

```typescript
class WompiError extends Error {
  code: string;          // p.ej. "WOMPI_AUTH_FAILED"
  statusCode?: number;   // HTTP status si aplica
  retriable: boolean;    // Indica si el cliente reintentará
  messageLocalized?: string;  // Versión en español
  docs?: string;         // Link a docs.wompi.sv o wompikit.dev
}
```

### 7.7 Código de error canónico

Todos los paquetes usan la misma enumeración de códigos en `packages/@wompikit/core/src/errors.ts`:

| Código | Significado |
|---|---|
| `WOMPIKIT_CONFIG_INVALID` | Falta credencial, región inválida |
| `WOMPIKIT_AUTH_FAILED` | OAuth2 falló |
| `WOMPIKIT_NETWORK_ERROR` | Error de red / timeout |
| `WOMPIKIT_RATE_LIMITED` | 429 de Wompi |
| `WOMPIKIT_BAD_REQUEST` | 4xx de Wompi |
| `WOMPIKIT_SERVER_ERROR` | 5xx de Wompi |
| `WOMPIKIT_WEBHOOK_INVALID` | Firma HMAC inválida |
| `WOMPIKIT_IDEMPOTENCY_CONFLICT` | Misma `Idempotency-Key` con payload distinto |
| `WOMPIKIT_NOT_SUPPORTED` | Operación no soportada en la región actual |
| `WOMPIKIT_VALIDATION_ERROR` | Input del cliente inválido antes de llamar a Wompi |
| `WOMPIKIT_UNKNOWN` | Error no clasificado |

---

## 8. Arquitectura modular

### 8.1 Mapa de paquetes

```
wompikit (monorepo)
├── packages/
│   ├── core/                  → @wompikit/core          (Fase 1)
│   ├── webhooks/              → @wompikit/webhooks      (Fase 1)
│   ├── cli/                   → @wompikit/cli           (Fase 1)
│   ├── types/                 → @wompikit/types         (Fase 1)
│   ├── react/                 → @wompikit/react         (Fase 2)
│   ├── checkout/              → @wompikit/checkout      (Fase 2)
│   ├── billing/               → @wompikit/billing       (Fase 3)
│   ├── analytics/             → @wompikit/analytics     (Fase 3)
│   └── templates/             → create-wompikit         (Fase 1)
├── apps/
│   ├── docs/                  → wompikit.dev            (Fase 1)
│   ├── playground/            → demo interactivo        (Fase 2)
│   └── api/                   → backend multi-tenant opcional (autoalojado) (Fase 4)
└── tooling/
    ├── eslint-config/         → configs compartidas
    ├── tsconfig/              → tsconfig.base.json
    └── biome-config/          → biome.json base
```

### 8.2 Reglas de dependencia

| Paquete | Puede depender de | NO puede depender de |
|---|---|---|
| `@wompikit/types` | nada | cualquier otro paquete de wompikit |
| `@wompikit/core` | `@wompikit/types` | react, next, vue, svelte |
| `@wompikit/webhooks` | `@wompikit/types` | `@wompikit/core` (debe ser standalone) |
| `@wompikit/cli` | `@wompikit/core`, `@wompikit/webhooks`, `@wompikit/types` | paquetes de Fase 3+ |
| `@wompikit/react` | `@wompikit/core`, `@wompikit/webhooks`, `@wompikit/types` | nada server-side |
| `@wompikit/checkout` | `@wompikit/core`, `@wompikit/react`, `@wompikit/types` | billing, analytics |
| `@wompikit/billing` | `@wompikit/core`, `@wompikit/webhooks`, `@wompikit/types` | react, checkout, analytics |
| `@wompikit/analytics` | `@wompikit/core`, `@wompikit/webhooks`, `@wompikit/types` | react, billing |

Regla enforced por `@depcheck/cli` en CI.

### 8.3 Flujo de datos típico

```
Merchant App (Next.js)
    │
    ├─→ @wompikit/react
    │     ├─→ @wompikit/core (operaciones cliente)
    │     │     └─→ fetch(api.wompi.sv)
    │     └─→ @wompikit/webhooks (handler)
    │
    └─→ Server action / API route
          └─→ @wompikit/billing
                ├─→ @wompikit/core
                ├─→ DB local (subscriptions, invoices)
                └─→ @wompikit/webhooks (recibe eventos)
```

---

## 9. Especificación por fases

Cada fase define: objetivo, criterios de salida, entregables exactos, validaciones, no-objetivos y checklist accionable.

---

### FASE 0 — Bootstrap (semana 1)

**Objetivo:** establecer las bases del repositorio para que cualquier contribuidor pueda clonar y entender la estructura.

**Entregables exactos:**

1. Repositorio público `wompikit/wompikit` en GitHub.
2. `README.md` raíz bilingüe (ES primary).
3. `LICENSE` (MIT).
4. `CODE_OF_CONDUCT.md` (basado en Contributor Covenant v2.1, traducido al español).
5. `ETHICS.md` declarando P7 como principio rector.
6. `CONTRIBUTING.md` con instrucciones para PR, issues, etiquetado.
7. `SECURITY.md` con política de reporte de vulnerabilidades.
8. Monorepo con pnpm + workspaces + Turborepo.
9. `pnpm-workspace.yaml` con la estructura de `packages/` y `apps/`.
10. `tsconfig.base.json` con strict mode completo.
11. `biome.json` raíz con reglas para TS, JSON, Markdown.
12. `.editorconfig`, `.gitignore`, `.gitattributes`.
13. GitHub Actions iniciales: `ci.yml` (lint, typecheck, test, build), `release.yml` (changesets).
14. Branch protection en `main`: requiere PR + 1 review + checks verdes.
15. Codeowners file.
16. Issue templates: bug report, feature request, question.
17. PR template con checklist.
18. Labels GitHub: `bug`, `enhancement`, `documentation`, `good first issue`, `help wanted`, `blocked`, `priority/high|medium|low`.

**Criterios de salida (Definition of Done):**

- [ ] El repo se clona y `pnpm install` termina sin errores.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` todos pasan con repositorio vacío (debe haber al menos un paquete placeholder `@wompikit/types` con un type exportado).
- [ ] CI verde en el primer commit de bootstrap.
- [ ] README explica en 3 párrafos qué es WompiKit y por qué existe.
- [ ] Discussions habilitado en GitHub.

**No-objetivos Fase 0:**

- No implementar lógica de negocio.
- No publicar en npm todavía.

---

### FASE 1 — Foundation (semanas 2-5)

**Objetivo:** entregar el núcleo técnico (SDK + webhooks + CLI + tipos) que cualquier merchant pueda adoptar en 10 minutos.

#### 9.1.1 Entregables Fase 1

**A. `@wompikit/types` (semana 2, días 1-2)**

Tipos TypeScript generados desde la documentación. NO se usa generación automática de OpenAPI porque Wompi no publica un spec. Los tipos se mantienen manualmente con un script de validación contra respuestas reales.

Tipos a entregar (mínimo):

```typescript
// Auth
export interface WompiAuthConfig {
  clientId: string;
  clientSecret: string;
  audience?: string;       // default "wompi_api"
  region?: WompiRegion;
  baseUrl?: string;        // override para testing
}

export type WompiRegion = "sv" | "gt" | "pa";

// Enlace de pago
export interface CreatePaymentLinkInput {
  nombreProducto: string;
  precio: number;          // en centavos
  descripcionProducto?: string;
  urlRedirect?: string;
  imagenProductoUrl?: string;
  identificadorEnlaceComercio?: string;
  cantidadDisponible?: number;
  fechaVencimiento?: string;  // ISO 8601
  diaDePago?: number;
}

export interface PaymentLink {
  idEnlace: string;
  urlEnlaceLargo: string;
  urlEnlace: string;
  urlQrCodeEnlace: string;
  estaProductivo: boolean;
  identificadorEnlaceComercio: string | null;
  nombreProducto: string;
  descripcionProducto: string | null;
  imagenProductoUrl: string | null;
  precio: number;
  cantidadDisponible: number | null;
  fechaVencimiento: string | null;
  fechaCreacion: string;
}

// Transacción de compra
export interface CreateTransactionInput {
  idAplicativo: string;
  numeroTarjeta: string;
  cvv: string;
  mesVencimiento: number;
  anioVencimiento: number;
  monto: number;
  nombreTitular?: string;
  emailCliente?: string;
  formaPago: FormaPago;
  redireccion3Ds?: { urlRedirect: string };
  datosAdicionales?: Record<string, string>;
}

export type FormaPago =
  | "PagoNormal"
  | "Puntos"
  | "Cuotas"
  | "Bitcoin"
  | "QuickPay";

export interface Transaction {
  idTransaccion: string;
  monto: number;
  formaPagoUtilizada: FormaPago;
  resultadoTransaccion:
    | "ExitosaAprobada"
    | "ExitosaDeclinada"
    | "Fallida"
    | "Pendiente";
  fechaTransaccion: string;
  codigoAutorizacion: string | null;
  idIntentoPago: string;
  cantidad: number;
  esProductiva: boolean;
  aplicativo: Aplicativo;
  enlacePago: EnlacePago | null;
  cliente: Cliente;
}

// Tokenización
export interface TokenizeCardInput {
  numeroTarjeta: string;
  cvv: string;
  mesVencimiento: number;
  anioVencimiento: number;
  idGrupoTarjetas?: string;
}

export interface CardToken {
  idToken: string;
  ultimosDigitos: string;
  marca: "Visa" | "Mastercard";
}

// Webhook
export interface WompiWebhookPayload {
  IdCuenta: string;
  FechaTransaccion: string;
  Monto: number;
  ModuloUtilizado: string;
  FormaPagoUtilizada: FormaPago;
  IdTransaccion: string;
  ResultadoTransaccion: string;
  CodigoAutorizacion: string | null;
  IdIntentoPago: string;
  Cantidad: number;
  EsProductiva: boolean;
  Aplicativo: Aplicativo;
  EnlacePago: EnlacePago | null;
  cliente: Cliente;
}

// Estadísticas
export interface DailyStats {
  montoTotalDiario: number;
  transaccionesAprobadasDelDia: number;
  transaccionesDeclinadasDelDia: number;
}
```

(El resto de tipos — gestión de cuenta, Mpos, regiones, etc. — se entregan también en esta fase siguiendo el mismo patrón. Ver Apéndice A.)

**B. `@wompikit/core` (semanas 2-4)**

Cliente principal. Estructura interna:

```
src/
├── index.ts                  # Re-exports
├── client.ts                 # WompiClient class principal
├── auth.ts                   # OAuth2 client_credentials
├── http.ts                   # fetch wrapper con retry + idempotency
├── regions.ts                # Tabla de regiones y base URLs
├── errors.ts                 # WompiError + WompiErrorCode enum
├── enlace-pago.ts            # resource: payment links
├── transaccion-compra.ts     # resource: transactions
├── tokenizacion.ts           # resource: card tokenization
├── transacciones-recurrentes.ts  # resource: recurring
├── cuenta.ts                 # resource: account
├── negocio.ts                # resource: business
├── mpos.ts                   # resource: Mpos
├── tap-on-phone.ts           # resource: Tap on Phone
├── regiones.ts               # resource: ISO regions
├── bitcoin.ts                # resource: bitcoin-specific
├── quick-pay.ts              # resource: Quick Pay
├── qr.ts                     # resource: QR Wompi
├── estadisticas.ts           # resource: statistics
├── comprobantes.ts           # resource: payment receipts
├── __fixtures__/             # Anonimized real responses
└── __tests__/                # Vitest tests
```

API pública principal:

```typescript
import { WompiClient } from "@wompikit/core";

const wompi = new WompiClient({
  clientId: process.env.WOMPI_CLIENT_ID!,
  clientSecret: process.env.WOMPI_CLIENT_SECRET!,
  region: "sv",                 // default "sv"
  sandbox: false,               // default false
  retry: { maxAttempts: 3 },   // default { maxAttempts: 3 }
  timeoutMs: 30000,             // default 30000
  onError: (err) => { /* logging */ },
});

// Recursos como propiedades con métodos tipados
const link = await wompi.paymentLinks.create({...});
const links = await wompi.paymentLinks.list({ page: 1, pageSize: 50 });
const txn = await wompi.transactions.create({...});
const stats = await wompi.statistics.daily({ fechaInicio, fechaFin });
```

Comportamiento interno obligatorio:

- Token OAuth2 con cache en memoria, renovación 60s antes de expiración, refresh ante `401`.
- Reintento automático para 5xx y errores de red con backoff: 500ms, 1500ms, 4500ms.
- Idempotency-Key opcional por request, generada automáticamente para POST si el caller no la provee.
- Validación de input con Zod antes de cada request; errores de validación se exponen como `WOMPIKIT_VALIDATION_ERROR`.
- Logs estructurados opcionales vía `onRequest`/`onResponse` hooks.

**C. `@wompikit/webhooks` (semana 3)**

Validador y handler de webhooks. No depende de `@wompikit/core`.

```typescript
import { verifyWebhookSignature, parseWebhook } from "@wompikit/webhooks";

// En una Next.js route handler o Express endpoint
const rawBody = await req.text();
const signature = req.headers["wompi_hash"];
const event = verifyWebhookSignature({
  payload: rawBody,
  signature,
  secret: process.env.WOMPI_WEBHOOK_SECRET!,
});

const parsed = parseWebhook(event);
// parsed.type: "transaction.approved" | "transaction.declined" | ...
```

Eventos derivados (no vienen de Wompi directamente, se mapean en `parseWebhook`):

- `transaction.approved`
- `transaction.declined`
- `transaction.pending`
- `payment_link.activated`
- `payment_link.deactivated`
- `recurring.charged`
- `recurring.failed`

API adicional: `replayWebhook(rawBody)` para testing.

**D. `@wompikit/cli` (semana 4)**

Comandos mínimos:

```
wompikit init [name]
  Crea estructura de proyecto con TS, dependencias, .env.example, README.
  Templates disponibles: "nextjs-app", "express-api", "node-script".

wompikit doctor
  Diagnostica configuración: valida credenciales, región correcta, conectividad.

wompiki test webhook
  Levanta un túnel efímero (Cloudflare quick tunnel) y envía un webhook firmado de prueba.

wompiki listen
  Inicia un servidor HTTP local que muestra los webhooks entrantes con diff visual.

wompiki replay <id>
  Reenvía un webhook previamente capturado.

wompiki docs
  Abre wompikit.dev en el navegador.

wompiki --version
```

**E. `apps/docs` — wompikit.dev (semana 5)**

Sitio Astro + Starlight. Estructura:

- `/[lang]/getting-started/quickstart`
- `/[lang]/guides/[region]/authentication`
- `/[lang]/guides/[region]/payment-links`
- `/[lang]/guides/[region]/transactions`
- `/[lang]/guides/[region]/webhooks`
- `/[lang]/guides/[region]/recurring`
- `/[lang]/api-reference/[paquete]`
- `/[lang]/changelog`
- `/[lang]/community/code-of-conduct`

Bilingüe con switcher. Idiomas: `es` (default), `en`.

**F. Plantillas `create-wompikit`** (semana 5)

Paquete npm `create-wompikit` con `npm init wompikit` equivalente a `npm create next-app`.

Templates:
- `nextjs-app` → Next.js 14 App Router con `@wompikit/react` + `@wompikit/webhooks`.
- `express-api` → API Express con `@wompikit/core` + `@wompikit/webhooks`.
- `node-script` → script Node minimal para tareas programadas.

**G. Publicación**

- npm scope `@wompikit/*` configurado con org npm (publicar a GitHub Packages si el scope no está disponible en npm público).
- GitHub Packages como mirror secundario.
- Tag `latest` en versiones estables, `next` para pre-releases.

**Criterios de salida Fase 1:**

- [ ] Cobertura de tests ≥ 80% en `@wompikit/core` y `@wompikit/webhooks`.
- [ ] El CLI permite hacer login con credenciales reales y listar enlaces de pago en sandbox.
- [ ] El sitio docs está online en wompikit.dev con quickstart funcional.
- [ ] Hay un video Loom de 5 minutos mostrando la integración end-to-end.
- [ ] README bilingüe en cada paquete.
- [ ] 100+ stars en GitHub tras lanzamiento público.
- [ ] 500+ downloads/semana en npm en el primer mes post-lanzamiento.
- [ ] 5 merchants reales integrándolo (verificado por issues etiquetados `production-user`).

**No-objetivos Fase 1:**

- Sin componentes React UI.
- Sin billing.
- Sin analytics.

---

### FASE 2 — Developer Experience (semanas 6-9)

**Objetivo:** reducir el time-to-integration de "horas" a "minutos" mediante componentes UI listos para producción.

**A. `@wompikit/react` (semanas 6-8)**

Componentes con SSR-safety, a11y WCAG AA, theming con CSS variables.

Componentes a entregar:

1. `<WompiProvider>` — context con cliente y config regional.
2. `<WompiCardForm>` — input para tarjeta con detección de marca, validación Luhn, tokenización automática.
3. `<WompiThreeDsChallenge>` — maneja el redirect o iframe del challenge 3DS.
4. `<WompiQuickPayButton>` — botón de pago express.
5. `<WompiStatus>` — muestra el estado de una transacción (pending/approved/declined).
6. `<WompiRedirectHandler>` — page helper para procesar `?id_transaccion=...` en redirect URL.
7. Hooks: `useWompiClient`, `usePaymentLink`, `useTransactionStatus`.

Implementación técnica obligatoria:

- TypeScript strict.
- Sin dependencias UI pesadas (no MUI, no Chakra). Solo Radix Primitives para behaviors (Dialog, Tabs).
- Estilos con CSS Modules o Vanilla Extract.
- Tests con Vitest + Testing Library + jsdom.
- Storybook con todas las variantes y estados.
- Compatibilidad: React 18, Next.js 14 App Router.

**B. `@wompikit/checkout` (semana 8-9)**

Generador de páginas de checkout hosted-style. NO usa la pantalla de Wompi; construye una página propia sobre `@wompikit/react`.

Características:
- Multi-item cart (resuelve gap #13).
- Soporte para cupones.
- Soporte para cálculo de envío (extensible).
- Webhooks al merchant al confirmar.
- Theming con CSS variables.

**C. `apps/playground` — playground interactivo (semana 9)**

Aplicación Next.js desplegada en `playground.wompikit.dev` con:
- Formularios para crear enlaces de pago.
- Visualizador de webhooks.
- Tabla de transacciones con búsqueda y filtros.
- Cada ejemplo usa sandbox de Wompi.

**Criterios de salida Fase 2:**

- [ ] Un merchant con Next.js puede agregar WompiKit en menos de 5 minutos (medido por video demo).
- [ ] Storybook público en `storybook.wompikit.dev`.
- [ ] 500+ stars en GitHub.
- [ ] 2000+ downloads/semana.
- [ ] 25+ merchants en producción.

**No-objetivos Fase 2:**

- Sin billing avanzado.
- Sin analytics avanzado.

---

### FASE 3 — Business Logic Core (meses 3-5)

**Objetivo:** entregar los paquetes que los merchants realmente necesitan para producción (suscripciones reales, métricas).

**A. `@wompikit/billing` (meses 3-4)**

Inspirado en Stripe Billing. Resuelve los gaps #3, #4, #10.

Capacidades:

- **Planes**: configuración declarativa en código (flat-rate, per-seat, tiered, usage-based).
- **Subscriptions**: lifecycle completo (created, trialing, active, past_due, canceled, unpaid, incomplete, incomplete_expired).
- **Trials**: soporte trial_days en plan, conversión automática.
- **Prorrateo**: cálculo y aplicación al upgrade/downgrade (preview antes de aplicar).
- **Dunning**: motor configurable de reintentos (D+0, D+3, D+5, D+7).
- **Customer portal**: página self-service para que el cliente cambie tarjeta, cancele, vea historial.
- **Invoices**: generación PDF opcional con número correlativo.
- **Idempotencia**: todas las operaciones idempotentes.
- **Almacenamiento**: adapter pattern; sin lock-in a una DB. Por defecto: SQLite (better-sqlite3) y Postgres (pg).

API objetivo:

```typescript
import { createBilling } from "@wompikit/billing";
import { betterSqliteAdapter } from "@wompikit/billing/adapters/sqlite";

const billing = createBilling({
  wompi: wompiClient,
  storage: betterSqliteAdapter("./billing.db"),
  dunning: { retries: [0, 3, 5, 7] },
});

await billing.plans.create({...});
const sub = await billing.subscriptions.create({ customerId, planId });
await billing.subscriptions.update(sub.id, { newPlanId, prorate: true });
```

**B. `@wompikit/analytics` (mes 4-5)**

Ingestión de eventos y métricas derivadas.

Capacidades:
- **Ingestión**: webhook receiver que escribe a `transactions`, `subscription_events`, `refunds`.
- **Métricas pre-calculadas**: MRR, ARR, churn rate, LTV, ARPU, conversion rate por payment link.
- **Cohortes**: análisis de retención por cohorte de signup.
- **Reconciliación**: comparación contra estadísticas diarias de Wompi.
- **Storage adapter**: mismo patrón que billing (SQLite + Postgres).
- **API de consulta**: `analytics.mrr({ from, to })`, `analytics.cohorts({...})`.
- **Visualización**: opcional vía Grafana JSON datasource o Chart.js adapters.

**C. Multi-región (mes 5)**

Agregar soporte completo para GT y PA.
- Tabla de regiones en `@wompikit/core/regions.ts` con base URLs validados.
- Tests contra sandbox de cada región.
- Documentación por región en wompikit.dev.

**D. SDKs adicionales (mes 5)**

- `@wompikit/core-python` (sincronizado vía CI con `@wompikit/core` TS).
- `@wompikit/core-php` (idem).

**Criterios de salida Fase 3:**

- [ ] Al menos 1 SaaS real en producción usando `@wompikit/billing`.
- [ ] 1000+ stars en GitHub.
- [ ] 5000+ downloads/semana.
- [ ] Documentación bilingüe 100% completa.
- [ ] SDK Python y PHP publicados con cobertura equivalente a TS.

**No-objetivos Fase 3:**

- Sin hosting gestionado (eso es Fase 4).
- Sin WhatsApp Commerce.
- Sin fraud rules custom.

---

### FASE 4 — Backend multi-tenant opcional (meses 6-9)

**Objetivo:** ofrecer un backend autoalojado opcional para comercios que quieran una API gestionada, sin planes de pago ni cobro por uso.

**A. `apps/api` — backend multi-tenant (meses 6-7)**

API en Hono o Fastify (Node 20) con:
- Multi-tenancy.
- Auth (email/password + OAuth GitHub).
- SQLite o Postgres gestionado (Neon o Supabase).
- Region-aware.
- Endpoints proxy sobre `@wompikit/core` con caché.
- Sin límites por plan ni facturación propia: cada tenant usa sus propias credenciales de Wompi.

Stack: Hono + Drizzle ORM + SQLite/Postgres + Cloudflare R2 para assets.

**B. Panel autoalojado (meses 7-8)**

Portal web opcional donde un merchant puede:
- Vincular sus credenciales de Wompi.
- Ver sus enlaces, transacciones, suscripciones vía UI.
- Configurar webhooks sin código.
- Crear planes de billing de sus propios clientes.
- Ver analytics.
- Conectar un dominio custom para el checkout hosted.

**Criterios de salida Fase 4:**

- [ ] El backend se despliega en un servidor propio solo con variables de entorno.
- [ ] Al menos 10 comercios autoalojados usando `apps/api` o el panel.

**No-objetivos Fase 4:**

- Sin fraude custom (Fase 5).
- Sin planes de pago, límites por tier, facturación del backend ni marketplace.

---

### FASE 5 — Módulos de operación (meses 9-12)

**A. `@wompikit/fraud-rules`**

Engine de reglas custom por merchant. NO reemplaza el antifraude de Wompi; es capa adicional.

Reglas DSL: `when amount > X AND country = Y then require 3DS`.

**B. `@wompikit/whatsapp`**

Módulo opcional que recibe webhooks de pago aprobado y envía template de WhatsApp al cliente.

Dependencias: WhatsApp Business API (Meta).

**C. `@wompikit/dte`**

Generador de Documento Tributario Electrónico compatible con Hacienda SV. NO es firma legal; es una capa de utilidades que el merchant puede usar y validar con su contador.

**Criterios de salida Fase 5:**

- [ ] 3+ módulos de operación publicados.
- [ ] 20+ comercios usando al menos un módulo de operación.

---

### FASE 6 — Comunidad (mes 12+)

- Programa de embajadores regionales (1 por país de CA fuera de SV/GT/PA).
- Becas y sponsorship para devs que construyen sobre WompiKit.
- Eventos: WompiKit Conf anual en SV.

---

## 10. Especificación detallada de cada paquete (Fase 1)

Esta sección expande los entregables de Fase 1 con interfaces exactas.

### 10.1 `@wompikit/core`

**Package metadata:**
- name: `@wompikit/core`
- version: 0.1.0
- main: `./dist/index.js`
- module: `./dist/index.mjs`
- types: `./dist/index.d.ts`
- exports: condiciones estrictas ESM/CJS.

**Dependencias runtime:**
- `zod` (^3.22)
- `nanoid` (^5) para idempotency keys

**Dependencias dev:**
- `typescript`, `vitest`, `@vitest/coverage-v8`, `msw`, `tsup`, `pino` (solo dev para tests), `@types/node`.

**API pública (Fase 1):**

```typescript
// Client principal
export class WompiClient {
  constructor(config: WompiClientConfig);
  readonly paymentLinks: PaymentLinksResource;
  readonly transactions: TransactionsResource;
  readonly tokenization: TokenizationResource;
  readonly recurring: RecurringResource;
  readonly account: AccountResource;
  readonly business: BusinessResource;
  readonly mpos: MposResource;
  readonly tapOnPhone: TapOnPhoneResource;
  readonly regions: RegionsResource;
  readonly bitcoin: BitcoinResource;
  readonly quickPay: QuickPayResource;
  readonly qr: QrResource;
  readonly statistics: StatisticsResource;
  readonly receipts: ReceiptsResource;
}

export interface WompiClientConfig {
  clientId: string;
  clientSecret: string;
  region?: WompiRegion;          // default "sv"
  audience?: string;              // default "wompi_api"
  baseUrl?: string;               // override para mocks
  sandbox?: boolean;              // default false
  retry?: RetryConfig;            // default { maxAttempts: 3, baseMs: 500, maxMs: 5000 }
  timeoutMs?: number;             // default 30000
  fetch?: typeof fetch;           // default globalThis.fetch
  onRequest?: (req: Request) => void;
  onResponse?: (res: Response) => void;
  onError?: (err: WompiError) => void;
  logger?: Logger;                // default consola silenciosa
}

export interface RetryConfig {
  maxAttempts: number;
  baseMs: number;
  maxMs: number;
  retryableStatusCodes: number[];
}

// Resources (todos con el mismo patrón):
export interface Resource<TList, TGet, TCreate, TUpdate> {
  create(input: TCreate, opts?: RequestOptions): Promise<TGet>;
  get(id: string, opts?: RequestOptions): Promise<TGet>;
  list(params?: TList, opts?: RequestOptions): Promise<PaginatedResponse<TGet>>;
  update(id: string, input: TUpdate, opts?: RequestOptions): Promise<TGet>;
}

export interface RequestOptions {
  idempotencyKey?: string;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export interface PaginatedResponse<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}
```

**Tests obligatorios:**
- Unit tests por cada resource con mocks de MSW.
- Integration tests contra sandbox de Wompi (gateados por env var `WOMPI_E2E=1`).
- Fixtures anonimizados en `__fixtures__/` con respuestas reales modificadas.
- Test de concurrencia para OAuth2 token refresh.

---

### 10.2 `@wompikit/webhooks`

**Package metadata:**
- name: `@wompikit/webhooks`
- version: 0.1.0

**API pública:**

```typescript
export function verifyWebhookSignature(input: {
  payload: string;          // raw body como string
  signature: string;        // valor del header wompi_hash
  secret: string;           // secret configurado en panel Wompi
  tolerance?: number;       // default 300s para evitar replay
}): WompiWebhookPayload;

export function parseWebhook(payload: WompiWebhookPayload): ParsedWebhookEvent;

export type ParsedWebhookEvent =
  | { type: "transaction.approved"; data: WompiWebhookPayload; timestamp: string }
  | { type: "transaction.declined"; data: WompiWebhookPayload; timestamp: string }
  | { type: "transaction.pending"; data: WompiWebhookPayload; timestamp: string }
  | { type: "payment_link.created"; data: ... }
  | { type: "payment_link.updated"; data: ... }
  | { type: "payment_link.activated"; data: ... }
  | { type: "payment_link.deactivated"; data: ... }
  | { type: "recurring.subscription_created"; data: ... }
  | { type: "recurring.subscription_charged"; data: ... }
  | { type: "recurring.subscription_failed"; data: ... }
  | { type: "recurring.subscription_cancelled"; data: ... };

export class WebhookError extends Error {
  code: "WEBHOOK_INVALID_SIGNATURE" | "WEBHOOK_EXPIRED" | "WEBHOOK_MALFORMED";
}

export interface WebhookHandler {
  on<E extends ParsedWebhookEvent["type"]>(
    event: E,
    handler: (e: Extract<ParsedWebhookEvent, { type: E }>) => Promise<void>
  ): void;
  handle(payload: string, signature: string): Promise<void>;
}

export function createWebhookHandler(config: {
  secret: string;
  onError?: (err: WebhookError) => void;
}): WebhookHandler;
```

**Tests obligatorios:**
- Vector de pruebas con firmas válidas e inválidas.
- Test de replay attack.
- Test de payload malformado.
- Test de tolerance (timestamp fuera de ventana).

---

### 10.3 `@wompikit/cli`

**Package metadata:**
- name: `@wompikit/cli`
- bin: `{ "wompikit": "./dist/index.js" }`

**Comandos completos especificados en 9.1.1.D.**

**Tests obligatorios:**
- Cada comando con `--help`, `--version`, flujo feliz y flujo de error.
- Tests E2E con sandbox para `doctor`.

---

### 10.4 `@wompikit/types`

**Package metadata:**
- name: `@wompikit/types`
- version: 0.1.0
- sideEffects: false

**Contenido:** todos los tipos especificados en 9.1.1.A y Apéndice A.

**Regla:** no contiene lógica, sólo tipos y constantes enum-like.

---

### 10.5 `apps/docs`

**Stack:** Astro 4 + Starlight + MDX.

**Estructura de archivos:**
```
apps/docs/src/content/docs/es/
├── index.md
├── getting-started/
│   ├── installation.md
│   ├── quickstart.md
│   └── concepts.md
├── guides/
│   ├── authentication.md
│   ├── payment-links.md
│   ├── transactions.md
│   ├── webhooks.md
│   └── recurring.md
├── api-reference/
│   ├── core.md (generado desde TSDoc)
│   ├── webhooks.md
│   └── types.md
├── changelog.md
└── community/
    ├── contributing.md
    ├── code-of-conduct.md
    └── security.md
```

**Mirror `en/` para cada archivo.**

**Build y deploy:**
- Trigger: push a `main`.
- Cloudflare Pages, dominio `wompikit.dev`.
- CHANGELOG auto-generado por Changesets.

---

### 10.6 `create-wompikit`

**Package metadata:**
- name: `create-wompikit`
- bin: `{ "create-wompikit": "./dist/index.js" }`

**Comportamiento:**
- Ejecuta `npx create-wompikit`.
- Pregunta: nombre del proyecto, template, gestor de paquetes.
- Descarga template desde `wompikit/wompikit-templates` (repositorio auxiliar).
- Instala dependencias.
- Genera `.env.example`.
- Imprime próximos pasos.

---

## 11. Estrategia de testing

### 11.1 Niveles

| Nivel | Herramienta | Cobertura objetivo |
|---|---|---|
| Unit | Vitest | 90% |
| Integration | Vitest + MSW | 80% |
| E2E (SDK) | Vitest + sandbox Wompi | 70% del flujo feliz |
| E2E (CLI) | node:test + child_process | 80% |
| E2E (React) | Vitest + Testing Library + jsdom | 80% |
| Visual (Storybook) | Chromatic | 100% de componentes UI |
| Contrato | Pact opcional en Fase 3 | n/a |

### 11.2 Fixtures

- Carpeta `__fixtures__/` en cada paquete.
- Datos basados en respuestas reales anonimizadas (nunca con credenciales reales).
- Versionados en git.
- Documentados en `__fixtures__/README.md` con fecha y fuente.

### 11.3 Sandbox de Wompi

- Tests E2E se gatean por `WOMPI_E2E=1`.
- Requieren credenciales sandbox en `.env.test.local` (no committeadas).
- Corren en CI sólo en `main` y `release/*` branches para no gastar quota.

### 11.4 Seguridad de tests

- Nunca loggear tokens reales.
- Sanitizar fixtures antes de commit.
- Variable `WOMPIKIT_TEST_MODE` requerida en CI para activar suite peligrosa.

---

## 12. Estrategia de documentación

### 12.1 Idiomas

- ES (default), EN (secondary).
- Switcher visible.
- ContentCollections de Astro con frontmatter `locale: es|en`.

### 12.2 Tipos de contenido

| Tipo | Fuente | Ejemplo |
|---|---|---|
| Guías | Manual MDX | "Cómo crear un enlace de pago" |
| API Reference | TSDoc → Markdown | "createPaymentLink()" |
| Tutoriales | Manual MDX con StackBlitz embebido | "Integración con Next.js" |
| Changelog | Changesets | Versión por versión |
| FAQ | Manual MDX | "¿Cómo valido un webhook?" |
| Conceptos | Manual MDX | "OAuth2 Client Credentials" |

### 12.3 Ejemplos ejecutables

- Cada guía tiene al menos un snippet ejecutable.
- Botón "Open in StackBlitz" en cada snippet ≥ 5 líneas.
- Playground enlazado desde la guía correspondiente.

### 12.4 Comentarios en código

- TSDoc en toda API pública.
- Formato:

```typescript
/**
 * Creates a payment link in Wompi SV.
 *
 * @param input - Payment link configuration.
 * @param opts - Optional request options (idempotency, signal).
 * @returns The created payment link.
 * @throws {WompiError} WOMPIKIT_AUTH_FAILED if credentials are invalid.
 * @throws {WompiError} WOMPIKIT_BAD_REQUEST if input is invalid.
 *
 * @example
 * ```ts
 * const link = await wompi.paymentLinks.create({
 *   nombreProducto: "Camisa azul",
 *   precio: 2500, // $25.00 USD
 * });
 * console.log(link.urlEnlace);
 * ```
 */
```

---

## 13. Estrategia de distribución y comunidad

### 13.1 Canales de lanzamiento

| Canal | Cuándo | Formato |
|---|---|---|
| GitHub | Día 0 | Repo público + README + Releases |
| npm | Día 0 | Publish scoped packages |
| Twitter/X | Día 0 | Thread con demo |
| Reddit r/svdevelopers | Día 0 | Texto + repo |
| Reddit r/gtenv | Día 0 | Texto + repo |
| Hacker News Show HN | Día 1-3 | Texto + demo video |
| Discord devs LATAM | Día 1 | Anuncio en #herramientas |
| YouTube | Semana 1 | Video tutorial 10min |
| Dev.to / Hashnode | Semana 1 | Artículo técnico |

### 13.2 Conversación con Wompi

**Timing:** después del MVP funcional (semana 5), antes del lanzamiento público.

**Mensaje propuesto:**

> "Somos un proyecto open source que construye SDKs y componentes UI sobre el API de Wompi SV. No competimos con Wompi; lo complementamos. Nos encantaría saber si Wompi tiene un programa de partners técnicos o sandbox unificado para Guatemala y Panamá. Adjuntamos demo y docs."

**Contacto:** formulario de soporte en wompi.sv + LinkedIn del country manager SV.

**Pedidos concretos:**
1. Sandbox unificado multi-región.
2. Confirmación de roadmap multi-región.
3. Documentación de endpoints no públicos (refunds, payouts si existen).
4. Mención oficial en docs.wompi.sv como "SDK de comunidad".
5. Acceso a changelog privado / beta features.

**Si la respuesta es positiva:**
- Mención "Built with WompiKit" en docs.
- Logo de WompiPartner en wompikit.dev.
- Sandbox gratis.

**Si la respuesta es negativa o nula:**
- Continuar independientemente.
- Documentar públicamente los gaps de la API para pressure orgánico.

### 13.3 Programa de contribuidores

- `good first issue` label para新人友好.
- `help wanted` para features sin owner.
- Reconocimiento público en `CONTRIBUTORS.md` y release notes.
- Discord para preguntas en tiempo real.

---

## 14. Riesgos y mitigaciones

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| Wompi cambia el API sin aviso | Media | Alto | Versionado semver estricto; contrato de tests E2E detecta cambios inmediatamente; comunicación rápida con Wompi |
| Wompi lanza SDK oficial | Media | Medio | Acelerar ventaja en DX y módulos de negocio (billing/analytics) que Wompi no hará |
| Adopción lenta | Alta | Alto | Marketing activo, contenido bilingüe, programa de partners regionales |
| Dev solo se quema | Alta | Alto | Limitar alcance Fase 1; documentar todo para permitir contributors; automatizar CI |
| Sandbox inestable | Media | Medio | Tests E2E sólo en branches protegidos; usar fixtures para CI principal |
| Conflicto de marca con "WompiKit" | Baja | Bajo | Verificar disponibilidad de marca antes de lanzar; tener 3 alternativas de nombre |
| Multi-región tiene API divergente | Alta | Alto | Diseñar factory desde día 1; documentar diferencias en wompikit.dev; no romper compat al agregar región |
| Costo de mantener hosting docs | Baja | Bajo | Cloudflare Pages es gratis; auto-deploy por git |
| Regulación de Hacienda en DTE | Media | Alto | No construir DTE como producto legal; sólo como utilidad técnica con disclaimer |

---

## 15. Métricas y criterios de éxito

### 15.1 Métricas de producto

| Fase | Métrica | Target |
|---|---|---|
| Fase 1 | GitHub stars | 100+ en 30 días |
| Fase 1 | npm downloads/semana | 500+ en 30 días |
| Fase 1 | Merchants en producción | 5+ en 60 días |
| Fase 2 | GitHub stars | 500+ |
| Fase 2 | npm downloads/semana | 2000+ |
| Fase 2 | Merchants en producción | 25+ |
| Fase 3 | GitHub stars | 1000+ |
| Fase 3 | npm downloads/semana | 5000+ |
| Fase 3 | Productos SaaS usándolo | 3+ |
| Fase 4 | Comercios autoalojados | 10+ |
| Fase 5 | Módulos de operación en uso | 3+ |

### 15.2 Métricas técnicas

- Build time CI < 3 min.
- Coverage mínimo 80% en core.
- Zero issues críticos abiertos > 7 días.
- Tiempo medio de respuesta a issue < 48h.

### 15.3 Métricas de comunidad

- Contributors únicos > 10 al año 1.
- Discord activo > 100 miembros.
- Newsletter > 500 suscriptores al año 1.

---

## 16. Glosario

| Término | Definición |
|---|---|
| **Wompi** | Pasarela de pagos de Bancolombia, opera en CO/SV/GT/PA |
| **WompiKit** | Plataforma open source propuesta en este documento |
| **SDK** | Software Development Kit; librería que abstrae una API |
| **3DS** | 3D Secure; protocolo de autenticación de tarjeta |
| **OAuth2** | Protocolo estándar de autorización |
| **Webhook** | Callback HTTP enviado por un servicio al ocurrir un evento |
| **HMAC** | Hash-based Message Authentication Code; firma criptográfica |
| **Idempotency Key** | Identificador único que garantiza que una operación se ejecute una sola vez |
| **MRR** | Monthly Recurring Revenue |
| **ARR** | Annual Recurring Revenue |
| **LTV** | Lifetime Value de un cliente |
| **ARPU** | Average Revenue Per User |
| **DTE** | Documento Tributario Electrónico (factura fiscal SV) |
| **Dunning** | Proceso de reintento de cobro de una factura fallida |
| **Mpos** | Mobile Point of Sale; dispositivo físico de tarjeta |
| **Tap on Phone** | POS virtual sobre un teléfono Android con NFC |
| **Quick Pay** | Pago express sin re-ingresar datos |
| **SV / GT / PA** | El Salvador / Guatemala / Panamá |
| **CA** | Centroamérica |
| **LATAM** | Latinoamérica |
| **DSO** | Days Sales Outstanding |
| **SLA** | Service Level Agreement |
| **DX** | Developer Experience |
| **TSDoc** | JSDoc con extensión TypeScript |
| **Monorepo** | Repositorio único con múltiples paquetes |
| **Workspace** | Unidad lógica dentro de un monorepo |

---

## 17. Referencias externas

- Wompi SV docs: https://docs.wompi.sv/
- Wompi site: https://wompi.sv/
- OAuth2 RFC 6749: https://tools.ietf.org/html/rfc6749
- Stripe API reference: https://stripe.com/docs/api (referencia de diseño)
- Stripe Billing docs: https://stripe.com/docs/billing (referencia conceptual)
- Conventional Commits: https://www.conventionalcommits.org/
- Changesets: https://github.com/changesets/changesets
- Astro Starlight: https://starlight.astro.build/
- Contributor Covenant: https://www.contributor-covenant.org/

---

## 18. Apéndice A — Mapa endpoint-por-endpoint de Wompi SV

| Endpoint | Método | Path | Resource en WompiKit |
|---|---|---|---|
| OAuth2 token | POST | `/connect/token` | `auth` interno |
| Crear enlace | POST | `/EnlacePago` | `paymentLinks.create()` |
| Listar enlaces | GET | `/EnlacePago` | `paymentLinks.list()` |
| Obtener enlace | GET | `/EnlacePago/{id}` | `paymentLinks.get()` |
| Actualizar enlace | POST/PUT | `/EnlacePago/{id}` | `paymentLinks.update()` |
| Activar enlace | PUT | `/EnlacePago/{id}/activar` | `paymentLinks.activate()` |
| Desactivar enlace | PUT | `/EnlacePago/{id}/desactivar` | `paymentLinks.deactivate()` |
| Agregar imagen | POST | `/EnlacePago/{id}/imagen` | `paymentLinks.addImage()` |
| Eliminar imagen | DELETE | `/EnlacePago/{id}/imagen` | `paymentLinks.removeImage()` |
| Crear suscripción | POST | `/EnlacePagoRecurrente` | `recurring.create()` |
| Listar suscripciones | GET | `/EnlacePagoRecurrente` | `recurring.list()` |
| Obtener suscripción | GET | `/EnlacePagoRecurrente/{id}` | `recurring.get()` |
| Actualizar suscripción | PUT | `/EnlacePagoRecurrente/{id}` | `recurring.update()` |
| Desactivar suscripción | POST | `/EnlacePagoRecurrente/{id}` | `recurring.deactivate()` |
| Listar suscriptores | GET | `/EnlacePagoRecurrente/{id}/suscripciones` | `recurring.subscribers()` |
| Crear transacción 3DS | POST | `/TransaccionCompra/3DS` | `transactions.create3DS()` |
| Crear transacción | POST | `/TransaccionCompra` | `transactions.create()` |
| Crear transacción QR | POST | `/TransaccionCompra/PagoQr` | `qr.create()` |
| Finalizar transacción QR | PUT | `/TransaccionCompra/PagoQr/{id}` | `qr.finalize()` |
| Crear transacción Bitcoin | POST | `/TransaccionCompra/Bitcoin` | `bitcoin.create()` |
| Crear transacción Quick Pay | POST | `/TransaccionCompra/Quick-pay` | `quickPay.create()` |
| Crear transacción Mpos | POST | `/TransaccionCompra/Mpos` | `mpos.createTransaction()` |
| Crear transacción Banda | POST | `/TransaccionCompra/Mpos/Banda` | `mpos.createBanda()` |
| Agregar firma Mpos | POST | `/TransaccionCompra/Mpos/{idTransaccion}/firma` | `mpos.addSignature()` |
| Listar transacciones | GET | `/TransaccionCompra` | `transactions.list()` |
| Obtener transacción | GET | `/TransaccionCompra/{id}` | `transactions.get()` |
| Estadísticas diarias | GET | `/TransaccionCompra/estadistica/diaria` | `statistics.daily()` |
| Obtener comprobante | GET | `/TransaccionCompra/{id}/comprobante` | `receipts.get()` |
| Tokenizar tarjeta | POST | `/Tokenizacion` | `tokenization.create()` |
| Obtener cuenta | GET | `/Cuenta` | `account.get()` |
| Eliminar cuenta | DELETE | `/Cuenta` | `account.delete()` |
| Actualizar dirección | PUT | `/Cuenta/{id}/Direccion` | `account.updateAddress()` |
| Obtener regiones | GET | `/api/Regiones` | `regions.list()` |
| Obtener negocio (aplicativo actual) | GET | `/Aplicativo` | `business.get()` |
| Obtener negocio | GET | `/Aplicativo/{idAplicativo}` | `business.getById()` |
| Registrar Tap on Phone | POST | `/Cuenta/{idAplicativo}/TapOnPhone` | `tapOnPhone.register()` |
| Eliminar Tap on Phone | DELETE | `/Cuenta/{idAplicativo}/TapOnPhone` | `tapOnPhone.unregister()` |
| Solicitar Mpos | POST | `/Mpos/Solicitar` | `mpos.request()` |
| Listar Mpos | GET | `/Mpos` | `mpos.list()` |
| Registrar Mpos | POST | `/Mpos/Registrar` | `mpos.register()` |
| Activar Mpos | POST | `/Mpos/{id}/activar` | `mpos.activate()` |
| Desactivar Mpos | POST | `/Mpos/{id}/desactivar` | `mpos.deactivate()` |
| Activar Mpos (cuenta) | POST | `/Cuenta/{idAplicativo}/activar-mpos` | `business.activateMpos()` |

**Total: 43 endpoints documentados.** Todos cubiertos en Fase 1.

---

## 19. Apéndice B — Estado geográfico de Wompi CA

| País | Dominio | Docs públicas | Idioma | Moneda | Bitcoin | Multi-region API |
|---|---|---|---|---|---|---|
| El Salvador | wompi.sv | Sí, completas | Español | USD | Sí | N/A (es la región base) |
| Guatemala | wompi.gt | Parciales | Español | GTQ | Por confirmar | Diferente a SV |
| Panamá | wompi.pa | Parciales | Español | USD | Por confirmar | Diferente a SV |
| Colombia | wompi.co | Sí | Español | COP | Sí | Diferente, fuera de scope |
| Honduras | n/a | No opera | — | — | — | — |
| Nicaragua | n/a | No opera | — | — | — | — |
| Costa Rica | n/a | No opera | — | — | — | — |
| Belice | n/a | No opera | — | — | — | — |
| RD | n/a | No opera | — | — | — | — |

---

## 20. Apéndice C — Anti-patrones prohibidos

Todo PR que introduzca alguno de estos patrones será rechazado:

1. **Comentarios que explican el "qué" en lugar del "por qué".** Cada comentario debe justificarse.
2. **Code smells:** funciones > 50 líneas, archivos > 400 líneas, más de 4 niveles de anidación, más de 5 parámetros por función.
3. **Type escapes:** `any`, `@ts-ignore`, `@ts-expect-error` sin justificación escrita.
4. **Imports relativos profundos:** más de 2 niveles de `../../../`.
5. **Logs con datos sensibles:** tokens, tarjetas, CVV, secretos, PII sin enmascarar.
6. **Errores silenciados:** `catch {}` vacío, sin razón documentada.
7. **Dark patterns de UX:** countdown falso, urgencia falsa, precios tachados inexistentes, scarcity falsa.
8. **Vendoring de dependencias:** copiar código de una lib en lugar de agregarla como dep.
9. **Mutation silenciosa:** mutar argumentos de funciones o parámetros de input.
10. **Tests que no testan:** tests sin assertions reales, snapshot tests triviales.
11. **Dependencias innecesarias:** agregar una dep para usar una sola función.
12. **Force pushes a main** y bypass de CI.
13. **Breaking changes sin major bump.**
14. **Cambios sin changeset.**
15. **Documentación faltante para API pública.**

---

## Cierre

Este documento es la fuente única de verdad para construir WompiKit. Cualquier desviación debe documentarse como ADR (Architecture Decision Record) en `docs/adr/` del repositorio.

El agente implementador debe:

1. Leer este documento completo antes de escribir cualquier código.
2. Confirmar Fase 0 está 100% completa antes de iniciar Fase 1.
3. Publicar Fase 1 como beta y recolectar feedback antes de Fase 2.
4. Mantener el orden de fases; no saltar pasos.
5. Documentar cualquier desviación como ADR.

El agente implementador **NO debe:**

- Inventar endpoints que no estén en Apéndice A.
- Cambiar arquitectura sin ADR.
- Agregar dependencias sin justificación.
- Saltarse tests.
- Publicar versiones sin changeset.
- Asumir disponibilidad de regiones no confirmadas.

**Próxima acción del usuario:** aprobar este documento o solicitar cambios específicos por sección.
