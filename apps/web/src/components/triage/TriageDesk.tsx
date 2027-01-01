"use client";

// ============================================================================
// IRIS — le poste de tri : compteurs START, points, fiches
//
// Le même poste sert l'écran « Triage de masse » (toutes les opérations du
// compte, ou l'une d'elles) et l'entrée d'un hôpital de campagne (le sien).
// Le serveur dit ce que le compte peut ouvrir et tenir ; sans droit, le poste
// se lit.
//
// Les quatre compteurs START restent affichés même à zéro : ils sont aussi la
// légende du code couleur, et un poste neuf doit pouvoir la lire.
// ============================================================================

import { useState, type ReactNode } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { sharePct } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";
import { boardOf, countByColor, countByStage, type TriageBoardView, type TriagePlace } from "@/lib/triage";
import { NewVictimModal } from "./NewVictimModal";
import { PointModal, type PointModalMode } from "./PointModal";
import { PointsSection } from "./PointsSection";
import { START, START_ORDER } from "./start";
import { VictimModal } from "./VictimModal";
import { VictimsSection } from "./VictimsSection";

export function TriageDesk({
  board: whole,
  place = null,
  filter,
  opened,
  onOpen,
}: {
  board: TriageBoardView;
  /** L'opération ou l'hôpital de campagne montré ; sans lui, tout ce que le compte lit. */
  place?: Pick<TriagePlace, "kind" | "id"> | null;
  /** Le choix du lieu, posé au début de la rangée des gestes. */
  filter?: ReactNode;
  /** La fiche ouverte, quand l'adresse de l'écran la porte. */
  opened?: string | null;
  onOpen?: (id: string | null) => void;
}) {
  const m = useModules();
  const c = m.conduite.triage;
  const e = m.evacuation;
  const f = useFormat();
  const [creating, setCreating] = useState(false);
  const [pointModal, setPointModal] = useState<PointModalMode | null>(null);
  const [own, setOwn] = useState<string | null>(null);
  const open = onOpen ? (opened ?? null) : own;
  const setOpen = onOpen ?? setOwn;

  const board = boardOf(whole, place);
  const mayOpen = place ? board.opensFor.some((p) => p.kind === place.kind && p.id === place.id) : board.opensFor.length > 0;
  const kept = board.points.filter((p) => p.open && p.canKeep);
  const totals = countByColor(board.victims);
  const stages = countByStage(board.victims);
  const total = board.victims.length;
  const share = (n: number) => {
    const v = sharePct(n, total);
    return v === null ? "—" : tpl(c.share, { p: f.pct(v) });
  };
  const flow = [
    { label: m.triage.flow_site, value: stages.site, icon: UI_ICONS.target },
    { label: m.triage.flow_evac, value: stages.evacuating, icon: UI_ICONS.ambulance },
    { label: m.triage.flow_hosp, value: stages.hospital, icon: UI_ICONS.hospitals },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* Un aplat par catégorie, le chiffre dessus, le nom et le sens à côté. */}
      <ul aria-label={c.legend} className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {START_ORDER.map((col) => (
          <li key={col} className="carte flex overflow-hidden max-sm:flex-col">
            <div className={`flex shrink-0 items-center justify-center px-3 py-2.5 sm:w-20 2xl:w-28 ${START[col].fill} ${START[col].on} ${START[col].edge}`}>
              <span className="text-[34px] font-semibold leading-none tabular-nums">{f.n(totals[col])}</span>
            </div>
            <div className="min-w-0 flex-1 p-3 sm:px-4">
              <div className="text-base font-semibold leading-tight text-fg">{c.names[col]}</div>
              <div className="mt-0.5 text-[13px] leading-snug text-fg-2">{c.meanings[col]}</div>
              <div className="mt-1.5 text-xs tabular-nums text-fg-3">{share(totals[col])}</div>
            </div>
          </li>
        ))}
      </ul>

      {(filter || mayOpen || kept.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          {filter}
          <div className="ms-auto flex flex-wrap items-center justify-end gap-2">
            {mayOpen && (
              <button type="button" className={`${kept.length > 0 ? "btn-secondaire" : "btn-primaire"} text-sm max-lg:min-h-[44px]`} onClick={() => setPointModal({ kind: "new", ...(place ? { place } : {}) })}>
                <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
                {c.new_point}
              </button>
            )}
            {kept.length > 0 && (
              <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px]" onClick={() => setCreating(true)}>
                <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
                {c.new_victim}
              </button>
            )}
          </div>
        </div>
      )}

      {board.points.length === 0 && total === 0 && (
        <EmptyState carte label={place?.kind === "field_hospital" && mayOpen ? e.entry_none : mayOpen ? tpl(c.empty_create, { action: c.new_point }) : m.triage.empty} />
      )}

      {total > 0 && (
        <Panel title={m.triage.flow} subtitle={[tpl(c.total, { n: f.n(total) }), stages.released > 0 ? tpl(c.released_note, { n: f.n(stages.released) }) : null].filter(Boolean).join(" · ")}>
          <ol className="flex items-stretch gap-2 sm:gap-3">
            {flow.map((stage, i) => (
              <li key={stage.label} className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
                <div className="h-full min-w-0 flex-1 rounded-xl border border-line bg-surface-2 px-3 py-3 sm:px-4">
                  <div className="flex items-center gap-2 text-xs text-fg-2">
                    <Icon path={stage.icon} size={15} className="shrink-0 text-fg-3 max-sm:hidden" />
                    <span className="min-w-0 leading-tight">{stage.label}</span>
                  </div>
                  <div className="mt-2 text-[28px] font-semibold leading-none tabular-nums text-fg sm:text-[32px]">{f.n(stage.value)}</div>
                </div>
                {/* Sens du parcours ; la flèche se retourne en arabe. */}
                {i < flow.length - 1 && <Icon path={UI_ICONS.chevronRight} size={16} strokeWidth={2.2} className="shrink-0 text-fg-3 max-sm:hidden rtl:rotate-180" />}
              </li>
            ))}
          </ol>
        </Panel>
      )}

      {board.points.length > 0 && <PointsSection board={board} onModal={setPointModal} />}
      {(board.points.length > 0 || total > 0) && <VictimsSection board={board} onOpen={setOpen} />}

      {creating && <NewVictimModal points={kept} onClose={() => setCreating(false)} />}
      {pointModal && <PointModal mode={pointModal} onClose={() => setPointModal(null)} />}
      {open && <VictimModal id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
