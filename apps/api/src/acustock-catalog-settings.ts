/**
 * Configuración → AcuStock → «Catálogo con costos»: dirección y clave con las que el worker lee de AcuStock el costo real
 * de cada producto (api/v1/smartquotes-catalogo.php). La clave la genera AcuStock; acá se guarda cifrada y nunca se
 * devuelve. Solo administradores. La lectura la hace el worker (ver @tgs/providers acustock-catalog).
 */
import { BadRequestException, Body, Controller, Delete, Get, Post, Put } from "@nestjs/common";
import { z } from "zod";
import { db } from "@tgs/database";
import { clearAcustockCatalogConnection, saveAcustockCatalogConnection, testAcustockCatalogConnection } from "@tgs/providers";
import { CurrentUser, Roles, ZodPipe, type RequestUser } from "./infrastructure.js";

const iso = (value: Date | null | undefined) => (value ? value.toISOString() : null);

type Row = Awaited<ReturnType<typeof db.acustockCatalogSettings.findUnique>>;

export function catalogSettingsView(row: Row, stats: { products: number; withCost: number }) {
  return {
    configured: Boolean(row?.baseUrl && row?.tokenEnc),
    baseUrl: row?.baseUrl ?? null,
    tokenHint: row?.tokenEnc ? row.tokenHint : null,
    pendingFull: row?.pendingFull ?? true,
    lastSyncAt: iso(row?.lastSyncAt),
    lastFullSyncAt: iso(row?.lastFullSyncAt),
    lastCount: row?.lastCount ?? null,
    lastError: row?.lastError ?? null,
    lastErrorAt: iso(row?.lastErrorAt),
    products: stats.products,
    productsWithCost: stats.withCost,
  };
}

const saveSchema = z
  .object({
    baseUrl: z.string().trim().min(1).max(300),
    token: z.string().trim().max(250).optional(),
  })
  .strict();

@Roles("ADMIN")
@Controller("settings/acustock-catalog")
export class AcustockCatalogSettingsController {
  private async view() {
    const [row, products, withCost] = await Promise.all([
      db.acustockCatalogSettings.findUnique({ where: { id: "singleton" } }),
      db.acustockProduct.count({ where: { availability: { not: "discontinued" } } }),
      db.acustockProduct.count({ where: { availability: { not: "discontinued" }, costCents: { gt: 0n } } }),
    ]);
    return catalogSettingsView(row, { products, withCost });
  }

  @Get()
  get() {
    return this.view();
  }

  /** Guarda la dirección y, si viene, la clave nueva. Prueba la conexión pidiendo un solo producto. */
  @Put()
  async save(@Body(new ZodPipe(saveSchema)) body: z.infer<typeof saveSchema>, @CurrentUser() user: RequestUser) {
    try {
      await saveAcustockCatalogConnection({ baseUrl: body.baseUrl, token: body.token ?? null, userId: user.id });
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : String(error));
    }
    await db.auditLog.create({ data: { userId: user.id, entityType: "AcustockCatalogSettings", entityId: "singleton", action: body.token ? "TOKEN_SET" : "URL_SET" } });
    const test = await testAcustockCatalogConnection();
    return { ...(await this.view()), test };
  }

  @Post("test")
  async test() {
    return { ...(await this.view()), test: await testAcustockCatalogConnection() };
  }

  /** Borra dirección y clave: el worker deja de leer. Los productos ya leídos quedan como estaban. */
  @Delete()
  async clear(@CurrentUser() user: RequestUser) {
    await clearAcustockCatalogConnection(user.id);
    await db.auditLog.create({ data: { userId: user.id, entityType: "AcustockCatalogSettings", entityId: "singleton", action: "CLEARED" } });
    return this.view();
  }
}
