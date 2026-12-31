"use client";

import { ComposerModal, ComposerStep } from "@/components/console";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";
import type { Incident, IncidentVictim } from "@/lib/types";
import { namedAs } from "@/lib/victims";
import { useVictimGesture } from "./useVictimGesture";
import { VictimSummary } from "./VictimSummary";

/** Retirer une personne inscrite par erreur : ses renseignements disparaissent, les nombres restent. */
export function RemoveVictimModal({ incident, victim, onClose, onDone }: { incident: Incident; victim: IncidentVictim; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const p = m.pertes.toll;
  const { busy, error, play } = useVictimGesture(onDone);
  return (
    <ComposerModal
      size="lg"
      danger
      title={p.remove}
      eyebrow={tpl(m.pertes.person.eyebrow, { name: victim.id })}
      onClose={onClose}
      onSubmit={() => void play(() => api.removeVictim(incident.id, victim.id), p.removed)}
      submitLabel={p.remove}
      submitIcon={UI_ICONS.trash}
      busy={busy}
      error={error}
      preview={<VictimSummary code={victim.id} name={namedAs(victim, m.victims)} kind={victim.kind} military={victim.military} facts={[]} />}
    >
      <ComposerStep index={1} last title={p.remove} hint={p.remove_hint} done>
        {null}
      </ComposerStep>
    </ComposerModal>
  );
}
