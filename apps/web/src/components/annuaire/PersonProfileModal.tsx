"use client";

// ============================================================================
// IRIS — écran Personnel : la fiche d'une personne
//
// Lue au serveur (`/directory/people/:id`) : son identité, son entité, ses
// compétences, son téléphone (composable d'un toucher), son engagement en
// cours et ses engagements passés avec leur durée, l'historique de sa fiche.
// Les gestes suivent les droits que le serveur renvoie : engager une personne
// libre, libérer une personne engagée. Engagée depuis plus que le seuil de
// relève, la fiche propose trois personnes libres pour la relever, de même
// spécialité d'abord. La fiche se relit d'elle-même après chaque geste (la
// recherche relue la relance).
// ============================================================================

import { useEffect, useId, useState } from "react";
import { api } from "@/lib/api";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { Champ } from "@/components/opsnet/OpsnetParts";
import { HistoryList, MemberStatusPill } from "@/components/roster/RosterParts";
import { AssignModal } from "@/components/registres/AssignModal";
import { ReleaseModal } from "@/components/registres/ReleaseModal";
import { useEngagementRights } from "@/components/registres/RegistresParts";
import { isFree, pickOfPerson, reliefCandidates, type EngagementView, type PersonCard, type PersonProfileView, type Pick, type ReleaseTarget } from "@/lib/registres";
import { personName, telHref } from "@/lib/annuaire";
import { useDuree } from "@/components/annuaire/PeopleCharts";

type Etat = { kind: "loading" } | { kind: "error" } | { kind: "ready"; view: PersonProfileView };
type Geste = { kind: "assign"; picks: Pick[]; incidentId?: string } | { kind: "release"; targets: ReleaseTarget[] } | null;

export function PersonProfileModal({ id, onClose }: { id: string; onClose: () => void }) {
  const a = useModules().annuaire;
  const uid = useId();
  const peopleDir = useArgos((s) => s.peopleDir);
  const rights = useEngagementRights();
  const [etat, setEtat] = useState<Etat>({ kind: "loading" });
  const [geste, setGeste] = useState<Geste>(null);

  // Relue à l'ouverture et chaque fois que la recherche est relue (un geste
  // ici ou sur un autre poste a pu changer la fiche).
  useEffect(() => {
    let vivant = true;
    void api
      .getPersonProfile(id)
      .then((res) => {
        if (!vivant) return;
        setEtat(res.data ? { kind: "ready", view: res.data } : (e) => (e.kind === "ready" && res.response.status !== 404 && res.response.status !== 403 ? e : { kind: "error" }));
      })
      .catch(() => {
        if (vivant) setEtat((e) => (e.kind === "ready" ? e : { kind: "error" }));
      });
    return () => {
      vivant = false;
    };
  }, [id, peopleDir]);

  const titre = etat.kind === "ready" ? personName(etat.view.person) : a.title;

  return (
    <Modal open title={titre} onClose={onClose} size="lg">
      {etat.kind === "loading" && (
        <p className="text-sm text-fg-2" role="status">{a.profile_loading}</p>
      )}
      {etat.kind === "error" && <p className="text-sm text-fg-2" role="alert">{a.profile_error}</p>}
      {etat.kind === "ready" && (
        <Fiche
          view={etat.view}
          people={peopleDir?.people ?? []}
          canAssign={etat.view.canAssign && rights.canAssign}
          canRelease={etat.view.canRelease && rights.canRelease}
          onAssign={(picks, incidentId) => setGeste({ kind: "assign", picks, incidentId })}
          onRelease={(targets) => setGeste({ kind: "release", targets })}
          uid={uid}
        />
      )}
      {geste?.kind === "assign" && <AssignModal picks={geste.picks} incidentId={geste.incidentId} onClose={() => setGeste(null)} />}
      {geste?.kind === "release" && <ReleaseModal targets={geste.targets} onClose={() => setGeste(null)} />}
    </Modal>
  );
}

