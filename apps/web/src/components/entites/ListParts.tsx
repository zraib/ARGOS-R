"use client";

// ============================================================================
// IRIS — pièces des listes d'Opsnet et d'Abris : le choix cartes / tableau, et
// le tableau des unités et celui des abris.
//
// Les cartes se lisent d'un coup d'œil ; le tableau se compare ligne à ligne
// et se trie à l'œil sur une colonne. Un état-major a besoin des deux : les
// cartes pour la situation, le tableau pour arbitrer entre vingt unités.
// ============================================================================

import { useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Pill } from "@/components/ui/Pill";
import { Segmented } from "@/components/ui/Segmented";
import { Table, TR, TD, TD_MUTED } from "@/components/ui/Table";
import { ETAT_TEXTE, EtatAppro, EtatUnite, etatSaturation } from "@/components/opsnet/OpsnetParts";
import { shelterReading } from "@/lib/entites";
import type { Shelter } from "@/lib/data/modules";
import type { Unit } from "@/lib/types";

export type Presentation = "cards" | "table";

export function PresentationToggle({ value, onChange }: { value: Presentation; onChange: (v: Presentation) => void }) {
  const e = useModules().entites;
  // Sous md, la liste est toujours en cartes : le choix n'a pas lieu d'être.
  return (
    <div className="hidden md:block">
      <Segmented
        options={[
          { value: "cards", label: e.layout_cards },
          { value: "table", label: e.layout_table },
        ]}
        value={value}
        onChange={onChange}
        label={e.layout}
      />
    </div>
  );
}

/** Le nom d'une ligne : un bouton qui ouvre la fiche, souligné au survol. */
function Ouvrir({ label, onClick, children }: { label: string; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      className="min-h-[44px] text-start font-semibold text-fg underline-offset-2 hover:underline focus-visible:underline md:min-h-0"
      onClick={onClick}
    >
      <bdi>{children}</bdi>
    </button>
  );
}

export function UnitsTable({ units, onOpen }: { units: readonly Unit[]; onOpen: (id: string) => void }) {
  const e = useModules().entites;
  const { n, pct } = useFormat();
  return (
    <Table caption={e.units_caption} headers={[e.col_unit, e.col_city, e.col_cmdt, e.col_eff, e.col_readiness, e.col_posture]}>
      {units.map((u) => (
        <tr key={u.id} className={TR}>
          <td dir="auto" className={`${TD} [text-align:match-parent]`}>
            <Ouvrir label={tpl(e.open_record, { nom: u.nom })} onClick={() => onOpen(u.id)}>{u.nom}</Ouvrir>
          </td>
          <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{u.ville}</td>
          <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{u.cmdt || "—"}</td>
          <td className={`${TD} tabular-nums text-fg`}>{n(u.eff)}</td>
          <td className={`${TD} font-semibold tabular-nums ${ETAT_TEXTE[etatSaturation(100 - u.readiness)]}`}>{pct(u.readiness)}</td>
          <td className={TD}><EtatUnite dispo={u.dispo} /></td>
        </tr>
      ))}
    </Table>
  );
}

const TON = { ok: "green", tendu: "amber", critique: "red" } as const;

export function SheltersTable({ shelters, onOpen }: { shelters: readonly Shelter[]; onOpen: (id: string) => void }) {
  const t = useDict();
  const m = useModules();
  const e = m.entites;
  const { n, pct } = useFormat();
  return (
    <Table caption={e.shelters_caption} headers={[e.col_shelter, e.col_city, e.col_occupancy, e.col_supplies, e.col_staffing, t.ops_needs]}>
      {shelters.map((s) => {
        const r = shelterReading(s);
        return (
          <tr key={s.id} className={TR}>
            <td dir="auto" className={`${TD} [text-align:match-parent]`}>
              <Ouvrir label={tpl(e.open_record, { nom: s.nom })} onClick={() => onOpen(s.id)}>{s.nom}</Ouvrir>
            </td>
            <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{s.ville}</td>
            <td className={TD}>
              <span className={`font-semibold tabular-nums ${ETAT_TEXTE[r.occupancy]}`}>{pct(r.pct)}</span>
              <span className="ms-1.5 text-xs tabular-nums text-fg-3">{`${n(s.occupants)} / ${n(s.capacity)}`}</span>
            </td>
            <td className={TD}><EtatAppro niveau={s.supplies} /></td>
            <td className={TD}>
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span className="text-xs tabular-nums text-fg-2">
                  {s.occupants <= 0 ? e.staffing_empty : r.staffing.ratio === null ? e.staffing_none : tpl(e.staffing_ratio, { n: n(r.staffing.ratio) })}
                </span>
                {s.occupants > 0 && <Pill tone={TON[r.staffing.level]} label={e.level[r.staffing.level]} size="sm" />}
              </span>
            </td>
            <td dir="auto" className={`${TD_MUTED} max-w-[16rem] [text-align:match-parent]`}>{s.needs.trim() || "—"}</td>
          </tr>
        );
      })}
    </Table>
  );
}
