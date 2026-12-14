/**
 * Paso «Crear o actualizar la PC en AcuStock»: tipos de lo que devuelve la API (apps/api/src/acustock-pcs.ts) y la lógica
 * pura de la pantalla (armar el pedido, traducir avisos y estados a castellano). Sin React, para poder probarla.
 */
import { formatArs, parseArsToCents } from "./money";

export type Candidate = {
  acustockId: number;
  sku: string;
  name: string;
  stock: number;
  webPriceCents: string;
  costCents: string | null;
  published: boolean | null;
  imageUrl: string | null;
  score: number;
};

export type PieceRow = {
  itemName: string;
  quantity: number;
  notAPiece: boolean;
  candidates: Candidate[];
  productId: number | null;
  productName: string | null;
  skip: boolean;
  freeStock: boolean;
};

/** Una pieza como la calcula AcuStock (más foto y «publicada en la web» del catálogo de Smart Quotes). */
export type AcuPiece = {
  producto_id: number;
  sku?: string;
  nombre: string;
  cantidad: number;
  stock_libre?: boolean;
  precio_unitario?: string;
  disponible?: number;
  sin_control_de_stock?: boolean;
  sin_stock?: boolean;
  /** 23.76: foto, si está en la web (suelta o solo para armado) y si es solo para armado. */
  imagen?: string | null;
  publicado_web?: boolean;
  solo_armado?: boolean;
  /** Lo mismo resuelto por Smart Quotes (lo de AcuStock o, con una versión anterior, el catálogo guardado). */
  imagen_sq?: string | null;
  publicado_web_sq?: boolean | null;
  solo_armado_sq?: boolean;
};

export type AcuNotice = { tipo?: string; nivel?: string; producto_id?: number | null; texto?: string; mensaje?: string } | string;

export type AcuPrice = {
  modo?: "suma" | "fijo";
  armado_tipo?: "monto" | "pct";
  armado_valor?: string | number;
  armado_monto?: string;
  tipo_de_armado?: { nombre?: string; precio?: string; requiere_texto?: string } | null;
  piezas_total?: string;
  precio_suma?: string;
  precio_fijo?: string | null;
  precio_final?: string;
  costo_sin_iva?: string;
  ganancia_sin_iva?: string;
  margen_pct?: number;
  margen_minimo_pct?: number;
  margen_bajo?: boolean;
  bajo_costo?: boolean;
};

export type AcuPc = {
  id?: number | null;
  /** 23.76: link al editor de la PC en AcuStock. */
  editar_url?: string | null;
  /** 23.76 (vista previa): qué pasaría en la web si se guarda así. */
  estado_previsto?: ExpectedState;
  smartquotes?: { bloqueada?: boolean } | null;
  nombre?: string | null;
  piezas?: AcuPiece[];
  precio?: AcuPrice;
  stock_pc?: number | null;
  compatibilidad?: Array<{ nivel?: string; tema?: string; texto?: string; producto_id?: number | null }>;
  avisos?: AcuNotice[];
  web?: {
    publicar?: boolean;
    publicar_igual?: boolean;
    estado?: string;
    estado_texto?: string;
    ayuda?: string;
    link?: string | null;
    categoria_id?: number | null;
    descripcion_modo?: "auto" | "manual";
    descripcion?: string;
    descripcion_corta?: string;
  };
};

export type PcLink = {
  acustockId: number | null;
  sku: string | null;
  name: string | null;
  webState: string | null;
  webStateText: string | null;
  link: string | null;
  editorUrl: string | null;
  versionSent: number | null;
  lastPushedAt: string | null;
  lastCheckedAt: string | null;
  lastError: string | null;
  lastResponse: AcuPc | null;
  /** En AcuStock marcaron «No dejar que Smart Quotes la cambie»: los cambios responden «PC bloqueada». */
  locked?: boolean;
};

export type PanelData = {
  writeConfigured: boolean;
  catalogSyncedAt: string | null;
  quote: { number: string; name: string; version: number; priceCents: string; imageUrl: string | null };
  pc: PcLink | null;
  items: PieceRow[];
};

export type PcOptions = {
  categories: Array<{ id: number; path: string }>;
  defaultCategoryId: number | null;
  assemblyTypes: Array<{ name: string; priceCents: string | null; requires: string }>;
  minMarginPct: number | null;
  assemblyPctMax: number | null;
};

export type SendState = { state: "enviado" | "en_cola" | "no_enviado" | "rechazado" | null; message: string | null };

export type Problem = { field: string; label: string; message: string; productId: number | null };
export type ProblemBody = { message: string; kind: "invalid" | "network" | "busy" | "auth" | "store" | "missing" | "locked" | "other"; problems: Problem[]; retryAfterSeconds?: number };

