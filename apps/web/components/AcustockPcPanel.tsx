"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "../lib/api";
import { formatArs } from "../lib/money";
import { timeAgo } from "../lib/time-ago";
import {
  buildPcRequest,
  describeNotices,
  describeSend,
  expectedStateNotice,
  expectedStateOf,
  LOCKED_MESSAGE,
  type ExpectedState,
  initialForm,
  needsPublishAnyway,
  problemBody,
  webStateInfo,
  type AcuPc,
  type PanelData,
  type PcForm,
  type PcLink,
  type PcOptions,
  type PieceRow,
  type ProblemBody,
  type SendState,
} from "../lib/acustock-pc";
import { NoticeList, PieceEditor, PreviewView, ProblemBox, StatusLine, StepBar } from "./AcustockPcParts";
import { Alert, Loading, Modal, MoneyInput, errorMessage, type Tone } from "./shared";

export function webStateTone(state: string | null | undefined): Tone {
  return webStateInfo(state).tone;
}

type Step = "piezas" | "datos" | "revisar" | "listo";
type Outcome = { action: "created" | "updated" | "published" | "unpublished" | "refreshed"; send?: SendState | null };

const OUTCOME_TITLE: Record<Outcome["action"], string> = {
  created: "Creada en AcuStock",
  updated: "Actualizada en AcuStock",
  published: "Pedido de publicación enviado",
  unpublished: "Se sacó de la web",
  refreshed: "Estado actualizado",
};

/**
 * «Crear o actualizar la PC en AcuStock», en tres pasos: qué producto de AcuStock es cada pieza, los datos de la PC
 * (nombre, precio, armado, categoría, publicación, descripción) y la vista previa que calcula AcuStock antes de mandar.
 * Después muestra en qué quedó (creada, actualizada, publicada o por qué no se publicó) con los links a la web y a AcuStock.
 */
