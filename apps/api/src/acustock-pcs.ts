/**
 * PC armada en AcuStock desde un presupuesto: sugerir qué producto de AcuStock es cada ítem, vista previa, crear o
 * actualizar (referencia_externa = id del presupuesto), publicar y despublicar. Las PCs se publican SOLO por acá
 * (no por WordPress) cuando la clave de escritura de AcuStock está cargada.
 * Cliente de AcuStock: @tgs/providers acustock-pcs. Nada se manda solo: cada acción sale de un botón.
 */
import { BadRequestException, Body, Controller, Get, HttpException, NotFoundException, Param, Post } from "@nestjs/common";
import { z } from "zod";
import { idSchema } from "@tgs/contracts";
import { db, Prisma } from "@tgs/database";
import {
  AcustockError,
  acustockEditorUrl,
  buildAcustockPcBody,
  getAcustockPc,
  getAcustockPcOptions,
  mergeAcustockPieces,
  pcSummary,
  pesosToCents,
  previewAcustockPc,
  saveAcustockPc,
  setAcustockPcPublished,
  type AcustockPcInput,
} from "@tgs/providers";
import { acustockErrorBody, acustockErrorText, throwAcustockError, type PieceContext } from "./acustock-pc-errors.js";
import { CurrentUser, jsonSafe, ZodPipe, type RequestUser } from "./infrastructure.js";

/* ————— sugerencia de producto por nombre (misma lógica que el Presupuesto Web: apps/web/lib/web-quote.ts) ————— */

