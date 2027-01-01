"use client";

// ============================================================================
// IRIS — répondre autrement que par une unité : un hôpital, un dépôt, un abri (ADR 0094)
//
// La même ligne pour les trois : le lieu, à quelle distance, ce qu'il a, et le
// geste qui y mène. L'hôpital et le dépôt composent un convoi déjà rempli ;
// l'abri garde les places et la demande est réglée.
// ============================================================================

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { SideMark } from "@/components/console";
import { ShelterComposer } from "@/components/damage/ShelterComposer";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { convoyDraft, depotsNear, fromNeed, hospitalsNear, orientedFor, peopleIn } from "@/lib/answers";
import { sheltersFor, type ArrivalView } from "@/lib/damage";
import type { DispatchNeed } from "@/lib/data/dispatch";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { etaMinutes } from "@/lib/reco";
import { assignableSides, sideOfShelter, type Side } from "@/lib/sides";
import { useArgos, useModules } from "@/lib/store";
import type { MovementDraft } from "@/lib/transport";
import type { Incident } from "@/lib/types";
import { useCan } from "@/lib/usePermissions";
import { useDuration } from "./MovementParts";

const SHOWN = 4;
/** Articles montrés sur la ligne d'un dépôt ; le convoi les montre tous. */
const LINES = 4;
const NONE: ArrivalView[] = [];

interface WayProps {
  need: DispatchNeed | null;
  incident: Incident;
  /** Ouvre la composition d'un convoi, déjà remplie ; absent pour qui n'en inscrit pas ici. */
  onConvoy?: (draft: MovementDraft) => void;
}

/** Une ligne par lieu, du plus proche au plus lointain, quatre d'abord. */
function Places<T extends { id: string }>({ items, children, hint, foot }: { items: readonly T[]; children: (x: T) => ReactNode; hint: string; foot?: ReactNode }) {
  const r = useModules().repartition;
  const { n } = useFormat();
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, SHOWN);
  return (
    <div className="flex flex-col">
      <p className="border-b border-line bg-surface-2 px-4 py-2.5 text-xs leading-relaxed text-fg-2">{hint}</p>
      <ul>{shown.map((x) => children(x))}</ul>
      {(items.length > shown.length || foot) && (
        <div className="flex flex-wrap gap-2 border-t border-line px-4 py-2">
          {items.length > shown.length && (
            <button type="button" className="btn-discret cible-tactile text-xs" onClick={() => setAll(true)}>{tpl(r.more, { n: n(items.length - shown.length) })}</button>
          )}
          {foot}
        </div>
      )}
    </div>
  );
}

