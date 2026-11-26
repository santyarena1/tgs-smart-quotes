import { catalogSyncState, decideCatalogSync, runAcustockCatalogSync } from "@tgs/providers";

/**
 * Catálogo AcuStock con costos. Cada 15 minutos mira en la base si toca leer (no llama a AcuStock para decidirlo):
 * lectura completa al configurar, de madrugada o si cambió el dólar; cambios cada ACUSTOCK_CATALOG_SYNC_HOURS
 * (3 por defecto) en horario de local. Detalle y motivo (cortes por conexiones en el hosting): @tgs/providers acustock-catalog.
 * Sin la conexión cargada en Configuración › AcuStock no hace nada.
 */
const CHECK_EVERY_MS = 15 * 60_000;

export function deltaEveryHours(raw = process.env.ACUSTOCK_CATALOG_SYNC_HOURS): number {
  const n = Number(raw ?? 3);
  return Number.isFinite(n) && n >= 1 && n <= 24 ? n : 3;
}

export async function catalogSyncTick(now = new Date()) {
  const mode = decideCatalogSync(now, await catalogSyncState(), deltaEveryHours());
  if (!mode) return null;
  return runAcustockCatalogSync(mode);
}

export async function runAcustockCatalogLoop() {
  for (;;) {
    try {
      const result = await catalogSyncTick();
      if (result) console.log(JSON.stringify({ level: "info", task: "acustock-catalog", ...result }));
    } catch (error) {
      console.error(JSON.stringify({ level: "error", task: "acustock-catalog", error: String(error) }));
    }
    await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY_MS));
  }
}
