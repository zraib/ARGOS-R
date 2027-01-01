"use client";

// ============================================================================
// IRIS — ce qu'une opération attend, et de qui (ADR 0089)
//
// Une phrase, celui à qui elle revient, et le geste si c'est ce compte.
// ============================================================================

import Link from "next/link";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import type { OperationState } from "@/components/operations/useOperation";

export function NextAction({ state, primary = false }: { state: OperationState; primary?: boolean }) {
  const { pilotage: p, dispositif: d } = useModules();
  const open = useArgos((s) => s.openCommand);
  const { next, incident, href } = state;
  if (!next || next.key === "conduct") return null;
  const g = next.gesture;
  const label = g ? (g === "activate" || g === "tactical" ? d.acts[g] : d.acts[g].button) : next.key === "units" || next.key === "units_civil" ? p.next.do_units : next.key === "answer" ? p.next.do_answer : p.next.do_point;
  const name = tpl(p.next.do_named, { action: label, name: incident.titre });
  const style = `${primary ? "btn-primaire" : "btn-secondaire"} cible-tactile relative shrink-0 whitespace-nowrap text-xs`;
  if (g) {
    return (
      <button type="button" aria-label={name} className={style} onClick={() => open({ kind: g, incidentId: incident.id })}>
        {label}
      </button>
    );
  }
  if (next.seat) {
    const { role, postId } = next.seat;
    return (
      <button type="button" aria-label={tpl(p.next.do_named, { action: p.next.what[next.key], name: incident.titre })} className={style} onClick={() => open({ kind: "seat", incidentId: incident.id, roles: [role], ...(postId ? { postId } : {}) })}>
        {d.panel.designate}
      </button>
    );
  }
  return href ? <Link href={href} aria-label={name} className={style}>{label}</Link> : null;
}

/** « À faire : installer un PC tactique · PC FAR », la conduite qui suit son cours, ou qui la mène quand ce compte n'en voit pas la suite. */
export function NextLine({ state }: { state: OperationState }) {
  const p = useModules().pilotage.next;
  if (!state.next) return null;
  const key = state.next.key;
  if (key === "conduct") return <span className="text-xs text-fg-3">{state.next.led ? p.led : p.calm}</span>;
  return (
    <span className="min-w-0 text-xs leading-snug text-fg-2">
      <span className="font-semibold text-fg">{p.what[key]}</span>
      <span className="text-fg-3"> · {p.who[key]}</span>
    </span>
  );
}
