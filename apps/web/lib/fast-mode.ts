/**
 * Modo rápido por local (Branch.fastMode). Para PCs modestas: el tema Original sin fondo animado,
 * sin efectos ni decoraciones, y sin la versión LITE. Se recuerda en el navegador ("tgs.fast") para
 * que la próxima carga ya arranque liviana, antes de saber quién inició sesión.
 */
import { applySkin } from "./skins";

export const FAST_STORAGE_KEY = "tgs.fast";

export function applyFastMode(on: boolean): void {
  const root = document.documentElement;
  try {
    if (on) window.localStorage.setItem(FAST_STORAGE_KEY, "1");
    else window.localStorage.removeItem(FAST_STORAGE_KEY);
  } catch { /* sin storage: vale para esta carga */ }
  if (!on) {
    delete root.dataset.fast;
    return;
  }
  root.dataset.fast = "on";
  root.dataset.fx = "off";
  try { window.localStorage.setItem("tgs.fx", "off"); } catch { /* sin storage */ }
  if (root.dataset.skin !== "original") applySkin("original");
}
