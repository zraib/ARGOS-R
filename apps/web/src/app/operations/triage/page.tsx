"use client";

import { useEffect, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { sharePct } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { countByColor, countByStage } from "@/lib/triage";
import { NewVictimModal } from "@/app/operations/triage/_parts/NewVictimModal";
import { PointModal, type PointModalMode } from "@/app/operations/triage/_parts/PointModal";
import { PointsSection } from "@/app/operations/triage/_parts/PointsSection";
import { START, START_ORDER } from "@/app/operations/triage/_parts/start";
import { VictimModal } from "@/app/operations/triage/_parts/VictimModal";
import { VictimsSection } from "@/app/operations/triage/_parts/VictimsSection";

/**
 * Triage de masse — tenu par le serveur (`/triage`, ADR 0021). La cellule
 * bleue ouvre les points de tri, enregistre chaque victime sous le numéro de
 * son étiquette et sa catégorie START, la retrie, lance son évacuation et
 * confirme son admission. Les autres rôles qui ont l'écran le lisent, en
 * direct.
 *
 * Les quatre compteurs START restent affichés même à zéro : ils sont aussi la
 * légende du code couleur, et un poste neuf doit pouvoir la lire.
 */
export default function TriagePage() {
  const m = useModules();
  const c = m.conduite.triage;
  const f = useFormat();
  const board = useArgos((s) => s.triageBoard);
  const status = useArgos((s) => s.triageStatus);
  const loadTriage = useArgos((s) => s.loadTriage);
  const permissions = useArgos((s) => s.permissions);
  const [creating, setCreating] = useState(false);
  const [pointModal, setPointModal] = useState<PointModalMode | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  // Relu à l'ouverture et quand les droits du rôle arrivent ou changent ; les
  // autres postes le font relire par le flux temps réel.
  useEffect(() => {
    void loadTriage();
  }, [loadTriage, permissions]);

  const victims = board?.victims ?? [];
  const totals = countByColor(victims);
  const stages = countByStage(victims);
  const total = victims.length;
  const chiffre = (n: number) => (board ? f.n(n) : "—");
  const pctLabel = (n: number) => {
    const v = sharePct(n, total);
    return v === null ? "—" : tpl(c.share, { p: f.pct(v) });
  };

  const etapes = [
    { label: m.triage.flow_site, value: stages.site, icon: UI_ICONS.target },
    { label: m.triage.flow_evac, value: stages.evacuating, icon: UI_ICONS.ambulance },
    { label: m.triage.flow_hosp, value: stages.hospital, icon: UI_ICONS.hospitals },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Compteurs START : un aplat par catégorie, le chiffre dessus, le nom et le sens à côté. */}
      <ul aria-label={c.legend} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {START_ORDER.map((col) => (
          <li key={col} className="carte flex overflow-hidden max-sm:flex-col">
            <div className={`flex shrink-0 items-center justify-center px-3 py-2.5 sm:w-24 xl:w-28 ${START[col].fill} ${START[col].on} ${START[col].edge}`}>
              <span className="text-[34px] font-semibold leading-none tabular-nums xl:text-[40px]">{chiffre(totals[col])}</span>
            </div>
            <div className="min-w-0 flex-1 p-3 sm:px-4">
              <div className="text-base font-semibold leading-tight text-fg">{c.names[col]}</div>
              <div className="mt-0.5 text-[13px] leading-snug text-fg-2">{c.meanings[col]}</div>
              <div className="mt-1.5 text-xs tabular-nums text-fg-3">{pctLabel(totals[col])}</div>
            </div>
          </li>
        ))}
      </ul>

      {/* Gestes : enregistrer une fiche d'abord, ouvrir un point ensuite. */}
      {board?.canRecord && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={() => setPointModal({ kind: "new" })}>
            <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
            {c.new_point}
          </button>
          <button className="btn-primaire text-sm max-lg:min-h-[44px]" onClick={() => setCreating(true)}>
            <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
            {c.new_victim}
          </button>
        </div>
      )}

      {!board && (status === "idle" || status === "loading") && <EmptyState carte label={c.loading} />}
      {!board && status === "denied" && <EmptyState carte label={c.err_denied} />}
      {!board && status === "error" && (
        <div role="alert" className="carte flex flex-wrap items-center gap-3 border-danger-500/40 p-4">
          <Icon path={UI_ICONS.alert} size={18} className="shrink-0 text-red-700 dark:text-danger-400" />
          <p className="min-w-0 flex-1 basis-56 text-[13px] text-fg">{c.load_error}</p>
          <button className="btn-secondaire text-sm" onClick={() => void loadTriage()}>
            <Icon path={UI_ICONS.refresh} size={14} />
            {m.conduite.retry}
          </button>
        </div>
      )}

      {board && board.points.length === 0 && (
        <EmptyState carte label={board.canRecord ? tpl(c.empty_create, { action: c.new_point }) : m.triage.empty} />
      )}

      {board && total > 0 && (
        /* Parcours des victimes : trois étapes dans l'ordre ; les sorties après soins à part. */
        <Panel
          title={m.triage.flow}
          subtitle={[tpl(c.total, { n: f.n(total) }), stages.released > 0 ? tpl(c.released_note, { n: f.n(stages.released) }) : null].filter(Boolean).join(" · ")}
        >
          <ol className="flex items-stretch gap-2 sm:gap-3">
            {etapes.map((stage, i) => (
              <li key={stage.label} className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
                <div className="h-full min-w-0 flex-1 rounded-xl border border-line bg-surface-2 px-3 py-3 sm:px-4">
                  <div className="flex items-center gap-2 text-xs text-fg-2">
                    <Icon path={stage.icon} size={15} className="shrink-0 text-fg-3 max-sm:hidden" />
                    <span className="min-w-0 leading-tight">{stage.label}</span>
                  </div>
                  <div className="mt-2 text-[28px] font-semibold leading-none tabular-nums text-fg sm:text-[32px]">{f.n(stage.value)}</div>
                </div>
                {/* Sens du parcours ; la flèche se retourne en arabe. */}
                {i < etapes.length - 1 && (
                  <Icon path={UI_ICONS.chevronRight} size={16} strokeWidth={2.2} className="shrink-0 text-fg-3 max-sm:hidden rtl:rotate-180" />
                )}
              </li>
            ))}
          </ol>
        </Panel>
      )}

      {board && board.points.length > 0 && <PointsSection board={board} onModal={setPointModal} />}
      {board && board.points.length > 0 && <VictimsSection board={board} onOpen={setOpenId} />}

      <NewVictimModal open={creating} onClose={() => setCreating(false)} />
      {pointModal && <PointModal mode={pointModal} onClose={() => setPointModal(null)} />}
      {openId && <VictimModal id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}
