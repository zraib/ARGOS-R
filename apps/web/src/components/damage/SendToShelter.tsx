"use client";

// ============================================================================
// IRIS — ceux qu'un bâtiment laisse dehors : les orienter, et voir où ils sont (ADR 0092)
// ============================================================================

import { useState } from "react";
import { NewNeedModal } from "@/app/operations/repartition/_parts/NewNeedModal";
import { Icon } from "@/components/ui/Icon";
import { arrivalsFrom, pointOf, toRehouse, type ArrivalView, type DamageAssessment } from "@/lib/damage";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import { useCan } from "@/lib/usePermissions";
import { ShelterComposer } from "./ShelterComposer";
import { useDamageWords } from "./words";

const NONE: ArrivalView[] = [];

export function SendToShelter({ damage: d, onClose }: { damage: DamageAssessment & { incidentId: string }; onClose: () => void }) {
  const s = useDamageWords().c.send;
  const eyebrow = useModules().fenetres.eb.damage;
  const { n } = useFormat();
  const arrivals = useArgos((x) => x.arrivalsBoard?.arrivals) ?? NONE;
  const mayAsk = useCan("dispatch:create");
  const [asking, setAsking] = useState<number | null>(null);
  const at = pointOf(d);

  if (asking !== null)
    return (
      <NewNeedModal
        open
        onClose={() => setAsking(null)}
        onCreated={onClose}
        defaultIncident={d.incidentId}
        draft={{ kind: "shelter", to: "civil", label: tpl(s.need, { n: n(asking), zone: d.zone }) }}
      />
    );
  return (
    <ShelterComposer
      group={{ code: d.id, eyebrow, title: d.building, zone: d.zone, from: `${d.building} · ${d.zone}`, incidentId: d.incidentId, damageId: d.id, people: toRehouse(d, arrivals), atMost: true, ...(at ? { at } : {}) }}
      lacking={(people) =>
        mayAsk && (
          <button type="button" className="btn-secondaire cible-tactile text-xs" onClick={() => setAsking(people)}>
            <Icon path={NAV_ICONS.shelters} size={14} />
            {s.ask}
          </button>
        )
      }
      onClose={onClose}
    />
  );
}

/** Où sont ceux de ce bâtiment : sans abri, en route, arrivés. */
export function Rehousing({ damage: d }: { damage: DamageAssessment }) {
  const w = useDamageWords();
  const h = w.c.housing;
  const { n, when } = useFormat();
  const arrivals = useArgos((x) => x.arrivalsBoard?.arrivals) ?? NONE;
  const close = useArgos((x) => x.closeArrival);
  const showToast = useArgos((x) => x.showToast);
  const [busy, setBusy] = useState<string | null>(null);
  const left = toRehouse(d, arrivals);
  const end = async (a: ArrivalView) => {
    setBusy(a.id);
    const r = await close(a.id);
    setBusy(null);
    showToast(r.ok ? h.closed : w.failure(r));
  };
  return (
    <div className="flex flex-col gap-3">
      <p className={`text-[15px] font-semibold ${left > 0 ? "text-red-700 dark:text-danger-400" : "text-fg"}`}>{left === 0 ? h.none_left : left === 1 ? h.left_one : tpl(h.left, { n: n(left) })}</p>
      <ul className="flex flex-col gap-2">
        {arrivalsFrom(arrivals, d.id).map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line px-3.5 py-2.5">
            <div className="min-w-0 flex-1 basis-48">
              <p className="text-[13px] font-semibold text-fg"><bdi>{a.shelterName}</bdi></p>
              <p className="text-xs text-fg-2">
                {[tpl(h.line, { r: n(a.received), n: n(a.people) }), a.awaited > 0 && tpl(h.waiting, { n: n(a.awaited) }), a.closed && a.people > a.received && tpl(h.given_up, { n: n(a.people - a.received) })].filter(Boolean).join(" · ")}
              </p>
              <p className="text-xs text-fg-3"><bdi>{tpl(h.by, { name: a.byName, when: when(a.at) })}</bdi></p>
            </div>
            {a.mayClose && (
              <button type="button" disabled={busy === a.id} className="btn-secondaire cible-tactile text-xs" onClick={() => void end(a)}>
                {h.close}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
