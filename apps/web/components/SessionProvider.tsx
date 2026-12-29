"use client";

import { applySkin, isSkinId, readStoredSkin } from "../lib/skins";
import { applyFastMode } from "../lib/fast-mode";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, ApiError } from "../lib/api";
import type { AuthUser } from "../lib/types";
import { LoginView } from "./LoginView";
import { GraciasOverlay } from "./GraciasOverlay";
import { SkinWelcomeModal } from "./SkinWelcomeModal";
import { Alert, Loading } from "./shared";

type SessionContextValue = {
  user: AuthUser | null;
  setUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [boot, setBoot] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [skinPrompt, setSkinPrompt] = useState(false);
  const [thanks, setThanks] = useState(false);

  // Mensaje de bienvenida del tema Año Nuevo: SOLO la primera vez que cada usuario ingresa después de agregarlo
  // (queda marcado en este navegador). Para verlo de nuevo en pruebas: abrir la app con ?gracias=1.
  useEffect(() => {
    if (!user || user.fastMode) return;
    const key = `tgs.thanks.v1.${user.id}`;
    let force = false;
    try { force = new URLSearchParams(window.location.search).has("gracias"); } catch { /* nada */ }
    try {
      if (!force && localStorage.getItem(key)) return;
      localStorage.setItem(key, new Date().toISOString());
    } catch { /* sin almacenamiento: se muestra esta vez */ }
    setThanks(true);
  }, [user]);

  const refreshSession = useCallback(async () => {
    try {
      const response = await api<{ user: AuthUser }>("/auth/me");
      setUser(response.user);
      setBootError(null);
    } catch (error) {
      setUser(null);
      if (error instanceof ApiError && error.status === 0) setBootError(error.message);
    } finally {
      setBoot(false);
    }
  }, []);

  // El tema visual es por usuario: al iniciar sesión se pide el suyo y se aplica.
  // Modo rápido del local: tema Original sin efectos, sin aviso de temas ni bienvenida animada.
  useEffect(() => {
    if (!user) return;
    applyFastMode(Boolean(user.fastMode));
  }, [user]);

  useEffect(() => {
    if (!user || user.fastMode) return;
    let cancelled = false;
    void api<{ skin: string; chosen?: boolean }>("/me/ui-skin")
      .then((res) => {
        if (cancelled) return;
        if (isSkinId(res.skin) && res.skin !== readStoredSkin()) applySkin(res.skin);
        // Primera vez desde que existen los temas: se avisa una sola vez (al cerrar el aviso queda guardado).
        if (res.chosen === false) setSkinPrompt(true);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      /* La sesión ya puede estar invalidada en el servidor. */
    }
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, setUser, logout, refreshSession }),
    [logout, refreshSession, user],
  );

  if (boot) {
    return <div className="boot"><Loading label="Verificando sesión…" /></div>;
  }

  if (!user) {
    return (
      <>
        {bootError ? <div className="boot-banner"><Alert>{bootError}</Alert></div> : null}
        <LoginView onSuccess={setUser} />
      </>
    );
  }

  return (
    <SessionContext.Provider value={value}>
      {children}
      {thanks ? <GraciasOverlay onDone={() => setThanks(false)} /> : null}
      {skinPrompt ? <SkinWelcomeModal onDone={() => setSkinPrompt(false)} /> : null}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error("useSession debe usarse dentro de SessionProvider");
  return context;
}
