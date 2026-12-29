"use client";

import { useMemo, useState, useEffect } from "react";
import { ChatbotSettingsSection, type BotExtraTab, type BotGroupId } from "../../../components/ChatbotSettingsSection";
import { TrainingCenter } from "../../../components/crm/TrainingCenter";
import { FollowupsSettings } from "../../../components/crm/FollowupsSettings";
import { TemplatesManager } from "../../../components/crm/TemplatesManager";
import { QuickRepliesManager } from "../../../components/crm/QuickRepliesManager";

/**
 * Todo lo del bot en un solo lugar. Antes estaba repartido entre Configuración → Chatbot y cuatro
 * páginas sueltas del CRM (Entrenamiento, Seguimientos, Plantillas y Respuestas rápidas); esas
 * pantallas se reusan tal cual adentro de su grupo, así que no cambia ninguna función.
 * La dirección guarda dónde estás: /crm/bot?seccion=when&sub=hours.
 */
export default function Page() {
  const [start, setStart] = useState<{ group: string | null; tab: string | null } | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setStart({ group: params.get("seccion"), tab: params.get("sub") });
  }, []);

  const extras = useMemo<Partial<Record<BotGroupId, BotExtraTab[]>>>(() => ({
    knowledge: [{ id: "training", label: "Entrenamiento", render: () => <TrainingCenter /> }],
    messages: [
      { id: "followups", label: "Seguimientos automáticos", render: () => <FollowupsSettings /> },
      { id: "templates", label: "Plantillas de WhatsApp", render: () => <div className="cx-page"><TemplatesManager /></div> },
      { id: "quick", label: "Respuestas rápidas", render: () => <QuickRepliesManager /> },
    ],
  }), []);

  function navigate(group: BotGroupId, tab: string) {
    const params = new URLSearchParams(window.location.search);
    params.set("seccion", group);
    params.set("sub", tab);
    params.delete("probar");
    window.history.replaceState(null, "", `/crm/bot?${params.toString()}`);
  }

  return (
    <div className="cx-page cx-bot">
      <header className="cx-page-head">
        <div>
          <h1>Bot</h1>
          <p className="cx-hint">Todo lo del bot en un solo lugar: cómo habla, qué sabe, cuándo responde, cómo vende y los mensajes guardados.</p>
        </div>
      </header>
      {start ? <ChatbotSettingsSection extras={extras} initialGroup={start.group} initialTab={start.tab} onNavigate={navigate} /> : null}
    </div>
  );
}
