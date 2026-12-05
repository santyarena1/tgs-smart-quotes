"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { timeAgo } from "../lib/time-ago";
import { Alert, Field, Loading, Modal, errorMessage } from "./shared";

type ConnectionTest = { ok: true; detail: string | null } | { ok: false; error: string };

type CatalogState = {
  configured: boolean;
  writeConfigured: boolean;
  baseUrl: string | null;
  tokenHint: string | null;
  writeTokenHint: string | null;
  pendingFull: boolean;
  syncing: boolean;
  lastSyncAt: string | null;
  lastFullSyncAt: string | null;
  lastCount: number | null;
  lastError: string | null;
  lastErrorAt: string | null;
  products: number;
  productsWithCost: number;
  test?: { read: ConnectionTest; write: ConnectionTest | null };
};

/**
 * Configuración → AcuStock → «Conexión con AcuStock»: la dirección de su API y las dos claves que genera AcuStock.
 *  - Lectura: el catálogo completo (publicado o no) con costo y venta. Lo lee el worker, liviano: completo una vez al día
 *    de madrugada (y al configurar o si cambia el dólar) y solo los cambios cada 3 horas en horario de local.
 *  - Escritura: crear y publicar PCs armadas desde un presupuesto.
 * Las claves se guardan cifradas y no se vuelven a mostrar.
 */
