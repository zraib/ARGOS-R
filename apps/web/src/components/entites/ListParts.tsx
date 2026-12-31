"use client";

// ============================================================================
// IRIS — pièces des listes d'Opsnet : le choix cartes / tableau, et le
// tableau des unités.
//
// Les cartes se lisent d'un coup d'œil ; le tableau se compare ligne à ligne
// et se trie à l'œil sur une colonne. Un état-major a besoin des deux : les
// cartes pour la situation, le tableau pour arbitrer entre vingt unités.
// ============================================================================

import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Segmented } from "@/components/ui/Segmented";
import { Table, TR, TD, TD_MUTED } from "@/components/ui/Table";
import { ETAT_TEXTE, EtatUnite, etatSaturation } from "@/components/opsnet/OpsnetParts";
import { Insignia, SideMark } from "@/components/console";
import { corpsOf } from "@/lib/corps";
import { sideOfUnit } from "@/lib/sides";
import { commanderOf } from "@/lib/responsibles";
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
  const m = useModules();
  const e = m.entites;
  const k = m.console;
  const holders = useArgos((s) => s.responsables);
  const { n, pct } = useFormat();
  return (
    <Table caption={e.units_caption} headers={[e.col_unit, k.corps_label, e.col_city, e.col_cmdt, e.col_eff, e.col_readiness, e.col_posture]}>
      {units.map((u) => {
        const corps = corpsOf(u);
        return (
          <tr key={u.id} className={TR}>
            <td dir="auto" className={`${TD} [text-align:match-parent]`}>
              <Ouvrir label={tpl(e.open_record, { nom: u.nom })} onClick={() => onOpen(u.id)}>{u.nom}</Ouvrir>
            </td>
            <td className={TD}>
              {corps === "none" ? (
                <span className="text-xs text-fg-3">{k.corps.none.long}</span>
              ) : (
                <span className="flex items-center gap-2">
                  <Insignia size="xs" code={k.corps[corps].short} title={k.corps[corps].long} />
                  <SideMark side={sideOfUnit(u)} size="xs" />
                </span>
              )}
            </td>
            <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{u.ville}</td>
            <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{commanderOf(holders, u) || "—"}</td>
            <td className={`${TD} tabular-nums text-fg`}>{n(u.eff)}</td>
            <td className={`${TD} font-semibold tabular-nums ${ETAT_TEXTE[etatSaturation(100 - u.readiness)]}`}>{pct(u.readiness)}</td>
            <td className={TD}><EtatUnite dispo={u.dispo} /></td>
          </tr>
        );
      })}
    </Table>
  );
}

