"use client";

import { useState } from "react";
import { api } from "../lib/api";
import { formatArs } from "../lib/money";
import { Alert, Modal, errorMessage } from "./shared";

const FORMAT = "tgs-smart-quotes/presupuestos@1";

type ImportItem = { name: string; quantity: number; costCents: string; markupBps?: number; salePriceCents?: string };
type ImportFile = { format: string; quotes: Array<{ internalName: string; items: ImportItem[] }> };
type Created = { id: string; visibleNumber: string; internalName: string; totalSaleCents: string | null };

/** Precio de venta de un ítem para la vista previa (el servidor lo vuelve a calcular igual al crear). */
function saleOf(item: ImportItem): bigint {
  if (item.salePriceCents !== undefined) return BigInt(item.salePriceCents);
  const cost = BigInt(item.costCents);
  return (cost * BigInt(10000 + (item.markupBps ?? 0)) + 5000n) / 10000n;
}

/**
 * Importar presupuestos desde un archivo JSON (formato tgs-smart-quotes/presupuestos@1). Muestra qué se va a crear y
 * los crea con la misma lógica que "Crear presupuesto". Útil para cargar de una vez las propuestas de una licitación.
 */
export function ImportQuotesModal({ onClose, onImported, onOpen }: { onClose: () => void; onImported: () => void; onOpen: (id: string) => void }) {
  const [file, setFile] = useState<ImportFile | null>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Created[] | null>(null);

  async function pick(f: File | undefined) {
    setError(null);
    setCreated(null);
    setFile(null);
    if (!f) return;
    setFileName(f.name);
    try {
      const parsed = JSON.parse(await f.text()) as ImportFile;
      if (parsed?.format !== FORMAT || !Array.isArray(parsed.quotes) || !parsed.quotes.length) {
        throw new Error("El archivo no es una importación de presupuestos de Smart Quotes.");
      }
      setFile(parsed);
    } catch (err) {
      setError(err instanceof SyntaxError ? "El archivo no es un JSON válido." : errorMessage(err));
    }
  }

  async function run() {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ created: Created[] }>("/quotes/import", { method: "POST", body: file });
      setCreated(res.created);
      onImported();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  let grand = 0n;
  const rows = (file?.quotes ?? []).map((q) => {
    let total = 0n;
    try {
      for (const it of q.items) total += saleOf(it) * BigInt(it.quantity);
    } catch {
      /* el servidor avisa el error */
    }
    grand += total;
    return { name: q.internalName, items: q.items.length, total };
  });

  return (
    <Modal
      open
      wide
      title="Importar presupuestos"
      onClose={onClose}
      footer={
        created ? (
          <button type="button" onClick={onClose}>Listo</button>
        ) : (
          <>
            <button type="button" className="btn-ghost" disabled={busy} onClick={onClose}>Cancelar</button>
            <button type="button" disabled={busy || !file} onClick={() => void run()}>
              {busy ? "Importando…" : file ? `Importar ${file.quotes.length} presupuesto${file.quotes.length === 1 ? "" : "s"}` : "Importar"}
            </button>
          </>
        )
      }
    >
      <div style={{ display: "grid", gap: "0.85rem" }}>
        <p className="section-note">
          Elegí un archivo de presupuestos (.json). Se crean como borradores, cada uno con su número, igual que con «Nuevo
          presupuesto». Después los abrís, los revisás y generás el PDF como siempre.
        </p>
        {created ? null : <input type="file" accept="application/json,.json" aria-label="Archivo de presupuestos" onChange={(e) => void pick(e.target.files?.[0])} />}
        {error ? <Alert>{error}</Alert> : null}

        {created ? (
          <>
            <Alert tone="ok">Se crearon {created.length} presupuesto{created.length === 1 ? "" : "s"}.</Alert>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Número</th><th>Presupuesto</th><th className="num">Total</th><th /></tr></thead>
                <tbody>
                  {created.map((c) => (
                    <tr key={c.id}>
                      <td><code>{c.visibleNumber}</code></td>
                      <td>{c.internalName}</td>
                      <td className="num">{c.totalSaleCents ? formatArs(c.totalSaleCents) : "—"}</td>
                      <td><button type="button" className="btn-ghost btn-sm" onClick={() => onOpen(c.id)}>Abrir</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : file ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>{fileName}</th><th className="num">Ítems</th><th className="num">Total</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.name}-${i}`}><td>{r.name}</td><td className="num">{r.items}</td><td className="num">{formatArs(r.total.toString())}</td></tr>
                ))}
              </tbody>
              <tfoot><tr><td><strong>Total</strong></td><td /><td className="num"><strong>{formatArs(grand.toString())}</strong></td></tr></tfoot>
            </table>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
