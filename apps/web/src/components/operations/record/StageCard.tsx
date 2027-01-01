"use client";

import { StageTrack } from "@/components/operations/StageBar";
import type { OperationState } from "@/components/operations/useOperation";
import { farState, tacticalPosts, vacantChief } from "@/lib/command";
import { getIncidentDate } from "@/lib/derive";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { Stage } from "@/lib/operations/stages";
import { useArgos, useModules } from "@/lib/store";

/** Sous chaque étape, le fait qui la porte. */
function useNotes(state: OperationState): Partial<Record<Stage, string>> {
  const c = useModules().journal.notes;
  const f = useFormat();
  const last = useArgos((s) => s.pointsBoard?.points.filter((p) => p.incidentId === state.incident.id).sort((a, b) => b.at.localeCompare(a.at))[0]?.at);
  const readsPoints = useArgos((s) => s.pointsBoard !== null);
  const { incident: i, units } = state;
  const far = farState(i);
  const grounds = tacticalPosts(i).length;
  const declared = getIncidentDate(i);
  const { proposed, validated } = i.closure ?? {};
  return {
    ...(declared ? { alert: tpl(c.alert, { when: f.when(declared) }) } : {}),
    command:
      far === "none" ? (state.marks.command === "done" ? c.civil_led : c.no_far)
      : far === "requested" ? c.far_asked
      : far === "ended" ? c.far_ended
      : vacantChief(i)?.role === "far_chef" ? c.far_no_chief
      : grounds === 0 ? c.far
      : vacantChief(i) ? c.tactical_no_chief
      : grounds === 1 ? c.far_tactical_one
      : tpl(c.far_tactical_many, { n: f.n(grounds) }),
    engage: state.unseen ? c.unseen : units.total === 0 ? c.no_units : i.st === "closed" && !state.civil ? tpl(c.served, { n: f.n(units.total) }) : tpl(state.civil ? c.units_seen : units.total === 1 ? c.unit_one : c.units, { n: f.n(units.total), site: f.n(units.onSite) }),
    ...(last ? { conduct: tpl(c.point, { when: f.when(last) }) } : readsPoints ? { conduct: c.no_point } : {}),
    close: i.st === "closed" ? (validated ? tpl(c.closed, { when: f.when(validated.at) }) : "") : proposed ? tpl(c.proposed, { when: f.when(proposed.at) }) : c.not_proposed,
  };
}

/** Les cinq étapes de l'opération, chacune avec le fait qui la porte. */
export function StageCard({ state }: { state: OperationState }) {
  return (
    <section className="carte px-4 py-4 sm:px-5">
      <StageTrack marks={state.marks} stage={state.stage} notes={useNotes(state)} />
    </section>
  );
}
