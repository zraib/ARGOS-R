"use client";

// ============================================================================
// IRIS — l'opération qu'un abri ou un hôpital de campagne sert
//
// La lire : son nom, et un lien quand l'écran la connaît. La choisir : une
// opération en cours, ou aucune. Une opération hors de portée se dit sans se
// nommer, et ne se change pas d'ici.
// ============================================================================

import Link from "next/link";
import { useArgos, useModules } from "@/lib/store";
import { incidentChoices, shelterOperation, shelterOperationText, type ShelterIncidentRef } from "@/lib/shelter-incident";
import { COMPOSE_INPUT } from "@/components/console/Composer";

export function ServedOperation({ of }: { of: ShelterIncidentRef }) {
  const incidents = useArgos((s) => s.incidents);
  const op = shelterOperation(of, incidents);
  const text = shelterOperationText(op, useModules().console.shelter_op);
  return op.kind === "incident" && op.href ? (
    <Link href={op.href} dir="auto" className="block truncate text-sec underline-offset-2 hover:underline" title={text}>
      {text}
    </Link>
  ) : (
    <span dir="auto" className="block truncate" title={text}>{text}</span>
  );
}

/** Le compte a-t-il une opération à proposer, ou l'entité en a-t-elle une à montrer ? */
export function useServesSomething(of?: ShelterIncidentRef): boolean {
  const incidents = useArgos((s) => s.incidents);
  return !!of?.incidentId || !!of?.incidentElsewhere || incidentChoices(incidents).length > 0;
}

export function OperationSelect({ value, onChange, none, of }: { value: string; onChange: (id: string) => void; none: string; of?: ShelterIncidentRef }) {
  const texts = useModules().console.shelter_op;
  const choices = incidentChoices(useArgos((s) => s.incidents), of?.incidentId);
  if (of?.incidentElsewhere) return <p className="text-sm text-fg-2">{texts.elsewhere}</p>;
  // Le poste ne connaît pas forcément l'opération que la fiche porte déjà : elle reste au choix, par son numéro.
  const unknown = value && !choices.some((i) => i.id === value) ? value : null;
  return (
    <select aria-label={texts.label} className={COMPOSE_INPUT} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{none}</option>
      {unknown && <option value={unknown}>{unknown}</option>}
      {choices.map((i) => (
        <option key={i.id} value={i.id}>{`${i.id} · ${i.titre}`}</option>
      ))}
    </select>
  );
}
