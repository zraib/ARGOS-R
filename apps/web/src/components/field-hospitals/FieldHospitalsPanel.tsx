"use client";

// ============================================================================
// IRIS — les hôpitaux de campagne d'un établissement (ADR 0027)
//
// Sur la fiche d'un établissement (Hospinet) et dans la gestion du
// Responsable Hôpital : les hôpitaux de campagne ouverts, avec leur
// occupation et sa dernière déclaration ; les repliés à part. Le bouton de
// déploiement, la déclaration rapide d'occupation et la fiche modifiable
// n'apparaissent que si le serveur dit que le compte peut les faire.
// ============================================================================

import { useEffect, useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { UI_ICONS } from "@/lib/icons";
import { HealthGlyph } from "@/components/health/HealthGlyph";
import { occLevel } from "@/components/health/parts/shared";
import { LOAD_FILL, LOAD_TEXT } from "@/components/responsibility/Shared";
import { FIELD } from "@/app/administration/_parts/AdminUI";
import { fieldOccupancy, readCount, splitBoard, type FieldBoardView, type FieldHospitalView } from "@/lib/field-hospitals";
import { FieldStatusPill, failureText } from "@/components/field-hospitals/FieldParts";
import { FieldHospitalModal } from "@/components/field-hospitals/FieldHospitalModal";
import { DeployFieldHospitalModal } from "@/components/field-hospitals/DeployFieldHospitalModal";
import { STANDALONE_BOARD, boardKeyOf } from "@/lib/store/slices/field-hospitals";

/**
 * Tient la fiche des hôpitaux de campagne de `hospitalId` ouverte tant que
 * l'écran est affiché, et la relit dès que les droits sont connus.
 */
export function useFieldBoard(hospitalId: string): void {
  const permissions = useArgos((s) => s.permissions);
  const openFieldBoard = useArgos((s) => s.openFieldBoard);
  const loadFieldBoard = useArgos((s) => s.loadFieldBoard);
  useEffect(() => {
    openFieldBoard(hospitalId);
  }, [hospitalId, openFieldBoard]);
  useEffect(() => () => openFieldBoard(null), [openFieldBoard]);
  useEffect(() => {
    void loadFieldBoard();
  }, [hospitalId, permissions, loadFieldBoard]);
}

/** La fiche ouverte : `null` fermée, `{ id: null }` un déploiement. */
type Ouvert = { id: string | null } | null;

/**
 * `hospitalId` : l'établissement, ou `STANDALONE_BOARD` pour les hôpitaux de
 * campagne autonomes (ADR 0034), que le serveur range sous un rattachement vide.
 */
export function FieldHospitalsPanel({ hospitalId }: { hospitalId: string }) {
  const f = useModules().capacite.fieldHosp;
  const fmt = useFormat();
  const board = useArgos((s) => s.fieldBoard);
  const status = useArgos((s) => s.fieldBoardStatus);
  const network = useArgos((s) => s.fieldHosps);
  const [ouvert, setOuvert] = useState<Ouvert>(null);
  useFieldBoard(hospitalId);

  const view = board && boardKeyOf(board.hospitalId) === hospitalId ? board : null;
  const { open, closed } = useMemo(() => splitBoard(view?.fieldHospitals ?? []), [view]);

  if (status === "denied") return <EmptyState carte label={f.denied} />;
  if (status === "error" && !view) return <EmptyState carte label={f.error} />;
  if (!view) return <EmptyState carte label={f.title} />;

  const cap = open.reduce((a, h) => a + h.cap, 0);
  const free = open.reduce((a, h) => a + Math.max(0, h.cap - h.occ), 0);
  const selected = ouvert?.id ? view.fieldHospitals.find((h) => h.id === ouvert.id) ?? null : null;
  // Noms déjà portés dans la station : le réseau ouvert et les fiches de cet établissement.
  const taken = (except?: string) =>
    [...new Set([...network.map((h) => h.nom), ...view.fieldHospitals.map((h) => h.nom)])].filter((n) => n !== except);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 basis-48 text-sm text-fg-2">
          {open.length > 0 ? tpl(f.summary, { n: fmt.n(open.length), free: fmt.n(free), cap: fmt.n(cap) }) : hospitalId === STANDALONE_BOARD ? f.empty_standalone : f.empty}
        </p>
        {view.canDeploy && (
          <button type="button" className="btn-primaire text-sm max-sm:w-full" onClick={() => setOuvert({ id: null })}>
            <Icon path={UI_ICONS.plus} size={15} />
            {f.deploy}
          </button>
        )}
      </div>

      {open.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {open.map((h) => (
            <FieldCard key={h.id} hospital={h} view={view} onOpen={() => setOuvert({ id: h.id })} />
          ))}
        </ul>
      )}

      {closed.length > 0 && (
        <details className="rounded-xl border border-line bg-surface-2 p-3">
          <summary className="cursor-pointer text-sm font-medium text-fg-2">{tpl(f.closed_list, { n: fmt.n(closed.length) })}</summary>
          <ul className="mt-2 flex flex-col divide-y divide-line/60">
            {closed.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <button
                    type="button"
                    className="text-start text-sm font-semibold text-fg underline-offset-2 hover:underline focus-visible:underline"
                    aria-label={tpl(f.open, { nom: h.nom })}
                    onClick={() => setOuvert({ id: h.id })}
                  >
                    <bdi>{h.nom}</bdi>
                  </button>
                  {h.closedAt && <p className="text-xs text-fg-3">{tpl(f.closed_on, { when: fmt.dayTime(h.closedAt) })}</p>}
                </div>
                <FieldStatusPill status={h.statut} />
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* Le déploiement : le compositeur de la console, rattachement fixé à cette fiche. */}
      <DeployFieldHospitalModal open={ouvert?.id === null} onClose={() => setOuvert(null)} hospitalId={hospitalId === STANDALONE_BOARD ? null : hospitalId} />
      {ouvert?.id && selected && (
        <FieldHospitalModal key={ouvert.id} board={view} hospital={selected} taken={taken(selected.nom)} onClose={() => setOuvert(null)} />
      )}
    </div>
  );
}

/** Un hôpital de campagne ouvert : son état, son occupation, sa dernière déclaration. */
function FieldCard({ hospital: h, view, onOpen }: { hospital: FieldHospitalView; view: FieldBoardView; onOpen: () => void }) {
  const f = useModules().capacite.fieldHosp;
  const fmt = useFormat();
  const pct = fieldOccupancy(h);
  const level = occLevel(pct);
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-line bg-surface-2 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <HealthGlyph kind={h.kind} size={20} />
          <div className="min-w-0">
            <button
              type="button"
              className="text-start text-sm font-semibold leading-snug text-fg underline-offset-2 hover:underline focus-visible:underline"
              aria-label={tpl(f.open, { nom: h.nom })}
              onClick={onOpen}
            >
              <bdi>{h.nom}</bdi>
            </button>
            <p className="text-xs text-fg-3">
              {f.kind[h.kind]} · {tpl(f.beds, { n: fmt.n(h.cap) })}
            </p>
          </div>
        </div>
        <span className="shrink-0">
          <FieldStatusPill status={h.statut} />
        </span>
      </div>
      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
          <span className="text-fg-2">{tpl(f.patients, { occ: fmt.n(h.occ), cap: fmt.n(h.cap) })}</span>
          <span className={`font-semibold tabular-nums ${LOAD_TEXT[level]}`}>{fmt.pct(Math.round(pct))}</span>
        </div>
        <ProgressBar value={pct} fill={LOAD_FILL[level]} height="h-2" />
      </div>
      <div className="flex flex-col gap-0.5 text-xs text-fg-3">
        <p>{tpl(f.since, { when: fmt.dayTime(h.deployedAt) })}</p>
        <p dir="auto" className="[text-align:match-parent]">{tpl(f.reported, { name: h.reportedByName || "—", when: fmt.dayTime(h.reportedAt) })}</p>
      </div>
      {view.canEdit && <QuickReport hospital={h} />}
    </li>
  );
}

