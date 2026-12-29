"use client";

import { useEffect } from "react";

/** Esta pantalla ahora vive adentro de Bot. Se conserva la dirección vieja para enlaces guardados. */
export default function Page() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    params.set("seccion", "messages");
    params.set("sub", "followups");
    window.location.replace(`/crm/bot?${params.toString()}`);
  }, []);
  return <div className="cx-page"><p className="cx-hint">Abriendo Bot…</p></div>;
}
