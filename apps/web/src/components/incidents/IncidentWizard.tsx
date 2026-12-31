"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { sideOfRole } from "@/lib/sides";
import { useAssigner } from "@/lib/useAssigner";
import { useUnitPosts } from "@/lib/useUnitPosts";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { UI_ICONS } from "@/lib/icons";
import type { Incident, Severity } from "@/lib/types";
import { useCan } from "@/lib/usePermissions";
import { SwitchRow } from "@/components/map/parts/Switch";
import type { DescriptionProposalInput } from "@/lib/ai/draft";
import { SEVERITIES, sevBadge, typeLabel } from "@/lib/helpers";
import { Badge } from "@/components/ui/Badge";
import { useFormat } from "@/lib/i18n/useFormat";
import { buildIncidentBody, casualtySecondary, coordsText, correctedResponders, formFromIncident, needsMorgue, parseCount, rankByDistance, resolvePlace, type GeoRef } from "@/lib/incidents/wizard";
import { apiAttempt, failureMessage } from "@/components/incidents/apiResult";
import { DraftFields } from "@/components/incidents/wizard/DraftFields";
import { MeansFields, TollFields } from "@/components/incidents/wizard/StepMeans";
import { NrbcSection } from "@/components/incidents/wizard/NrbcSection";
import { StepLocation } from "@/components/incidents/wizard/StepLocation";
import { useDraft } from "@/components/incidents/wizard/useDraft";
import { useLocationFields } from "@/components/incidents/wizard/useLocationFields";
import { useWizardForm } from "@/components/incidents/wizard/useWizardForm";

/**
 * Déclarer un incident, ou modifier le sien : une fenêtre du même modèle que
 * l'ajout d'une unité ou d'un abri. Toutes les étapes se voient d'un coup ; il
 * n'en faut que deux, le type et le lieu. Le titre et la description se
 * proposent à mesure (`wizard/useDraft`).
 *
 * Ce fichier est la coquille : il relie le magasin et envoie la charge. Le
 * formulaire vit dans `wizard/useWizardForm`, les étapes dans `wizard/`, et
 * tout ce qui se décide (rattachement, charge envoyée, pré-remplissage) dans
 * `lib/incidents/wizard.ts`, testé seul.
 */