function Place({ name, side, mark, km, etaMin, children, action }: { name: string; side: Side; mark?: ReactNode; km: number | null; etaMin: number | null; children: ReactNode; action?: { label: string; named: string; main?: boolean; onClick: () => void } }) {
  const r = useModules().repartition;
  const { n } = useFormat();
  const duree = useDuration();
  const far = [km !== null && tpl(r.away, { km: n(km, { maximumFractionDigits: km < 10 ? 1 : 0 }) }), etaMin !== null && tpl(r.trip, { t: duree(etaMin) })].filter(Boolean).join(" · ");
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line/60 px-4 py-3 last:border-b-0">
      <div className="min-w-0 flex-1 basis-60">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span dir="auto" className="text-sm font-semibold text-fg">{name}</span>
          <SideMark side={side} />
          {mark}
        </p>
        {far && <p className="mt-0.5 text-xs text-fg-3">{far}</p>}
        <div className="mt-1 text-[13px] leading-relaxed text-fg">{children}</div>
      </div>
      {action && (
        <button type="button" className={`${action.main ? "btn-primaire" : "btn-secondaire"} cible-tactile justify-center px-3 py-1.5 text-xs max-sm:w-full`} aria-label={action.named} onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </li>
  );
}

export function HospitalWay({ need, incident, onConvoy }: WayProps) {
  const h = useModules().repartition.hospital;
  const { n } = useFormat();
  const hospitals = useArgos((s) => s.hospitals);
  const fields = useArgos((s) => s.fieldHosps);
  const from = need?.target ?? incident.ll;
  const list = useMemo(() => hospitalsNear(from, hospitals, fields, need?.entity?.id), [from, hospitals, fields, need]);
  if (list.length === 0) return <div className="p-4"><EmptyState label={h.none} /></div>;
  return (
    <Places items={list} hint={h.hint}>
      {(x) => (
        <Place
          key={x.id}
          name={x.name}
          side={x.side}
          mark={x.field && <Pill tone="gray" size="sm" label={h.field} />}
          km={x.km}
          etaMin={x.etaMin}
          action={onConvoy && { label: h.go, named: tpl(h.go_named, { nom: x.name }), main: x === list[0], onClick: () => onConvoy(convoyDraft(need, incident, { hospital: x })) }}
        >
          {x.free === null ? <span className="text-amber-800 dark:text-amber-400">{h.unknown}</span> : [tpl(h.free, { n: n(x.free) }), x.icu !== null && tpl(h.icu, { n: n(x.icu) })].filter(Boolean).join(" · ")}
        </Place>
      )}
    </Places>
  );
}

export function DepotWay({ need, incident, onConvoy }: WayProps) {
  const d = useModules().repartition.depot;
  const { n } = useFormat();
  const role = useArgos((s) => s.role);
  const region = useArgos((s) => (s.sessionUser?.assignments as { region?: string } | undefined)?.region);
  const units = useArgos((s) => s.units);
  const means = useArgos((s) => s.meansDir);
  const status = useArgos((s) => s.meansStatus);
  const loadMeans = useArgos((s) => s.loadMeans);
  const permissions = useArgos((s) => s.permissions);
  useEffect(() => {
    if (permissions !== null) void loadMeans();
  }, [permissions, loadMeans]);
  const holds = useCan("assignments:create");
  const to = need?.target ?? incident.ll;
  const list = useMemo(() => depotsNear(to, means?.stock ?? [], units, { kind: need?.kind ?? null, label: need?.label ?? "" }).map((x) => ({ ...x, id: x.unit.id, mine: assignableSides(role).includes(x.side), opens: false })), [to, means, units, need, role]);
  /** Chaque côté ouvre ses dépôts ; la Place d'Armes, ceux de sa région. Ceux qu'on ouvre d'abord. */
  const shown = useMemo(() => {
    const rows = list.map((x) => ({ ...x, opens: holds && x.mine && (role !== "place_arme" || !x.unit.region || x.unit.region === region) }));
    return [...rows.filter((x) => x.opens), ...rows.filter((x) => !x.opens)];
  }, [list, holds, role, region]);
  const other = onConvoy && (
    <button type="button" className="btn-discret cible-tactile text-xs" onClick={() => onConvoy(convoyDraft(need, incident, {}))}>
      <Icon path={UI_ICONS.truck} size={14} />
      {d.other}
    </button>
  );
  if (list.length === 0)
    return (
      <div className="flex flex-col items-start gap-3 p-4">
        {status !== "loading" && <p className="text-[13px] leading-relaxed text-fg-2">{status === "denied" ? d.unread : d.none}</p>}
        {other}
      </div>
    );
  return (
    <Places items={shown} hint={holds ? d.hint : d.not_yours} foot={other}>
      {(x) => (
        <Place
          key={x.id}
          name={x.unit.nom}
          side={x.side}
          mark={x.matches > 0 && <Pill tone="green" size="sm" label={d.has} />}
          km={x.km}
          etaMin={x.etaMin}
          action={onConvoy && x.opens ? { label: d.go, named: tpl(d.go_named, { nom: x.unit.nom }), main: x === shown[0] && x.matches > 0, onClick: () => onConvoy(convoyDraft(need, incident, { depot: x.unit })) } : undefined}
        >
          <ul className="flex flex-wrap gap-x-4 gap-y-0.5">
            {x.lines.slice(0, LINES).map((l, i) => (
              <li key={l.id} className={`tabular-nums ${i < x.matches ? "font-medium" : "text-fg-2"}`}><bdi>{tpl(d.left, { desig: l.desig, n: n(l.stock) })}</bdi></li>
            ))}
          </ul>
          {holds && !x.opens && <p className="text-xs text-fg-3">{x.side === "civil" ? d.opened_civil : d.opened_military}</p>}
        </Place>
      )}
    </Places>
  );
}

export function ShelterWay({ need, incident, onSettled }: Omit<WayProps, "onConvoy"> & { need: DispatchNeed; /** Tous ont leur place : ce qu'on répond à celui qui demande. */ onSettled: (note: string) => void }) {
  const m = useModules();
  const a = m.repartition.shelter;
  const { n } = useFormat();
  const shelters = useArgos((s) => s.shelters);
  const arrivals = useArgos((s) => s.arrivalsBoard?.arrivals) ?? NONE;
  const mayAnnounce = useArgos((s) => s.arrivalsBoard?.mayAnnounce ?? false);
  const loadArrivals = useArgos((s) => s.loadArrivals);
  const permissions = useArgos((s) => s.permissions);
  useEffect(() => {
    if (permissions !== null) void loadArrivals();
  }, [permissions, loadArrivals]);
  const [going, setGoing] = useState<string | null>(null);
  const at = need.target;
  const list = useMemo(() => sheltersFor(shelters.filter((s) => s.id !== need.entity?.id), arrivals, incident.id, at).map((x) => ({ ...x, id: x.shelter.id })), [shelters, arrivals, incident.id, at, need.entity?.id]);
  const asked = peopleIn(need.label);
  const sent = orientedFor(need.id, arrivals);
  if (list.length === 0) return <div className="p-4"><EmptyState label={a.none} /></div>;
  return (
    <>
      <Places items={list} hint={a.hint}>
        {(x) => (
          <Place
            key={x.id}
            name={x.shelter.nom}
            side={sideOfShelter(x.shelter)}
            km={x.km}
            etaMin={x.shelter.ll ? etaMinutes(at, [x.shelter.ll[0], x.shelter.ll[1]]) : null}
            action={mayAnnounce && need.canAnswer ? { label: a.go, named: `${a.go} : ${x.shelter.nom}`, main: x === list[0], onClick: () => setGoing(x.id) } : undefined}
          >
            {tpl(a.free, { n: n(x.free) })}
          </Place>
        )}
      </Places>
      {going && (
        <ShelterComposer
          shelter={going}
          group={{ code: need.id, eyebrow: m.demandes.eyebrow, title: need.label, zone: need.entity?.name ?? incident.titre, from: fromNeed(need), incidentId: incident.id, at, people: Math.max(1, (asked ?? 1) - sent.people) }}
          onSent={(name, people) => {
            const where = [...sent.where, { name, people }];
            // Un groupe trop grand se partage : la demande n'est réglée qu'une fois tous orientés.
            if (asked === null || sent.people + people >= asked) onSettled(where.map((w) => tpl(a.note, { n: n(w.people), nom: w.name })).join(" · "));
          }}
          onClose={() => setGoing(null)}
        />
      )}
    </>
  );
}
