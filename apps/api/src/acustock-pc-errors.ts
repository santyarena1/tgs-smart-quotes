/**
 * Errores de AcuStock (PCs armadas) en castellano para la pantalla: qué campo o qué pieza falla, sin nombres técnicos
 * («referencia_externa», «producto_id», códigos HTTP). La pantalla recibe { message, kind, problems } y decide qué ofrecer
 * (corregir, reintentar o esperar).
 */
import { HttpException } from "@nestjs/common";
import { AcustockError } from "@tgs/providers";

export type AcustockProblem = { field: string; label: string; message: string; productId: number | null };
export type AcustockErrorKind = "invalid" | "network" | "busy" | "auth" | "store" | "missing" | "locked" | "other";
export type AcustockErrorBody = { message: string; kind: AcustockErrorKind; problems: AcustockProblem[]; retryAfterSeconds?: number };

/** Qué pieza es cada posición de "piezas" en el pedido (ya unificadas), para nombrarla. */
export type PieceContext = Array<{ productId: number; name: string | null }>;

/** Texto de AcuStock pensado para programadores (nombres de campos entre comillas, true/false). */
const TECHNICAL_RE = /"[a-z_]+"|\b(producto_id|referencia_externa|sugerir_nombre|precio_modo|precio_fijo|armado_valor|armado_tipo|descripcion_modo|publicar_igual|stock_libre|payload|true|false|PUT|POST)\b/;

const FIELD_TEXT: Record<string, { label: string; fallback: string }> = {
  piezas: { label: "Piezas", fallback: "La PC necesita al menos una pieza de AcuStock." },
  nombre: { label: "Nombre", fallback: "Poné el nombre de la PC o tocá «Sugerir nombre»." },
  sugerir_nombre: { label: "Nombre", fallback: "AcuStock no puede armar el nombre solo porque las piezas no tienen la ficha cargada. Escribilo a mano." },
  precio_fijo: { label: "Precio", fallback: "Poné un precio mayor a cero." },
  precio_modo: { label: "Precio", fallback: "Elegí si el precio es fijo o la suma de las piezas más el armado." },
  armado_tipo: { label: "Armado", fallback: "Elegí si el armado es un monto en pesos o un porcentaje." },
  armado_valor: { label: "Armado", fallback: "Revisá el valor del armado: no puede ser negativo ni pasarse del máximo de AcuStock." },
  categoria_id: { label: "Categoría", fallback: "Esa categoría no existe en AcuStock. Elegí otra." },
  descripcion: { label: "Descripción", fallback: "Escribí la descripción o elegí la automática." },
  descripcion_corta: { label: "Descripción corta", fallback: "La descripción corta es demasiado larga (hasta 400 letras)." },
  descripcion_modo: { label: "Descripción", fallback: "Elegí si la descripción es automática o escrita a mano." },
  referencia_externa: { label: "Presupuesto", fallback: "Este presupuesto ya está vinculado a otra PC de AcuStock. Avisale al administrador para que lo revise." },
  imagenes: { label: "Foto", fallback: "La foto del presupuesto no se pudo usar: tiene que ser un link https a una imagen." },
  publicar: { label: "Publicación", fallback: "No se pudo leer si la PC se publica o no." },
  publicar_igual: { label: "Publicación", fallback: "No se pudo leer «Publicar igual»." },
  pc: { label: "PC", fallback: "AcuStock no pudo guardar la PC." },
};

const PIECE_RE = /^piezas\[(\d+)\](?:\.(\w+))?$/;

/** Un campo marcado por AcuStock → etiqueta y mensaje para la persona. */
export function explainField(field: string, message: string, pieces: PieceContext = []): AcustockProblem {
  const piece = PIECE_RE.exec(field);
  if (piece) {
    const index = Number(piece[1]);
    const known = pieces[index];
    const sub = piece[2] ?? "";
    const fallback = sub === "cantidad" ? "La cantidad tiene que ser entre 1 y 999." : "Elegí otro producto de AcuStock para esta pieza.";
    return {
      field,
      label: known?.name ? known.name : `Pieza ${index + 1}`,
      message: TECHNICAL_RE.test(message) ? fallback : message,
      productId: known?.productId ?? null,
    };
  }
  const text = FIELD_TEXT[field];
  if (!text) return { field, label: "Otro dato", message: TECHNICAL_RE.test(message) ? "AcuStock marcó un dato que no reconocemos. Probá de nuevo o abrí la PC en AcuStock." : message, productId: null };
  return { field, label: text.label, message: TECHNICAL_RE.test(message) || !message.trim() ? text.fallback : message, productId: null };
}

/** Texto de la API pensado para el vendedor («mensaje», 23.76), si vino y no tiene jerga. */
const userText = (payload: Record<string, unknown> | null): string | null => {
  const t = typeof payload?.mensaje === "string" ? payload.mensaje.trim() : "";
  return t && !TECHNICAL_RE.test(t) ? t : null;
};

/**
 * 23.76: «errores» = [{ campo, texto, posicion?, producto_id? }], ya en castellano. Cada error de pieza se nombra con la
 * pieza (por producto_id; si no, por posición). null si no vino: se usan los «campos» de siempre.
 */
