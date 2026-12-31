"use client";

import { SideMark } from "@/components/console";
import { IconButton } from "@/components/responsibility/Shared";
import { Icon } from "@/components/ui/Icon";
import { Pill, type Tone } from "@/components/ui/Pill";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useArgos, useModules } from "@/lib/store";
import { VICTIM_KINDS, type IncidentVictim, type MortuaryRecord, type VictimKind } from "@/lib/types";
import { isAnonymous, namedAs, victimsOf, whenShort } from "@/lib/victims";

export const KIND_TONE: Record<VictimKind, Tone> = { dead: "red", injured: "amber", missing: "gray" };

/** Ce qu'on fait d'une personne nommée. */
export type VictimGesture = "edit" | "assign" | "remove";

/** Les personnes connues d'un bilan, par nature : qui elles sont, où elles sont, et ce qu'on peut en faire. */
export function NamedVictims({ victims, records, totals, canWrite, onAdd, onGesture }: {
  victims: readonly IncidentVictim[];
  records: readonly MortuaryRecord[];
  /** Combien le bilan en compte, militaires compris si ce compte les lit. */
  totals: Record<VictimKind, number>;
  canWrite: boolean;
  onAdd: (kind: VictimKind) => void;
  onGesture: (gesture: VictimGesture, victim: IncidentVictim) => void;
}) {
  const m = useModules();
  const f = useFormat();
  const hospitals = useArgos((s) => s.hospitals);
  const morgues = useArgos((s) => s.morgues);

  const row = (v: IncidentVictim) => {
    const rec = records.find((r) => r.id === v.recordId);
    const settled = rec?.status === "identified" || rec?.status === "released";
    const details = [
      v.cni ? `${m.victims.f_cni} ${v.cni}` : null,
      m.resp.dvi_sex[v.sex ?? "unknown"],
      v.age === undefined ? m.victims.age_unknown : `${v.age} ${m.victims.years}`,
      v.kind === "dead" ? `${m.victims.death_at} ${whenShort(v.deathAt) ?? m.victims.time_unknown}` : null,
      v.kind === "injured" && v.hospitalId ? hospitals.find((h) => h.id === v.hospitalId)?.nom : null,
      v.kind === "missing" && v.lastSeen ? `${m.victims.last_seen} ${v.lastSeen}` : null,
    ].filter((x): x is string => !!x);
    return (
      <li key={v.id} className="flex flex-wrap items-start gap-2 rounded-xl border border-line bg-surface-2/50 p-2.5">
        <div className="min-w-0 flex-1 basis-48">
          <div className="flex flex-wrap items-center gap-1.5">
            <span dir="auto" className={`text-[13px] font-semibold ${isAnonymous(v) || v.namesHidden ? "text-fg-2" : "text-fg"}`} title={v.namesHidden ? m.victims.reserved_hint : undefined}>
              {namedAs(v, m.victims)}
            </span>
            <span dir="ltr" className="font-mono text-[11px] text-fg-3">{v.id}</span>
            {v.military && <SideMark side="military" size="xs" />}
            {v.kind === "dead" &&
              (v.recordId ? (
                <Pill size="sm" tone={settled ? "green" : rec?.pendingReceipt ? "amber" : "blue"} label={settled ? m.victims.confirmed : rec?.pendingReceipt ? m.morgue.pending_badge : m.victims.at_morgue} />
              ) : (
                <Pill size="sm" tone="gray" label={m.victims.no_morgue} />
              ))}
          </div>
          <p className="mt-0.5 text-xs text-fg-2">{details.join(" · ")}</p>
          {v.kind === "dead" && v.morgueId && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-fg-2">
              <Icon path={NAV_ICONS.morgue} size={12} className="shrink-0 text-fg-3" />
              <span dir="auto">{morgues.find((s) => s.id === v.morgueId)?.nom ?? v.morgueId}</span>
              {rec && <bdi dir="ltr" className="font-mono text-[11px]">{rec.reference}</bdi>}
            </p>
          )}
          {v.note && <p dir="auto" className="mt-0.5 text-xs text-fg-3 [text-align:match-parent]">{v.note}</p>}
        </div>
        {canWrite && !v.namesHidden && (
          <div className="flex shrink-0 flex-wrap items-center gap-1">
            {v.kind === "dead" && !v.recordId && (
              <button type="button" onClick={() => onGesture("assign", v)} className="btn-secondaire cible-tactile px-2.5 py-1 text-xs">
                {m.victims.assign}
              </button>
            )}
            <IconButton icon={UI_ICONS.edit} label={`${m.resp.edit} — ${v.id}`} onClick={() => onGesture("edit", v)} />
            {!v.recordId && <IconButton icon={UI_ICONS.close} label={`${m.pertes.toll.remove} — ${v.id}`} onClick={() => onGesture("remove", v)} />}
          </div>
        )}
      </li>
    );
  };

  return (
    <>
      {VICTIM_KINDS.map((k) => {
        const list = victimsOf(victims, k);
        return (
          <section key={k} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={KIND_TONE[k]} label={m.wizard[k]} size="sm" />
              <span className="text-xs tabular-nums text-fg-3">{tpl(m.operations.toll.named, { n: f.n(list.length), total: f.n(totals[k]) })}</span>
              {canWrite && (
                <button type="button" onClick={() => onAdd(k)} aria-label={`${m.pertes.person.add} — ${m.wizard[k]}`} className="btn-discret cible-tactile ms-auto px-2 py-1 text-xs">
                  <Icon path={UI_ICONS.plus} size={12} />
                  {m.victims.add}
                </button>
              )}
            </div>
            {list.length === 0 ? <p className="text-xs text-fg-3">{m.victims.none}</p> : <ul className="flex flex-col gap-1.5">{list.map(row)}</ul>}
          </section>
        );
      })}
    </>
  );
}
