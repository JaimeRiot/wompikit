import { rule } from "./dsl.js";
import type { FraudRule } from "./types.js";

export const CentralAmericaFraudPresets: Record<string, () => FraudRule> = {
  highAmount3DS: () =>
    rule("Challenge 3DS en cobros mayores a $500 USD", "preset_high_amount")
      .description("Exige autenticación bancaria 3DS en transacciones elevadas")
      .priority(20)
      .when("amountCents", ">", 50000)
      .setAction("challenge_3ds", 35),

  crossBorderReview: () =>
    rule("Revisión en transacciones transfronterizas", "preset_cross_border")
      .description("Suma puntaje de riesgo si la tarjeta proviene de fuera de Centroamérica")
      .priority(30)
      .when("isCrossBorder", "==", true)
      .setAction("challenge_3ds", 25),

  disposableEmailAlert: () =>
    rule("Alerta por dominio de correo sospechoso", "preset_disposable_email")
      .description("Detecta patrones de correos temporales")
      .priority(40)
      .when("customerEmail", "regex", "@(tempmail|throwaway|yopmail|guerrillamail)\\.")
      .setAction("manual_review", 50),

  microTransactionSpam: () =>
    rule("Prevención de ataques de testing de tarjetas (Carding)", "preset_carding_micro")
      .description("Transacciones menores a $1.00 USD con alta frecuencia")
      .priority(10)
      .when("amountCents", "<=", 100)
      .setAction("challenge_3ds", 30),
};