/* ————— formulario ————— */

export type PcForm = {
  name: string;
  /** presupuesto = el efectivo del presupuesto; otro = otro precio fijo; suma = piezas + armado (se actualiza solo). */
  priceMode: "presupuesto" | "otro" | "suma";
  otherPrice: string;
  assemblyType: "monto" | "pct";
  assemblyValue: string;
  publish: boolean;
  publishAnyway: boolean;
  categoryId: number | null;
  descMode: "auto" | "manual";
  descText: string;
  descShort: string;
  useImage: boolean;
};

/** "651250.00" (pesos de AcuStock) → centavos, sin flotantes. null si no es un monto. */
export function acuPesosToCents(value: string | number | null | undefined): string | null {
  if (value == null) return null;
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(value).trim());
  if (!m) return null;
  const cents = BigInt(m[2]!) * 100n + BigInt(((m[3] ?? "") + "00").slice(0, 2));
  return (m[1] ? -cents : cents).toString();
}

/** "651250.00" → "$ 651.250". */
export const acuPesos = (value: string | number | null | undefined) => {
  const cents = acuPesosToCents(value);
  return cents === null ? "—" : formatArs(cents);
};

/** Formulario inicial: de la PC que ya está en AcuStock si existe; si no, los valores de una PC nueva. */
export function initialForm(quote: PanelData["quote"], pc: AcuPc | null, linkName: string | null, defaultCategoryId: number | null): PcForm {
  const precio = pc?.precio;
  const fixedCents = precio?.modo === "fijo" ? acuPesosToCents(precio.precio_fijo ?? precio.precio_final) : null;
  const priceMode: PcForm["priceMode"] = !pc ? "presupuesto" : precio?.modo === "suma" ? "suma" : fixedCents && fixedCents !== quote.priceCents ? "otro" : "presupuesto";
  const assemblyType = precio?.armado_tipo === "pct" ? "pct" : "monto";
  const assemblyValue = precio?.armado_valor == null ? ""
    : assemblyType === "pct" ? String(precio.armado_valor).replace(".", ",")
    : (acuPesosToCents(precio.armado_valor) ?? "0") === "0" ? "" : formatArs(acuPesosToCents(precio.armado_valor)!).replace(/^\$\s*/, "");
  return {
    name: pc?.nombre ?? linkName ?? quote.name,
    priceMode,
    otherPrice: priceMode === "otro" && fixedCents ? formatArs(fixedCents).replace(/^\$\s*/, "") : "",
    assemblyType,
    assemblyValue,
    publish: pc?.web?.publicar ?? false,
    publishAnyway: pc?.web?.publicar_igual ?? false,
    categoryId: pc?.web?.categoria_id ?? defaultCategoryId,
    descMode: pc?.web?.descripcion_modo === "manual" ? "manual" : "auto",
    descText: pc?.web?.descripcion_modo === "manual" ? pc.web.descripcion ?? "" : "",
    descShort: pc?.web?.descripcion_modo === "manual" ? pc.web.descripcion_corta ?? "" : "",
    useImage: !pc && Boolean(quote.imageUrl),
  };
}

/** "10,5" → 10.5 (porcentaje, no plata). null si no es un número válido. */
export function parsePct(input: string): number | null {
  const t = input.trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null;
  return Number(t);
}

/** Lo que la pantalla manda a la API de Smart Quotes. Tira un Error en castellano si falta algo. */
export type PcRequest = {
  name: string | null;
  suggestName: boolean;
  publish: boolean;
  publishAnyway: boolean | null;
  useImage: boolean;
  categoryId: number | null;
  description: Record<string, unknown>;
  priceMode?: "fijo" | "suma";
  fixedPriceCents?: string | null;
  assembly?: Record<string, unknown> | null;
  pieces: Array<{ itemName: string; quantity: number; productId: number | null; skip: boolean; freeStock: boolean }>;
};

