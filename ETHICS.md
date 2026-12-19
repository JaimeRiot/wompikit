# Principios Éticos y Transparencia del Producto — WompiKit

> **"La tecnología de pagos debe construir confianza, no manipular decisiones."**

El proyecto **WompiKit** se rige por un principio fundamental e inviolable definido en el documento maestro de arquitectura:

### Principio Rector P7: Sin Manipulación ni Patrones Oscuros (*Anti-Dark Patterns*)

Como biblioteca e infraestructura de pagos, el software que producimos procesa transacciones financieras reales de personas y empresas. El código de WompiKit no debe, bajo ninguna circunstancia, facilitar o promover patrones de diseño engañosos o manipulativos (*dark patterns*).

---

## 1. Reglas No Negociables para Componentes de UI y Checkout

1. **Sin Urgencia Artificial:** Ningún componente de WompiKit incluirá temporizadores de cuenta regresiva falsos (*fake countdown timers*) destinados a forzar una decisión de compra bajo estrés cognitivo.
2. **Sin Escasez Falsa:** No se permite simular escasez de inventario ficticia ("¡Solo queda 1 disponible!") sin datos verificables en tiempo real respaldados por el backend del comercio.
3. **Sin Precios Engañosos:** No se permiten precios de referencia tachados ficticios ni descuentos inflados que no correspondan a precios históricos reales.
4. **Claridad Absoluta en Cobros Recurrentes:** En suscripciones y cobros periódicos, los términos de renovación, periodicidad, fecha del próximo cargo y canales de cancelación deben mostrarse de forma explícita y visible antes de solicitar los datos de pago.
5. **Sin "Confirmshaming":** Los botones de rechazo, cancelación o salida no deben utilizar lenguaje emocionalmente manipulador o degradante para disuadir al usuario.
6. **Sin Opciones Preseleccionadas Dañinas (*Negative Option Billing*):** Las casillas de verificación para donaciones no solicitadas, seguros adicionales, propinas obligadas o suscripciones recurrentes nunca deben venir marcadas por defecto.

---

## 2. Privacidad y Seguridad Financiera

1. **Minimización de Datos:** WompiKit únicamente solicita, transmite y procesa los datos estrictamente necesarios para completar la transacción de pago con Wompi.
2. **Cero Retención Indebida:** Ningún componente de frontend o servidor de WompiKit almacenará números completos de tarjeta (PAN) o códigos de seguridad (CVV) en texto claro, cookies, local storage o logs del sistema.
3. **Divulgación de Errores con Honestidad:** Cuando una transacción es declinada o falla, el sistema debe informar al comprador la causa objetiva y el siguiente paso legítimo para resolverlo, sin inducir a cobros duplicados por desesperación.

---

## 3. Cumplimiento y Revisión de Código

Cualquier solicitud de extracción (*Pull Request*) que introduzca o facilite directa o indirectamente patrones oscuros, manipulación psicológica engañosa o prácticas abusivas de cobro será **rechazada de inmediato**, sin excepción.
