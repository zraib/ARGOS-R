"use client";

import { useState } from "react";
import { ComposerModal, ComposerStep } from "@/components/console";
import { MorgueChoice } from "@/components/morgue/MorgueChoice";
import { pickOrDefault } from "@/components/responsibility/formState";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { destinations, nearestSites } from "@/lib/morgue";
import { useArgos, useModules } from "@/lib/store";
import type { Incident, IncidentVictim, MortuaryRecord } from "@/lib/types";
import { namedAs, whenShort } from "@/lib/victims";
import { useVictimGesture } from "./useVictimGesture";
import { VictimSummary } from "./VictimSummary";

/** Conduire un décédé vers une morgue : son dossier s'ouvre là-bas, réception à confirmer. */
export function VictimMorgueModal({ incident, victim, records, onClose, onDone }: { incident: Incident; victim: IncidentVictim; records: readonly MortuaryRecord[]; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const p = m.pertes.morgue;
  const morgues = useArgos((s) => s.morgues);
  const { busy, error, play } = useVictimGesture(onDone);
  // Les morgues que l'incident a déjà retenues passent devant les plus proches.
  const chosen = new Set(incident.responders?.morgues ?? []);
  const near = destinations(nearestSites(incident.ll, morgues, records, { region: incident.region })).map((c) => ({ ...c, attached: chosen.has(c.site.id) }));
  const choices = [...near.filter((c) => c.attached), ...near.filter((c) => !c.attached)];
  const [picked, setPicked] = useState("");
  const mid = pickOrDefault(picked, choices.map((c) => c.site.id), choices[0]?.site.id);
  const site = morgues.find((s) => s.id === mid);

  return (
    <ComposerModal
      title={m.victims.assign}
      eyebrow={tpl(p.assign_eyebrow, { name: victim.id })}
      onClose={onClose}
      onSubmit={() => void play(() => api.assignVictimMorgue(incident.id, victim.id, mid), `${m.victims.assigned} ${site?.nom ?? mid}.`)}
      submitLabel={m.victims.assign}
      busy={busy}
      error={error}
      checks={[{ key: "site", label: p.check_site, ok: !!mid }]}
      preview={
        <VictimSummary
          code={victim.id}
          name={namedAs(victim, m.victims)}
          kind={victim.kind}
          military={victim.military}
          facts={[
            { label: p.to, value: <span dir="auto">{site?.nom ?? "—"}</span> },
            { label: m.victims.death_at, value: whenShort(victim.deathAt) ?? m.victims.time_unknown },
          ]}
        />
      }
    >
      <ComposerStep index={1} last title={p.step_where} hint={p.step_where_hint} done={!!mid}>
        <MorgueChoice choices={choices} value={mid} onChange={setPicked} />
      </ComposerStep>
    </ComposerModal>
  );
}
