"use client";

// ============================================================================
// IRIS — pièces communes des hôpitaux de campagne (ADR 0027) : pastille
// d'état, phrase d'échec, historique d'une fiche.
// ============================================================================

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Pill, type Tone } from "@/components/ui/Pill";
import { historyOf, type FieldEvent, type FieldStatus } from "@/lib/field-hospitals";
import type { FieldResult } from "@/lib/store/slices/field-hospitals";
import type { CapaciteDict } from "@/lib/i18n/areas/capacite.fr";

type Dict = CapaciteDict["fieldHosp"];

const TONES: Record<FieldStatus, Tone> = { op: "green", partial: "amber", closed: "gray" };

export function FieldStatusPill({ status }: { status: FieldStatus }) {
  const f = useModules().capacite.fieldHosp;
  return <Pill tone={TONES[status]} label={f.status[status]} />;
}

/**
 * La phrase qui dit pourquoi un geste n'a pas abouti. Un refus 409 porte la
 * raison du serveur (« Il reste 12 patients… ») : elle est dite telle quelle.
 */
export function failureText(res: Extract<FieldResult, { ok: false }>, f: Dict): string {
  if (res.reason === "denied") return f.err_denied;
  if (res.reason === "missing") return f.err_missing;
  if (res.reason === "conflict") return res.message ?? f.err_conflict;
  if (res.reason === "invalid") return f.err_invalid;
  return f.err_network;
}

/** L'historique d'une fiche, le plus récent d'abord : ce qui s'est passé, qui, quand. */
export function FieldHistory({ card, headingId }: { card: { history: readonly FieldEvent[] }; /** Absent : le titre est déjà porté par le cadre. */ headingId?: string }) {
  const f = useModules().capacite.fieldHosp;
  const fmt = useFormat();
  const quoi = (e: FieldEvent) => {
    if (e.kind === "deployed") return f.ev_deployed;
    if (e.kind === "changed") {
      const champs = (e.fields ?? []).map((k) => f.fields[k as keyof Dict["fields"]] ?? k).join(", ");
      return tpl(f.ev_changed, { fields: champs || "—" });
    }
    return tpl(f.ev_status, { from: e.from ? f.status[e.from] : "—", to: e.to ? f.status[e.to] : "—" });
  };
  return (
    <section aria-labelledby={headingId} aria-label={headingId ? undefined : f.history} className="flex flex-col gap-2">
      {headingId && <h3 id={headingId} className="surtitre">{f.history}</h3>}
      <ol className="flex flex-col">
        {historyOf(card).map((e, i) => (
          <li key={`${e.at}-${e.kind}-${i}`} className="border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
            <p dir="auto" className="text-sm leading-snug text-fg [text-align:match-parent]">{quoi(e)}</p>
            <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">{tpl(f.by_at, { name: e.byName || e.by, when: fmt.dayTime(e.at) })}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
