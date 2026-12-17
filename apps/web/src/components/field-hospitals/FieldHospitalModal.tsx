"use client";

// ============================================================================
// IRIS — la fiche d'un hôpital de campagne (ADR 0027)
//
// Sans fiche : le déploiement, au réseau et à la position de l'établissement
// proposés. Avec : ses champs, son occupation, son état (replier, rouvrir),
// le retrait d'une fiche saisie par erreur, et l'historique. Un compte qui ne
// peut pas modifier voit la fiche en lecture seule ; une fiche repliée ne se
// modifie qu'en la rouvrant.
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { Champ } from "@/components/roster/MemberModal";
import {
  CARE_SPECIALTIES,
  FIELD_KINDS,
  FIELD_LIMITS,
  FIELD_STATUSES,
  fieldChangeBody,
  fieldDraftOf,
  fieldProblem,
  newFieldBody,
  readCoord,
  type FieldBoardView,
  type FieldDraft,
  type FieldHospitalView,
} from "@/lib/field-hospitals";
import { FieldHistory, FieldStatusPill, failureText } from "@/components/field-hospitals/FieldParts";
import { ChipList, ChipPicker, LeadPicker, PointPicker } from "@/components/console";
import { leadText } from "@/lib/leads";

export function FieldHospitalModal({
  board,
  hospital,
  taken,
  onClose,
}: {
  board: FieldBoardView;
  hospital: FieldHospitalView | null;
  /** Les noms déjà portés dans la station, hors celui de cette fiche. */
  taken: readonly string[];
  onClose: () => void;
}) {
  const mods = useModules();
  const f = mods.capacite.fieldHosp;
  const care = mods.console.care;
  const lead = mods.console.lead;
  const t = useDict();
  const fmt = useFormat();
  const uid = useId();
  const deploy = useArgos((s) => s.deployField);
  const update = useArgos((s) => s.updateField);
  const remove = useArgos((s) => s.removeField);
  const showToast = useArgos((s) => s.showToast);

  const [draft, setDraft] = useState<FieldDraft>(() => fieldDraftOf(board, hospital ?? undefined));
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [retrait, setRetrait] = useState(false);

  const nouveau = hospital === null;
  const editable = nouveau ? board.canDeploy : board.canEdit;
  const replie = hospital?.statut === "closed";
  const problem = fieldProblem(draft, taken);
  const change = hospital ? fieldChangeBody(hospital, draft) : null;
  const pret = problem === null && (nouveau || change !== null);

  const edit = (patch: Partial<FieldDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErreur(null);
  };
  const fermer = () => {
    if (!busy) onClose();
  };

  const enregistrer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!pret || busy) return;
    setBusy(true);
    setErreur(null);
    const res = nouveau ? await deploy(newFieldBody(draft)) : await update(hospital.id, replie ? { statut: draft.statut } : change!);
    setBusy(false);
    if (!res.ok) {
      setErreur(failureText(res, f));
      return;
    }
    const nom = nouveau || !change?.nom ? (hospital?.nom ?? draft.nom.trim()) : change.nom;
    const toast = nouveau
      ? f.deployed_toast
      : change?.statut === "closed"
        ? f.closed_toast
        : replie
          ? f.reopened_toast
          : f.saved_toast;
    showToast(tpl(toast, { nom }));
    onClose();
  };

  const retirer = async () => {
    if (!hospital || busy) return;
    setBusy(true);
    setErreur(null);
    const res = await remove(hospital.id);
    setBusy(false);
    if (!res.ok) {
      setErreur(failureText(res, f));
      return;
    }
    showToast(f.removed_toast);
    onClose();
  };

  // Le point saisi, s'il diffère de la position enregistrée (ou proposée).
  const origine = hospital?.ll ?? board.defaultLl;
  const lonSaisi = readCoord(draft.lon);
  const latSaisi = readCoord(draft.lat);
  const pointSaisi: [number, number] | null =
    lonSaisi !== null && latSaisi !== null && (lonSaisi !== origine[0] || latSaisi !== origine[1]) ? [lonSaisi, latSaisi] : null;

  // Replié : seul l'état peut changer (rouvrir) ; le reste est montré, pas saisi.
  const saisie = editable && !replie;
  const indice = !editable
    ? null
    : problem
      ? f[problem]
      : !nouveau && change === null
        ? replie
          ? f.closed_note
          : f.unchanged
        : null;

  return (
    <Modal open title={nouveau ? f.deploy : hospital.nom} onClose={fermer} size="md">
      <div className="flex flex-col gap-5">
        {hospital && (!editable || replie) && (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Champ label={f.f_name} value={hospital.nom} />
            <div className="min-w-0">
              <dt className="surtitre">{f.f_status}</dt>
              <dd className="mt-1"><FieldStatusPill status={hospital.statut} /></dd>
            </div>
            <Champ label={f.f_kind} value={f.kind[hospital.kind]} />
            <Champ label={f.occupancy} value={tpl(f.patients, { occ: fmt.n(hospital.occ), cap: fmt.n(hospital.cap) })} />
            <Champ label={f.f_lat} value={String(hospital.ll[1])} mono />
            <Champ label={f.f_lon} value={String(hospital.ll[0])} mono />
            <div className="col-span-2">
              <Champ label={t.since} value={tpl(f.since, { when: fmt.dayTime(hospital.deployedAt) })} />
            </div>
            {hospital.closedAt && (
              <div className="col-span-2">
                <Champ label={f.f_status} value={tpl(f.closed_on, { when: fmt.dayTime(hospital.closedAt) })} />
              </div>
            )}
            {hospital.note && (
              <div className="col-span-2">
                <Champ label={f.f_note} value={hospital.note} />
              </div>
            )}
            <div className="col-span-2">
              <Champ label={lead.title.field_hospital} value={hospital.lead ? `${leadText(hospital.lead)} · ${hospital.lead.matricule}` : lead.none} />
            </div>
            <div className="col-span-2 min-w-0">
              <dt className="surtitre">{care.legend}</dt>
              <dd className="mt-1">
                <ChipList items={(hospital.specialties ?? []).map((x) => care.items[x])} empty={care.none} />
              </dd>
            </div>
          </dl>
        )}

        {editable && (
          <form className="flex flex-col gap-4" onSubmit={(e) => void enregistrer(e)} noValidate>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {saisie && (
                <>
                  <div className="sm:col-span-2">
                    <label htmlFor={`${uid}-nom`} className={LABEL}>{f.f_name}</label>
                    <input
                      id={`${uid}-nom`}
                      dir="auto"
                      className={FIELD}
                      value={draft.nom}
                      maxLength={FIELD_LIMITS.name}
                      autoComplete="off"
                      required
                      onChange={(e) => edit({ nom: e.target.value })}
                    />
                    <p className={HINT}>{f.hint_name}</p>
                  </div>
                  <div>
                    <label htmlFor={`${uid}-kind`} className={LABEL}>{f.f_kind}</label>
                    <select id={`${uid}-kind`} className={FIELD} value={draft.kind} onChange={(e) => edit({ kind: e.target.value as FieldDraft["kind"] })}>
                      {FIELD_KINDS.map((k) => (
                        <option key={k} value={k}>{f.kind[k]}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor={`${uid}-cap`} className={LABEL}>{f.f_cap}</label>
                    <input
                      id={`${uid}-cap`}
                      dir="ltr"
                      inputMode="numeric"
                      className={`${FIELD} tabular-nums`}
                      value={draft.cap}
                      autoComplete="off"
                      required
                      onChange={(e) => edit({ cap: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor={`${uid}-occ`} className={LABEL}>{f.f_occ}</label>
                    <input
                      id={`${uid}-occ`}
                      dir="ltr"
                      inputMode="numeric"
                      className={`${FIELD} tabular-nums`}
                      value={draft.occ}
                      autoComplete="off"
                      onChange={(e) => edit({ occ: e.target.value })}
                    />
                  </div>
                </>
              )}
              <div>
                <label htmlFor={`${uid}-statut`} className={LABEL}>{f.f_status}</label>
                <select id={`${uid}-statut`} className={FIELD} value={draft.statut} onChange={(e) => edit({ statut: e.target.value as FieldDraft["statut"] })}>
                  {FIELD_STATUSES.filter((s) => !(nouveau && s === "closed")).map((s) => (
                    <option key={s} value={s}>{f.status[s]}</option>
                  ))}
                </select>
                {saisie && !nouveau && <p className={HINT}>{f.hint_status}</p>}
              </div>
              {saisie && (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:col-span-2">
                    <div>
                      <label htmlFor={`${uid}-lat`} className={LABEL}>{f.f_lat}</label>
                      <input
                        id={`${uid}-lat`}
                        dir="ltr"
                        inputMode="decimal"
                        className={`${FIELD} font-mono tabular-nums`}
                        value={draft.lat}
                        autoComplete="off"
                        required
                        onChange={(e) => edit({ lat: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor={`${uid}-lon`} className={LABEL}>{f.f_lon}</label>
                      <input
                        id={`${uid}-lon`}
                        dir="ltr"
                        inputMode="decimal"
                        className={`${FIELD} font-mono tabular-nums`}
                        value={draft.lon}
                        autoComplete="off"
                        required
                        onChange={(e) => edit({ lon: e.target.value })}
                      />
                    </div>
                    {nouveau && <p className={`${HINT} col-span-2 mt-0`}>{f.hint_position}</p>}
                    {/* Le même point sur la carte qu'à la création : il remplit la latitude et la longitude. */}
                    <div className="col-span-2">
                      <PointPicker
                        value={pointSaisi}
                        fallback={hospital?.ll ?? board.defaultLl}
                        onPick={(ll) => edit({ lon: String(ll[0]), lat: String(ll[1]) })}
                        onClear={() => {
                          const [lon, lat] = hospital?.ll ?? board.defaultLl;
                          edit({ lon: String(lon), lat: String(lat) });
                        }}
                        title={draft.nom.trim() || undefined}
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <ChipPicker
                      legend={care.legend}
                      options={CARE_SPECIALTIES.map((v) => ({ value: v, label: care.items[v] }))}
                      value={draft.specialties}
                      onChange={(specialties) => edit({ specialties })}
                    />
                    <p className={HINT}>{care.hint}</p>
                  </div>
                  <div className="sm:col-span-2">
                    <span className={LABEL}>{lead.title.field_hospital}</span>
                    <LeadPicker
                      kind="field_hospital"
                      value={draft.lead}
                      onChange={(next) => edit({ lead: next })}
                      except={hospital ? { kind: "field_hospital", id: hospital.id } : undefined}
                      showHint={nouveau}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor={`${uid}-note`} className={LABEL}>{f.f_note}</label>
                    <textarea
                      id={`${uid}-note`}
                      dir="auto"
                      rows={2}
                      className={`${FIELD} resize-y`}
                      value={draft.note}
                      maxLength={FIELD_LIMITS.note}
                      onChange={(e) => edit({ note: e.target.value })}
                    />
                  </div>
                </>
              )}
            </div>

            {indice && <p className={`${HINT} mt-0`}>{indice}</p>}
            {erreur && !retrait && <FieldError>{erreur}</FieldError>}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {!nouveau && board.canRemove && !retrait && (
                <button
                  type="button"
                  className="btn-discret me-auto text-sm text-red-700 dark:text-danger-400 max-lg:min-h-[44px]"
                  onClick={() => {
                    setErreur(null);
                    setRetrait(true);
                  }}
                  disabled={busy}
                >
                  <Icon path={UI_ICONS.trash} size={14} />
                  {f.remove}
                </button>
              )}
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
                {t.cancel}
              </button>
              <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={!pret || busy} aria-busy={busy}>
                <Icon path={nouveau ? UI_ICONS.plus : UI_ICONS.check} size={14} />
                {nouveau ? f.deploy_btn : f.save}
              </button>
            </div>
          </form>
        )}

        {retrait && hospital && (
          <div role="alert" className="flex flex-col gap-3 rounded-lg border border-danger-500/40 p-3">
            <p className="text-sm leading-relaxed text-fg">{tpl(f.remove_confirm, { nom: hospital.nom })}</p>
            {erreur && <FieldError>{erreur}</FieldError>}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="btn-discret text-sm max-lg:min-h-[44px]"
                onClick={() => {
                  setErreur(null);
                  setRetrait(false);
                }}
                disabled={busy}
              >
                {t.cancel}
              </button>
              <button type="button" className="btn-danger text-sm max-lg:min-h-[44px]" onClick={() => void retirer()} disabled={busy} aria-busy={busy}>
                <Icon path={UI_ICONS.trash} size={14} />
                {f.remove_yes}
              </button>
            </div>
          </div>
        )}

        {hospital && <FieldHistory card={hospital} headingId={`${uid}-history`} />}
      </div>
    </Modal>
  );
}