const STOP = new Set(["de", "del", "la", "el", "para", "con", "y", "en", "por", "gb", "tb", "mhz", "mm"]);
/** «S/COOLER», «C/FUENTE»: la letra de la abreviatura no es parte del modelo. */
const normalize = (text: string) =>
  text.replace(/\b[a-z]\/(?=[a-z])/gi, " ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** "8G" y "8GB" son lo mismo (AcuStock escribe los dos): se unifican a "8gb"; igual "2T" → "2tb". Solo capacidades: un
 * modelo como «3400G» (4 cifras) no se toca. */
const unit = (t: string) => t.replace(/^(\d{1,3})g$/, "$1gb").replace(/^(\d{1,2})t$/, "$1tb");
const tokens = (text: string) => normalize(text).split(" ").map(unit).filter((t) => t.length > 0 && (t.length > 1 || /[a-z]/.test(t)) && !STOP.has(t));
/** Memoria de notebook: no se sugiere para una PC de escritorio salvo que el ítem la pida. */
const NOTEBOOK_RE = /\b(sodimm|so dimm|notebook|laptop)\b/;
const SPEC_RE = /^\d+(ghz|mhz|hz|gb|tb|mb|w|v|mm|cm|rpm)$/;
/** "2x16gb" es la forma de los módulos, no un modelo. */
const KIT_RE = /^\d+x\d+(gb)?$/;
const modelTokens = (list: string[]) => list.filter((t) => /\d/.test(t) && t.length >= 3 && !SPEC_RE.test(t) && !KIT_RE.test(t));
const VARIANT_RE = /^(ti|super|xt|xtx|gre)$/;
/** Ti, XT, Super… y una letra suelta después de un modelo («5600 X», «A520M K»). */
const variantTokens = (list: string[]) => list.filter((t, i) => VARIANT_RE.test(t) || (t.length === 1 && /[a-z]/.test(t) && /\d/.test(list[i - 1] ?? "")));

/** 0..1: qué tanto se parece un producto de AcuStock al ítem. 0 si no es el mismo modelo, capacidad o variante. */
export function matchScore(itemName: string, candidateName: string, candidateSku: string | null = null): number {
  const item = tokens(itemName);
  const candName = tokens(candidateName);
  const cand = new Set([...candName, ...tokens(candidateSku ?? "")]);
  if (!item.length || !cand.size) return 0;
  if (NOTEBOOK_RE.test(normalize(candidateName)) && !NOTEBOOK_RE.test(normalize(itemName))) return 0;
  const models = modelTokens(item);
  if (models.length && !models.every((m) => cand.has(m))) return 0;
  const specs = item.filter((t) => /^\d+(gb|tb|mb|w)$/.test(t));
  if (specs.some((s) => !cand.has(s))) return 0;
  const itemVariants = variantTokens(item);
  const candVariants = variantTokens(candName);
  if (itemVariants.some((v) => !cand.has(v)) || candVariants.some((v) => !itemVariants.includes(v))) return 0;
  return item.filter((t) => cand.has(t)).length / item.length;
}

const MIN_SCORE = 0.6;
/** Con el número de modelo confirmado alcanza con menos coincidencias (el presupuesto suele traer palabras de más). */
const MIN_SCORE_WITH_MODEL = 0.4;

/** Si el producto de AcuStock sirve como sugerencia para el ítem. */
const isMatch = (name: string, score: number) => score >= (modelTokens(tokens(name)).length ? MIN_SCORE_WITH_MODEL : MIN_SCORE);

/** Ítems que no son piezas: AcuStock pone su propio armado y no maneja garantía extendida. */
const NOT_A_PIECE_RE = /^\s*(armado\b|garant[ií]a extendida)|pc armada|servicio de armado/i;
export const isNotAPiece = (name: string) => NOT_A_PIECE_RE.test(name);

type Candidate = { acustockId: number; sku: string; name: string; stock: number; webPriceCents: string; costCents: string | null; published: boolean | null; imageUrl: string | null; score: number };

const CANDIDATE_SELECT = { acustockId: true, mpn: true, title: true, stockQuantity: true, priceCents: true, costCents: true, webPublished: true, imageUrl: true } as const;
type CandidateRow = { acustockId: number | null; mpn: string; title: string; stockQuantity: number; priceCents: bigint; costCents: bigint | null; webPublished: boolean | null; imageUrl: string | null };

const toCandidate = (r: CandidateRow, score: number): Candidate => ({
  acustockId: r.acustockId!,
  sku: r.mpn,
  name: r.title,
  stock: r.stockQuantity,
  webPriceCents: r.priceCents.toString(),
  costCents: r.costCents?.toString() ?? null,
  published: r.webPublished,
  imageUrl: r.imageUrl && /^https:\/\//i.test(r.imageUrl) ? r.imageUrl : null,
  score,
});

export async function candidatesFor(name: string): Promise<Candidate[]> {
  const list = tokens(name);
  const models = modelTokens(list).slice(0, 3);
  // Palabras con letras más largas (marca, línea): acotan mucho cuando el modelo es un número corto como «240».
  const words = [...new Set(list.filter((t) => /^[a-z]{4,}$/.test(t)))].sort((a, b) => b.length - a.length).slice(0, 2);
  // De la búsqueda más precisa a la más amplia; la primera que trae algo manda.
  const attempts = [[...models, ...words], models, words, ...words.map((w) => [w])].filter((w) => w.length);
  let rows: CandidateRow[] = [];
  for (const attempt of attempts) {
    rows = await db.acustockProduct.findMany({
      where: { acustockId: { not: null }, availability: { not: "discontinued" }, AND: attempt.map((w) => ({ title: { contains: w, mode: "insensitive" as const } })) },
      select: CANDIDATE_SELECT,
      take: 200,
    });
    if (rows.some((r) => isMatch(name, matchScore(name, r.title, r.mpn)))) break;
  }
  return rows
    .map((r) => toCandidate(r, matchScore(name, r.title, r.mpn)))
    .filter((c) => isMatch(name, c.score))
    // El más parecido; a igualdad, con stock y después el más barato.
    .sort((a, b) => b.score - a.score || Number(b.stock > 0) - Number(a.stock > 0) || Number(BigInt(a.webPriceCents) - BigInt(b.webPriceCents)))
    .slice(0, 5);
}

/* ————— presupuesto → piezas ————— */

type SavedPiece = { itemName: string; quantity: number; productId: number | null; sku: string | null; productName: string | null; skip: boolean; freeStock?: boolean };

const savedPieces = (raw: unknown): SavedPiece[] => (Array.isArray(raw) ? (raw as SavedPiece[]) : []);

async function loadQuote(familyId: string) {
  const family = await db.quoteFamily.findUnique({
    where: { id: familyId },
    select: { id: true, visibleNumber: true, internalName: true, webTitle: true, activeVersion: true, heroImageUrl: true, thumbnailUrl: true, acustockPc: true },
  });
  if (!family) throw new NotFoundException("Presupuesto inexistente");
  const version = await db.quoteVersion.findUnique({
    where: { familyId_version: { familyId, version: family.activeVersion } },
    select: { version: true, totalSaleCents: true, webMeta: true, items: { orderBy: { position: "asc" }, select: { frozenName: true, quantity: true } } },
  });
  if (!version) throw new NotFoundException("El presupuesto no tiene versión activa");
  return { family, version };
}

/** SKU de AcuStock por nombre de ítem, cuando el presupuesto web los guardó (mismo SKU que la tienda). */
function webSkus(webMeta: unknown): Map<string, string> {
  const items = (webMeta as { items?: Array<{ name?: string; sku?: string | null }> } | null)?.items ?? [];
  return new Map(items.flatMap((i) => (i.name && i.sku ? [[normalize(i.name), i.sku] as [string, string]] : [])));
}

const https = (url: string | null | undefined) => (url && /^https:\/\//i.test(url) ? url : null);

type PcRow = { acustockId: number | null; sku: string | null; name: string | null; webState: string | null; webStateText: string | null; link: string | null; versionSent: number | null; lastPushedAt: Date | null; lastCheckedAt: Date | null; lastError: string | null; lastResponse: unknown };

/** Link al editor: el que manda AcuStock (23.76, editar_url) o, si no vino, el armado con la dirección de la API. */
function editorUrlOf(pc: unknown, base: string | null, id: number | null): string | null {
  const sent = pc && typeof pc === "object" ? (pc as Record<string, unknown>).editar_url : null;
  return (typeof sent === "string" ? https(sent) : null) ?? (id ? acustockEditorUrl(base, id) : null);
}

/** true si en AcuStock marcaron «No dejar que Smart Quotes la cambie» (23.76, smartquotes.bloqueada). */
function lockedOf(pc: unknown): boolean {
  const sq = pc && typeof pc === "object" ? (pc as Record<string, unknown>).smartquotes : null;
  return Boolean(sq && typeof sq === "object" && (sq as Record<string, unknown>).bloqueada === true);
}

function linkView(row: PcRow | null, base: string | null) {
  if (!row) return null;
  return jsonSafe({ ...row, lastResponse: row.lastResponse ?? null, editorUrl: editorUrlOf(row.lastResponse, base, row.acustockId), locked: lockedOf(row.lastResponse) });
}

async function acustockBase(): Promise<string | null> {
  const s = await db.acustockCatalogSettings.findUnique({ where: { id: "singleton" }, select: { baseUrl: true } });
  return s?.baseUrl ?? null;
}

/**
 * Foto y «publicada en la web» de cada pieza: los manda AcuStock desde 23.76 (imagen, publicado_web, solo_armado); con una
 * versión anterior salen del catálogo guardado en Smart Quotes. Una pieza no publicada se publica solo para armado.
 */
async function withCatalogInfo(pc: Record<string, unknown>): Promise<Record<string, unknown>> {
  const piezas = Array.isArray(pc.piezas) ? (pc.piezas as Array<Record<string, unknown>>) : [];
  const ids = piezas.flatMap((p) => (typeof p.producto_id === "number" ? [p.producto_id] : []));
  if (!ids.length) return pc;
  // Con todo lo que manda AcuStock (23.76) no hace falta leer el catálogo guardado.
  const complete = piezas.every((p) => "imagen" in p && typeof p.publicado_web === "boolean");
  const rows = complete ? [] : await db.acustockProduct.findMany({ where: { acustockId: { in: ids } }, select: { acustockId: true, imageUrl: true, webPublished: true } });
  const byId = new Map(rows.map((r) => [r.acustockId!, r]));
  return {
    ...pc,
    piezas: piezas.map((p) => {
      const r = typeof p.producto_id === "number" ? byId.get(p.producto_id) : undefined;
      const image = typeof p.imagen === "string" ? https(p.imagen) : null;
      return { ...p, imagen_sq: image ?? https(r?.imageUrl), publicado_web_sq: typeof p.publicado_web === "boolean" ? p.publicado_web : r?.webPublished ?? null, solo_armado_sq: p.solo_armado === true };
    }),
  };
}

/* ————— API ————— */

const digits = z.string().regex(/^\d{1,15}$/, "Monto inválido");

const pieceSchema = z.object({
  itemName: z.string().trim().min(1).max(500),
  quantity: z.number().int().min(1).max(999),
  productId: z.number().int().positive().nullable(),
  skip: z.boolean(),
  freeStock: z.boolean().optional(),
}).strict();

const assemblySchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("monto"), cents: digits }).strict(),
  z.object({ type: z.literal("pct"), pct: z.number().min(0).max(100) }).strict(),
]);

const descriptionSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("auto") }).strict(),
  z.object({ mode: z.literal("auto_forzar") }).strict(),
  z.object({ mode: z.literal("manual"), text: z.string().max(20_000), short: z.string().max(400).nullable().optional() }).strict(),
]);

const pcBodySchema = z.object({
  name: z.string().trim().max(250).nullable(),
  suggestName: z.boolean(),
  publish: z.boolean(),
  publishAnyway: z.boolean().nullable(),
  useImage: z.boolean(),
  pieces: z.array(pieceSchema).min(1).max(60),
  /** «fijo» por defecto: el efectivo del presupuesto, salvo que venga otro precio. */
  priceMode: z.enum(["fijo", "suma"]).optional(),
  /** Otro precio fijo en centavos; null = el del presupuesto. */
  fixedPriceCents: digits.nullable().optional(),
  assembly: assemblySchema.nullable().optional(),
  categoryId: z.number().int().positive().nullable().optional(),
  description: descriptionSchema.optional(),
}).strict();
type PcBody = z.infer<typeof pcBodySchema>;

const publishSchema = z.object({ publishAnyway: z.boolean() }).strict();

type Prepared = { input: AcustockPcInput; pieces: SavedPiece[]; version: number; context: PieceContext };

@Controller("quotes")
export class AcustockPcController {
  /** Estado de la PC en AcuStock y, para cada ítem del presupuesto, el producto de AcuStock elegido o sugerido. */
  @Get(":id/acustock-pc")
  async get(@Param("id", new ZodPipe(idSchema)) id: string) {
    const { family, version } = await loadQuote(id);
    const settings = await db.acustockCatalogSettings.findUnique({ where: { id: "singleton" }, select: { writeTokenEnc: true, lastSyncAt: true, baseUrl: true } });
    const saved = new Map(savedPieces(family.acustockPc?.piecesJson).map((p) => [normalize(p.itemName), p]));
    const skus = webSkus(version.webMeta);
    const items = [];
    for (const item of version.items) {
      const key = normalize(item.frozenName);
      const notPiece = isNotAPiece(item.frozenName);
      const candidates = notPiece ? [] : await candidatesFor(item.frozenName);
      // Del presupuesto web: el SKU guardado es el de AcuStock.
      const sku = skus.get(key);
      if (sku && !candidates.some((c) => c.sku === sku)) {
        const r = await db.acustockProduct.findUnique({ where: { mpn: sku }, select: CANDIDATE_SELECT });
        if (r?.acustockId) candidates.unshift(toCandidate(r, 1));
      }
      const prev = saved.get(key);
      // Lo que se eligió la vez anterior y no está entre las sugerencias: se suma para que se vea con su foto y stock.
      if (prev?.productId && !candidates.some((c) => c.acustockId === prev.productId)) {
        const r = await db.acustockProduct.findFirst({ where: { acustockId: prev.productId }, select: CANDIDATE_SELECT });
        if (r?.acustockId) candidates.unshift(toCandidate(r, 0));
      }
      items.push({
        itemName: item.frozenName,
        quantity: item.quantity,
        notAPiece: notPiece,
        candidates,
        // Lo que se eligió la vez anterior manda; si no, la mejor sugerencia.
        productId: prev ? prev.productId : notPiece ? null : candidates[0]?.acustockId ?? null,
        productName: prev ? prev.productName : candidates[0]?.name ?? null,
        skip: prev ? prev.skip : notPiece,
        freeStock: Boolean(prev?.freeStock),
      });
    }
    return jsonSafe({
      writeConfigured: Boolean(settings?.writeTokenEnc),
      catalogSyncedAt: settings?.lastSyncAt ?? null,
      quote: {
        number: family.visibleNumber,
        name: family.webTitle ?? family.internalName,
        version: version.version,
        priceCents: version.totalSaleCents.toString(),
        imageUrl: https(family.heroImageUrl) ?? https(family.thumbnailUrl),
      },
      pc: linkView(family.acustockPc, settings?.baseUrl ?? null),
      items,
    });
  }

