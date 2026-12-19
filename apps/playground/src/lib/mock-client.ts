import { WompiClient } from "@wompikit/core";

/**
 * Wompi client for the playground: tokenization is resolved locally so the
 * demos work without credentials and never send card data to a real API.
 */
export function createMockWompiClient(): WompiClient {
  const client = new WompiClient({
    clientId: "demo_client_id",
    clientSecret: "demo_secret",
  });

  client.tokenization.create = async (input) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    const digits = input.numeroTarjeta.replace(/\D/g, "");
    const last4 = digits.slice(-4).padStart(4, "0");
    const suffix = Math.random().toString(36).slice(2, 10);

    return {
      token: `tok_demo_${suffix}`,
      tarjetaEnmascarada: `•••• •••• •••• ${last4}`,
    };
  };

  return client;
}