/** Déclarer l'occupation sans ouvrir la fiche : même inchangée, la déclaration est datée. */
function QuickReport({ hospital: h }: { hospital: FieldHospitalView }) {
  const f = useModules().capacite.fieldHosp;
  const fmt = useFormat();
  const update = useArgos((s) => s.updateField);
  const showToast = useArgos((s) => s.showToast);
  const [value, setValue] = useState(String(h.occ));
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const n = readCount(value);
  const valide = n !== null && n <= h.cap;

  // Une déclaration arrivée d'un autre poste remplace la saisie.
  useEffect(() => {
    setValue(String(h.occ));
  }, [h.occ, h.reportedAt]);

  const declarer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!valide || busy || n === null) return;
    setBusy(true);
    setErreur(null);
    const res = await update(h.id, { occ: n });
    setBusy(false);
    if (!res.ok) {
      setErreur(failureText(res, f));
      return;
    }
    showToast(tpl(f.reported_toast, { nom: h.nom, n: fmt.n(n) }));
  };

  const label = tpl(f.report_label, { nom: h.nom });
  return (
    <form className="flex flex-col gap-1" onSubmit={(e) => void declarer(e)} noValidate>
      <div className="flex items-center gap-2">
        <input
          aria-label={label}
          title={label}
          dir="ltr"
          inputMode="numeric"
          className={`${FIELD} w-24 tabular-nums`}
          value={value}
          aria-invalid={!valide}
          onChange={(e) => {
            setValue(e.target.value);
            setErreur(null);
          }}
        />
        <button type="submit" className="btn-discret text-sm max-lg:min-h-[44px]" disabled={!valide || busy} aria-busy={busy}>
          <Icon path={UI_ICONS.check} size={14} />
          {f.report}
        </button>
      </div>
      {!valide && <p className="text-xs text-red-700 dark:text-danger-400">{n === null ? f.number : f.over}</p>}
      {erreur && <p className="text-xs text-red-700 dark:text-danger-400">{erreur}</p>}
    </form>
  );
}