  private async input(id: string, body: PcBody): Promise<Prepared> {
    const { family, version } = await loadQuote(id);
    const missing = body.pieces.filter((p) => !p.skip && !p.productId).map((p) => p.itemName);
    if (missing.length) throw new BadRequestException(`Falta elegir el producto de AcuStock para: ${missing.join("; ")}. Si no va en la PC, marcalo «No va».`);
    const ids = [...new Set(body.pieces.flatMap((p) => (p.skip || !p.productId ? [] : [p.productId])))];
    if (!ids.length) throw new BadRequestException("La PC necesita al menos una pieza de AcuStock");
    const known = await db.acustockProduct.findMany({ where: { acustockId: { in: ids } }, select: { acustockId: true, mpn: true, title: true } });
    const byId = new Map(known.map((k) => [k.acustockId!, k]));
    const unknown = body.pieces.filter((p) => !p.skip && p.productId && !byId.has(p.productId)).map((p) => p.itemName);
    if (unknown.length) throw new BadRequestException(`Hay piezas que ya no están en el catálogo de AcuStock: ${unknown.join("; ")}. Elegí otro producto con «Cambiar».`);
    const pieces: SavedPiece[] = body.pieces.map((p) => {
      const k = p.productId ? byId.get(p.productId) : undefined;
      return { itemName: p.itemName, quantity: p.quantity, productId: p.skip ? null : p.productId, sku: p.skip ? null : k?.mpn ?? null, productName: p.skip ? null : k?.title ?? null, skip: p.skip, freeStock: !p.skip && Boolean(p.freeStock) };
    });
    const sent = mergeAcustockPieces(body.pieces.flatMap((p) => (p.skip || !p.productId ? [] : [{ productId: p.productId, quantity: p.quantity, freeStock: p.freeStock }])));
    const imageUrl = body.useImage ? https(family.heroImageUrl) ?? https(family.thumbnailUrl) : null;
    const priceMode = body.priceMode ?? "fijo";
    return {
      version: version.version,
      pieces,
      context: sent.map((p) => ({ productId: p.productId, name: byId.get(p.productId)?.title ?? null })),
      input: {
        externalRef: family.id,
        name: body.suggestName ? null : body.name,
        suggestName: body.suggestName,
        pieces: sent,
        priceMode,
        fixedPriceCents: priceMode === "fijo" ? (body.fixedPriceCents ? BigInt(body.fixedPriceCents) : version.totalSaleCents) : null,
        assembly: priceMode === "suma" && body.assembly ? (body.assembly.type === "monto" ? { type: "monto", cents: BigInt(body.assembly.cents) } : body.assembly) : null,
        publish: body.publish,
        publishAnyway: body.publishAnyway,
        categoryId: body.categoryId ?? null,
        imageUrls: imageUrl ? [imageUrl] : [],
        description: body.description?.mode === "manual" ? { mode: "manual", text: body.description.text, short: body.description.short ?? null } : body.description,
      },
    };
  }