export function AcustockPcPanel({ quoteId, onClose, onChanged }: { quoteId: string; onClose: () => void; onChanged?: () => void }) {
  const [data, setData] = useState<PanelData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rows, setRows] = useState<PieceRow[]>([]);
  const [form, setForm] = useState<PcForm | null>(null);
  const [detail, setDetail] = useState<AcuPc | null>(null);
  const [options, setOptions] = useState<PcOptions | null>(null);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("piezas");
  const [preview, setPreview] = useState<AcuPc | null>(null);
  const [existingId, setExistingId] = useState<number | null>(null);
  const [expected, setExpected] = useState<ExpectedState | null>(null);
  const [previewEditorUrl, setPreviewEditorUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ body: ProblemBody; retry: (() => void) | null } | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const touched = useRef(false);

  /* ————— carga ————— */

  const load = useCallback(async () => {
    try {
      const d = await api<PanelData>(`/quotes/${quoteId}/acustock-pc`);
      setData(d);
      setRows(d.items);
      setDetail(d.pc?.lastResponse ?? null);
      setForm(initialForm(d.quote, d.pc?.lastResponse ?? null, d.pc?.name ?? null, null));
      setLoadError(null);
      if (!d.writeConfigured) return;
      // Opciones del creador (categorías, tipos de armado) y, si la PC ya existe, cómo está hoy en AcuStock.
      void api<PcOptions>("/acustock/pc-options")
        .then((o) => {
          setOptions(o);
          if (!d.pc?.acustockId && !touched.current) setForm((f) => (f && f.categoryId == null ? { ...f, categoryId: o.defaultCategoryId } : f));
        })
        .catch((err) => setOptionsError(friendly(err).message));
      if (d.pc?.acustockId) {
        void api<{ pc: PcLink; detail: AcuPc }>(`/quotes/${quoteId}/acustock-pc/refresh`, { method: "POST" })
          .then((r) => {
            setData((prev) => (prev ? { ...prev, pc: r.pc } : prev));
            setDetail(r.detail);
            if (!touched.current) setForm(initialForm(d.quote, r.detail, r.pc.name, null));
          })
          .catch(() => undefined);
      }
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, [quoteId]);
  useEffect(() => { void load(); }, [load]);

  /* ————— cambios ————— */

  const patchRow = (index: number, change: Partial<PieceRow>) => {
    touched.current = true;
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...change } : r)));
    setPreview(null);
  };
  const patchForm = (change: Partial<PcForm>) => {
    touched.current = true;
    setForm((f) => (f ? { ...f, ...change } : f));
    setPreview(null);
  };

  const missing = useMemo(() => rows.filter((r) => !r.skip && !r.productId), [rows]);
  const pieceCount = rows.filter((r) => !r.skip && r.productId).length;
  const piecesOk = !missing.length && pieceCount > 0;
  const pc = data?.pc ?? null;
  const exists = Boolean(pc?.acustockId) || existingId != null;
  /** Bloqueada en AcuStock («No dejar que Smart Quotes la cambie»): se ve y se calcula, pero no se puede mandar. */
  const locked = Boolean(pc?.locked) || problem?.body.kind === "locked";
  const editorUrl = pc?.editorUrl ?? previewEditorUrl;
  const wasManual = detail?.web?.descripcion_modo === "manual";

  /* ————— acciones ————— */

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setProblem(null);
    try {
      await fn();
    } catch (err) {
      // La tienda rechazó el cambio pero AcuStock lo guardó: viene la PC con su estado nuevo.
      const stored = err instanceof ApiError ? (err.details as { pc?: PcLink } | null)?.pc : undefined;
      if (stored) setData((d) => (d ? { ...d, pc: stored } : d));
      setProblem({ body: friendly(err), retry: () => void run(label, fn) });
    } finally {
      setBusy(null);
    }
  }

  const request = (suggestName = false) => buildPcRequest(rows, form!, { suggestName, wasManualDescription: wasManual });

  const doPreview = () => run("preview", async () => {
    const r = await api<{ pc: AcuPc; existingId: number | null; expectedState?: ExpectedState | null; editorUrl?: string | null }>(`/quotes/${quoteId}/acustock-pc/preview`, { method: "POST", body: request() });
    setPreview(r.pc);
    setExistingId(r.existingId);
    setExpected(r.expectedState ?? null);
    setPreviewEditorUrl(r.editorUrl ?? null);
  });

  const doSuggestName = () => run("suggest", async () => {
    const r = await api<{ pc: AcuPc }>(`/quotes/${quoteId}/acustock-pc/preview`, { method: "POST", body: request(true) });
    if (r.pc.nombre) patchForm({ name: r.pc.nombre });
  });

  const afterChange = (r: { pc: PcLink; detail?: AcuPc }, next: Outcome) => {
    setData((d) => (d ? { ...d, pc: r.pc } : d));
    if (r.detail) setDetail(r.detail);
    // La PC cambió en AcuStock: si se vuelve a editar, la vista previa se calcula de nuevo.
    setPreview(null);
    setOutcome(next);
    setStep("listo");
    onChanged?.();
  };

  const doSave = () => run("save", async () => {
    const r = await api<{ pc: PcLink; created: boolean; detail: AcuPc }>(`/quotes/${quoteId}/acustock-pc`, { method: "POST", body: request() });
    afterChange(r, { action: r.created ? "created" : "updated" });
  });

  const doPublish = (publishAnyway: boolean) => run(publishAnyway ? "publish-anyway" : "publish", async () => {
    const r = await api<{ pc: PcLink; send: SendState; detail: AcuPc }>(`/quotes/${quoteId}/acustock-pc/publish`, { method: "POST", body: { publishAnyway } });
    afterChange(r, { action: "published", send: r.send });
  });

  const doUnpublish = () => run("unpublish", async () => {
    const r = await api<{ pc: PcLink; send: SendState; detail: AcuPc }>(`/quotes/${quoteId}/acustock-pc/unpublish`, { method: "POST" });
    afterChange(r, { action: "unpublished", send: r.send });
  });

  const doRefresh = () => run("refresh", async () => {
    const r = await api<{ pc: PcLink; detail: AcuPc }>(`/quotes/${quoteId}/acustock-pc/refresh`, { method: "POST" });
    afterChange(r, { action: "refreshed" });
  });

  const goTo = (next: Step) => {
    setProblem(null);
    if (next === "datos" || next === "revisar") {
      try {
        if (next === "revisar") request();
      } catch (err) {
        setProblem({ body: { message: errorMessage(err), kind: "other", problems: [] }, retry: null });
        return;
      }
    }
    setStep(next);
    if (next === "revisar" && !preview) void doPreview();
  };

  /** Lleva al paso donde está lo que AcuStock marcó. */
  const fixStep = (body: ProblemBody): Step => (body.problems.some((p) => p.productId != null || p.field.startsWith("piezas")) ? "piezas" : "datos");

  /* ————— pantalla ————— */

  const title = data ? `PC en AcuStock · ${data.quote.number}` : "PC en AcuStock";
  const isBusy = Boolean(busy);
  const saveLabel = exists ? "Actualizar la PC en AcuStock" : "Crear la PC en AcuStock";

  let footer: ReactNode = <button type="button" onClick={onClose}>Cerrar</button>;
  if (data?.writeConfigured && form) {
    if (step === "piezas") {
      footer = (
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>Cerrar</button>
          <span className="spacer" />
          {!piecesOk ? <span className="muted">{missing.length ? `Falta elegir ${missing.length} pieza${missing.length > 1 ? "s" : ""}` : "Elegí al menos una pieza"}</span> : null}
          <button type="button" disabled={!piecesOk} onClick={() => goTo("datos")}>Siguiente: datos de la PC</button>
        </>
      );
    } else if (step === "datos") {
      footer = (
        <>
          <button type="button" className="btn-ghost" onClick={() => goTo("piezas")}>Volver a las piezas</button>
          <span className="spacer" />
          <button type="button" disabled={isBusy} onClick={() => goTo("revisar")}>Siguiente: revisar</button>
        </>
      );
    } else if (step === "revisar") {
      footer = (
        <>
          <button type="button" className="btn-ghost" disabled={isBusy} onClick={() => goTo("datos")}>Volver a los datos</button>
          <span className="spacer" />
          <button type="button" disabled={isBusy || !preview || locked} title={locked ? LOCKED_MESSAGE : undefined} onClick={() => void doSave()}>
            {busy === "save" ? "Mandando a AcuStock…" : saveLabel}
          </button>
        </>
      );
    } else {
      footer = (
        <>
          <button type="button" className="btn-ghost" disabled={isBusy} onClick={() => { setOutcome(null); goTo("piezas"); }}>Editar la PC</button>
          <span className="spacer" />
          <button type="button" onClick={onClose}>Listo</button>
        </>
      );
    }
  }

  return (
    <Modal open title={title} onClose={onClose} wide footer={footer}>
      {!data || !form ? (loadError ? <Alert>{loadError}</Alert> : <Loading label="Leyendo el presupuesto…" />) : !data.writeConfigured ? (
        <Alert tone="info">Para mandar PCs a AcuStock falta cargar la clave de escritura en Configuración › AcuStock.</Alert>
      ) : (
        <div className="acu-panel">
          <StepBar<Step>
            steps={[
              { id: "piezas", label: "Piezas", enabled: !isBusy },
              { id: "datos", label: "Datos de la PC", enabled: !isBusy && piecesOk },
              { id: "revisar", label: "Revisar y mandar", enabled: !isBusy && piecesOk },
              ...(step === "listo" ? [{ id: "listo" as Step, label: "Listo", enabled: false }] : []),
            ]}
            active={step}
            onGo={goTo}
          />

          {locked && problem?.body.kind !== "locked" ? (
            <div className="alert alert-info acu-problem">
              <strong>{LOCKED_MESSAGE}.</strong>
              <span>Alguien la editó en AcuStock y marcó «No dejar que Smart Quotes la cambie». Podés ver la vista previa, pero para mandar cambios hay que desbloquearla allá.</span>
              {editorUrl ? <a href={editorUrl} target="_blank" rel="noreferrer">Abrir en AcuStock ↗</a> : null}
            </div>
          ) : null}

          {problem ? (
            <ProblemBox
              editorUrl={problem.body.kind === "locked" ? editorUrl : null}
              body={problem.body}
              busy={isBusy}
              onRetry={problem.retry}
              onFix={problem.body.problems.length && step !== fixStep(problem.body) ? () => setStep(fixStep(problem.body)) : null}
            />
          ) : null}

          {step === "piezas" ? (
            <>
              <p className="acu-lead">
                {exists
                  ? "Esta PC ya está en AcuStock. Revisá qué producto de AcuStock es cada pieza del presupuesto; los cambios se mandan recién en el último paso."
                  : "Para crear la PC en AcuStock, cada pieza del presupuesto tiene que ser un producto de AcuStock. Las sugerimos por el nombre: revisalas y cambiá las que no coincidan."}
              </p>
              {pc?.acustockId && pc.versionSent != null && pc.versionSent !== data.quote.version ? (
                <Alert tone="info">El presupuesto cambió desde la última vez que se mandó (ahora va por la versión {data.quote.version}). Mandala de nuevo para que AcuStock tenga lo último.</Alert>
              ) : null}
              <div className="acu-pieces">
                {rows.map((r, i) => (
                  <PieceEditor key={`${r.itemName}-${i}`} row={r} problems={problem?.body.problems ?? []} onChange={(c) => patchRow(i, c)} />
                ))}
              </div>
              {data.catalogSyncedAt ? <span className="muted">Stock y fotos del catálogo de AcuStock leído {timeAgo(data.catalogSyncedAt)}. La vista previa del último paso trae el stock de este momento.</span> : null}
            </>
          ) : null}

          {step === "datos" ? (
            <DataStep
              form={form}
              quote={data.quote}
              options={options}
              optionsError={optionsError}
              exists={exists}
              suggesting={busy === "suggest"}
              busy={isBusy}
              onChange={patchForm}
              onSuggest={() => void doSuggestName()}
            />
          ) : null}

          {step === "revisar" ? (
            <>
              {exists ? (
                <Alert tone="info">
                  <strong>Esta PC ya existe en AcuStock{pc?.sku ? ` (SKU ${pc.sku})` : ""}.</strong> Al actualizarla se reemplazan el nombre, el precio, las piezas,
                  la categoría y la descripción{form.useImage ? ", y las fotos" : ""} con lo que ves acá: se pierden los cambios que le hayan hecho a esos datos en AcuStock.
                </Alert>
              ) : null}
              <ReviewHeader form={form} options={options} />
              {busy === "preview" ? <Loading label="AcuStock está calculando el precio, el stock y la compatibilidad…" /> : preview ? (
                <>
                  <span className="muted">Vista previa calculada por AcuStock. Todavía no se guardó nada.</span>
                  <NoticeList notices={[expectedStateNotice(expectedStateOf(expected, preview, form))]} />
                  <PreviewView pc={preview} />
                </>
              ) : !problem ? (
                <button type="button" className="btn-ghost" onClick={() => void doPreview()}>Calcular la vista previa</button>
              ) : null}
            </>
          ) : null}

          {step === "listo" && pc ? (
            <ResultStep
              pc={pc}
              detail={detail}
              outcome={outcome}
              busy={busy}
              onPublish={doPublish}
              onUnpublish={() => void doUnpublish()}
              onRefresh={() => void doRefresh()}
            />
          ) : null}

          {step !== "listo" && pc?.acustockId ? (
            <details className="acu-current">
              <summary>Cómo está hoy en AcuStock: {webStateInfo(pc.webState).label}</summary>
              <StatusLine pc={pc}>
                <PublishButtons pc={pc} busy={busy} onPublish={doPublish} onUnpublish={() => void doUnpublish()} onRefresh={() => void doRefresh()} />
                {pc.lastError ? <Alert>La última vez falló: {pc.lastError}</Alert> : null}
              </StatusLine>
            </details>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

/** Error de la API como cuerpo para la caja de errores, sin textos técnicos. */
function friendly(err: unknown): ProblemBody {
  if (err instanceof ApiError) {
    const body = problemBody(err.details);
    if (body) return body;
    if (err.status === 0) return { message: "Se cortó la conexión con Smart Quotes. Revisá internet y tocá «Reintentar».", kind: "network", problems: [] };
    if (err.status === 429) return { message: "Hubo demasiados pedidos seguidos. Esperá un minuto y tocá «Reintentar».", kind: "busy", problems: [], retryAfterSeconds: 60 };
    if (err.status >= 500) return { message: "Smart Quotes no pudo terminar el pedido. Tocá «Reintentar».", kind: "network", problems: [] };
  }
  return { message: errorMessage(err), kind: "other", problems: [] };
}

/* ————— paso 2 ————— */

function DataStep({
  form, quote, options, optionsError, exists, suggesting, busy, onChange, onSuggest,
}: {
  form: PcForm;
  quote: PanelData["quote"];
  options: PcOptions | null;
  optionsError: string | null;
  exists: boolean;
  suggesting: boolean;
  busy: boolean;
  onChange: (change: Partial<PcForm>) => void;
  onSuggest: () => void;
}) {
  const types = options?.assemblyTypes ?? [];
  return (
    <div className="acu-form">
      <section>
        <label className="acu-label" htmlFor="acu-name">Nombre en la web</label>
        <div className="acu-row">
          <input id="acu-name" value={form.name} maxLength={250} onChange={(e) => onChange({ name: e.target.value })} placeholder="PC GAMER | RYZEN 5 5600X - RAM 16GB - 1TB M.2 - RX 7600 8GB" />
          <button type="button" className="btn-ghost" disabled={busy} onClick={onSuggest} title="AcuStock arma el nombre con las fichas de las piezas">
            {suggesting ? "Armando…" : "Sugerir nombre"}
          </button>
        </div>
      </section>

      <section>
        <span className="acu-label">Precio</span>
        <label className="acu-radio">
          <input type="radio" name="acu-price" checked={form.priceMode === "presupuesto"} onChange={() => onChange({ priceMode: "presupuesto" })} />
          <span><strong>El del presupuesto: {formatArs(quote.priceCents)}</strong><span className="muted">Precio fijo, no cambia solo.</span></span>
        </label>
        <label className="acu-radio">
          <input type="radio" name="acu-price" checked={form.priceMode === "otro"} onChange={() => onChange({ priceMode: "otro" })} />
          <span><strong>Otro precio fijo</strong>
            {form.priceMode === "otro" ? (
              <span className="acu-row"><span className="muted">$</span><MoneyInput aria-label="Precio fijo de la PC" value={form.otherPrice} onChange={(v) => onChange({ otherPrice: v })} placeholder="1.250.000" /></span>
            ) : null}
          </span>
        </label>
        <label className="acu-radio">
          <input type="radio" name="acu-price" checked={form.priceMode === "suma"} onChange={() => onChange({ priceMode: "suma" })} />
          <span><strong>Suma de las piezas + armado</strong><span className="muted">Se actualiza sola cuando cambian los precios de las piezas.</span>
            {form.priceMode === "suma" ? (
              <span className="acu-row">
                <select aria-label="Tipo de armado" value={form.assemblyType} onChange={(e) => onChange({ assemblyType: e.target.value as PcForm["assemblyType"] })}>
                  <option value="monto">Armado en pesos</option>
                  <option value="pct">Armado en % sobre las piezas</option>
                </select>
                {form.assemblyType === "monto" ? (
                  <MoneyInput aria-label="Armado en pesos" value={form.assemblyValue} onChange={(v) => onChange({ assemblyValue: v })} placeholder="0" />
                ) : (
                  <input aria-label="Armado en porcentaje" inputMode="decimal" value={form.assemblyValue} onChange={(e) => onChange({ assemblyValue: e.target.value })} placeholder="8" style={{ maxWidth: 90 }} />
                )}
              </span>
            ) : null}
            {form.priceMode === "suma" && types.length ? (
              <span className="muted">
                Si la PC lleva procesador o mother, AcuStock usa su tipo de armado ({types.map((t) => `${t.name}${t.priceCents ? ` ${formatArs(t.priceCents)}` : ""}`).join(" · ")}) y este valor no se usa. En la vista previa ves cuál toca.
              </span>
            ) : null}
          </span>
        </label>
      </section>

      <section>
        <label className="acu-label" htmlFor="acu-cat">Categoría en la web</label>
        {options ? (
          <select id="acu-cat" value={form.categoryId ?? ""} onChange={(e) => onChange({ categoryId: e.target.value ? Number(e.target.value) : null })}>
            <option value="">{exists ? "La que ya tiene en AcuStock" : "La de siempre para PCs (la elige AcuStock)"}</option>
            {options.categories.map((c) => <option key={c.id} value={c.id}>{c.path}</option>)}
          </select>
        ) : optionsError ? (
          <span className="muted">No se pudieron leer las categorías de AcuStock ({optionsError}). Se usa {exists ? "la que ya tiene" : "la de siempre para PCs"}.</span>
        ) : <span className="muted">Leyendo las categorías de AcuStock…</span>}
      </section>

      <section>
        <span className="acu-label">Publicación</span>
        <label className="acu-radio">
          <input type="radio" name="acu-pub" checked={form.publish} onChange={() => onChange({ publish: true })} />
          <span><strong>Publicarla en la web ya</strong><span className="muted">Si falta stock de alguna pieza, no aparece hasta que entre, salvo que elijas publicarla igual.</span>
            {form.publish ? (
              <label className="check"><input type="checkbox" checked={form.publishAnyway} onChange={(e) => onChange({ publishAnyway: e.target.checked })} /><span>Publicar igual aunque falten piezas con stock</span></label>
            ) : null}
          </span>
        </label>
        <label className="acu-radio">
          <input type="radio" name="acu-pub" checked={!form.publish} onChange={() => onChange({ publish: false })} />
          <span><strong>Guardarla sin publicar</strong><span className="muted">{exists ? "Si estaba en la web, se saca." : "La publicás después desde acá o desde AcuStock."}</span></span>
        </label>
      </section>

      <section>
        <span className="acu-label">Descripción</span>
        <label className="acu-radio">
          <input type="radio" name="acu-desc" checked={form.descMode === "auto"} onChange={() => onChange({ descMode: "auto" })} />
          <span><strong>Automática</strong><span className="muted">AcuStock la arma con las fichas de las piezas y la actualiza sola.</span></span>
        </label>
        <label className="acu-radio">
          <input type="radio" name="acu-desc" checked={form.descMode === "manual"} onChange={() => onChange({ descMode: "manual" })} />
          <span><strong>Escribirla yo</strong></span>
        </label>
        {form.descMode === "manual" ? (
          <div className="acu-form-sub">
            <textarea aria-label="Descripción de la PC" rows={6} value={form.descText} maxLength={20000} onChange={(e) => onChange({ descText: e.target.value })} placeholder="Lo que ve el cliente en la ficha de la PC" />
            <input aria-label="Descripción corta" value={form.descShort} maxLength={400} onChange={(e) => onChange({ descShort: e.target.value })} placeholder="Descripción corta (va debajo del precio, opcional)" />
          </div>
        ) : null}
      </section>

      {quote.imageUrl ? (
        <section className="acu-row">
          <img className="acu-thumb" src={quote.imageUrl} alt="" width={56} height={56} style={{ width: 56, height: 56 }} />
          <label className="check">
            <input type="checkbox" checked={form.useImage} onChange={(e) => onChange({ useImage: e.target.checked })} />
            <span>Usar la foto del presupuesto{exists ? " (reemplaza las fotos que tenga en AcuStock)" : ""}</span>
          </label>
        </section>
      ) : null}
    </div>
  );
}

/* ————— paso 3 y resultado ————— */

function ReviewHeader({ form, options }: { form: PcForm; options: PcOptions | null }) {
  const category = form.categoryId ? options?.categories.find((c) => c.id === form.categoryId)?.path ?? `Categoría ${form.categoryId}` : "La de siempre";
  return (
    <dl className="acu-summary">
      <dt>Nombre</dt><dd>{form.name || "—"}</dd>
      <dt>Categoría</dt><dd>{category}</dd>
      <dt>Publicación</dt><dd>{form.publish ? (form.publishAnyway ? "Se publica ya, aunque falten piezas con stock" : "Se publica ya (si hay stock de todas las piezas)") : "Se guarda sin publicar"}</dd>
      <dt>Descripción</dt><dd>{form.descMode === "manual" ? "Escrita a mano" : "Automática"}</dd>
    </dl>
  );
}

function PublishButtons({ pc, busy, onPublish, onUnpublish, onRefresh }: { pc: PcLink; busy: string | null; onPublish: (anyway: boolean) => void; onUnpublish: () => void; onRefresh: () => void }) {
  const state = pc.webState;
  const online = state === "publicada" || state === "publicada_faltan" || state === "pendiente";
  return (
    <div className="acu-links">
      {needsPublishAnyway(state) ? (
        <button type="button" className="btn-sm" disabled={Boolean(busy)} onClick={() => onPublish(true)}>{busy === "publish-anyway" ? "Publicando…" : "Publicar igual"}</button>
      ) : !online ? (
        <button type="button" className="btn-sm" disabled={Boolean(busy)} onClick={() => onPublish(false)}>{busy === "publish" ? "Publicando…" : "Publicar en la web"}</button>
      ) : null}
      {online || needsPublishAnyway(state) ? (
        <button type="button" className="btn-ghost btn-sm" disabled={Boolean(busy)} onClick={onUnpublish}>{busy === "unpublish" ? "Sacando…" : "Sacar de la web"}</button>
      ) : null}
      <button type="button" className="btn-ghost btn-sm" disabled={Boolean(busy)} onClick={onRefresh}>{busy === "refresh" ? "Leyendo…" : "Actualizar estado"}</button>
    </div>
  );
}

function ResultStep({ pc, detail, outcome, busy, onPublish, onUnpublish, onRefresh }: {
  pc: PcLink;
  detail: AcuPc | null;
  outcome: Outcome | null;
  busy: string | null;
  onPublish: (anyway: boolean) => void;
  onUnpublish: () => void;
  onRefresh: () => void;
}) {
  const info = webStateInfo(pc.webState);
  const send = describeSend(outcome?.send);
  const missingStock = (detail?.piezas ?? []).filter((p) => p.sin_stock).map((p) => p.nombre);
  const notices = describeNotices(detail).filter((n) => n.tone !== "ok");
  return (
    <div className="acu-result">
      <div className={`acu-result-head is-${info.tone}`}>
        <span className="acu-result-icon" aria-hidden="true">{info.tone === "bad" ? "!" : "✓"}</span>
        <div>
          <h3>{outcome ? OUTCOME_TITLE[outcome.action] : "PC en AcuStock"}</h3>
          <strong>{info.label}</strong>
          {needsPublishAnyway(pc.webState) && missingStock.length ? (
            <span>Faltan con stock: {missingStock.join(", ")}.</span>
          ) : info.help ? <span className="muted">{info.help}</span> : null}
        </div>
      </div>
      {send ? <NoticeList notices={[send]} /> : null}
      <StatusLine pc={pc}>
        <PublishButtons pc={pc} busy={busy} onPublish={onPublish} onUnpublish={onUnpublish} onRefresh={onRefresh} />
      </StatusLine>
      {notices.length ? (
        <>
          <span className="acu-label">Avisos de AcuStock</span>
          <NoticeList notices={notices} />
        </>
      ) : null}
    </div>
  );
}
