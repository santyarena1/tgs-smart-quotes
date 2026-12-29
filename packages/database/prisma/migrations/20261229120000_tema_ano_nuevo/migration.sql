-- Tema Año Nuevo en lugar de Navidad: quien tenía Navidad (o ninguno) pasa a Año Nuevo; el resto conserva su elección.
UPDATE "User" SET "uiSkin" = 'anonuevo' WHERE "uiSkin" = 'navidad' OR "uiSkin" IS NULL;
