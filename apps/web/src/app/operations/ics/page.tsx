"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useArgos, useDict, useModules } from "@/lib/store";
import { type IcsStatus } from "@/lib/data/modules";
import { Pill, type Tone } from "@/components/ui/Pill";
import { Table, TR, TD, TD_MUTED, TD_MONO, TD_STRONG } from "@/components/ui/Table";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchBox } from "@/components/ui/SearchBox";
import { Segmented } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { incidentHref } from "@/lib/nav";

type Filtre = "all" | IcsStatus;

const STATUS: Record<IcsStatus, { tone: Tone; key: "st_draft" | "st_review" | "st_approved" }> = {
  draft: { tone: "gray", key: "st_draft" },
  review: { tone: "amber", key: "st_review" },
  approved: { tone: "green", key: "st_approved" },
};
// Dans l'ordre du circuit de validation.
const STATUS_ORDER: IcsStatus[] = ["draft", "review", "approved"];

/**
 * Formulaires ICS — ceux que porte le catalogue (`/catalog`), sinon un état
 * vide : aucune route ne permet encore d'en rédiger. L'incident affiché est
 * celui que les formulaires désignent, nommé d'après la liste des incidents.
 */
export default function IcsPage() {
  const catalog = useArgos((s) => s.catalog);
  const incidents = useArgos((s) => s.incidents);
  const ICS_FORMS = catalog.ics;
  const m = useModules();
  const t = useDict();
  const c = m.conduite.ics;
  const [filtre, setFiltre] = useState<Filtre>("all");
  const [query, setQuery] = useState("");

  const refs = [...new Set(ICS_FORMS.map((f) => f.incident).filter(Boolean))];
  const count = (s: IcsStatus) => ICS_FORMS.filter((f) => f.status === s).length;
  // Plusieurs incidents portent des formulaires : chaque ligne dit alors le sien.
  const multi = refs.length > 1;

  const matched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ICS_FORMS.filter(
      (f) => (filtre === "all" || f.status === filtre) && (!q || `${f.code} ${m.ics[f.titleKey]} ${f.author} ${f.incident}`.toLowerCase().includes(q)),
    );
  }, [ICS_FORMS, filtre, query, m.ics]);
  const filtered = filtre !== "all" || query.trim() !== "";

  return (
    <div className="flex flex-col gap-4 animate-fade-in">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={c.kpi_forms} value={ICS_FORMS.length} icon={NAV_ICONS.plans} tint="gray" />
        <StatTile label={c.kpi_approved} value={count("approved")} icon={UI_ICONS.check} tint="green" />
        <StatTile label={c.kpi_review} value={count("review")} icon={UI_ICONS.eye} tint={count("review") > 0 ? "amber" : "gray"} />
        <StatTile label={c.kpi_draft} value={count("draft")} icon={UI_ICONS.edit} tint="gray" />
      </div>

      {ICS_FORMS.length === 0 ? (
        <EmptyState carte label={m.ics.empty} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented<Filtre>
              label={c.filter}
              value={filtre}
              onChange={setFiltre}
              options={[
                { value: "all", label: m.conduite.all, count: ICS_FORMS.length },
                ...STATUS_ORDER.map((s) => ({ value: s as Filtre, label: m.ics[STATUS[s].key], count: count(s) })),
              ]}
            />
            <SearchBox
              className="ms-auto w-full sm:w-80 xl:w-96"
              value={query}
              onChange={setQuery}
              onPick={(s) => setQuery(s.id)}
              suggestions={matched.slice(0, 6).map((f) => ({ id: f.code, label: m.ics[f.titleKey], sub: `${f.code} · ${f.author}` }))}
              placeholder={c.search_ph}
              emptyLabel={m.common.none}
            />
          </div>

          {/* L'incident que ces formulaires documentent : un lien vers sa fiche. */}
          {refs.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <span className="surtitre">{m.ics.col_incident}</span>
              {refs.map((id) => {
                const inc = incidents.find((x) => x.id === id);
                return (
                  <Link
                    key={id}
                    href={incidentHref(id)}
                    aria-label={tpl(c.open_incident, { id })}
                    className="inline-flex max-w-full items-center gap-2 rounded-full border border-line px-3 py-1 text-xs text-fg-2 transition-colors hover:border-line-strong hover:bg-surface-2 hover:text-fg max-lg:min-h-11"
                  >
                    <span className="shrink-0 font-mono font-semibold text-accent">{id}</span>
                    {inc && <span dir="auto" className="min-w-0 truncate">{inc.titre}</span>}
                  </Link>
                );
              })}
            </div>
          )}

          {matched.length === 0 && (
            <EmptyState carte label={m.conduite.no_match}>
              {filtered && (
                <button
                  className="btn-discret mx-auto mt-2 text-xs max-lg:min-h-[44px]"
                  onClick={() => {
                    setFiltre("all");
                    setQuery("");
                  }}
                >
                  {m.conduite.clear_filters}
                </button>
              )}
            </EmptyState>
          )}

          {/* Tableau : à partir de `md`, la densité redevient lisible. */}
          {matched.length > 0 && (
            <div className="hidden md:block">
              <Table caption={t.nav_ics} headers={[m.ics.col_code, m.ics.col_title, ...(multi ? [m.ics.col_incident] : []), m.common.status, m.common.updated, m.common.author]}>
                {matched.map((f) => {
                  const st = STATUS[f.status];
                  return (
                    <tr key={`${f.incident}-${f.code}`} className={TR}>
                      <td className={`${TD} whitespace-nowrap font-mono text-xs font-semibold text-fg`}>{f.code}</td>
                      <td className={TD_STRONG}>{m.ics[f.titleKey]}</td>
                      {multi && <td className={TD_MONO}>{f.incident}</td>}
                      <td className={TD}><Pill tone={st.tone} label={m.ics[st.key]} /></td>
                      <td className={TD_MONO}>{f.updated}</td>
                      <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{f.author}</td>
                    </tr>
                  );
                })}
              </Table>
            </div>
          )}

          {/* Sous `md` : une carte par formulaire — mêmes colonnes, rien de masqué. */}
          <ul className="flex flex-col gap-2 md:hidden">
            {matched.map((f) => {
              const st = STATUS[f.status];
              return (
                <li key={`${f.incident}-${f.code}`} className="carte flex flex-col gap-2 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-semibold text-fg-2">{f.code}</div>
                      <div className="break-words text-sm font-semibold text-fg">{m.ics[f.titleKey]}</div>
                    </div>
                    <span className="shrink-0"><Pill tone={st.tone} label={m.ics[st.key]} /></span>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]">
                    <Champ label={m.common.updated} value={f.updated} mono />
                    <Champ label={m.common.author} value={f.author} donnee />
                    {multi && <Champ label={m.ics.col_incident} value={f.incident} mono />}
                  </dl>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

/** Couple libellé/valeur d'une carte mobile (équivalent d'une cellule du tableau). `donnee` marque un texte saisi, qui garde son sens d'écriture. */
function Champ({ label, value, mono, donnee }: { label: string; value: string; mono?: boolean; donnee?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-fg-3">{label}</dt>
      <dd dir={donnee ? "auto" : undefined} className={`break-words text-fg [text-align:match-parent] ${mono ? "font-mono tabular-nums" : ""}`}>{value}</dd>
    </div>
  );
}