function Fiche({
  view,
  people,
  canAssign,
  canRelease,
  onAssign,
  onRelease,
  uid: base,
}: {
  view: PersonProfileView;
  people: readonly PersonCard[];
  canAssign: boolean;
  canRelease: boolean;
  onAssign: (picks: Pick[], incidentId?: string) => void;
  onRelease: (targets: ReleaseTarget[]) => void;
  uid: string;
}) {
  const m = useModules();
  const a = m.annuaire;
  const d = m.registres;
  const r = m.capacite.roster;
  const fmt = useFormat();
  const duree = useDuree();
  const p = view.person;
  const nom = personName(p);
  const libre = isFree(p);
  const current = view.engagements.find((e) => e.status === "open") ?? null;
  const past = view.engagements.filter((e) => e.status !== "open");
  const releve = current && current.relief ? reliefCandidates(p, people) : [];
  const releaseTarget = (e: EngagementView): ReleaseTarget => ({ id: e.id, kind: "person", label: nom, detail: p.fonction, incidentLabel: e.incidentLabel, qty: 1 });

  return (
    <div className="flex flex-col gap-5">
      {/* En-tête : qui, où, et ce qu'on peut faire tout de suite. */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p dir="auto" className="text-sm text-fg-2 [text-align:match-parent]">
            <bdi>{[p.fonction, p.spec].filter(Boolean).join(" · ") || r.category[p.category]}</bdi>
          </p>
          <p dir="auto" className="mt-0.5 text-xs text-fg-3 [text-align:match-parent]">
            <bdi>{p.holderName}</bdi>
            {p.holderCity && <> · <bdi>{p.holderCity}</bdi></>} · {d.holder_kind[p.holderKind]}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <MemberStatusPill status={p.status} />
          {canAssign && libre && (
            <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px]" onClick={() => onAssign([pickOfPerson(p)])}>
              <Icon path={UI_ICONS.target} size={14} />
              {a.p_assign}
            </button>
          )}
          {canRelease && current && (
            <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={() => onRelease([releaseTarget(current)])}>
              <Icon path={UI_ICONS.check} size={14} />
              {a.p_release}
            </button>
          )}
        </div>
      </div>

      {!libre && !current && <p className="text-xs text-fg-2">{tpl(a.p_not_free, { status: r.member_status[p.status] })}</p>}

      {current && (
        <section aria-labelledby={`${base}-current`} className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-3">
          <h3 id={`${base}-current`} className="surtitre">{a.p_current}</h3>
          <p dir="auto" className="mt-1 text-sm font-semibold text-fg [text-align:match-parent]"><bdi>{current.incidentLabel}</bdi></p>
          {current.mission && (
            <p dir="auto" className="mt-0.5 text-sm text-fg-2 [text-align:match-parent]"><bdi>{tpl(a.p_mission, { mission: current.mission })}</bdi></p>
          )}
          <p className="mt-1 text-xs text-fg-2">
            {tpl(a.p_since, { when: fmt.dayTime(current.assignedAt), dur: duree(current.hours) })} · <bdi>{tpl(a.p_by, { name: current.assignedByName || current.assignedBy })}</bdi>
          </p>
          {current.relief && (
            <p className="mt-2 flex items-start gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-400">
              <Icon path={UI_ICONS.clock} size={13} className="mt-px shrink-0" />
              {tpl(a.p_relief, { h: fmt.n(view.reliefHours) })}
            </p>
          )}
          {!current.incidentOpen && (
            <p className="mt-2 flex items-start gap-1.5 text-xs font-semibold text-red-700 dark:text-danger-400">
              <Icon path={UI_ICONS.alert} size={13} className="mt-px shrink-0" />
              {a.p_closed_incident}
            </p>
          )}
        </section>
      )}

      {current?.relief && canAssign && (
        <section aria-labelledby={`${base}-relief`} className="flex flex-col gap-2">
          <h3 id={`${base}-relief`} className="surtitre">{a.p_relief_title}</h3>
          <p className="text-xs text-fg-3">{a.p_relief_sub}</p>
          {releve.length === 0 ? (
            <p className="text-sm text-fg-2">{a.p_relief_none}</p>
          ) : (
            <ul className="flex flex-col rounded-lg border border-line">
              {releve.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line/60 px-3 py-2 last:border-b-0">
                  <div className="min-w-[10rem] flex-1">
                    <p dir="auto" className="truncate text-sm font-semibold text-fg [text-align:match-parent]"><bdi>{personName(c)}</bdi></p>
                    <p dir="auto" className="truncate text-xs text-fg-2 [text-align:match-parent]">
                      <bdi>{[c.spec || c.fonction, c.holderName].filter(Boolean).join(" · ")}</bdi>
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-discret text-sm max-lg:min-h-[44px]"
                    onClick={() => onAssign([pickOfPerson(c)], current.incidentId)}
                  >
                    <Icon path={UI_ICONS.shuffle} size={14} />
                    {tpl(a.p_relief_assign, { nom: personName(c) })}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby={`${base}-id`}>
        <h3 id={`${base}-id`} className="surtitre mb-2">{a.p_identity}</h3>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <Champ label={a.p_matricule} mono>{p.matricule}</Champ>
          <Champ label={a.p_category}>{r.category[p.category]}</Champ>
          <Champ label={a.p_holder}>
            <bdi>{p.holderName}</bdi>
          </Champ>
          <Champ label={a.p_fonction}>{p.fonction || "—"}</Champ>
          <Champ label={a.p_spec}>{p.spec || "—"}</Champ>
          <Champ label={a.p_phone}>
            {p.phone ? (
              <a href={telHref(p.phone)} dir="ltr" className="font-mono tabular-nums text-fg underline underline-offset-2" aria-label={tpl(a.call, { nom, phone: p.phone })}>
                {p.phone}
              </a>
            ) : (
              "—"
            )}
          </Champ>
          <div className="col-span-2 sm:col-span-3">
            <Champ label={a.p_skills}>
              {p.skills.length === 0 ? (
                "—"
              ) : (
                <ul className="mt-0.5 flex flex-wrap gap-1.5">
                  {p.skills.map((s) => (
                    <li key={s} className="rounded-md bg-surface-3 px-2 py-0.5 text-xs font-medium text-fg"><bdi>{s}</bdi></li>
                  ))}
                </ul>
              )}
            </Champ>
          </div>
          {p.note && (
            <div className="col-span-2 sm:col-span-3">
              <Champ label={a.p_note}>{p.note}</Champ>
            </div>
          )}
        </dl>
      </section>

      <section aria-labelledby={`${base}-eng`} className="flex flex-col gap-2">
        <h3 id={`${base}-eng`} className="surtitre">{a.p_engagements}</h3>
        {view.engagements.length === 0 ? (
          <p className="text-sm text-fg-2">{a.p_no_engagements}</p>
        ) : (
          <ol className="flex flex-col rounded-lg border border-line">
            {[...(current ? [current] : []), ...past].map((e) => (
              <li key={e.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 border-b border-line/60 px-3 py-2 last:border-b-0">
                <Pill tone={e.status === "open" ? "blue" : "gray"} label={e.status === "open" ? a.p_open : a.p_closed} size="sm" />
                <div className="min-w-0 flex-1">
                  <p dir="auto" className="text-sm text-fg [text-align:match-parent]"><bdi>{e.incidentLabel}</bdi></p>
                  <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">
                    {fmt.dayTime(e.assignedAt)}
                    {e.releasedAt && <> → {fmt.dayTime(e.releasedAt)}</>} · {duree(e.hours)}
                    {e.back && <> · {tpl(a.p_back, { back: r.member_status[e.back as keyof typeof r.member_status] ?? e.back })}</>}
                  </p>
                  {e.mission && <p dir="auto" className="text-xs text-fg-3 [text-align:match-parent]"><bdi>{e.mission}</bdi></p>}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <HistoryList card={p} register="members" headingId={`${base}-history`} />
    </div>
  );
}
