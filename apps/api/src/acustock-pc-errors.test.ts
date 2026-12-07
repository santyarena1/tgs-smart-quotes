import { describe, expect, it } from "vitest";
import { AcustockError } from "@tgs/providers";
import { acustockErrorBody, acustockErrorText, explainField } from "./acustock-pc-errors.js";

const pieces = [{ productId: 101, name: "PROCESADOR AMD RYZEN 7 5700" }, { productId: 102, name: "PLACA DE VIDEO RTX 3070" }];

describe("errores de AcuStock en castellano", () => {
  it("un 422 dice qué pieza falla, con su nombre y sin nombres de campos", () => {
    const err = new AcustockError("Datos inválidos: revisá los campos marcados.", 422, {
      "piezas[1].producto_id": "«PLACA DE VIDEO RTX 3070» está dado de baja en AcuStock (el creador de PCs no lo ofrece).",
      nombre: 'Obligatorio: el nombre de la PC (o "sugerir_nombre": true para armarlo con las fichas de las piezas).',
    });
    const { status, body } = acustockErrorBody(err, pieces);
    expect(status).toBe(422);
    expect(body.kind).toBe("invalid");
    expect(body.message).toMatch(/Corregí lo que está marcado/);
    expect(body.problems).toEqual([
      { field: "piezas[1].producto_id", label: "PLACA DE VIDEO RTX 3070", message: "«PLACA DE VIDEO RTX 3070» está dado de baja en AcuStock (el creador de PCs no lo ofrece).", productId: 102 },
      { field: "nombre", label: "Nombre", message: "Poné el nombre de la PC o tocá «Sugerir nombre».", productId: null },
    ]);
    // Lo que se ve (mensaje, etiqueta y texto) no tiene nombres de campos de la API.
    expect(JSON.stringify([body.message, ...body.problems.map((p) => [p.label, p.message])])).not.toMatch(/sugerir_nombre|producto_id|HTTP/);
  });

  it("los mensajes con jerga de la API se cambian por uno propio", () => {
    expect(explainField("piezas[0]", 'Falta el producto: mandá "producto_id" o "sku".', pieces)).toMatchObject({ label: "PROCESADOR AMD RYZEN 7 5700", message: "Elegí otro producto de AcuStock para esta pieza." });
    expect(explainField("referencia_externa", "Esa referencia ya es de otra PC (id 5).").label).toBe("Presupuesto");
    expect(explainField("campo_nuevo", "Algo claro.").message).toBe("Algo claro.");
    expect(explainField("piezas[9].cantidad", "fuera de rango", pieces)).toMatchObject({ label: "Pieza 10", productId: null });
  });

  it("429: esperar un minuto y reintentar", () => {
    const { status, body } = acustockErrorBody(new AcustockError("Demasiados pedidos", 429));
    expect(status).toBe(429);
    expect(body).toMatchObject({ kind: "busy", retryAfterSeconds: 60 });
    expect(body.message).toMatch(/Reintentar/);
  });

  it("corte de red: mensaje entendible y reintento", () => {
    const { status, body } = acustockErrorBody(new AcustockError("No se pudo conectar con AcuStock", 0));
    expect(status).toBe(503);
    expect(body.kind).toBe("network");
    expect(body.message).not.toMatch(/HTTP|fetch/);
  });

  it("clave rechazada, PC borrada y tienda que rechaza", () => {
    expect(acustockErrorBody(new AcustockError("x", 401)).body.kind).toBe("auth");
    expect(acustockErrorBody(new AcustockError("x", 404)).body.kind).toBe("missing");
    expect(acustockErrorBody(new AcustockError("La tienda rechazó el cambio: timeout.", 502)).body).toMatchObject({ kind: "store", message: "La tienda rechazó el cambio: timeout." });
    expect(acustockErrorBody(new AcustockError("AcuStock respondió HTTP 418", 418)).body.message).not.toMatch(/HTTP/);
  });

  it("texto corto para el último error del listado", () => {
    const err = new AcustockError("Datos inválidos", 422, { precio_fijo: 'Con "precio_modo": "fijo" poné el precio de la PC.' });
    expect(acustockErrorText(err)).toBe("AcuStock no aceptó la PC. Corregí lo que está marcado y probá de nuevo. Precio: Poné un precio mayor a cero.");
  });
});
