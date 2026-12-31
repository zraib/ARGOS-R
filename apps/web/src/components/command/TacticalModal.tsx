"use client";

import { useState } from "react";
import { ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT, COMPOSE_LABEL } from "@/components/console";
import { OfficerPicker, teamBody, useOfficers, type Team } from "@/components/command/OfficerPicker";
import { useCommandFailure } from "@/components/command/useCommandFailure";
import { PCT_SEATS, ZONE_MAX, tacticalPosts } from "@/lib/command";
import { tpl } from "@/lib/i18n/format";
import { NAV_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

/** Installer un PC tactique : son chef, ses équipes, et la zone qu'il tient dès qu'il y en a un second. */
export function TacticalModal({ incident, onClose }: { incident: Incident; onClose: () => void }) {
  const m = useModules();
  const d = m.dispositif;
  const c = d.tactical;
  const failure = useCommandFailure();
  const officers = useOfficers();
  const install = useArgos((s) => s.installTactical);
  const showToast = useArgos((s) => s.showToast);
  const [team, setTeam] = useState<Team>({});
  const [zone, setZone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const others = tacticalPosts(incident);
  const second = others.length > 0;
  const name = zone.trim();

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await install(incident.id, { ...teamBody(team), ...(name ? { zone: name } : {}) });
    setBusy(false);
    if (!res.ok) return setError(failure(res));
    showToast(c.done);
    onClose();
  };

  return (
    <ComposerModal
      title={c.title}
      eyebrow={tpl(c.eyebrow, { id: incident.id })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={c.submit}
      submitIcon={NAV_ICONS.map}
      busy={busy}
      error={error}
      checks={[
        { key: "chief", label: c.check_chief, ok: !!team.chef },
        ...(second ? [{ key: "zone", label: c.check_zone, ok: name !== "" }] : []),
      ]}
      preview={
        <ComposerSummary
          code={incident.id}
          title={incident.titre}
          facts={[
            { label: d.activate.fact_ground, value: officers?.find((o) => o.matricule === team.chef)?.nom ?? "—" },
            { label: d.activate.zone, value: name || d.panel.whole },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={c.team} hint={c.team_hint} done={!!team.chef}>
        <OfficerPicker seats={PCT_SEATS} team={team} onChange={setTeam} officers={officers} incidentId={incident.id} />
      </ComposerStep>
      <ComposerStep index={2} last title={c.where} hint={c.where_hint} done={name !== "" || !second} optional={second ? undefined : m.console.compose.optional}>
        {second && <p className="text-xs leading-snug text-fg-2">{tpl(c.held, { zones: others.map((p) => p.zone || d.panel.whole).join(", ") })}</p>}
        <label className="block">
          <span className={COMPOSE_LABEL}>{d.activate.zone}</span>
          <input dir="auto" className={COMPOSE_INPUT} value={zone} maxLength={ZONE_MAX} placeholder={second ? d.activate.zone_required : d.activate.zone_ph} onChange={(e) => setZone(e.target.value)} />
        </label>
      </ComposerStep>
    </ComposerModal>
  );
}
