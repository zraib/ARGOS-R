"use client";

// ============================================================================
// IRIS — activer un PC FAR pour un incident ou une mission (ADR 0042)
//
// Le COIA compose le PC FAR, ou confie l'incident à un PC FAR déjà en place ;
// il installe le PC tactique tout de suite ou le laisse à son chef. Les unités
// militaires les plus proches sont proposées : cochées, elles reçoivent leur
// ordre d'affectation aussitôt le PC FAR activé.
// ============================================================================

import { useMemo, useState } from "react";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT, COMPOSE_LABEL } from "@/components/console";
import { OfficerPicker, teamBody, useOfficers, type Team } from "@/components/command/OfficerPicker";
import { useCommandFailure } from "@/components/command/useCommandFailure";
import { Badge } from "@/components/ui/Badge";
import { UnitTiles } from "@/components/command/UnitTiles";
import { useArgos, useDict, useModules } from "@/lib/store";
import { FAR_SEATS, NOTE_MAX, PCT_SEATS, ZONE_MAX, nearestMilitary, standingFar } from "@/lib/command";
import { commitmentsOf } from "@/lib/engagements";
import { sevBadge } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { assignableSides } from "@/lib/sides";
import { useCan } from "@/lib/usePermissions";
import type { Incident } from "@/lib/types";

