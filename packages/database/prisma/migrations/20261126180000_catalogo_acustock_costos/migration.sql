-- Catálogo AcuStock con costo real: el costo (con y sin IVA) se guarda aparte de la venta web (priceCents).
-- Solo agrega columnas y la tabla de la conexión; no toca datos existentes.
ALTER TABLE "AcustockProduct" ADD COLUMN "costCents" BIGINT;
ALTER TABLE "AcustockProduct" ADD COLUMN "costNetCents" BIGINT;
ALTER TABLE "AcustockProduct" ADD COLUMN "costOrigin" TEXT;
ALTER TABLE "AcustockProduct" ADD COLUMN "ivaBps" INTEGER;
ALTER TABLE "AcustockProduct" ADD COLUMN "ownStock" INTEGER;
ALTER TABLE "AcustockProduct" ADD COLUMN "acustockId" INTEGER;
ALTER TABLE "AcustockProduct" ADD COLUMN "costSyncedAt" TIMESTAMP(3);

CREATE TABLE "AcustockCatalogSettings" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "baseUrl" TEXT,
    "tokenEnc" TEXT,
    "tokenHint" TEXT,
    "updatedById" TEXT,
    "cursor" TEXT,
    "rate" TEXT,
    "pendingFull" BOOLEAN NOT NULL DEFAULT true,
    "lastSyncAt" TIMESTAMP(3),
    "lastFullSyncAt" TIMESTAMP(3),
    "lastCount" INTEGER,
    "lastError" TEXT,
    "lastErrorAt" TIMESTAMP(3),
    "lockedUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AcustockCatalogSettings_pkey" PRIMARY KEY ("id")
);
