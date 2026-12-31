"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { assignableSides, sideOfRole } from "@/lib/sides";
import { ChoiceTiles } from "@/components/console";
import { UI_ICONS } from "@/lib/icons";
import type { Incident } from "@/lib/types";
import { useCan } from "@/lib/usePermissions";
import { SwitchRow } from "@/components/map/parts/Switch";
import { Modal } from "@/components/ui/Modal";
import type { DescriptionProposalInput } from "@/lib/ai/draft";
import { tpl } from "@/lib/i18n/format";
import { LAST_STEP, buildIncidentBody, canNext, formFromIncident, rankByDistance, type GeoRef } from "@/lib/incidents/wizard";
import { apiOutcome, failureMessage } from "@/components/incidents/apiResult";
import { StepCasualties } from "@/components/incidents/wizard/StepCasualties";
import { StepDetails } from "@/components/incidents/wizard/StepDetails";
import { StepLocation } from "@/components/incidents/wizard/StepLocation";
import { StepType } from "@/components/incidents/wizard/StepType";
import { StepRegion } from "@/components/incidents/wizard/StepRegion";
import { Stepper } from "@/components/incidents/wizard/Stepper";
import { footerCls } from "@/components/incidents/wizard/styles";
import { useDraftGeneration } from "@/components/incidents/wizard/useDraftGeneration";
import { useLocationFields } from "@/components/incidents/wizard/useLocationFields";
import { useWizardForm } from "@/components/incidents/wizard/useWizardForm";

/**
 * Assistant « Déclarer un incident » en 4 étapes :
 *   1. Type d'incident
 *   2. Localisation (région/province/ville + carte) → point géo obligatoire
 *   3. Victimes (bilan humain) + Moyens (unités, hôpitaux)
 *   4. Détails → IA GÉNÈRE AUTOMATIQUEMENT : titre = {type} à {localisation} + description
 *                puis l'utilisateur PEUT MODIFIER les deux champs.
 *
 * Aussi utilisé en ÉDITION d'une fiche existante.
 *
 * Ce fichier est la coquille : il relie le magasin, tient l'étape courante et
 * envoie la charge. Le formulaire vit dans `wizard/useWizardForm`, chaque étape
 * dans `wizard/Step*.tsx`, et tout ce qui se décide (validation, rattachement,
 * charge envoyée, pré-remplissage) dans `lib/incidents/wizard.ts`, testé seul.
 */