export function buildPcRequest(rows: PieceRow[], form: PcForm, opts: { suggestName?: boolean; wasManualDescription?: boolean } = {}): PcRequest {
  const suggestName = Boolean(opts.suggestName);
  if (!suggestName && !form.name.trim()) throw new Error("Poné el nombre de la PC o tocá «Sugerir nombre».");
  let price: Record<string, unknown>;
  if (form.priceMode === "presupuesto") price = { priceMode: "fijo", fixedPriceCents: null };
  else if (form.priceMode === "otro") {
    let cents: string;
    try {
      cents = parseArsToCents(form.otherPrice);
    } catch {
      throw new Error("Escribí el precio de la PC en pesos, por ejemplo 1.250.000.");
    }
    if (BigInt(cents) <= 0n) throw new Error("El precio de la PC tiene que ser mayor a cero.");
    price = { priceMode: "fijo", fixedPriceCents: cents };
  } else {
    let assembly: Record<string, unknown> | null = null;
    if (form.assemblyValue.trim()) {
      if (form.assemblyType === "pct") {
        const pct = parsePct(form.assemblyValue);
        if (pct === null || pct > 100) throw new Error("El armado en % tiene que ser un número entre 0 y 100, por ejemplo 8 o 7,5.");
        assembly = { type: "pct", pct };
      } else {
        let cents: string;
        try {
          cents = parseArsToCents(form.assemblyValue);
        } catch {
          throw new Error("Escribí el armado en pesos, por ejemplo 45.000.");
        }
        if (BigInt(cents) < 0n) throw new Error("El armado no puede ser negativo.");
        assembly = { type: "monto", cents };
      }
    }
    // Vacío: queda el armado que ya tenga la PC en AcuStock (en una PC nueva, ninguno), o el de su tipo de armado.
    price = { priceMode: "suma", assembly };
  }
  let description: Record<string, unknown>;
  if (form.descMode === "manual") {
    if (!form.descText.trim()) throw new Error("Escribí la descripción de la PC o elegí la automática.");
    description = { mode: "manual", text: form.descText, short: form.descShort.trim() || null };
  } else {
    // «auto» no pisa una descripción escrita a mano en AcuStock: para volver a la automática hay que pedirlo.
    description = { mode: opts.wasManualDescription ? "auto_forzar" : "auto" };
  }
  return {
    name: suggestName ? null : form.name.trim(),
    suggestName,
    publish: form.publish,
    publishAnyway: form.publish && form.publishAnyway ? true : null,
    useImage: form.useImage,
    categoryId: form.categoryId,
    description,
    ...price,
    pieces: rows.map((r) => ({ itemName: r.itemName, quantity: r.quantity, productId: r.skip ? null : r.productId, skip: r.skip, freeStock: !r.skip && r.freeStock })),
  };
}

/* ————— avisos y estados en castellano ————— */

export type Notice = { tone: "bad" | "warn" | "ok"; text: string };

const TECHNICAL_RE = /"[a-z_]+"|\b(publicar_igual|stock_libre|producto_id|true|false)\b/;

/** Avisos de AcuStock (stock, compatibilidad, margen, foto) en lenguaje simple, de lo más grave a lo más leve. */
export function describeNotices(pc: AcuPc | null): Notice[] {
  if (!pc) return [];
  const out: Notice[] = [];
  for (const p of pc.piezas ?? []) {
    if (p.sin_stock) {
      out.push({
        tone: "warn",
        text: `«${p.nombre}» no tiene stock (hay ${p.disponible ?? 0} y la PC lleva ${p.cantidad}). Si la publicás, no aparece en la web hasta que entre stock, salvo que elijas «Publicar igual» o marques la pieza como «Vender sin stock».`,
      });
    }
  }
  for (const c of pc.compatibilidad ?? []) {
    if (!c.texto) continue;
    if (c.nivel === "ok") out.push({ tone: "ok", text: c.texto });
    else out.push({ tone: c.nivel === "grave" ? "bad" : "warn", text: `Compatibilidad: ${c.texto}` });
  }
  const precio = pc.precio;
  if (precio?.bajo_costo) out.push({ tone: "bad", text: "El precio no cubre el costo de las piezas." });
  else if (precio?.margen_bajo) {
    out.push({ tone: "warn", text: `La ganancia queda en ${pct(precio.margen_pct)}, por debajo del mínimo de ${pct(precio.margen_minimo_pct)} que pide AcuStock.` });
  }
  for (const a of pc.avisos ?? []) {
    if (typeof a === "string") {
      if (!TECHNICAL_RE.test(a)) out.push({ tone: "warn", text: a });
      continue;
    }
    // Stock, compatibilidad y margen ya salen arriba con más detalle.
    if (a.tipo === "sin_stock" || a.tipo === "compatibilidad" || a.tipo === "margen") continue;
    // 23.76: «mensaje» es el texto para el vendedor; «texto», el de siempre.
    const text = a.mensaje ?? a.texto;
    if (text && !TECHNICAL_RE.test(text)) out.push({ tone: "warn", text: a.tipo === "imagen" ? text.replace(/^No se cargó una imagen:/, "No se pudo cargar la foto:") : text });
  }
  const order = { bad: 0, warn: 1, ok: 2 } as const;
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}

const pct = (n: number | undefined) => (typeof n === "number" ? `${n.toLocaleString("es-AR", { maximumFractionDigits: 1 })} %` : "—");
export const formatPct = pct;

export type StateInfo = { label: string; tone: "ok" | "info" | "warn" | "bad" | "neutral"; help: string };

