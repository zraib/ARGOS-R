"use client";

// ============================================================================
// IRIS — écran Personnel : la liste des personnes trouvées
//
// Tableau à partir de `md`, une carte par personne en dessous. Chaque ligne
// dit qui, quel métier, quelle entité, si la personne est libre ou engagée
// (et où), et donne son téléphone. Un compte qui engage choisit des lignes et
// les engage sur un incident (seules les personnes libres partent ; les
// autres sont signalées « laissées de côté ») ; un compte qui libère libère
// les lignes engagées. La liste s'allonge par paliers pour rester lisible
// sur une station de plusieurs milliers de personnes.
// ============================================================================

import { useState } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Table, TR, TD, TD_MUTED } from "@/components/ui/Table";
import { Champ, useNombre } from "@/components/opsnet/OpsnetParts";
import { MemberStatusPill } from "@/components/roster/RosterParts";
import { SelectBox, SelectionBar, useEngagementRights } from "@/components/registres/RegistresParts";
import { AssignModal } from "@/components/registres/AssignModal";
import { ReleaseModal } from "@/components/registres/ReleaseModal";
import { isFree, pickOfPerson, type PersonCard, type Pick, type ReleaseTarget } from "@/lib/registres";
import { personName, telHref } from "@/lib/annuaire";

const PAGE = 25;

/** Combiné téléphonique (le jeu d'icônes commun n'en a pas). */
export const PHONE_ICON =
  "M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z";

type Geste = { kind: "assign"; picks: Pick[]; skipped: number } | { kind: "release"; targets: ReleaseTarget[] } | null;

const releaseOf = (p: PersonCard): ReleaseTarget => ({
  id: p.engagement!.engagementId,
  kind: "person",
  label: personName(p),
  detail: p.fonction,
  incidentLabel: p.engagement!.incidentLabel,
  qty: 1,
});

/** Spécialité (à défaut, fonction) puis compétences, sans redite. */
const metier = (p: PersonCard) => {
  const out: string[] = [];
  for (const v of [p.spec || p.fonction, ...p.skills]) if (v && !out.some((o) => o.toLocaleLowerCase() === v.toLocaleLowerCase())) out.push(v);
  return out.join(" · ");
};

/** Le nom, bouton qui ouvre la fiche. */
function Ouvrir({ p, onOpen }: { p: PersonCard; onOpen: (id: string) => void }) {
  const a = useModules().annuaire;
  return (
    <button
      type="button"
      className="text-start font-semibold text-fg underline-offset-2 hover:underline focus-visible:underline"
      aria-label={tpl(a.open_profile, { nom: personName(p) })}
      onClick={() => onOpen(p.id)}
    >
      <bdi>{p.nom}</bdi>
    </button>
  );
}

function Engagement({ p }: { p: PersonCard }) {
  if (!p.engagement) return null;
  return (
    <span dir="auto" className="mt-1 line-clamp-2 max-w-[13rem] break-words text-[11px] text-fg-2 [text-align:match-parent]" title={p.engagement.incidentLabel}>
      <bdi>{p.engagement.incidentLabel}</bdi>
    </span>
  );
}

/** Le téléphone d'une ligne de tableau : un pictogramme composable, le numéro en bulle. */
function Appeler({ p }: { p: PersonCard }) {
  const a = useModules().annuaire;
  if (!p.phone) return null;
  return (
    <a
      href={telHref(p.phone)}
      className="ms-auto inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-fg-3 hover:bg-surface-3 hover:text-fg focus-visible:outline focus-visible:outline-2"
      title={p.phone}
      aria-label={tpl(a.call, { nom: personName(p), phone: p.phone })}
    >
      <Icon path={PHONE_ICON} size={14} />
    </a>
  );
}

function Telephone({ p }: { p: PersonCard }) {
  const a = useModules().annuaire;
  if (!p.phone) return <span className="text-fg-3">—</span>;
  return (
    <a
      href={telHref(p.phone)}
      dir="ltr"
      className="inline-flex min-h-[44px] items-center font-mono text-xs tabular-nums text-fg-2 underline-offset-2 hover:text-fg hover:underline md:min-h-0"
      aria-label={tpl(a.call, { nom: personName(p), phone: p.phone })}
    >
      {p.phone}
    </a>
  );
}

