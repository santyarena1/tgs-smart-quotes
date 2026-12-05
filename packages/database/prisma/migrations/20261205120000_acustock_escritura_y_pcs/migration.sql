-- Conexión con AcuStock: clave de escritura (cifrada), producto publicado en la web y PCs armadas creadas desde un presupuesto.
ALTER TABLE "AcustockCatalogSettings" ADD COLUMN "writeTokenEnc" TEXT, ADD COLUMN "writeTokenHint" TEXT;
ALTER TABLE "AcustockProduct" ADD COLUMN "webPublished" BOOLEAN;

CREATE TABLE "AcustockPc" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "acustockId" INTEGER,
    "sku" TEXT,
    "name" TEXT,
    "piecesJson" JSONB NOT NULL DEFAULT '[]',
    "lastResponse" JSONB,
    "webState" TEXT,
    "webStateText" TEXT,
    "link" TEXT,
    "versionSent" INTEGER,
    "lastPushedAt" TIMESTAMP(3),
    "lastCheckedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AcustockPc_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AcustockPc_familyId_key" ON "AcustockPc"("familyId");
ALTER TABLE "AcustockPc" ADD CONSTRAINT "AcustockPc_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "QuoteFamily"("id") ON DELETE CASCADE ON UPDATE CASCADE;
