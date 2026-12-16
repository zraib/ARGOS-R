"use client";

// ============================================================================
// IRIS — la fiche d'une unité dans Opsnet (ADR 0026, 0032)
//
// L'en-tête dit ce qu'est l'unité et ce qu'elle vaut maintenant : posture,
// effectif déclaré et effectif NOMMÉ (une unité de 400 dont on connaît 12
// noms ne s'engage pas comme une unité de 400 connus), commandement,
// préparation, capacités, et de quoi joindre son titulaire. Viennent ensuite
// les volets : personnel, véhicules, équipement, engagements en cours.
//
// Modifier : la matrice (`units:update`) et la portée (un Responsable Unité
// ne voit le bouton que sur la sienne). Effacer : `units:archive`, et le
// serveur refuse tant que l'unité tient quelque chose ; il dit quoi.
// ============================================================================

import { useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { hasPermission } from "@/lib/permissions";
import { useResponsibility } from "@/lib/responsibility";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { CapabilityList } from "@/components/units/CapabilityPicker";
import { ResponsibleCard } from "@/components/responsibility/ResponsibleCard";
import { EraseEntityButton } from "@/components/registres/EraseEntity";
import { EtatUnite, ETAT_TEXTE, Mesure, etatSaturation } from "@/components/opsnet/OpsnetParts";
import { namedCoverage } from "@/lib/entites";
import { EditUnitModal } from "@/components/entites/EditUnitModal";
import { HolderTabs } from "@/components/entites/HolderTabs";
import type { Unit } from "@/lib/types";

/** Le compte peut-il modifier cette unité ? Le droit, et pour un responsable la sienne seulement. */
export function useCanEditUnit(unitId: string): boolean {
  const permissions = useArgos((s) => s.permissions);
  const role = useArgos((s) => s.role);
  const { kind, entityId } = useResponsibility();
  if (!hasPermission(permissions, "units:update")) return false;
  return role !== "resp_unit" || (kind === "unit" && entityId === unitId);
}

export function UnitRecord({ unit, onBack }: { unit: Unit; onBack: () => void }) {
  const t = useDict();
  const m = useModules();
  const e = m.entites;
  const c = m.capacite;
  const { n, pct } = useFormat();
  const incidents = useArgos((s) => s.incidents);
  const membres = useArgos((s) => s.holderMembers);
  const canEdit = useCanEditUnit(unit.id);
  const [edition, setEdition] = useState(false);

  const liste = membres && membres.holderKind === "unit" && membres.holderId === unit.id ? membres : null;
  const nommes = liste?.members.length ?? null;
  const couverture = nommes === null ? null : namedCoverage(nommes, unit.eff);
  const engageSur = incidents.find((i) => !i.archived && i.responders?.units?.includes(unit.id));

  return (
    <div className="flex flex-col gap-4">
      <section className="carte flex flex-col gap-4 p-4" aria-labelledby="fiche-unite">
        <div className="flex flex-wrap items-start gap-3">
          <button
            type="button"
            aria-label={e.back_units}
            title={e.back_units}
            className="cible-tactile -ms-1.5 flex shrink-0 items-center justify-center rounded-lg p-1.5 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg"
            onClick={onBack}
          >
            <Icon path={UI_ICONS.arrowLeft} size={16} strokeWidth={2} className="rtl:rotate-180" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 id="fiche-unite" dir="auto" className="break-words text-lg font-semibold leading-tight tracking-tight text-fg [text-align:match-parent]">
              {unit.nom}
            </h2>
            <p className="mt-0.5 break-words text-[13px] text-fg-2">
              <bdi>{unit.ville}</bdi>
              <span className="text-fg-3"> · </span>
              <bdi className="font-mono text-xs">{unit.id}</bdi>
            </p>
          </div>
          <span className="mt-1 shrink-0">
            <EtatUnite dispo={unit.dispo} />
          </span>
          <div className="flex flex-wrap items-center justify-end gap-2 empty:hidden max-sm:w-full">
            {canEdit && (
              <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={() => setEdition(true)}>
                <Icon path={UI_ICONS.edit} size={14} />
                {e.edit}
              </button>
            )}
            <EraseEntityButton kind="unit" id={unit.id} name={unit.nom} onErased={onBack} />
          </div>
        </div>

        {/* Libellé puis valeur, dans l'ordre de lecture : une jauge n'entre pas dans une liste de définitions. */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
            <p className="text-xs text-fg-2">{t.ops_strength}</p>
            <p className="mt-1 text-2xl font-semibold leading-none tabular-nums text-fg">{n(unit.eff)}</p>
          </div>
          <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
            <p className="text-xs text-fg-2">{e.named}</p>
            {nommes === null ? (
              <p className="mt-1 text-sm text-fg-3">{e.named_unknown}</p>
            ) : (
              <>
                <p className={`mt-1 text-2xl font-semibold leading-none tabular-nums ${couverture !== null && couverture < 25 ? ETAT_TEXTE.tendu : "text-fg"}`}>
                  {couverture === null ? n(nommes) : pct(couverture)}
                </p>
                <p className="mt-1 text-[11px] text-fg-3">{tpl(e.named_line, { n: n(nommes), d: n(unit.eff) })}</p>
              </>
            )}
          </div>
          <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
            <p className="text-xs text-fg-2">{t.ops_commander}</p>
            <p dir="auto" className="mt-1 break-words text-sm font-semibold leading-tight text-fg [text-align:match-parent]">{unit.cmdt || "—"}</p>
          </div>
          <div className="rounded-xl border border-line bg-surface-2 px-3 py-2.5">
            <Mesure label={t.ops_readiness} value={pct(unit.readiness)} pct={unit.readiness} etat={etatSaturation(100 - unit.readiness)} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <div>
            <p className="mb-1.5 text-xs text-fg-2">{c.units.capabilities}</p>
            <CapabilityList value={unit.capabilities} />
          </div>
          <ResponsibleCard kind="unit" entityId={unit.id} incidentId={engageSur?.id} />
        </div>
      </section>

      <HolderTabs kind="unit" id={unit.id} />

      {edition && <EditUnitModal unit={unit} onClose={() => setEdition(false)} />}
    </div>
  );
}
