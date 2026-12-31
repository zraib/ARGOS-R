"use client";

// ============================================================================
// IRIS — « Partage avec les civils » : ce que le Wali et le PC opérationnel
// voient des moyens militaires d'un incident
//
// Le commandement a tranché : un compte civil ne voit rien des moyens
// militaires, sauf ce que le PC FAR lui partage. Le panneau liste ceux qui
// servent l'incident, chacun avec son interrupteur ; un autre lieu militaire
// des environs s'ajoute d'un menu. Chaque geste vaut pour cet incident et pour
// tous les comptes civils qui le voient.
// ============================================================================

import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Pill } from "@/components/ui/Pill";
import { SwitchRow } from "@/components/map/parts/Switch";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { shareRows, type ShareRow } from "@/lib/shares";
import type { MeansKind } from "@/lib/sides";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

const KIND_ICON: Record<MeansKind, string> = {
  unit: NAV_ICONS.units,
  hospital: NAV_ICONS.hospitals,
  field_hospital: NAV_ICONS.hospitals,
  morgue: NAV_ICONS.morgue,
  shelter: NAV_ICONS.shelters,
};

export function CivilSharing({ incident }: { incident: Incident }) {
  const m = useModules();
  const s = m.moyens.share;
  const km = m.operations.wizard.place_km;
  const units = useArgos((x) => x.units);
  const hospitals = useArgos((x) => x.hospitals);
  const fieldHosps = useArgos((x) => x.fieldHosps);
  const shelters = useArgos((x) => x.shelters);
  const morgues = useArgos((x) => x.morgues);
  const engagements = useArgos((x) => x.engagements);
  const setMeansShared = useArgos((x) => x.setMeansShared);
  const showToast = useArgos((x) => x.showToast);
  const [busy, setBusy] = useState(false);
  const { rows, nearby } = useMemo(
    () => shareRows(incident, { units, hospitals, fieldHosps, shelters, morgues, engagements }),
    [incident, units, hospitals, fieldHosps, shelters, morgues, engagements],
  );
  const shared = rows.filter((r) => r.shared).length;

  const set = async (items: ShareRow[], on: boolean, done: string) => {
    if (busy || items.length === 0) return;
    setBusy(true);
    const ok = await setMeansShared(incident.id, items, on);
    setBusy(false);
    showToast(ok ? done : s.failed);
  };

  return (
    <Panel
      title={s.title}
      subtitle={s.hint}
      actions={rows.length > 0 ? <Pill tone={shared > 0 ? "gold" : "gray"} label={tpl(s.count, { n: shared, total: rows.length })} /> : undefined}
    >
      <div className="flex flex-col gap-3">
        {rows.length === 0 ? (
          <p className="text-sm text-fg-3">{s.empty}</p>
        ) : (
          <>
            <ul className="flex flex-col gap-1.5">
              {rows.map((r) => (
                <li key={`${r.kind}:${r.id}`} className="flex items-center gap-3 rounded-lg bg-surface-2 px-3 py-1.5">
                  <Icon path={KIND_ICON[r.kind]} size={16} className="shrink-0 text-sec" />
                  <SwitchRow
                    className="min-w-0 flex-1"
                    on={r.shared}
                    disabled={busy}
                    title={tpl(s.toggle, { nom: r.nom })}
                    onToggle={() => void set([r], !r.shared, tpl(r.shared ? s.undone : s.done, { nom: r.nom }))}
                    label={<span dir="auto" className="font-medium">{r.nom}</span>}
                    hint={[s.kinds[r.kind], r.place, r.serving ? null : s.left, r.shared ? s.on : s.off].filter(Boolean).join(" · ")}
                  />
                </li>
              ))}
            </ul>
            {rows.length > 1 && (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-secondaire cible-tactile text-xs" disabled={busy || shared === rows.length} onClick={() => void set(rows.filter((r) => !r.shared), true, s.done_all)}>
                  <Icon path={UI_ICONS.eye} size={14} />
                  {s.all}
                </button>
                <button type="button" className="btn-discret cible-tactile text-xs" disabled={busy || shared === 0} onClick={() => void set(rows.filter((r) => r.shared), false, s.undone_all)}>
                  {s.clear}
                </button>
              </div>
            )}
          </>
        )}
        {nearby.length > 0 && (
          <label className="block border-t border-line pt-3">
            <span className="mb-1 block text-xs font-medium text-fg-2">{s.other}</span>
            <select
              className="input-champ text-base md:text-sm"
              value=""
              disabled={busy}
              onChange={(e) => {
                const r = nearby.find((x) => `${x.kind}:${x.id}` === e.target.value);
                if (r) void set([r], true, tpl(s.done, { nom: r.nom }));
              }}
            >
              <option value="" disabled>{s.other_pick}</option>
              {nearby.map((r) => (
                <option key={`${r.kind}:${r.id}`} value={`${r.kind}:${r.id}`}>
                  {`${s.kinds[r.kind]} · ${tpl(km, { place: r.nom, km: r.km ?? 0 })}`}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </Panel>
  );
}