export function AcustockCatalogSettingsSection() {
  const [state, setState] = useState<CatalogState | null>(null);
  const [baseUrl, setBaseUrl] = useState("");
  const [token, setToken] = useState("");
  const [writeToken, setWriteToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const load = useCallback(async () => {
    try {
      const s = await api<CatalogState>("/settings/acustock-catalog");
      setState(s);
      setBaseUrl(s.baseUrl ?? "");
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  // Mientras se lee el catálogo, el estado se actualiza solo cada 10 segundos.
  useEffect(() => {
    if (!state?.syncing) return;
    const timer = window.setInterval(() => {
      void api<CatalogState>("/settings/acustock-catalog").then((s) => setState((prev) => ({ ...s, test: prev?.test }))).catch(() => undefined);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [state?.syncing]);

  async function run(fn: () => Promise<CatalogState>) {
    setBusy(true);
    setError(null);
    try {
      const s = await fn();
      setState(s);
      setBaseUrl(s.baseUrl ?? "");
      setToken("");
      setWriteToken("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
      setConfirmClear(false);
    }
  }

  const save = () => run(() => api<CatalogState>("/settings/acustock-catalog", { method: "PUT", body: { baseUrl: baseUrl.trim(), ...(token.trim() ? { token: token.trim() } : {}), ...(writeToken.trim() ? { writeToken: writeToken.trim() } : {}) } }));
  const syncNow = () => run(() => api<CatalogState>("/settings/acustock-catalog/sync", { method: "POST" }));
  const test = () => run(() => api<CatalogState>("/settings/acustock-catalog/test", { method: "POST" }));
  const clear = () => run(() => api<CatalogState>("/settings/acustock-catalog", { method: "DELETE" }));

  if (state === null) return error ? <Alert>{error}</Alert> : <Loading />;

  return (
    <div className="card card-pad" style={{ maxWidth: 900 }}>
      <h3 className="panel-title">Conexión con AcuStock (Smart Quotes lee y publica en AcuStock)</h3>
      <p className="section-note">
        Con la clave de <strong>lectura</strong>, Smart Quotes trae todo el catálogo de AcuStock (publicado en la web o no) con
        el <strong>costo real</strong> y la venta web, para usarlo en los presupuestos. Con la de <strong>escritura</strong>, cada
        presupuesto puede crear su PC armada en AcuStock y publicarla o despublicarla. Las dos claves se generan en AcuStock y se
        ven una sola vez allá.
      </p>

      {error ? <Alert>{error}</Alert> : null}
      {state.test ? (
        <>
          {state.test.read.ok
            ? <Alert tone="ok">Lectura: conecta{state.test.read.detail ? ` (leído: ${state.test.read.detail})` : ""}. El worker actualiza el catálogo en los próximos 15 minutos.</Alert>
            : <Alert>Lectura: no conecta. {state.test.read.error}</Alert>}
          {state.test.write ? (
            state.test.write.ok
              ? <Alert tone="ok">Escritura: conecta{state.test.write.detail ? ` (${state.test.write.detail})` : ""}. Ya se pueden crear PCs desde los presupuestos.</Alert>
              : <Alert>Escritura: no conecta. {state.test.write.error}</Alert>
          ) : null}
        </>
      ) : null}

      <p>
        Lectura: <strong>{state.configured ? "Conectada" : "Sin configurar"}</strong>
        {state.configured ? (
          <span className="muted">
            {" "}· clave terminada en <code>…{state.tokenHint}</code> · {state.productsWithCost} de {state.products} productos con costo ·
            última lectura {timeAgo(state.lastSyncAt)} (completa {timeAgo(state.lastFullSyncAt)})
            {state.syncing ? "" : state.pendingFull ? " · lectura completa pendiente" : ""}
          </span>
        ) : null}
        {state.configured && state.syncing ? <><br /><strong>Leyendo el catálogo de AcuStock…</strong> <span className="muted">tarda unos minutos; esta pantalla se actualiza sola.</span></> : null}
        <br />
        Escritura: <strong>{state.writeConfigured ? "Conectada" : "Sin configurar"}</strong>
        {state.writeConfigured ? <span className="muted"> · clave terminada en <code>…{state.writeTokenHint}</code></span> : null}
      </p>
      {state.lastError ? <Alert>Última lectura con error ({timeAgo(state.lastErrorAt)}): {state.lastError}</Alert> : null}

      <div className="form-grid">
        <Field label="Dirección de la API de AcuStock" htmlFor="acu-cat-url">
          <input
            id="acu-cat-url"
            type="url"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://acustock.thegamershop.com.ar/api/v1"
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        <Field label="Clave de LECTURA" htmlFor="acu-cat-token">
          <input
            id="acu-cat-token"
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder={state.tokenHint ? `Cargada (…${state.tokenHint}). Dejala vacía para no cambiarla` : "Pegá la clave de lectura"}
            autoComplete="new-password"
            spellCheck={false}
          />
        </Field>
        <Field label="Clave de ESCRITURA" htmlFor="acu-cat-write-token">
          <input
            id="acu-cat-write-token"
            type="password"
            value={writeToken}
            onChange={(e) => setWriteToken(e.target.value)}
            placeholder={state.writeTokenHint ? `Cargada (…${state.writeTokenHint}). Dejala vacía para no cambiarla` : "Pegá la clave de escritura"}
            autoComplete="new-password"
            spellCheck={false}
          />
        </Field>
      </div>

      <div className="form-actions" style={{ flexWrap: "wrap" }}>
        <button type="button" disabled={busy || !baseUrl.trim() || (!state.tokenHint && !token.trim())} onClick={() => void save()}>
          {busy ? "…" : "Guardar y probar"}
        </button>
        {state.configured || state.writeConfigured ? (
          <>
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => void test()}>Probar conexión</button>
            {state.configured ? (
              <button type="button" className="btn-ghost" disabled={busy || state.syncing} onClick={() => void syncNow()}>
                {state.syncing ? "Leyendo…" : "Leer el catálogo ahora"}
              </button>
            ) : null}
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => setConfirmClear(true)}>Desconectar</button>
          </>
        ) : null}
      </div>

      <Modal
        open={confirmClear}
        title="Desconectar AcuStock"
        onClose={() => setConfirmClear(false)}
        footer={
          <>
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => setConfirmClear(false)}>Cancelar</button>
            <button type="button" disabled={busy} onClick={() => void clear()}>Desconectar</button>
          </>
        }
      >
        <p>Se borran la dirección y las dos claves. Los productos ya leídos quedan, pero dejan de actualizarse, y no se pueden crear ni publicar PCs en AcuStock. Las PCs que ya están en AcuStock no se tocan.</p>
      </Modal>
    </div>
  );
}
