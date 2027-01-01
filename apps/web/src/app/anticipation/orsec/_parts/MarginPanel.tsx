"use client";

import { useRouter } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { BulletRows } from "@/components/charts/BulletRows";
import { useVigilance } from "@/components/anticipation/parts";
import { loadSignal } from "@/components/console/signal";
import { DashPanel } from "@/components/dashboards/DashPanel";
import { HREF } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";
import { margins, type MarginKey } from "@/lib/orsec";

const SCREEN: Record<MarginKey, string> = { units: HREF.opsnet, people: HREF.opsnet, beds: HREF.hospitals, icu: HREF.hospitals, shelters: HREF.shelters };
/** Les paliers d'Hospinet et des abris : tendu, puis critique. */
const TIGHT = 75;
const CRITICAL = 92;

/** Ce que la crise a déjà pris, moyen par moyen, et ce qu'il en reste. */
export function MarginPanel({ className }: { className?: string }) {
  const c = useModules().anticipation.orsec.margin;
  const { n, pct } = useFormat();
  const w = useVigilance();
  const router = useRouter();
  const opens = useOpens();
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const shelters = useArgos((s) => s.shelters);
  const movements = useArgos((s) => (s.transportBoard ? s.movements : null));
  const rows = margins({ units, hospitals, shelters });
  const top = rows[0];
  const moving = (status: string) => n((movements ?? []).filter((x) => x.status === status).length);
  return (
    <DashPanel
      title={c.title}
      className={className}
      insight={top && tpl(c.insight, { means: w.low(c.means[top.key]), pct: pct(top.pct), left: n(top.left) })}
      empty={rows.length === 0 && c.none}
      table={{ headers: [c.mean, c.used, c.left, c.share], rows: rows.map((r) => ({ key: r.key, cells: [c.means[r.key], n(r.used), n(r.left), pct(r.pct)] })) }}
    >
      <BulletRows
        label={c.title}
        rows={rows.map((r) => ({ key: r.key, label: c.means[r.key], pct: r.pct, signal: loadSignal(r.pct, CRITICAL, TIGHT), value: pct(r.pct), sub: tpl(c.of, { used: n(r.used), total: n(r.total) }), note: tpl(c.left_n, { n: n(r.left) }) }))}
        marks={[{ at: TIGHT, label: tpl(c.tight, { pct: pct(TIGHT) }) }]}
        onOpen={rows.every((r) => opens(SCREEN[r.key])) ? (key) => router.push(SCREEN[key as MarginKey]) : undefined}
      />
      {movements && <p className="mt-3 border-t border-line/60 pt-3 text-xs leading-snug text-fg-2">{tpl(c.convoys, { n: moving("en_route"), planned: moving("planned") })}</p>}
    </DashPanel>
  );
}
