"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import { timeAgo } from "../lib/time-ago";
import { Alert, Field, Loading, Modal, errorMessage } from "./shared";

type CatalogState = {
  configured: boolean;
  baseUrl: string | null;
  tokenHint: string | null;
  pendingFull: boolean;
  lastSyncAt: string | null;
  lastFullSyncAt: string | null;
  lastCount: number | null;
  lastError: string | null;
  lastErrorAt: string | null;
  products: number;
  productsWithCost: number;
  test?: { ok: true; sample: string | null } | { ok: false; error: string };
};

/**
 * Configuración → AcuStock → «Catálogo con costos»: la dirección y la clave que genera AcuStock para leer el costo real de
 * cada producto. La clave se guarda cifrada y no se vuelve a mostrar. La lectura la hace el worker, liviana: completa una
 * vez al día de madrugada (y al configurar o si cambia el dólar) y solo los cambios cada 3 horas en horario de local.
 */
export function AcustockCatalogSettingsSection() {
  const [state, setState] = useState<CatalogState | null>(null);
  const [baseUrl, setBaseUrl] = useState("");
  const [token, setToken] = useState("");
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

  async function run(fn: () => Promise<CatalogState>) {
    setBusy(true);
    setError(null);
    try {
      const s = await fn();
      setState(s);
      setBaseUrl(s.baseUrl ?? "");
      setToken("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
      setConfirmClear(false);
    }
  }

  const save = () => run(() => api<CatalogState>("/settings/acustock-catalog", { method: "PUT", body: { baseUrl: baseUrl.trim(), ...(token.trim() ? { token: token.trim() } : {}) } }));
  const test = () => run(() => api<CatalogState>("/settings/acustock-catalog/test", { method: "POST" }));
  const clear = () => run(() => api<CatalogState>("/settings/acustock-catalog", { method: "DELETE" }));

  if (state === null) return error ? <Alert>{error}</Alert> : <Loading />;

  return (
    <div className="card card-pad" style={{ maxWidth: 900 }}>
      <h3 className="panel-title">Catálogo con costos (desde AcuStock)</h3>
      <p className="section-note">
        El catálogo AcuStock de los presupuestos trae el <strong>costo real</strong> de cada producto (con IVA) y la venta de
        la web por separado. La dirección y la clave se sacan en AcuStock › Configuración › Precios y stock › «Conexión con
        Smart Quotes» › Costos para Smart Quotes (la clave se ve una sola vez allá).
      </p>

      {error ? <Alert>{error}</Alert> : null}
      {state.test ? (
        state.test.ok
          ? <Alert tone="ok">Conecta con AcuStock{state.test.sample ? ` (leído: ${state.test.sample})` : ""}. La primera lectura completa la hace el worker en los próximos 15 minutos.</Alert>
          : <Alert>No conecta: {state.test.error}</Alert>
      ) : null}

      <p>
        Estado: <strong>{state.configured ? "Conectado" : "Sin configurar"}</strong>
        {state.configured ? (
          <span className="muted">
            {" "}· clave terminada en <code>…{state.tokenHint}</code> · {state.productsWithCost} de {state.products} productos con costo ·
            última lectura {timeAgo(state.lastSyncAt)} (completa {timeAgo(state.lastFullSyncAt)})
            {state.pendingFull ? " · lectura completa pendiente" : ""}
          </span>
        ) : null}
      </p>
      {state.lastError ? <Alert>Última lectura con error ({timeAgo(state.lastErrorAt)}): {state.lastError}</Alert> : null}

      <div className="form-grid">
        <Field label="Dirección de AcuStock" htmlFor="acu-cat-url">
          <input
            id="acu-cat-url"
            type="url"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://…/api/v1/smartquotes-catalogo.php"
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        <Field label="Clave de AcuStock" htmlFor="acu-cat-token">
          <input
            id="acu-cat-token"
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder={state.tokenHint ? `Cargada (…${state.tokenHint}). Dejala vacía para no cambiarla` : "acu_sq_…"}
            autoComplete="new-password"
            spellCheck={false}
          />
        </Field>
      </div>

      <div className="form-actions" style={{ flexWrap: "wrap" }}>
        <button type="button" disabled={busy || !baseUrl.trim() || (!state.tokenHint && !token.trim())} onClick={() => void save()}>
          {busy ? "…" : "Guardar y probar"}
        </button>
        {state.configured ? (
          <>
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => void test()}>Probar conexión</button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => setConfirmClear(true)}>Desconectar</button>
          </>
        ) : null}
      </div>

      <Modal
        open={confirmClear}
        title="Desconectar el catálogo de AcuStock"
        onClose={() => setConfirmClear(false)}
        footer={
          <>
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => setConfirmClear(false)}>Cancelar</button>
            <button type="button" disabled={busy} onClick={() => void clear()}>Desconectar</button>
          </>
        }
      >
        <p>Se borran la dirección y la clave. Los productos ya leídos quedan, pero los costos dejan de actualizarse.</p>
      </Modal>
    </div>
  );
}
