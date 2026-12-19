import type { WompiRegion } from "@wompikit/types";
import { Hono } from "hono";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { getTenantWompiClient, wompiFailureResponse } from "../utils/wompi.js";

export const paymentLinksRouter = new Hono();
paymentLinksRouter.use("*", requireAuth);

const createLinkSchema = z.object({
  region: z.enum(["sv", "gt", "pa"]).default("sv"),
  monto: z.number().min(0.01, "monto must be at least 0.01 USD"),
  nombreProducto: z.string().min(1, "nombreProducto is required"),
  descripcionProducto: z.string().optional(),
  identificadorEnlaceComercio: z.string().optional(),
  urlRedirect: z.string().url().optional(),
  formaPago: z
    .object({
      permitirTarjetaCreditoDebido: z.boolean().optional(),
      permitirPagoConPuntoAgricola: z.boolean().optional(),
      permitirPagoEnCuotasAgricola: z.boolean().optional(),
      permitirPagoEnBitcoin: z.boolean().optional(),
      permitePagoQuickPay: z.boolean().optional(),
      permitePagoNequi: z.boolean().optional(),
    })
    .optional(),
});

paymentLinksRouter.get("/", async (c) => {
  const tenantId = c.get("tenantId");
  const region = (c.req.query("region") || "sv") as WompiRegion;
  const page = Number(c.req.query("page") || 1);
  const pageSize = Number(c.req.query("pageSize") || 20);

  try {
    const { client } = await getTenantWompiClient(tenantId, region);
    const links = await client.paymentLinks.list({ page, pageSize });
    return c.json({ success: true, links });
  } catch (err: unknown) {
    return wompiFailureResponse(
      c,
      err,
      "[payment-links] list failed",
      "Failed to fetch payment links. Verify that Wompi credentials are configured for this region."
    );
  }
});

paymentLinksRouter.post("/", async (c) => {
  const tenantId = c.get("tenantId");
  const body = await c.req.json().catch(() => ({}));
  const parsed = createLinkSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, errors: parsed.error.flatten() }, 400);
  }

  const { region, ...linkData } = parsed.data;

  try {
    const { client } = await getTenantWompiClient(tenantId, region);
    const payload: Parameters<typeof client.paymentLinks.create>[0] = {
      nombreProducto: linkData.nombreProducto,
      monto: linkData.monto,
    };
    if (linkData.descripcionProducto) {
      payload.infoProducto = { descripcionProducto: linkData.descripcionProducto };
    }
    if (linkData.urlRedirect) {
      payload.configuracion = { urlRedirect: linkData.urlRedirect };
    }
    if (linkData.identificadorEnlaceComercio) {
      payload.identificadorEnlaceComercio = linkData.identificadorEnlaceComercio;
    }
    if (linkData.formaPago) {
      payload.formaPago = linkData.formaPago;
    }

    const link = await client.paymentLinks.create(payload);

    return c.json({ success: true, link }, 201);
  } catch (err: unknown) {
    return wompiFailureResponse(
      c,
      err,
      "[payment-links] create failed",
      "Failed to create payment link. Verify that Wompi credentials are configured for this region."
    );
  }
});

paymentLinksRouter.get("/:id", async (c) => {
  const tenantId = c.get("tenantId");
  const id = c.req.param("id");
  const region = (c.req.query("region") || "sv") as WompiRegion;

  try {
    const { client } = await getTenantWompiClient(tenantId, region);
    const link = await client.paymentLinks.get(id);
    return c.json({ success: true, link });
  } catch (err: unknown) {
    return wompiFailureResponse(
      c,
      err,
      "[payment-links] get failed",
      "Failed to retrieve payment link. Verify that Wompi credentials are configured for this region."
    );
  }
});
