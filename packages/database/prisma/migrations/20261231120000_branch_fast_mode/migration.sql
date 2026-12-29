-- Modo rápido por local: sin temas animados, sin efectos y sin la versión LITE.
ALTER TABLE "Branch" ADD COLUMN "fastMode" BOOLEAN NOT NULL DEFAULT false;

-- Pedido del dueño: los usuarios de LISANDRO (Av. Lisandro de la Torre) arrancan en modo rápido.
UPDATE "Branch" SET "fastMode" = true WHERE "name" ILIKE '%lisandro%' OR "name" ILIKE '%torre%';
