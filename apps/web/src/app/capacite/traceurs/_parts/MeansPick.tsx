"use client";

// ============================================================================
// IRIS — désigner le moyen qu'un traceur équipe (ADR 0067)
//
// Un véhicule, une personne ou un article se choisit dans son registre :
// l'entité d'abord, puis ce qu'elle tient. Un identifiant tapé à la main ne
// désignait rien. Seules paraissent les entités dont ce compte tient les
// moyens : les autres seraient refusées par le serveur.
// ============================================================================

import { useMemo, useState } from "react";
import { SelectField } from "@/components/console";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { sideOfHospital, sideOfMorgue, sideOfShelter, sideOfUnit, type Side } from "@/lib/sides";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Tracker, TrackerTargetKind } from "@/lib/tracking/tracker";
import { useHeldSides } from "@/lib/useHeldSides";
import { useReading } from "@/lib/useReading";

/** Ce que le registre propose : le moyen, et l'entité qui le tient. */
interface Choice {
  id: string;
  label: string;
  holder: string;
  holderName: string;
  side: Side | undefined;
}
export type RegisterKind = Exclude<TrackerTargetKind, "unit">;

/** Le côté d'une entité, lu dans les registres de l'écran ; inconnu, le serveur tranchera. */
function useSideOf(): (kind: string, id: string) => Side | undefined {
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const fieldHosps = useArgos((s) => s.fieldHosps);
  const shelters = useArgos((s) => s.shelters);
  const morgues = useArgos((s) => s.morgues);
  return (kind, id) => {
    const of = <T extends { id: string }>(list: readonly T[], side: (x: T) => Side) => {
      const x = list.find((y) => y.id === id);
      return x && side(x);
    };
    if (kind === "unit") return of(units, sideOfUnit);
    if (kind === "hospital") return of(hospitals, sideOfHospital);
    if (kind === "field_hospital") return of(fieldHosps, sideOfHospital);
    if (kind === "shelter") return of(shelters, sideOfShelter);
    return of(morgues, (x) => sideOfMorgue(x, hospitals));
  };
}

const detailed = (label: string, detail: string) => (detail ? `${label} · ${detail}` : label);

/** Lit le registre de cette nature ; `choices` reste vide tant qu'il n'a pas répondu. */
function useChoices(kind: RegisterKind) {
  const sideOf = useSideOf();
  const reading = useReading<Omit<Choice, "side">[]>(
    kind,
    async () => {
      if (kind === "personnel") {
        const res = await api.getPeopleDirectory();
        return { response: res.response, data: res.data?.people.map((p) => ({ id: p.id, label: detailed([p.grade, p.nom].filter(Boolean).join(" "), p.fonction || p.spec), holder: `${p.holderKind}:${p.holderId}`, holderName: p.holderName })) };
      }
      const res = await api.getMeansDirectory();
      const data =
        kind === "vehicle"
          ? res.data?.vehicles.map((v) => ({ id: v.id, label: detailed(v.plate, v.model), holder: `${v.holderKind}:${v.holderId}`, holderName: v.holderName }))
          : res.data?.stock.map((e) => ({ id: e.id, label: detailed(e.desig, e.cat), holder: `unit:${e.unitId}`, holderName: e.unitName }));
      return { response: res.response, data };
    },
    0,
  );
  const choices: Choice[] = (reading.data ?? []).map((c) => {
    const [k, ...id] = c.holder.split(":");
    return { ...c, side: sideOf(k, id.join(":")) };
  });
  return { choices, status: reading.status };
}

export function MeansPick({ kind, value, onChange, tracker }: { kind: RegisterKind; value: string; onChange: (id: string, label: string) => void; tracker?: Tracker }) {
  const t = useDict();
  const p = useModules().suivi.pick;
  const sides = useHeldSides();
  const { choices, status } = useChoices(kind);
  const mine = choices.filter((c) => c.side === undefined || sides.includes(c.side));
  // Le moyen déjà équipé reste proposé, même si la liste ne le montre pas.
  const known = tracker?.target?.kind === kind && tracker.target.id === value && tracker.means;
  const at = choices.find((c) => c.id === value)?.holder ?? (known ? `${known.holderKind}:${known.holderId}` : "");
  const [chosen, setChosen] = useState("");
  const holder = chosen || at;
  const holders = useMemo(() => {
    const names = new Map(mine.map((c) => [c.holder, c.holderName]));
    if (known) names.set(`${known.holderKind}:${known.holderId}`, known.holderName);
    return [...names].map(([v, label]) => ({ value: v, label })).sort((a, b) => a.label.localeCompare(b.label));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choices, sides, tracker]);
  const items = mine.filter((c) => c.holder === holder).map((c) => ({ value: c.id, label: c.label }));
  if (known && holder === `${known.holderKind}:${known.holderId}` && !items.some((i) => i.value === value)) items.push({ value, label: detailed(known.label, known.detail) });

  const note =
    status === "loading" ? p.loading
    : status === "ready" ? (holders.length === 0 ? p.none : undefined)
    : tpl(p.failed, { why: p.failed_why[status] });
  return (
    <>
      <SelectField
        label={p.holder}
        value={holder}
        choose={p.holder_choose}
        disabled={holders.length === 0}
        hint={status === "loading" || status === "ready" ? note : undefined}
        error={status === "denied" || status === "error" ? note : null}
        onChange={(v) => {
          setChosen(v);
          onChange("", "");
        }}
        options={holders}
      />
      {holder && (
        <SelectField className="sm:col-span-2" label={t[`trk_kind_${kind}` as const]} value={value} choose={p.choose[kind]} onChange={(v) => onChange(v, items.find((i) => i.value === v)?.label ?? "")} options={items} />
      )}
    </>
  );
}