  /** Lo que la pantalla quiere mandar, validado antes de ir a AcuStock (los errores propios también van en castellano). */
  private async prepare(id: string, body: PcBody): Promise<Prepared> {
    const prepared = await this.input(id, body);
    try {
      buildAcustockPcBody(prepared.input, true);
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : String(error));
    }
    return prepared;
  }

  /**
   * Vista previa: precio, margen, compatibilidad, stock y avisos de AcuStock, sin guardar nada. «existingId» avisa si
   * AcuStock ya tiene una PC de este presupuesto (aunque Smart Quotes no lo sepa): mandar la actualiza.
   */
  @Post(":id/acustock-pc/preview")
  async preview(@Param("id", new ZodPipe(idSchema)) id: string, @Body(new ZodPipe(pcBodySchema)) body: PcBody, @CurrentUser() user?: RequestUser) {
    const { input, context } = await this.prepare(id, body);
    let pc: Record<string, unknown>;
    try {
      pc = await previewAcustockPc(input, { actor: actorName(user) });
    } catch (error) {
      throwAcustockError(error, context);
    }
    const estado = typeof pc.estado_previsto === "string" ? pc.estado_previsto : null;
    return jsonSafe({
      pc: await withCatalogInfo(pc),
      existingId: typeof pc.id === "number" ? pc.id : null,
      // 23.76: qué pasaría en la web si se guarda así (se_publicaria | sin_piezas | no_se_publica); null con una versión anterior.
      expectedState: estado === "se_publicaria" || estado === "sin_piezas" || estado === "no_se_publica" ? estado : null,
      editorUrl: typeof pc.id === "number" ? editorUrlOf(pc, await acustockBase(), pc.id) : null,
    });
  }

  /** Crea la PC en AcuStock o actualiza la de este presupuesto (nunca duplica). */
  @Post(":id/acustock-pc")
  async save(@Param("id", new ZodPipe(idSchema)) id: string, @Body(new ZodPipe(pcBodySchema)) body: PcBody, @CurrentUser() user: RequestUser) {
    const { input, pieces, version, context } = await this.prepare(id, body);
    let result: { pc: Record<string, unknown>; created: boolean };
    try {
      result = await saveAcustockPc(input, { actor: actorName(user) });
    } catch (error) {
      return this.fail(id, user.id, error, context, { piecesJson: pieces as unknown as Prisma.InputJsonValue });
    }
    const { pc, created } = result;
    const row = await this.remember(id, user.id, {
      ...pcSummary(pc),
      piecesJson: pieces as unknown as Prisma.InputJsonValue,
      lastResponse: pc as Prisma.InputJsonValue,
      versionSent: version,
      lastPushedAt: new Date(),
      lastCheckedAt: new Date(),
      lastError: null,
    });
    await db.auditLog.create({ data: { userId: user.id, entityType: "AcustockPc", entityId: id, action: "SAVE", metadata: { acustockId: row.acustockId, version, publish: body.publish, created } } });
    return jsonSafe({ pc: linkView(row, await acustockBase()), created, detail: await withCatalogInfo(pc) });
  }

  @Post(":id/acustock-pc/publish")
  async publish(@Param("id", new ZodPipe(idSchema)) id: string, @Body(new ZodPipe(publishSchema)) body: { publishAnyway: boolean }, @CurrentUser() user: RequestUser) {
    return this.setPublished(id, true, body.publishAnyway, user);
  }

  @Post(":id/acustock-pc/unpublish")
  async unpublish(@Param("id", new ZodPipe(idSchema)) id: string, @CurrentUser() user: RequestUser) {
    return this.setPublished(id, false, false, user);
  }

  /** Vuelve a leer de AcuStock el estado de la PC (precio, stock, publicación y link). */
  @Post(":id/acustock-pc/refresh")
  async refresh(@Param("id", new ZodPipe(idSchema)) id: string, @CurrentUser() user: RequestUser) {
    const acustockId = await this.acustockId(id);
    let pc: Record<string, unknown>;
    try {
      pc = await getAcustockPc(acustockId, { actor: actorName(user) });
    } catch (error) {
      throwAcustockError(error);
    }
    const row = await this.remember(id, user.id, { ...pcSummary(pc), lastResponse: pc as Prisma.InputJsonValue, lastCheckedAt: new Date(), lastError: null });
    return jsonSafe({ pc: linkView(row, await acustockBase()), detail: await withCatalogInfo(pc) });
  }

  /**
   * Un error de AcuStock: se guarda el último error y, si la respuesta trae la PC como quedó (502 de la tienda, 409 «PC
   * bloqueada»), también su estado, para que la pantalla lo muestre sin otra lectura.
   */
  private async fail(id: string, userId: string, error: unknown, context: PieceContext = [], extra: Record<string, unknown> = {}): Promise<never> {
    const stored = error instanceof AcustockError && error.payload?.pc && typeof error.payload.pc === "object" ? (error.payload.pc as Record<string, unknown>) : null;
    const row = await this.remember(id, userId, {
      ...extra,
      ...(stored ? { ...pcSummary(stored), lastResponse: stored as Prisma.InputJsonValue, lastCheckedAt: new Date() } : {}),
      lastError: acustockErrorText(error, context),
    });
    const { status, body } = acustockErrorBody(error, context);
    throw new HttpException({ ...body, pc: stored ? linkView(row, await acustockBase()) : undefined }, status);
  }

  private async setPublished(id: string, publish: boolean, publishAnyway: boolean, user: RequestUser) {
    const acustockId = await this.acustockId(id);
    let result: Awaited<ReturnType<typeof setAcustockPcPublished>>;
    try {
      result = await setAcustockPcPublished(acustockId, publish, publishAnyway, { actor: actorName(user) });
    } catch (error) {
      // 502: la tienda rechazó el cambio pero en AcuStock quedó hecho; 409: la PC está bloqueada. Las dos traen la PC.
      return this.fail(id, user.id, error);
    }
    let pc = result.pc;
    // Algunas respuestas traen solo el estado: si no vino la PC completa, se vuelve a leer.
    if (!pc.web) pc = await getAcustockPc(acustockId, { actor: actorName(user) }).catch(() => pc);
    const row = await this.remember(id, user.id, { ...pcSummary(pc), ...(pc.id ? { lastResponse: pc as Prisma.InputJsonValue } : {}), lastCheckedAt: new Date(), lastError: null });
    await db.auditLog.create({ data: { userId: user.id, entityType: "AcustockPc", entityId: id, action: publish ? "PUBLISH" : "UNPUBLISH", metadata: { acustockId, publishAnyway } } });
    return jsonSafe({ pc: linkView(row, await acustockBase()), send: result.send, detail: await withCatalogInfo(pc) });
  }

  private async acustockId(familyId: string): Promise<number> {
    const row = await db.acustockPc.findUnique({ where: { familyId }, select: { acustockId: true } });
    if (!row?.acustockId) throw new BadRequestException("Este presupuesto todavía no tiene su PC en AcuStock: creala primero");
    return row.acustockId;
  }

  /** Guarda lo que se sabe de la PC; los campos null que vienen de pcSummary no pisan lo que ya había. */
  private async remember(familyId: string, userId: string, data: Record<string, unknown>) {
    const clean = Object.fromEntries(Object.entries(data).filter(([k, v]) => v !== null || k === "lastError"));
    return db.acustockPc.upsert({
      where: { familyId },
      create: { familyId, updatedById: userId, ...(clean as object) },
      update: { updatedById: userId, ...(clean as object) },
    });
  }
}