export function ActivateFarModal({ incident, onClose }: { incident: Incident; onClose: () => void }) {
  const t = useDict();
  const m = useModules();
  const a = m.dispositif.activate;
  const failure = useCommandFailure();
  const officers = useOfficers();
  const incidents = useArgos((s) => s.incidents);
  const units = useArgos((s) => s.units);
  const engagements = useArgos((s) => s.engagements);
  const activate = useArgos((s) => s.activateCommand);
  const engageUnit = useArgos((s) => s.engageUnit);
  const showToast = useArgos((s) => s.showToast);
  const role = useArgos((s) => s.role);
  const mayAssign = useCan("assignments:create") && assignableSides(role).includes("military");

  const standing = useMemo(() => standingFar(incidents, incident.id), [incidents, incident.id]);
  const near = useMemo(() => (mayAssign ? nearestMilitary(units, incident, new Set(commitmentsOf(incidents, engagements).map((c) => c.unitId))) : []), [units, incident, incidents, engagements, mayAssign]);

  const [how, setHow] = useState<"new" | "standing">("new");
  const [leadId, setLeadId] = useState("");
  const [far, setFar] = useState<Team>({});
  const [when, setWhen] = useState<"later" | "now">("later");
  const [zone, setZone] = useState("");
  const [pct, setPct] = useState<Team>({});
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lead = standing.find((i) => i.id === leadId);
  const chief = (team: Team) => officers?.find((o) => o.matricule === team.chef)?.nom;
  const conducts = how === "new" ? !!far.chef : !!lead;
  const cells = FAR_SEATS.filter((s) => s.key !== "chef" && far[s.key]).length;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await activate(incident.id, {
      ...(how === "new" ? { far: teamBody(far) } : { leadId }),
      ...(when === "now" ? { tactical: { ...teamBody(pct), ...(zone.trim() ? { zone: zone.trim() } : {}) } } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    });
    if (!res.ok) {
      setBusy(false);
      setError(failure(res));
      return;
    }
    // Le PC FAR est en place : les ordres partent un à un, et ceux qui n'ont pas pu partir sont comptés.
    let failed = 0;
    for (const id of picked) if (!(await engageUnit(id, incident.id, a.unit_reason))) failed += 1;
    setBusy(false);
    showToast(failed > 0 ? tpl(a.units_failed, { n: failed }) : picked.length > 0 ? tpl(a.done_units, { n: picked.length }) : a.done);
    onClose();
  };

  const sev = sevBadge(incident.sev, t);
  return (
    <ComposerModal
      title={a.title}
      eyebrow={tpl(a.eyebrow, { id: incident.id })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={how === "new" ? a.submit : a.submit_standing}
      submitIcon={UI_ICONS.shield}
      size="2xl"
      busy={busy}
      error={error}
      checks={[
        how === "new" ? { key: "chief", label: a.check_chief, ok: !!far.chef } : { key: "standing", label: a.check_standing, ok: !!lead },
        ...(when === "now" ? [{ key: "ground", label: a.check_ground, ok: !!pct.chef }] : []),
      ]}
      preview={
        <ComposerSummary
          code={incident.id}
          title={incident.titre}
          marks={<Badge type={sev.type} label={sev.label} />}
          facts={[
            { label: a.fact_far, value: (how === "new" ? chief(far) : lead?.command?.far?.seats.find((s) => s.role === "far_chef")?.name) ?? "—" },
            ...(how === "new" ? [{ label: a.fact_cells, value: `${cells} / ${FAR_SEATS.length - 1}` }] : []),
            { label: a.fact_ground, value: when === "now" ? (chief(pct) ?? "—") : a.not_now },
            { label: a.fact_units, value: String(picked.length) },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={a.how} done={conducts}>
        {standing.length > 0 && (
          <ChoiceTiles
            label={a.how}
            hideLabel
            columns="grid-cols-1 sm:grid-cols-2"
            tiles={[
              { value: "new", icon: UI_ICONS.shield, title: a.new, sub: a.new_sub },
              { value: "standing", icon: UI_ICONS.users, title: a.standing, sub: a.standing_sub },
            ]}
            value={how}
            onChange={setHow}
          />
        )}
        {how === "new" ? (
          <>
            <p className="text-xs leading-snug text-fg-3">{a.team_hint}</p>
            <OfficerPicker seats={FAR_SEATS} team={far} onChange={setFar} officers={officers} incidentId={incident.id} taken={when === "now" ? Object.values(pct) : []} />
          </>
        ) : (
          <label className="block">
            <span className={COMPOSE_LABEL}>{a.pick_far}</span>
            <select className={COMPOSE_INPUT} value={leadId} onChange={(e) => setLeadId(e.target.value)}>
              <option value="" disabled>—</option>
              {standing.map((i) => (
                <option key={i.id} value={i.id}>
                  {`${i.command?.far?.seats.find((s) => s.role === "far_chef")?.name ?? "—"} · ${i.id} · ${i.titre}`}
                </option>
              ))}
            </select>
          </label>
        )}
      </ComposerStep>
      <ComposerStep index={2} title={a.ground} hint={a.ground_hint} done={when === "later" || !!pct.chef}>
        <ChoiceTiles
          label={a.ground_when}
          hideLabel
          columns="grid-cols-1 sm:grid-cols-2"
          tiles={[
            { value: "later", icon: UI_ICONS.clock, title: a.ground_later, sub: a.ground_later_sub },
            { value: "now", icon: NAV_ICONS.map, title: a.ground_now, sub: a.ground_now_sub },
          ]}
          value={when}
          onChange={setWhen}
        />
        {when === "now" && (
          <>
            <label className="block">
              <span className={COMPOSE_LABEL}>{a.zone}</span>
              <input dir="auto" className={COMPOSE_INPUT} value={zone} maxLength={ZONE_MAX} placeholder={a.zone_ph} onChange={(e) => setZone(e.target.value)} />
            </label>
            <OfficerPicker seats={PCT_SEATS} team={pct} onChange={setPct} officers={officers} incidentId={incident.id} taken={how === "new" ? Object.values(far) : []} />
          </>
        )}
      </ComposerStep>
      {mayAssign && (
        <ComposerStep index={3} title={a.units} hint={a.units_hint} done={picked.length > 0} optional={m.dispositif.about.optional}>
          <UnitTiles near={near} picked={picked} onChange={setPicked} />
        </ComposerStep>
      )}
      <ComposerStep index={mayAssign ? 4 : 3} last title={a.note} done={note.trim() !== ""} optional={m.dispositif.about.optional}>
        <textarea aria-label={a.note} dir="auto" rows={3} className={COMPOSE_INPUT} value={note} maxLength={NOTE_MAX} placeholder={a.note_ph} onChange={(e) => setNote(e.target.value)} />
      </ComposerStep>
    </ComposerModal>
  );
}
