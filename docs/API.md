# API

OpenAPI esta en `/openapi`; health en `/api/health`. Modulos expuestos: auth, products/import, customers, requests, quotes/versions/status/PDF, collections, notifications, dashboard, extension attempts e IA. Todas las entradas de dominio se validan mediante contratos compartidos.

## API para AcuStock (solo lectura)

Expone las colecciones con sus presupuestos completos para que AcuStock los lea. Código: `apps/api/src/acustock-export.ts`.

**Acceso.** Cada pedido lleva el header `Authorization: Bearer <clave>`. La clave se genera en **Configuración → AcuStock** (solo administradores) y se muestra una sola vez; en la base queda solo su hash SHA-256 (tabla `AcustockApiSettings`). Generar una clave nueva invalida la anterior y **Revocar acceso** la borra. Sin clave generada la API responde 503; con una clave distinta, 401. La pantalla muestra cuándo la usó AcuStock por última vez. Rutas de administración: `GET /api/settings/acustock-api`, `POST /api/settings/acustock-api/token` (devuelve la clave) y `DELETE /api/settings/acustock-api/token`.

**Rutas** (con el prefijo `/api` de la API):

- `GET /api/integrations/acustock/collections`: todas las colecciones, también las archivadas (`archived: true`), con su local y `quoteCount`.
- `GET /api/integrations/acustock/collections/{id}`: una colección con cada presupuesto (`quotes[].quote`), en el orden de la colección. Cada presupuesto trae número, nombre interno, tipo (PC / COMBO), local, datos de la tienda (título, publicación, URL) y **todas sus versiones** (`versions`, de la más vieja a la más nueva; `isActive` marca la vigente). Cada versión trae estado, quién la creó, totales (costo, venta, ganancia, markup), observación pública, parte de pago, financiación, datos del presupuesto web (vencimiento y avisos), los PDF generados (tipo y fecha) y los ítems con costo unitario, markup, precio unitario, subtotal, costo total y ganancia.

**Formato.** Montos en centavos de peso como texto (`"65125000"` = $ 651.250). Porcentajes en puntos básicos (`2000` = 20 %). Fechas en ISO 8601 (UTC).

**Lo que no se expone.** Datos del cliente (nombre, teléfono, DNI, CUIT, email, dirección) y el mensaje enviado al cliente.

## Conexión con AcuStock (Smart Quotes lee el catálogo y publica PCs)

Configuración → AcuStock → «Conexión con AcuStock»: la dirección base de la API de AcuStock (`…/api/v1`) y dos claves que genera AcuStock, guardadas cifradas (`AcustockCatalogSettings.tokenEnc` y `writeTokenEnc`). Solo administradores. Rutas de administración: `GET/PUT/DELETE /api/settings/acustock-catalog` y `POST /api/settings/acustock-catalog/test` (prueba la lectura pidiendo un producto y la escritura leyendo las opciones del creador; no guarda nada).

**Catálogo (clave de lectura).** El worker lee `smartquotes-catalogo.php` (`@tgs/providers` › `acustock-catalog.ts`): completo al configurar, de madrugada y si cambia el dólar; los cambios (`?desde=`) cada `ACUSTOCK_CATALOG_SYNC_HOURS` horas (3 por defecto) en horario de local; páginas de 200 con pausa, porque el hosting de AcuStock corta con muchas conexiones. Guarda en `AcustockProduct` el costo con y sin IVA, la venta web (`priceCents`), el stock, si está publicado (`webPublished`) y el id de AcuStock. `GET /api/catalog` acepta `published=si|no`.

**PCs armadas (clave de escritura).** `@tgs/providers` › `acustock-pcs.ts` y `apps/api/src/acustock-pcs.ts`:

- `GET /api/quotes/{id}/acustock-pc`: estado de la PC y, por cada ítem de la versión activa, el producto de AcuStock elegido antes o sugerido por nombre (misma lógica que el Presupuesto Web; el SKU guardado del presupuesto web manda). El armado y la garantía se marcan «no va».
- `POST /api/quotes/{id}/acustock-pc/preview`: vista previa de AcuStock (`calcular: true`), no guarda nada. Devuelve `pc` (con `imagen_sq` y `publicado_web_sq` por pieza, del catálogo guardado) y `existingId` (la PC que ya tiene AcuStock con esa referencia, o null).
- `POST /api/quotes/{id}/acustock-pc`: crea o actualiza la PC con `referencia_externa` = id del presupuesto (un reenvío nunca duplica). Cuerpo: `name`/`suggestName`, `pieces[]` (con `freeStock` = stock libre), `priceMode` (`fijo` por defecto con el efectivo de la versión activa, u otro `fixedPriceCents`; `suma` con `assembly` `{type:"monto",cents}` o `{type:"pct",pct}`), `categoryId`, `description` (`auto`, `auto_forzar` o `manual` con `text`/`short`), `publish`, `publishAnyway`, `useImage`. Responde `pc`, `created` y `detail` (la PC completa de AcuStock).
- `POST /api/quotes/{id}/acustock-pc/publish` (`{ publishAnyway }`), `/unpublish` (responden también `send`: qué pasó con el envío a la tienda) y `/refresh`.
- `GET /api/acustock/pc-options`: categorías y tipos de armado de AcuStock (`smartquotes-opciones.php`, 5 minutos en caché).
- Errores: `{ message, kind, problems[] }` en castellano (`kind`: invalid, network, busy, auth, store, missing, locked, other); cada problema trae `label` (el campo o el nombre de la pieza) y `message`. Los cortes de red se reintentan dos veces; un 429 no (la pantalla ofrece «Reintentar» con cuenta regresiva).
- AcuStock 23.76 (con respaldo a versiones anteriores): la vista previa devuelve además `expectedState` (de `estado_previsto`) y `editorUrl` (de `editar_url`); la foto y «publicada en la web» de cada pieza salen de `imagen`/`publicado_web`/`solo_armado` (si no vienen, del catálogo guardado); los 422 usan `errores[]` (con `producto_id`) y los 429, `reintentar_en`. Un 409 `pc_bloqueada` responde `kind: "locked"` con «Esta PC está bloqueada en AcuStock para cambios desde Smart Quotes» y la PC como está (`pc.locked`).
- `GET /api/acustock/pcs`: estado de todas las PCs de una vez, para el listado de Publicación Web.

Lo que se sabe de cada PC queda en `AcustockPc` (id y SKU en AcuStock, piezas elegidas, última respuesta, estado en la web, link, versión enviada, último error). Con la clave de escritura cargada, `POST /api/external-module/quote-families/{id}/publish` responde 409 y «Preparar y publicar» prepara sin publicar por WordPress: las PCs se publican solo por AcuStock. Despublicar por WordPress sigue disponible.