const actorName = (user: RequestUser | undefined) => (user ? user.displayName || user.username : null);

/* ————— opciones del creador de PCs (categorías, tipos de armado), en caché unos minutos ————— */

const OPTIONS_TTL_MS = 5 * 60_000;
let optionsCache: { at: number; value: PcOptions } | null = null;

export type PcOptions = {
  categories: Array<{ id: number; path: string }>;
  defaultCategoryId: number | null;
  assemblyTypes: Array<{ name: string; priceCents: string | null; requires: string }>;
  minMarginPct: number | null;
  assemblyPctMax: number | null;
};

/** La respuesta de smartquotes-opciones.php, solo lo que usa la pantalla de la PC. Tolerante: lo que falta queda vacío. */
export function pcOptionsFrom(raw: Record<string, unknown>): PcOptions {
  const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  const pc = obj(raw.pc);
  const lists = obj(raw.listas);
  const categories = (Array.isArray(lists.categorias) ? lists.categorias : []).flatMap((c) => {
    const o = obj(c);
    return typeof o.id === "number" ? [{ id: o.id, path: String(o.ruta ?? o.nombre ?? o.id) }] : [];
  });
  const field = (Array.isArray(pc.campos) ? pc.campos : []).map(obj).find((f) => f.nombre === "categoria_id");
  const rules = obj(pc.reglas_de_armado);
  const assemblyTypes = (Array.isArray(rules.tipos_de_armado) ? rules.tipos_de_armado : []).map((t) => {
    const o = obj(t);
    return { name: String(o.nombre ?? ""), priceCents: pesosToCents(o.precio)?.toString() ?? null, requires: String(o.requiere_texto ?? "") };
  }).filter((t) => t.name);
  const price = obj(pc.precio);
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
  return {
    categories,
    defaultCategoryId: typeof field?.defecto === "number" ? field.defecto : null,
    assemblyTypes,
    minMarginPct: num(price.margen_minimo_pct),
    assemblyPctMax: num(price.armado_pct_max),
  };
}

