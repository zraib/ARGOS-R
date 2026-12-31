"use client";

import { useState } from "react";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT, COMPOSE_LABEL } from "@/components/console";
import { useOfficers } from "@/components/command/OfficerPicker";
import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import type { Role } from "@/lib/roles";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

/** Pourvoir une fonction laissée vide, ou engager un responsable d'abri ou de parc sur l'opération. */
export function SeatModal({ incident, roles, postId, onClose }: { incident: Incident; roles: readonly Role[]; postId?: string; onClose: () => void }) {
  const m = useModules();
  const d = m.dispositif;
  const c = d.seat;
  const officers = useOfficers();
  const showToast = useArgos((s) => s.showToast);
  const loadDomain = useArgos((s) => s.loadDomain);
  const [role, setRole] = useState<Role>(roles[0]);
  const [who, setWho] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cells = m.organisation.cells as Record<string, string>;
  const candidates = (officers ?? []).filter((o) => o.roles.includes(role) && o.currentIncidentId !== incident.id);
  const chosen = candidates.find((o) => o.matricule === who);
  const post = incident.command?.tactical?.find((p) => p.id === postId);

  const submit = async () => {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    const res = await api.deployPost(incident.id, chosen.matricule, { role, ...(postId ? { postId } : {}) }).catch(() => null);
    setBusy(false);
    if (!res) return setError(d.failure.network);
    if (res.error || !res.response.ok) return setError(res.response.status === 403 ? d.failure.denied : d.failure.conflict);
    showToast(tpl(c.done, { name: chosen.nom }));
    await loadDomain({ ai: false });
    onClose();
  };

  return (
    <ComposerModal
      title={c.title}
      eyebrow={tpl(c.eyebrow, { id: incident.id })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={c.submit}
      submitIcon={UI_ICONS.users}
      size="lg"
      busy={busy}
      error={error}
      checks={[{ key: "who", label: c.check, ok: !!chosen }]}
      preview={
        <ComposerSummary
          code={incident.id}
          title={chosen?.nom ?? "—"}
          facts={[
            { label: c.role, value: m.roles[role] },
            ...(post ? [{ label: d.activate.zone, value: post.zone || d.panel.whole }] : []),
          ]}
        />
      }
    >
      {roles.length > 1 && (
        <ComposerStep index={1} title={c.role} done>
          <ChoiceTiles
            label={c.role}
            hideLabel
            compact
            columns="grid-cols-1 sm:grid-cols-2"
            tiles={roles.map((r) => ({ value: r, title: cells[r] ?? m.roles[r] }))}
            value={role}
            onChange={(r) => {
              setRole(r);
              setWho("");
            }}
          />
        </ComposerStep>
      )}
      <ComposerStep index={roles.length > 1 ? 2 : 1} last title={c.who} hint={c.who_hint} done={!!chosen}>
        <label className="block">
          <span className={COMPOSE_LABEL}>{cells[role] ?? m.roles[role]}</span>
          <select className={COMPOSE_INPUT} value={who} disabled={officers === null || candidates.length === 0} onChange={(e) => setWho(e.target.value)}>
            <option value="">{officers !== null && candidates.length === 0 ? d.officer.none : d.officer.choose}</option>
            {candidates.map((o) => (
              <option key={o.matricule} value={o.matricule}>
                {`${o.nom} · ${o.currentIncidentId ? tpl(d.officer.busy, { id: o.currentIncidentId }) : d.officer.free}`}
              </option>
            ))}
          </select>
        </label>
        {chosen?.currentIncidentId && (
          <p className="flex items-start gap-1.5 text-xs leading-snug text-amber-800 dark:text-amber-400">
            <Icon path={UI_ICONS.alert} size={13} className="mt-px shrink-0" />
            {tpl(d.officer.busy_warn, { name: chosen.nom, id: chosen.currentIncidentId })}
          </p>
        )}
      </ComposerStep>
    </ComposerModal>
  );
}
