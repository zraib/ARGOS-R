"use client";

import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useDict, useModules } from "@/lib/store";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { ComposerSummary, RecordModal } from "@/components/console";
import { UI_ICONS } from "@/lib/icons";
import type { Incident, IncidentTypeDef, Lang } from "@/lib/types";
import { sevBadge, typeLabel } from "@/lib/helpers";
import { formatIncidentTime } from "@/lib/derive";

/** Choix de l'incident de référence : recherche, filtre par type, liste. */
export function PickerModal({
  onClose,
  onPick,
  incidents,
  incidentTypes,
  presentTypes,
  typeFilter,
  setTypeFilter,
  q,
  setQ,
  lang,
  selected,
}: {
  onClose: () => void;
  onPick: (id: string) => void;
  incidents: Incident[];
  incidentTypes: IncidentTypeDef[];
  presentTypes: string[];
  typeFilter: string;
  setTypeFilter: (v: string) => void;
  q: string;
  setQ: (v: string) => void;
  lang: Lang;
  /** L'incident de référence en cours, même si le filtre ne le montre plus. */
  selected?: Incident;
}) {
  const t = useDict();
  const md = useModules();
  const w = md.whatif;
  const m = md.simu.whatif;
  const f = useFormat();

  return (
    <RecordModal
      title={w.picker_title}
      eyebrow={md.fenetres.eb.reference}
      onClose={onClose}
      summary={
        selected && (
          <ComposerSummary
            code={selected.id}
            title={selected.titre}
            marks={<Badge {...sevBadge(selected.sev, t)} />}
            facts={[
              { label: m.picker_type, value: typeLabel(selected.type, incidentTypes, lang) },
              { label: t.col_region, value: <bdi>{selected.region}</bdi> },
            ]}
          />
        )
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Icon path={UI_ICONS.search} size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fg-3" />
            <input
              type="search"
              className="input-champ cible-tactile ps-9 text-base md:text-sm"
              placeholder={w.search_ph}
              aria-label={w.search_ph}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              autoComplete="off"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label={m.picker_type}
            className="input-champ cible-tactile text-base sm:w-56 md:text-sm"
          >
            <option value="">{w.all_types}</option>
            {presentTypes.map((id) => (
              <option key={id} value={id}>
                {typeLabel(id, incidentTypes, lang)}
              </option>
            ))}
          </select>
        </div>

        {incidents.length > 0 && (
          <p className="text-xs text-fg-2" aria-live="polite">
            {incidents.length === 1 ? m.picker_count_one : tpl(m.picker_count_many, { n: f.n(incidents.length) })}
          </p>
        )}

        {incidents.length === 0 ? (
          <EmptyState label={w.no_match} />
        ) : (
          <ul className="flex flex-col gap-1.5">
            {incidents.map((i) => {
              const on = i.id === selected?.id;
              const sev = sevBadge(i.sev, t);
              return (
                <li key={i.id}>
                  <button
                    type="button"
                    onClick={() => onPick(i.id)}
                    aria-current={on ? "true" : undefined}
                    className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-start transition-colors ${
                      on ? "border-sec bg-sec/10" : "border-line hover:border-line-strong hover:bg-surface-2"
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <bdi className="text-sm font-semibold text-fg">{i.titre}</bdi>
                        <Badge type={sev.type} label={sev.label} />
                      </span>
                      <span className="mt-1 block text-xs text-fg-2">
                        {typeLabel(i.type, incidentTypes, lang)} · <bdi>{i.region}</bdi>
                      </span>
                      {/* Chasse fixe sur l'identifiant seul : la date peut s'écrire en lettres arabes. */}
                      <span className="mt-0.5 block text-xs tabular-nums text-fg-3">
                        <span className="font-mono">{i.id}</span> · {formatIncidentTime(i)}
                      </span>
                    </span>
                    {on && (
                      <span className="mt-0.5 flex shrink-0 items-center gap-1 text-xs font-semibold text-sec">
                        <Icon path={UI_ICONS.check} size={14} strokeWidth={2.4} />
                        <span className="max-sm:sr-only">{m.picker_current}</span>
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </RecordModal>
  );
}