export function IncidentWizard() {
  const t = useDict();
  const op = useModules().operations;
  const wz = op.wizard;
  const lang = useArgos((s) => s.lang);
  const open = useArgos((s) => s.wizOpen);
  const initLL = useArgos((s) => s.wizInitLL);
  const wizEdit = useArgos((s) => s.wizEdit);
  const close = useArgos((s) => s.closeWizard);
  const loadDomain = useArgos((s) => s.loadDomain);
  const provinces = useArgos((s) => s.provinces);
  const cities = useArgos((s) => s.cities);
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const morgues = useArgos((s) => s.morgues);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const showToast = useArgos((s) => s.showToast);
  const nrbcSubstances = useArgos((s) => s.nrbcSubstances);
  const ensureNrbcSubstances = useArgos((s) => s.ensureNrbcSubstances);

  const role = useArgos((s) => s.role);
  const mayAssign = useCan("assignments:create");
  const sides = useMemo(() => (mayAssign ? assignableSides(role) : []), [mayAssign, role]);
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  // Le COIA ouvre aussi une mission sans incident ; le Ministère de l'Intérieur
  // demande le dispositif militaire du même geste (ADR 0042).
  const dispositif = useModules().dispositif;
  const openCommand = useArgos((s) => s.openCommand);
  const commandAct = useArgos((s) => s.commandAct);
  const mayCommand = useCan("command:create");
  const civil = sideOfRole(role) === "civil";
  const [nature, setNature] = useState<"incident" | "mission">("incident");
  const [askCommand, setAskCommand] = useState(true);
  // Le référentiel géographique tel que les gestes de localisation le lisent.
  const geo = useMemo<GeoRef>(() => ({ provinces, cities }), [provinces, cities]);
  const geoRef = useRef(geo);
  geoRef.current = geo;
  const { form, actions } = useWizardForm(geo);
  const loc = useLocationFields(actions);

  // Le catalogue de substances n'est tiré que lorsqu'il devient nécessaire.
  useEffect(() => {
    if (open && form.type === "nrbc") void ensureNrbcSubstances();
  }, [open, form.type, ensureNrbcSubstances]);

  // Moyens classés par proximité au point de l'incident (suggestion = le plus proche).
  const nearUnits = useMemo(() => rankByDistance(units, form.pt), [units, form.pt]);
  const nearHosps = useMemo(() => rankByDistance(hospitals, form.pt), [hospitals, form.pt]);
  // Les sites mortuaires ouverts (mobiles repliées exclues), proposés dès qu'un décès est déclaré.
  const nearMorgues = useMemo(
    () => rankByDistance(morgues.filter((m): m is typeof m & { ll: [number, number] } => !!m.ll && m.statut !== "closed" && !(m.kind === "mobile" && !m.deployment)), form.pt),
    [morgues, form.pt],
  );

  const draftInput = useMemo<DescriptionProposalInput>(
    () => ({
      type: form.type,
      titre: form.title,
      adresse: form.adresse,
      province: form.prov,
      ville: form.city,
      pt: form.pt,
      lang: (lang as "fr" | "ar" | "en") ?? "fr",
      incidentTypes,
      keywords: undefined,
      dead: form.dead,
      injured: form.injured,
      missing: form.missing,
      infected: form.infected,
      contaminated: form.contaminated,
      nrbcFamily: form.nrbcFamily,
      nrbcSubstance: form.nrbcSubstance,
      nrbcSpill: form.nrbcSpill,
      nrbcRelease: form.nrbcRelease,
      unitsCount: form.units.length,
      hospitalsCount: form.hospitals.length,
    }),
    [
      form.type, form.title, form.adresse, form.prov, form.city, form.pt,
      lang, incidentTypes,
      form.dead, form.injured, form.missing, form.infected, form.contaminated,
      form.nrbcFamily, form.nrbcSubstance, form.nrbcSpill, form.nrbcRelease,
      form.units.length, form.hospitals.length,
    ],
  );
  const ai = useDraftGeneration(draftInput, form, actions.patch);

  // Ouverture depuis la carte (Shift+clic droit) : point pré-rempli.
  useEffect(() => {
    if (open && initLL) {
      setStep(1);
      actions.setPoint(initLL);
    }
  }, [open, initLL, actions]);

  // Ouverture en mode édition : pré-remplissage depuis l'incident existant ;
  // titre et description existent déjà, on montre donc les champs. Le
  // référentiel se lit par référence : un rechargement du magasin pendant
  // l'édition ne doit pas rejouer ce pré-remplissage.
  useEffect(() => {
    if (open && wizEdit) {
      setStep(1);
      actions.load(formFromIncident(wizEdit, geoRef.current));
      ai.markGenerated(true);
    }
    // `ai` change à chaque rendu (fonctions recréées) : on ne dépend que de l'ouverture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, wizEdit, actions]);

  // ===== DÉCLENCHEMENT AUTOMATIQUE DE L'IA À LA DERNIÈRE ÉTAPE (step 4) =====
  // Quand l'utilisateur arrive à l'étape finale (Détails), l'IA génère le titre
  // « {type} à {ville/province} » + la description SANS attendre de clic.
  // Si l'IA a déjà tourné (aiGenerated true), on ne relance pas.
  useEffect(() => {
    if (open && step === 4 && !ai.aiGenerated && !ai.aiBusy && !wizEdit) {
      void ai.runAiGenerate();
    }
  }, [open, step, ai.aiGenerated, ai.aiBusy, ai.runAiGenerate, wizEdit]);

  const onClose = () => {
    setStep(1);
    setNature("incident");
    setAskCommand(true);
    actions.reset();
    ai.reset();
    loc.resetGeoErr();
    close();
  };

  const suivant = canNext(step, form);
  const canSubmit = form.pt !== null;
  // Ce qui manque pour avancer, dit en clair plutôt que laissé à deviner.
  const blocked = step === 1 && !form.type ? wz.need_type : (step === 2 || step === LAST_STEP) && form.pt === null ? wz.need_point : "";

  const submit = async () => {
    if (!canSubmit || busy) return;
    setBusy(true);
    try {
      const body = buildIncidentBody(form, { cities, provinces, incidentTypes, lang });
      if (!body) {
        // Région non résolvable : le référentiel géographique n'est pas chargé,
        // la création échouerait de toute façon — on le dit au lieu d'envoyer.
        showToast(`${wz.geo_missing} ${op.failure.kept}`);
        return;
      }
      // Édition : PATCH (conserve gravité/statut). Sinon création (auditée).
      let created: Incident | undefined;
      const outcome = await apiOutcome(
        wizEdit
          ? api.updateIncident(wizEdit.id, body as never)
          : api.createIncident({ ...body, sev: "medium", st: "open", ...(nature === "mission" ? { nature } : {}) } as never).then((r) => {
              created = r.data;
              return r;
            }),
      );
      if (outcome !== "ok") {
        // Refus ou panne : la fenêtre reste ouverte avec la saisie intacte, et
        // le message dit ce qui s'est passé et quoi faire. Rien n'a été créé.
        showToast(`${failureMessage(op.failure, outcome, wizEdit ? t.edit_title : t.wiz_title)} ${op.failure.kept}`);
        return;
      }
      await loadDomain();
      // Une demande qui n'aboutit pas ne défait pas l'incident : elle se refait depuis sa fiche.
      const asked = created && civil && mayCommand && askCommand ? await commandAct("request", created.id) : null;
      showToast(asked?.ok ? dispositif.acts.request.done : wizEdit ? wz.saved : wz.declared);
      onClose();
      // Celui qui compose les PC FAR enchaîne : l'incident ouvert, qui le conduit ?
      if (created && mayCommand && !civil) openCommand({ kind: "activate", incidentId: created.id });
    } finally {
      setBusy(false);
    }
  };

  const stepLabels = [t.wz1, t.wz2, t.wz3, t.wz4];

  return (
    <Modal open={open} title={wizEdit ? t.edit_title : t.wiz_title} onClose={onClose} size="xl">
      <div className="flex flex-col gap-5">
        <Stepper steps={stepLabels} step={step} />

        <StepRegion step={step} label={tpl(wz.step_named, { n: step, total: stepLabels.length, label: stepLabels[step - 1] })}>
          {step === 1 && (
            <div className="flex flex-col gap-4">
              {mayCommand && !civil && !wizEdit && (
                <ChoiceTiles
                  label={dispositif.declare.nature}
                  columns="grid-cols-1 sm:grid-cols-2"
                  tiles={[
                    { value: "incident", icon: UI_ICONS.alert, title: dispositif.declare.incident, sub: dispositif.declare.incident_sub },
                    { value: "mission", icon: UI_ICONS.flag, title: dispositif.declare.mission, sub: dispositif.declare.mission_sub },
                  ]}
                  value={nature}
                  onChange={setNature}
                />
              )}
              <StepType types={incidentTypes} lang={lang} value={form.type} onSelect={(id) => actions.patch({ type: id })} />
            </div>
          )}
          {step === 2 && <StepLocation form={form} cities={cities} loc={loc} />}
          {step === 3 && <StepCasualties form={form} actions={actions} nearUnits={nearUnits} nearHosps={nearHosps} nearMorgues={nearMorgues} sides={sides} />}
          {step === 4 && (
            <div className="flex flex-col gap-4">
              <StepDetails form={form} actions={actions} ai={ai} lang={lang} nrbcSubstances={nrbcSubstances} />
              {civil && mayCommand && !wizEdit && (
                <SwitchRow
                  on={askCommand}
                  onToggle={() => setAskCommand((v) => !v)}
                  label={dispositif.declare.ask_command}
                  hint={dispositif.declare.ask_command_hint}
                />
              )}
            </div>
          )}
        </StepRegion>

        {/* Navigation. Un « Suivant » éteint dit pourquoi : le motif est écrit à
            côté, et lu par les lecteurs d'écran quand il change. La barre reste
            collée au bas de la modale : sur une étape longue, avancer ne demande
            pas de faire défiler jusqu'au bout. */}
        <div className={footerCls}>
          <button type="button" className="btn-discret cible-tactile -ms-3 text-sm" onClick={onClose}>
            {t.cancel}
          </button>
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-x-3 gap-y-2">
            <p role="status" className="min-w-0 text-end text-xs text-fg-2">
              {blocked}
            </p>
            <div className="flex gap-2">
              {step > 1 && (
                <button type="button" className="btn-secondaire cible-tactile whitespace-nowrap text-sm" onClick={() => setStep((s) => Math.max(1, s - 1))}>
                  {t.prev}
                </button>
              )}
              {step < LAST_STEP && (
                <button type="button" className="btn-primaire cible-tactile whitespace-nowrap text-sm" onClick={() => suivant && setStep((s) => Math.min(LAST_STEP, s + 1))} disabled={!suivant}>
                  {t.next}
                </button>
              )}
              {step === LAST_STEP && (
                <button type="button" className="btn-primaire cible-tactile whitespace-nowrap text-sm" onClick={() => void submit()} disabled={!canSubmit || busy} aria-busy={busy}>
                  {busy ? "…" : wizEdit ? t.save : wz.submit}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
