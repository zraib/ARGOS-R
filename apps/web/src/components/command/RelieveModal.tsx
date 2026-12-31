"use client";

import { useState } from "react";
import { ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT, COMPOSE_LABEL } from "@/components/console";
import { useOfficers } from "@/components/command/OfficerPicker";
import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import type { Role } from "@/lib/roles";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

/**
 * Retirer un officier : ce qu'il perd de vue, et qui prend sa place. Le
 * remplaçant tient la fonction du même geste, un PC ne reste pas sans chef
 * entre deux clics (ADR 0078).
 */
export function RelieveModal({ incident, matricule, name, role, onClose }: { incident: Incident; matricule: string; name: string; /** Sa fonction dans un PC ; absente pour un responsable engagé sur place. */ role?: Role; onClose: () => void }) {
  const m = useModules();
  const d = m.dispositif;
  const c = d.relieve;
  const officers = useOfficers();
  const showToast = useArgos((s) => s.showToast);
  const loadDomain = useArgos((s) => s.loadDomain);
  const incidents = useArgos((s) => s.incidents);
  const [who, setWho] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cells = m.organisation.cells as Record<string, string>;
  const post = role && (cells[role] ?? m.roles[role]);
  const candidates = role ? (officers ?? []).filter((o) => o.roles.includes(role) && o.matricule !== matricule && o.currentIncidentId !== incident.id) : [];
  const next = candidates.find((o) => o.matricule === who);
  // Le PC FAR voit aussi les opérations qu'il conduit en plus de la sienne.
  const led = role?.startsWith("far_") ? incidents.filter((i) => i.command?.far?.leadId === incident.id && !i.command.far.ended).map((i) => i.id) : [];

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await api.withdrawPost(incident.id, matricule, next?.matricule).catch(() => null);
    setBusy(false);
    if (!res) return setError(d.failure.network);
    if (!res.response.ok) return setError(res.response.status === 403 ? d.failure.denied : d.failure.conflict);
    showToast(next ? tpl(c.replaced, { name: next.nom }) : tpl(d.panel.withdrawn, { name }));
    await loadDomain({ ai: false });
    onClose();
  };

  const warn = (text: string) => (
    <p className="flex items-start gap-1.5 text-xs leading-snug text-amber-800 dark:text-amber-400">
      <Icon path={UI_ICONS.alert} size={13} className="mt-px shrink-0" />
      {text}
    </p>
  );

  return (
    <ComposerModal
      title={c.title}
      eyebrow={tpl(d.seat.eyebrow, { id: incident.id })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={next ? c.submit_replace : c.submit}
      submitIcon={UI_ICONS.users}
      danger={!next}
      size="lg"
      busy={busy}
      error={error}
      preview={
        <ComposerSummary
          code={incident.id}
          title={name}
          facts={[...(post ? [{ label: d.seat.role, value: post }, { label: c.next, value: next?.nom ?? "—" }] : [])]}
        />
      }
    >
      <p className="mb-4 text-sm leading-relaxed text-fg-2">{tpl(c.loses, { name, ids: [incident.id, ...led].join(", ") })}</p>
      {post && (
        <ComposerStep index={1} last title={c.who} hint={c.who_hint} done={!!next}>
          <label className="block">
            <span className={COMPOSE_LABEL}>{post}</span>
            <select className={COMPOSE_INPUT} value={who} disabled={officers === null || candidates.length === 0} onChange={(e) => setWho(e.target.value)}>
              <option value="">{officers !== null && candidates.length === 0 ? d.officer.none : c.nobody}</option>
              {candidates.map((o) => (
                <option key={o.matricule} value={o.matricule}>
                  {`${o.nom} · ${o.currentIncidentId ? tpl(d.officer.busy, { id: o.currentIncidentId }) : d.officer.free}`}
                </option>
              ))}
            </select>
          </label>
          {next?.currentIncidentId && warn(tpl(d.officer.busy_warn, { name: next.nom, id: next.currentIncidentId }))}
          {!next && warn(role?.endsWith("_chef") ? c.no_chief : c.vacant)}
        </ComposerStep>
      )}
    </ComposerModal>
  );
}
