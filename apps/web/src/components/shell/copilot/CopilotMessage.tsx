"use client";

import { Suspense, lazy, useCallback, useMemo } from "react";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { Pill } from "@/components/ui/Pill";
import { useDict, type AiMessage, useModules, useArgos } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { labelValue } from "@/lib/i18n/format";
import { StatsGrid } from "./blocks/StatsGrid";
import { IncidentsBlock } from "./blocks/IncidentsBlock";
import { UnitsBlock } from "./blocks/UnitsBlock";
import { HospitalsBlock } from "./blocks/HospitalsBlock";
import { EquipmentBlock } from "./blocks/EquipmentBlock";
import { QuakesBlock } from "./blocks/QuakesBlock";
import { CrossBlock } from "./blocks/CrossBlock";
import { MapAction } from "./blocks/MapAction";
import { SuggestionChips } from "./blocks/SuggestionChips";
import type { MapFocusAction } from "./mapFocus";
import {
  buildPdfReport,
  isReportableMessage,
  triggerDownloadPdf,
} from "@/lib/ai/copilot/pdf";

// Le rendu Markdown (marked + sanitisation) n'est chargé qu'avec le premier message.
const CopilotMarkdown = lazy(() => import("@/components/shell/CopilotMarkdown"));

function findPreviousUserMessage(currentId: string): AiMessage | undefined {
  const log = useArgos.getState().aiLog;
  let i = log.findIndex(m => m.id === currentId);
  while (i > 0) {
    i--;
    if (log[i].role === "user") return log[i];
  }
  return undefined;
}

/** Un message du fil : bulle de l'opérateur, ou réponse avec ses blocs structurés. */
export function CopilotMessage({
  msg,
  incidents,
  busy,
  onAsk,
  onFocus,
}: {
  msg: AiMessage;
  incidents: Incident[];
  busy: boolean;
  onAsk: (query: string) => void;
  onFocus: (a: MapFocusAction) => void;
}) {
  const t = useDict();
  const m = useModules();
  const showToast = useArgos(s => s.showToast);
  const sessionUser = useArgos(s => s.sessionUser);
  const exercise = useArgos((s) => s.exercise);
  const canExport = useMemo(() => isReportableMessage(msg), [msg]);

  const onExportPdf = useCallback(() => {
    if (!canExport) return;
    const userMsg = findPreviousUserMessage(msg.id);
    try {
      showToast(t.cp_pdf_generating);
      // —— Debug anti « ?? » : loggue les premiers codepoints du markdown si
      //    on voit des caractères de contrôle en début de texte.
      if (process.env.NODE_ENV !== "production") {
        const prefix = (msg.text ?? "").slice(0, 10);
        const cps = [...prefix].map(c => {
          const n = c.codePointAt(0) ?? 0;
          return `U+${n.toString(16).toUpperCase().padStart(4, "0")}`;
        });
        console.debug("[PDF Export] premiers caractères msg.text :", cps, "→", JSON.stringify(prefix));
        if (userMsg?.text) {
          const cp2 = [...userMsg.text.slice(0, 10)].map(c => {
            const n = c.codePointAt(0) ?? 0;
            return `U+${n.toString(16).toUpperCase().padStart(4, "0")}`;
          });
          console.debug("[PDF Export] premiers caractères requête user :", cp2);
        }
      }
      const report = buildPdfReport(msg, userMsg?.text, {
        operatorName: sessionUser?.nom ?? "Poste de commandement",
        exercise: exercise?.name,
      });
      triggerDownloadPdf(report);
      showToast(t.cp_pdf_download);
    } catch (err) {
      const detail = err instanceof Error ? err.message : m.admin.cp_err_unknown;
      showToast(labelValue(t, t.cp_pdf_failed, detail));
    }
  }, [canExport, msg, t, m, showToast, sessionUser, exercise]);

  if (msg.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[86%] break-words rounded-2xl rounded-ee-md bg-accent-fill px-3.5 py-2 text-sm leading-snug text-accent-on">
          {msg.text}
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-fill/15 text-accent">
          <Icon path={UI_ICONS.copilot} size={13} />
        </span>
        {msg.provider && (
          <span className="max-w-[60%] truncate font-mono text-[11px] text-fg-3" title={msg.provider}>
            {msg.provider}
          </span>
        )}
        {msg.deterministic && <Pill tone="amber" label={t.cp_data_only} size="sm" />}
        {msg.refused && <Pill tone="red" label={t.cp_refused} size="sm" />}
        <span className="ms-auto font-mono text-[11px] tabular-nums text-fg-3">{msg.at}</span>
      </div>
      {msg.llmError && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-xs leading-snug text-amber-800 dark:text-amber-400">
          <Icon path={UI_ICONS.info} size={13} className="mt-px shrink-0" />
          <span className="min-w-0 break-words">
            {m.copilot.llm_unavailable} {msg.llmError}
          </span>
        </p>
      )}
      <div className="rounded-2xl rounded-ss-md border border-line bg-surface px-3.5 py-3 shadow-card">
        <Suspense fallback={<p className="whitespace-pre-wrap text-[13px] leading-relaxed text-fg">{msg.text || ""}</p>}>
          <CopilotMarkdown>{msg.text || ""}</CopilotMarkdown>
        </Suspense>

        {msg.stats?.items && msg.stats.items.length > 0 && <StatsGrid stats={msg.stats} />}
        {msg.incidents && msg.incidents.length > 0 && <IncidentsBlock rows={msg.incidents} />}
        {msg.units && msg.units.length > 0 && <UnitsBlock rows={msg.units} />}
        {msg.hospitals && msg.hospitals.length > 0 && <HospitalsBlock rows={msg.hospitals} />}
        {msg.equipment && msg.equipment.length > 0 && <EquipmentBlock rows={msg.equipment} />}
        {msg.quakes && msg.quakes.length > 0 && <QuakesBlock rows={msg.quakes} />}
        {msg.cross && <CrossBlock cross={msg.cross} />}
        <MapAction msg={msg} incidents={incidents} busy={busy} onFocus={onFocus} />
        <SuggestionChips msg={msg} incidents={incidents} busy={busy} onAsk={onAsk} onFocus={onFocus} />
        {/* L'export suit la réponse qu'il emporte, au bas de sa carte : dans la
            ligne d'en-tête il disputait la place au fournisseur et à l'heure. */}
        {canExport && (
          <div className="mt-3 flex justify-end border-t border-line pt-2.5">
            <button
              type="button"
              onClick={onExportPdf}
              className="flex min-h-[28px] items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg max-lg:min-h-[44px]"
            >
              <Icon path={UI_ICONS.download} size={13} />
              {t.cp_pdf_export}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