/** Estado de la PC en la web, como lo tiene que leer el vendedor. */
export function webStateInfo(state: string | null | undefined): StateInfo {
  switch (state) {
    case "publicada": return { label: "Publicada en la web", tone: "ok", help: "Está en la tienda con el precio y el stock al día." };
    case "pendiente": return { label: "Subiendo a la web", tone: "info", help: "AcuStock la manda a la tienda en los próximos minutos." };
    case "publicada_faltan": return { label: "Publicada, con piezas sin stock", tone: "warn", help: "Está en la tienda aunque falten piezas («Publicar igual»): se vende con la demora de armado." };
    case "oculta_sin_piezas": return { label: "Oculta: faltan piezas con stock", tone: "bad", help: "Estaba en la tienda y se ocultó porque falta alguna pieza. Podés publicarla igual o marcar la pieza como «Vender sin stock»." };
    case "sin_piezas": return { label: "No se publicó: faltan piezas con stock", tone: "bad", help: "No sube a la tienda hasta que haya stock de todas las piezas. Podés publicarla igual o marcar la pieza como «Vender sin stock»." };
    case "no": return { label: "No está publicada", tone: "neutral", help: "Está guardada en AcuStock pero no se muestra en la tienda." };
    default: return { label: "Sin publicar", tone: "neutral", help: "" };
  }
}

/** ¿El estado necesita el botón «Publicar igual»? */
export const needsPublishAnyway = (state: string | null | undefined) => state === "sin_piezas" || state === "oculta_sin_piezas";

/** Qué pasó con el envío a la tienda después de publicar o despublicar. null si no hay nada que contar. */
export function describeSend(send: SendState | null | undefined): Notice | null {
  if (!send?.state || send.state === "enviado") return null;
  if (send.state === "en_cola") return { tone: "warn", text: "La tienda no respondió en este momento: AcuStock lo vuelve a mandar solo. Tocá «Actualizar estado» en unos minutos." };
  if (send.state === "rechazado") return { tone: "bad", text: "La tienda web no aceptó el cambio. AcuStock lo vuelve a intentar en la próxima sincronización." };
  if (send.message && /stock/i.test(send.message)) return { tone: "bad", text: "No se mandó a la tienda: hay piezas sin stock. Tocá «Publicar igual» si querés que se vea igual." };
  if (send.message && !TECHNICAL_RE.test(send.message)) return { tone: "warn", text: send.message };
  return null;
}

/** El cuerpo de error de la API de Smart Quotes, si es uno de AcuStock con detalle. */
export function problemBody(details: unknown): ProblemBody | null {
  const d = details as Partial<ProblemBody> | null;
  if (!d || typeof d.message !== "string" || typeof d.kind !== "string") return null;
  return { message: d.message, kind: d.kind as ProblemBody["kind"], problems: Array.isArray(d.problems) ? d.problems : [], retryAfterSeconds: d.retryAfterSeconds };
}

/* ————— qué pasaría en la web (vista previa) ————— */

export type ExpectedState = "se_publicaria" | "sin_piezas" | "no_se_publica";

/**
 * Qué pasa en la web si se manda así. Lo dice AcuStock desde 23.76 (estado_previsto); con una versión anterior se deduce de
 * la vista previa: sin publicar, o piezas sin stock (que no son «Vender sin stock») sin «Publicar igual».
 */
export function expectedStateOf(sent: ExpectedState | null | undefined, preview: AcuPc | null, form: Pick<PcForm, "publish" | "publishAnyway">): ExpectedState {
  if (sent === "se_publicaria" || sent === "sin_piezas" || sent === "no_se_publica") return sent;
  if (!form.publish) return "no_se_publica";
  const blocked = (preview?.piezas ?? []).some((p) => p.sin_stock) || (typeof preview?.stock_pc === "number" && preview.stock_pc <= 0);
  return blocked && !form.publishAnyway ? "sin_piezas" : "se_publicaria";
}

export function expectedStateNotice(state: ExpectedState): Notice {
  if (state === "se_publicaria") return { tone: "ok", text: "Si la mandás así, se publica en la web." };
  if (state === "sin_piezas") return { tone: "bad", text: "Si la mandás así, no se va a publicar: faltan piezas con stock. Elegí «Publicar igual» en los datos o marcá las piezas como «Vender sin stock»." };
  return { tone: "warn", text: "Se guarda en AcuStock sin publicar en la web." };
}

/** Texto fijo para una PC bloqueada en AcuStock (respuesta «pc_bloqueada» o smartquotes.bloqueada). */
export const LOCKED_MESSAGE = "Esta PC está bloqueada en AcuStock para cambios desde Smart Quotes";