export function PeopleResults({
  rows,
  people,
  resetKey,
  total,
  restricted = false,
  canAssign: serverAssign,
  canRelease: serverRelease,
  onOpen,
}: {
  rows: readonly PersonCard[];
  /** Toutes les personnes lues : une sélection survit à une nouvelle recherche (on compose une équipe en plusieurs fois). */
  people: readonly PersonCard[];
  /** Change quand la recherche change : la liste repart du premier palier. */
  resetKey: string;
  /** Combien de personnes en tout (avant filtres) : distingue « personne » de « rien trouvé ». */
  total: number;
  /** Vue limitée à l'unité du compte : le message « personne » parle de son unité. */
  restricted?: boolean;
  canAssign: boolean;
  canRelease: boolean;
  onOpen: (id: string) => void;
}) {
  const m = useModules();
  const a = m.annuaire;
  const d = m.registres;
  const r = m.capacite.roster;
  const nombre = useNombre();
  const rights = useEngagementRights();
  const canAssign = serverAssign && rights.canAssign;
  const canRelease = serverRelease && rights.canRelease;
  const selectable = canAssign || canRelease;
  const [page, setPage] = useState({ key: resetKey, limit: PAGE });
  const limit = page.key === resetKey ? page.limit : PAGE;
  const [ids, setIds] = useState<Set<string>>(new Set());
  const [geste, setGeste] = useState<Geste>(null);

  const shown = rows.slice(0, limit);
  // La sélection porte sur toute la station : choisir, chercher autre chose, choisir encore.
  const chosen = people.filter((p) => ids.has(p.id));
  const free = chosen.filter(isFree);
  const engaged = canRelease ? chosen.filter((p) => p.engagement) : [];
  const allShown = shown.length > 0 && shown.every((p) => ids.has(p.id));
  const toggle = (id: string, on: boolean) =>
    setIds((cur) => {
      const next = new Set(cur);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const setAll = (on: boolean) =>
    setIds((cur) => {
      const next = new Set(cur);
      for (const p of shown) {
        if (on) next.add(p.id);
        else next.delete(p.id);
      }
      return next;
    });
  const clear = () => setIds(new Set());

  const headers = [a.col_person, a.col_category, a.col_holder, a.col_status];

  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 && <EmptyState carte label={total === 0 ? (restricted ? a.empty_mine : a.empty) : a.empty_filter} />}
      {rows.length > 0 && <div className="hidden md:block">
        <Table caption={a.caption} headers={selectable ? [<SelectBox key="all" checked={allShown} onChange={setAll} label={d.select_all} />, ...headers] : headers}>
          {shown.map((p) => (
            <tr key={p.id} className={TR}>
              {selectable && (
                <td className="w-10 px-4 py-2.5">
                  <SelectBox checked={ids.has(p.id)} onChange={(on) => toggle(p.id, on)} label={tpl(d.select_row, { label: personName(p) })} />
                </td>
              )}
              <td dir="auto" className={`${TD} [text-align:match-parent]`}>
                <span className="flex items-start gap-2">
                  <span className="min-w-0">
                    <Ouvrir p={p} onOpen={onOpen} />
                    <span className="block whitespace-nowrap text-[11px] text-fg-3">
                      {p.grade && <>{p.grade} · </>}
                      <span className="font-mono tabular-nums">{p.matricule}</span>
                    </span>
                  </span>
                  <Appeler p={p} />
                </span>
              </td>
              <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>
                <span className="block text-fg-2">{r.category[p.category]}</span>
                <span className="line-clamp-2 break-words text-fg-3" title={metier(p)}>
                  <bdi>{metier(p) || "—"}</bdi>
                </span>
              </td>
              <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>
                <span className="line-clamp-2 break-words text-fg-2" title={p.holderName}><bdi>{p.holderName}</bdi></span>
                <span className="block text-fg-3">{[d.holder_kind[p.holderKind], p.holderCity].filter(Boolean).join(" · ")}</span>
              </td>
              <td className={TD}>
                <MemberStatusPill status={p.status} />
                <Engagement p={p} />
              </td>
            </tr>
          ))}
        </Table>
      </div>}

      <ul className="flex flex-col gap-2 md:hidden">
        {shown.map((p) => (
          <li key={p.id} className="carte flex flex-col gap-2.5 p-3">
            <div className="flex items-start justify-between gap-2">
              {selectable && (
                <span className="-ms-2 -mt-2 shrink-0">
                  <SelectBox checked={ids.has(p.id)} onChange={(on) => toggle(p.id, on)} label={tpl(d.select_row, { label: personName(p) })} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <Ouvrir p={p} onOpen={onOpen} />
                <div dir="auto" className="mt-0.5 text-xs text-fg-2 [text-align:match-parent]">{[p.grade, r.category[p.category], p.spec].filter(Boolean).join(" · ")}</div>
              </div>
              <span className="shrink-0 text-end">
                <MemberStatusPill status={p.status} />
                <Engagement p={p} />
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
              <Champ label={a.col_holder}><bdi>{p.holderName}</bdi></Champ>
              <Champ label={a.col_phone}><Telephone p={p} /></Champ>
              {p.skills.length > 0 && <Champ label={r.col_skills} className="col-span-2">{p.skills.join(" · ")}</Champ>}
            </dl>
          </li>
        ))}
      </ul>

      {rows.length > limit && (
        <button type="button" className="btn-discret mx-auto text-sm max-lg:min-h-[44px]" onClick={() => setPage({ key: resetKey, limit: limit + PAGE })}>
          {tpl(a.more, { n: nombre(Math.min(PAGE, rows.length - limit)) })}
        </button>
      )}

      {selectable && (
        <SelectionBar
          count={chosen.length}
          onClear={clear}
          onAssign={canAssign && free.length > 0 ? () => setGeste({ kind: "assign", picks: free.map(pickOfPerson), skipped: chosen.length - free.length }) : undefined}
          extra={
            engaged.length > 0 ? (
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={() => setGeste({ kind: "release", targets: engaged.map(releaseOf) })}>
                {engaged.length === 1 ? d.release.title : tpl(d.release.title_n, { n: nombre(engaged.length) })}
              </button>
            ) : undefined
          }
        />
      )}

      {geste?.kind === "assign" && <AssignModal picks={geste.picks} skipped={geste.skipped} onClose={() => setGeste(null)} onDone={clear} />}
      {geste?.kind === "release" && <ReleaseModal targets={geste.targets} onClose={() => setGeste(null)} onDone={clear} />}
    </div>
  );
}