export function IncidentWizard() {
  const t = useDict();
  const m = useModules();
  const op = m.operations;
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
  const assigner = useAssigner();
  const postOf = useUnitPosts(wizEdit?.id);
  const { n } = useFormat();
  const f = m.fenetres;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Le COIA ouvre aussi une mission sans incident ; le Ministère de l'Intérieur
  // demande le dispositif militaire du même geste (ADR 0042).
  const dispositif = m.dispositif;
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
    () => rankByDistance(morgues.filter((s): s is typeof s & { ll: [number, number] } => !!s.ll && s.statut !== "closed" && !(s.kind === "mobile" && !s.deployment)), form.pt),
    [morgues, form.pt],
  );

  const draftInput = useMemo<DescriptionProposalInput>(
    () => ({
      type: form.type,
      titre: "",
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
      form.type, form.adresse, form.prov, form.city, form.pt,
      lang, incidentTypes,
      form.dead, form.injured, form.missing, form.infected, form.contaminated,
      form.nrbcFamily, form.nrbcSubstance, form.nrbcSpill, form.nrbcRelease,
      form.units.length, form.hospitals.length,
    ],
  );
  const draft = useDraft(draftInput, form, actions.patch);

  // Ouverture depuis la carte (Shift+clic droit) : point pré-rempli.
  useEffect(() => {
    if (open && initLL) actions.setPoint(initLL);
  }, [open, initLL, actions]);

  // Ouverture en mode édition : pré-remplissage depuis l'incident existant ;
  // son titre et sa description sont déjà ceux de quelqu'un. Le
  // référentiel se lit par référence : un rechargement du magasin pendant
  // l'édition ne doit pas rejouer ce pré-remplissage.
  useEffect(() => {
    if (open && wizEdit) {
      actions.load(formFromIncident(wizEdit, geoRef.current));
      draft.keepAll();
    }
    // `draft` change à chaque rendu (fonctions recréées) : on ne dépend que de l'ouverture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, wizEdit, actions]);

  const onClose = () => {
    setNature("incident");
    setAskCommand(true);
    actions.reset();
    draft.reset();
    setError(null);
    loc.resetGeoErr();
    close();
  };

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const body = buildIncidentBody(form, { cities, provinces, incidentTypes, lang });
      if (!body) {
        // Région non résolvable : le référentiel géographique n'est pas chargé,
        // la création échouerait de toute façon — on le dit au lieu d'envoyer.
        setError(`${wz.geo_missing} ${op.failure.kept}`);
        return;
      }
      // Édition : PATCH (conserve le statut et le volet NRBC). Sinon création (auditée).
      let created: Incident | undefined;
      const { nrbc, ...fiche } = body;
      // La fiche a pu bouger pendant la saisie : un ordre donné ou fini y a inscrit ou retiré une unité.
      const live = wizEdit && useArgos.getState().incidents.find((i) => i.id === wizEdit.id);
      const chosen = { units: form.units, hospitals: form.hospitals, morgues: needsMorgue(form) ? form.morgues : [] };
      const { outcome, said } = await apiAttempt(
        wizEdit
          ? api.updateIncident(wizEdit.id, { ...fiche, responders: correctedResponders(wizEdit.responders, chosen, (live ?? wizEdit).responders) })
          : api.createIncident({ ...fiche, ...(nrbc ? { nrbc } : {}), st: "open", ...(nature === "mission" ? { nature } : {}) }).then((r) => {
              created = r.data;
              return r;
            }),
      );
      if (outcome !== "ok") {
        // Refus ou panne : la fenêtre reste ouverte avec la saisie intacte, et
        // le message dit ce qui s'est passé et quoi faire. Rien n'a été créé.
        setError(`${failureMessage(op.failure, outcome, wizEdit ? t.edit_title : t.wiz_title, said)} ${op.failure.kept}`);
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

  const title = wizEdit ? t.edit_title : t.wiz_title;
  const secondary = casualtySecondary(form.type).field;
  const toll = (["dead", secondary, "missing"] as const).map((k) => ({ label: m.wizard[k], count: parseCount(form[k]) })).filter((x) => x.count > 0);
  const means = [
    { label: t.lg_units, count: form.units.length },
    { label: t.lg_hosp, count: form.hospitals.length },
    { label: m.fenetres.morgues, count: form.morgues.length },
  ].filter((x) => x.count > 0);
  const { place, region } = resolvePlace(form, { cities, provinces });
  return (
    <ComposerModal
      open={open}
      title={title}
      eyebrow={nature === "mission" ? f.eb.mission : f.eb.incident}
      size="2xl"
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={wizEdit ? t.save : nature === "mission" ? wz.submit_mission : wz.submit}
      submitIcon={wizEdit ? UI_ICONS.check : UI_ICONS.alert}
      busy={busy}
      error={error}
      checks={[
        { key: "type", label: f.ck.incident_type, ok: form.type !== null },
        { key: "place", label: f.ck.point, ok: form.pt !== null },
        ...(form.type === "nrbc" && !wizEdit ? [{ key: "nrbc", label: f.ck.nrbc, ok: form.nrbcFamily !== null, optional: true }] : []),
        { key: "toll", label: f.ck.toll, ok: toll.length > 0, optional: true },
        { key: "means", label: f.ck.means, ok: means.length > 0, optional: true },
      ]}
      preview={
        <ComposerSummary
          code={wizEdit?.id}
          title={form.title.trim() || f.no_title}
          marks={<Badge {...sevBadge(form.sev, t)} />}
          facts={[
            { label: t.wz1, value: form.type ? typeLabel(form.type, incidentTypes, lang) : "—" },
            { label: t.wz2, value: form.pt ? <span dir="auto">{[place, region].filter(Boolean).join(" · ") || "—"}</span> : "—" },
            { label: t.f_coords, value: <bdi dir="ltr" className="font-mono">{coordsText(form.pt)}</bdi> },
            ...toll.map((x) => ({ label: x.label, value: n(x.count), signal: "crit" as const })),
            ...means.map((x) => ({ label: x.label, value: n(x.count) })),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={t.wz1} hint={f.hint.incident_type} done={form.type !== null}>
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
        <ChoiceTiles
          label={t.wz1}
          hideLabel
          columns="grid-cols-2 sm:grid-cols-3 xl:grid-cols-4"
          tiles={incidentTypes.map((def) => ({ value: def.id, icon: def.icon, title: def.labels[lang] }))}
          value={form.type ?? ""}
          onChange={(type) => actions.patch({ type })}
        />
        <ChoiceTiles<Severity> compact columns="grid-cols-3" label={t.col_sev} tiles={SEVERITIES.map((v) => ({ value: v, title: sevBadge(v, t).label }))} value={form.sev} onChange={(sev) => actions.patch({ sev })} />
        {form.type === "nrbc" && !wizEdit && <NrbcSection form={form} lang={lang} substances={nrbcSubstances} onChange={actions.patch} />}
      </ComposerStep>
      <ComposerStep index={2} title={t.wz2} hint={f.hint.point} done={form.pt !== null}>
        <StepLocation form={form} cities={cities} loc={loc} />
      </ComposerStep>
      <ComposerStep index={3} title={t.wz_casualties} hint={f.hint.toll} optional={m.console.compose.optional} done={toll.length > 0}>
        <TollFields form={form} patch={actions.patch} />
      </ComposerStep>
      <ComposerStep index={4} title={f.step.means} hint={f.hint.means} optional={m.console.compose.optional} done={means.length > 0}>
        <MeansFields form={form} actions={actions} nearUnits={nearUnits} nearHosps={nearHosps} nearMorgues={nearMorgues} assigner={assigner} postOf={postOf} />
        {civil && mayCommand && !wizEdit && (
          <SwitchRow on={askCommand} onToggle={() => setAskCommand((v) => !v)} label={dispositif.declare.ask_command} hint={dispositif.declare.ask_command_hint} />
        )}
      </ComposerStep>
      <ComposerStep index={5} last title={f.step.draft} hint={f.hint.draft} done={form.title.trim() !== ""}>
        <DraftFields form={form} draft={draft} />
      </ComposerStep>
    </ComposerModal>
  );
}