function problemsFromErrores(payload: Record<string, unknown> | null, pieces: PieceContext): AcustockProblem[] | null {
  const list = Array.isArray(payload?.errores) ? (payload!.errores as Array<Record<string, unknown>>) : null;
  if (!list?.length) return null;
  return list.map((e) => {
    const field = typeof e.campo === "string" ? e.campo : "pc";
    const text = typeof e.texto === "string" ? e.texto.trim() : "";
    const pid = typeof e.producto_id === "number" ? e.producto_id : null;
    const position = typeof e.posicion === "number" ? e.posicion : null;
    const piece = pid != null ? pieces.find((p) => p.productId === pid) : position != null ? pieces[position - 1] : undefined;
    if (field.startsWith("piezas[") || pid != null) {
      const message = text.replace(/^Pieza \d+:\s*/, "");
      return { field, label: piece?.name ?? (position != null ? `Pieza ${position}` : "Pieza"), message: !message || TECHNICAL_RE.test(message) ? explainField(field, message, pieces).message : message, productId: pid ?? piece?.productId ?? null };
    }
    const fallback = explainField(field, text, pieces);
    // «Nombre: …» → la etiqueta es nuestra y el texto, el de AcuStock sin repetir el campo.
    const message = text.replace(/^[^:]{1,40}:\s*/, "");
    return { ...fallback, message: message && !TECHNICAL_RE.test(message) ? message : fallback.message };
  });
}

/** El texto fijo que pidió el dueño para una PC bloqueada en AcuStock (409 «pc_bloqueada»). */
export const LOCKED_MESSAGE = "Esta PC está bloqueada en AcuStock para cambios desde Smart Quotes";

/** El error de AcuStock (o de Smart Quotes antes de mandar) como respuesta para la pantalla. */
export function acustockErrorBody(error: unknown, pieces: PieceContext = []): { status: number; body: AcustockErrorBody } {
  if (!(error instanceof AcustockError)) {
    const message = error instanceof Error ? error.message : String(error);
    return { status: 400, body: { message, kind: "other", problems: [] } };
  }
  const s = error.status;
  const payload = error.payload;
  if (s === 409 && payload?.codigo === "pc_bloqueada") {
    return { status: 409, body: { message: `${LOCKED_MESSAGE}. Para actualizarla desde acá, desbloqueala en AcuStock › PCs armadas. No se cambió nada.`, kind: "locked", problems: [] } };
  }
  if (s === 422) {
    const problems = problemsFromErrores(payload, pieces) ?? Object.entries(error.fields ?? {}).map(([field, msg]) => explainField(field, String(msg), pieces));
    return {
      status: 422,
      body: {
        message: problems.length ? "AcuStock no aceptó la PC. Corregí lo que está marcado y probá de nuevo." : userText(payload) ?? (TECHNICAL_RE.test(error.message) ? "AcuStock no aceptó la PC." : error.message),
        kind: "invalid",
        problems,
      },
    };
  }
  if (s === 429) {
    const wait = typeof payload?.reintentar_en === "number" && payload.reintentar_en > 0 ? Math.min(Math.round(payload.reintentar_en), 3600) : 60;
    const when = wait >= 120 ? `${Math.round(wait / 60)} minutos` : wait > 60 ? "un par de minutos" : "un minuto";
    return { status: 429, body: { message: `AcuStock está recibiendo demasiados pedidos seguidos. Esperá ${when} y tocá «Reintentar».`, kind: "busy", problems: [], retryAfterSeconds: wait } };
  }
  if (s === 0 || s === 500 || s === 503 || s === 504) {
    return {
      status: 503,
      body: {
        message: s === 503 && error.message && !/HTTP/.test(error.message)
          ? `AcuStock no está disponible: ${error.message}`
          : "No se pudo hablar con AcuStock (probamos tres veces). Revisá la conexión y tocá «Reintentar».",
        kind: "network",
        problems: [],
      },
    };
  }
  if (s === 401 || s === 403) {
    return { status: 400, body: { message: "AcuStock no acepta la clave de escritura. Generá una nueva en AcuStock y cargala en Configuración › AcuStock.", kind: "auth", problems: [] } };
  }
  if (s === 404) {
    return { status: 404, body: { message: "La PC ya no está en AcuStock (puede que la hayan borrado allá). Mandala de nuevo para crearla.", kind: "missing", problems: [] } };
  }
  if (s === 502) {
    return { status: 502, body: { message: error.message || "La tienda web no aceptó el cambio. AcuStock lo vuelve a intentar solo.", kind: "store", problems: [] } };
  }
  return { status: 400, body: { message: userText(payload) ?? (TECHNICAL_RE.test(error.message) || /HTTP/.test(error.message) ? "AcuStock respondió con un error. Probá de nuevo en un rato." : error.message), kind: "other", problems: [] } };
}

/** Tira el error como respuesta HTTP con el cuerpo de arriba. */
export function throwAcustockError(error: unknown, pieces: PieceContext = []): never {
  const { status, body } = acustockErrorBody(error, pieces);
  throw new HttpException(body, status);
}

/** Texto corto para guardar como «último error» (se ve en el listado de Publicación Web). */
export function acustockErrorText(error: unknown, pieces: PieceContext = []): string {
  const { body } = acustockErrorBody(error, pieces);
  return body.problems.length ? `${body.message} ${body.problems.map((p) => `${p.label}: ${p.message}`).join(" · ")}` : body.message;
}
