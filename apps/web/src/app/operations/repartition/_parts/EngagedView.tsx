"use client";

// ============================================================================
// IRIS — les unités engagées : où chacune sert, où en est son ordre, et les
// gestes de qui l'a donné (trancher, confirmer l'arrivée, relever)
// ============================================================================

import Link from "next/link";
import { OrderGestures } from "@/components/ordres/OrderGestures";
import { OrderNews } from "@/components/ordres/OrderNews";
import { EmptyState } from "@/components/ui/EmptyState";
import { EventTime } from "@/components/ui/EventTime";
import { Pill, type Tone } from "@/components/ui/Pill";
import { Table, TR, TD, TD_MONO, TD_MUTED, TD_STRONG } from "@/components/ui/Table";
import { pendingImpediment, saidOf, type Commitment } from "@/lib/engagements";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { incidentHref } from "@/lib/nav";
import { useArgos, useModules, type Engagement } from "@/lib/store";
import { useAccountSide } from "@/lib/useAccountSide";
import { useDuration } from "./MovementParts";

// Les trois temps d'un engagement, toujours dits ET colorés : l'ordre attend
// son accusé (ambre : quelqu'un doit agir), puis l'unité l'a accepté ou fait
// route (bleu : c'est en main, en cours). Le libellé distingue les deux temps
// bleus ; le vert reste réservé à un état nominal ou terminé.
const ENG_STATE: Record<Engagement["state"], { tone: Tone; key: "st_issued" | "st_accepted" | "st_in_progress" }> = {
  issued: { tone: "amber", key: "st_issued" },
  accepted: { tone: "blue", key: "st_accepted" },
  in_progress: { tone: "blue", key: "st_in_progress" },
};

/**
 * Couple libellé/valeur d'une carte mobile (équivalent d'une cellule du
 * tableau). `chiffres` aligne les chiffres sans changer de police : la valeur
 * peut porter une unité écrite dans la langue de l'écran. `donnee` marque un
 * texte saisi, qui garde son propre sens d'écriture.
 */
function Champ({ label, value, chiffres, wide, donnee }: { label: string; value: string; chiffres?: boolean; wide?: boolean; donnee?: boolean }) {
  return (
    <div className={`min-w-0 ${wide ? "col-span-2" : ""}`}>
      <dt className="text-[11px] text-fg-3">{label}</dt>
      <dd dir={donnee ? "auto" : undefined} className={`break-words text-fg [text-align:match-parent] ${chiffres ? "tabular-nums" : ""}`}>{value}</dd>
    </div>
  );
}

export function EngagedView({ rows }: { rows: readonly Commitment[] }) {
  const m = useModules();
  const c = m.conduite.dispatch;
  const f = useFormat();
  const duree = useDuration();
  const civil = useAccountSide() === "civil";
  const units = useArgos((s) => s.units);
  const incidents = useArgos((s) => s.incidents);
  // Une unité que ce compte ne voit pas n'a pas de nom ici : on dit seulement qu'elle est militaire.
  const unitName = (id: string) => units.find((u) => u.id === id)?.nom ?? (id || m.moyens.hidden_unit);
  const incidentTitle = (id: string) => incidents.find((i) => i.id === id)?.titre ?? "";
  // Un empêchement passe avant tout ; une fois en route, le dernier jalon dit où elle en est.
  const stateOf = (eng: Engagement) => {
    if (eng.mission && pendingImpediment(eng.mission)) return <Pill tone="red" label={c.st_blocked} />;
    if (eng.mission?.milestones.some((x) => x.key === "on_site")) return <Pill tone="green" label={c.st_on_site} />;
    return <Pill tone={ENG_STATE[eng.state].tone} label={c[ENG_STATE[eng.state].key]} />;
  };
  /** Le trajet annoncé avec l'ordre, tant que l'unité n'est pas arrivée. */
  const tripOf = (eng: Engagement) => (eng.etaMin !== undefined && !eng.mission?.milestones.some((x) => x.key === "on_site") ? tpl(m.repartition.trip_time, { t: duree(eng.etaMin) }) : null);
  return (
    <>
      {rows.length === 0 && <EmptyState carte label={tpl(civil ? c.eng_empty_civil : c.eng_empty, { view: m.repartition.view.desk })} />}

      {/* Tableau : à partir de md, la densité des colonnes redevient lisible. */}
      {rows.length > 0 && (
        <div className="hidden md:block">
          <Table caption={m.repartition.view.engaged} headers={[m.common.unit, c.col_incident, c.col_state, c.col_issued, c.col_reason, m.common.actions]}>
            {rows.map(({ unitId, incidentIds, order }) => (
              <tr key={unitId} className={TR}>
                <td dir="auto" className={`${TD_STRONG} [text-align:match-parent]`}>{unitName(unitId)}</td>
                <td className={TD}>
                  <ul className="flex flex-col gap-1">
                    {incidentIds.map((id) => (
                      <li key={id}>
                        <Link href={incidentHref(id)} className="font-mono text-xs text-fg-2 hover:text-accent hover:underline">{id}</Link>
                        <span dir="auto" className="block max-w-[260px] truncate text-xs text-fg-3 [text-align:match-parent]">{incidentTitle(id)}</span>
                      </li>
                    ))}
                  </ul>
                </td>
                <td className={TD}>
                  <span className="flex max-w-[260px] flex-col items-start gap-1.5">
                    {order ? stateOf(order) : <Pill tone="blue" label={c.st_attached} />}
                    {order && tripOf(order) && <span className="text-xs text-fg-3">{tripOf(order)}</span>}
                    {order?.mission && <OrderNews mission={order.mission} />}
                  </span>
                </td>
                <td className={TD_MONO}><EventTime stack at={order?.at} /></td>
                <td dir="auto" className={`${TD_MUTED} max-w-[320px] [text-align:match-parent]`}>{order ? saidOf(order.reason, unitName(unitId)) : c.reason_attached}</td>
                <td className={TD}>
                  {order?.mission?.gestures.length ? <OrderGestures mission={order.mission} /> : <span className="text-xs text-fg-3">—</span>}
                </td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      {/* Sous md : une carte par unité — mêmes données que le tableau. */}
      <ul className="flex flex-col gap-2 md:hidden">
        {rows.map(({ unitId, incidentIds, order }) => (
          <li key={unitId} className="carte flex flex-col gap-2 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div dir="auto" className="text-sm font-semibold text-fg [text-align:match-parent]">{unitName(unitId)}</div>
                <div className="flex flex-wrap gap-x-3">
                  {incidentIds.map((id) => (
                    <Link key={id} href={incidentHref(id)} className="flex min-h-[32px] items-center font-mono text-xs text-fg-2 hover:text-accent hover:underline">{id}</Link>
                  ))}
                </div>
              </div>
              <span className="shrink-0">{order ? stateOf(order) : <Pill tone="blue" label={c.st_attached} />}</span>
            </div>
            {order && (
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]">
                {tripOf(order) && <Champ label={m.repartition.trip_label} value={duree(order.etaMin ?? 0)} chiffres />}
                <Champ label={c.col_issued} value={f.when(order.at)} chiffres />
                <Champ label={c.col_reason} value={saidOf(order.reason, unitName(unitId))} wide donnee />
              </dl>
            )}
            {order?.mission && <OrderNews mission={order.mission} />}
            {order?.mission && <OrderGestures mission={order.mission} />}
          </li>
        ))}
      </ul>
    </>
  );
}