/** Estado en AcuStock de todas las PCs de una vez (una sola petición para el listado de Publicación Web). */
@Controller("acustock")
export class AcustockPcListController {
  @Get("pcs")
  async list() {
    const [settings, rows] = await Promise.all([
      db.acustockCatalogSettings.findUnique({ where: { id: "singleton" }, select: { writeTokenEnc: true } }),
      db.acustockPc.findMany({ select: { familyId: true, acustockId: true, webState: true, webStateText: true, link: true, versionSent: true, lastError: true } }),
    ]);
    return { writeConfigured: Boolean(settings?.writeTokenEnc), items: Object.fromEntries(rows.map((r) => [r.familyId, r])) };
  }

  /** Categorías y tipos de armado de AcuStock para la pantalla de la PC (5 minutos en caché). */
  @Get("pc-options")
  async options(@CurrentUser() user?: RequestUser) {
    if (optionsCache && Date.now() - optionsCache.at < OPTIONS_TTL_MS) return optionsCache.value;
    try {
      const value = pcOptionsFrom(await getAcustockPcOptions({ actor: actorName(user) }));
      optionsCache = { at: Date.now(), value };
      return value;
    } catch (error) {
      throwAcustockError(error);
    }
  }
}

/** Con la clave de escritura de AcuStock cargada, las PCs se publican SOLO por AcuStock (no por WordPress). */
export async function publishesThroughAcustock(): Promise<boolean> {
  const s = await db.acustockCatalogSettings.findUnique({ where: { id: "singleton" }, select: { writeTokenEnc: true } });
  return Boolean(s?.writeTokenEnc);
}
