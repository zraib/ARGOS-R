"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { regionsOf } from "@/lib/geo";
import {
  MORGUE_TYPE_OF_ROLE,
  assignableRoles,
  canAssignMultipleRoles,
  isCivil,
  isSuperAdmin,
  mandatoryScopeKeysOf,
  RESPONSIBILITY_OF_ROLE,
  ROLE_SCOPE_KEY,
  chargesOf,
  requiredAssignments,
  responsibleRoles,
  sharedSecondRole,
  withSecond,
  type Assignments,
  type ResponsibilityKind,
  type Role,
  type ScopedAssignments,
  type SecondEntity,
} from "@/lib/roles";
import { GRADES } from "@/lib/data/grades";
import { celluleOf } from "@/lib/organisation";
import { RolePicker } from "@/components/roles/RolePicker";
import { DeployFieldHospitalModal } from "@/components/field-hospitals/DeployFieldHospitalModal";
import { AddHospitalModal, AddShelterModal, AddUnitModal } from "@/components/org/AddEntityModals";
import { AddMorgueModal } from "@/components/morgue/AddMorgueModal";
import { DeployMobileModal } from "@/components/morgue/DeployMobileModal";
import { SecondEntityField } from "@/app/administration/utilisateurs/_parts/SecondEntityField";
import type { ApiUser } from "@/app/administration/utilisateurs/_parts/shared";
import { FIELD, FIELD_CODE, FieldError, HINT, LABEL, Notice } from "@/app/administration/_parts/AdminUI";
import { messageEchec } from "@/app/administration/_parts/appels";
import { LeadOfPicker, leadTargetOf, useLeadEntities, type LeadTarget } from "@/components/responsibility/LeadOfPicker";
import { sendLead } from "@/components/responsibility/DesignateLeadModal";
import { invalidateLeadCandidates } from "@/components/console";
import { LEAD_KINDS, type LeadKind } from "@/lib/leads";
import { tpl } from "@/lib/i18n/format";

// ===========================================================================
// Formulaire création / édition d'un compte (via l'API)
//
// Les règles que l'écran REFLÈTE et que l'API APPLIQUE :
//  - le Wali, la place d'armes et le PC opérationnel portent une région ;
//  - une autorité civile n'a pas de grade militaire ;
//  - un responsable est affecté à SON entité — et s'il faut la créer d'abord,
//    la modale de création s'ouvre d'ici, sans quitter le formulaire ;
//  - un responsable peut tenir une deuxième entité (ADR 0058) ;
//  - « Responsable de » (ADR 0035) désigne le compte commandant, directeur ou
//    responsable d'une capacité déjà créée : l'enregistrement du compte écrit
//    la désignation sur la fiche. C'est une désignation, pas un droit.
// ===========================================================================

/**
 * Message d'une réponse d'erreur de l'API (chaîne, ou liste de
 * class-validator) ; à défaut, la phrase reçue en repli.
 */
function apiMessage(err: unknown, fallback: string): string {
  const m = (err as { message?: string | string[] } | undefined)?.message;
  if (Array.isArray(m)) return m.join(" ");
  return typeof m === "string" && m.trim() ? m : fallback;
}

/**
 * Affectations telles que le CONTRAT les attend : la région y est l'union des
 * douze noms officiels, pas une chaîne libre. La liste proposée à l'écran vient
 * du même référentiel ; le passage par ce type dit que c'est l'API qui tranche.
 */
type AssignmentsBody = NonNullable<Parameters<typeof api.createUser>[0]["assignments"]>;

/** Champs dont l'erreur s'affiche sous le champ lui-même. */
type Champ = "matricule" | "nom" | "roles" | "region" | "assignments" | "second";

const LEGEND = "surtitre mb-2.5";

export function UserForm({
  creatorRole,
  user,
  onClose,
  onDone,
  onCreated,
}: {
  creatorRole: Role;
  user?: ApiUser;
  onClose: () => void;
  onDone: () => void;
  onCreated: (user: ApiUser, code: string) => void;
}) {
  const t = useDict();
  const m = useModules();
  const a = m.admin;
  const showToast = useArgos((s) => s.showToast);
  const loadDomain = useArgos((s) => s.loadDomain);
  const uid = useId();
  const lead = m.console.lead;
  // « Responsable de » : la fiche que ce compte dirige, s'il en dirige une.
  const leadEntities = useLeadEntities();
  const [leadInitial] = useState<LeadTarget | null>(() => leadTargetOf(leadEntities, user?.matricule));
  const [leadOf, setLeadOf] = useState<LeadTarget | null>(leadInitial);
  /** Posé d'office d'après l'affectation : il suit l'affectation tant qu'on n'y a pas touché. */
  const [leadAuto, setLeadAuto] = useState(false);
  // Natures d'entité qu'on sait créer depuis le formulaire, avec le titre de
  // la boîte de création : le bouton qui l'ouvre porte ce même titre.
  const creations: Partial<Record<ResponsibilityKind, string>> = {
    hospital: t.add_hosp,
    field_hospital: m.capacite.fieldHosp.deploy,
    unit: t.add_unit,
    shelter: t.ops_add_shelter,
    morgue: m.morgue.add_title,
  };

  const editing = !!user;
  const superAdmin = isSuperAdmin(creatorRole);
  const options = assignableRoles(creatorRole);
  const multiple = canAssignMultipleRoles(creatorRole);

  const [matricule, setMatricule] = useState(user?.matricule ?? "");
  const [nom, setNom] = useState(user?.nom ?? "");
  const [prenom, setPrenom] = useState(user?.prenom ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [grade, setGrade] = useState(user?.grade ?? "");
  // Un Administrateur choisit un rôle, et une deuxième entité s'il le faut ; le
  // reste, plusieurs rôles posés par un Super Administrateur, il le laisse tel quel.
  const charges = chargesOf(user?.roles ?? [], user?.assignments);
  const beyond = editing && !multiple && user.roles.length > 1 && !(user.roles.length === 2 && charges.length === 2);
  const [roles, setRoles] = useState<Role[]>(() => {
    if (!user || beyond) return [];
    const kept = user.roles.filter((r) => options.includes(r));
    return multiple ? kept : kept.slice(0, 1);
  });
  const [assignments, setAssignments] = useState<Assignments>(() => {
    if (!user?.assignments) return {};
    const { second: _second, ...first } = user.assignments;
    return first;
  });
  const [second, setSecond] = useState<SecondEntity | null>(() => {
    if (user?.assignments?.second) return user.assignments.second;
    if (multiple || beyond || charges.length < 2) return null;
    return { role: charges[1].role, id: charges[1].id };
  });
  const forced = sharedSecondRole(roles);
  const secondOffered = forced !== null || responsibleRoles(roles).length === 1;
  /** Les rôles du compte ne sont pas touchés : ni eux ni leurs entités ne sont renvoyés. */
  const untouched = beyond && roles.length === 0;
  const [region, setRegion] = useState<string>(() => (user?.assignments as ScopedAssignments | undefined)?.region ?? "");
  /** Nature d'entité dont la modale de création est ouverte. */
  const [creating, setCreating] = useState<ResponsibilityKind | null>(null);

  // Référentiels servant de choix d'affectation. Le parc d'équipement est
  // celui d'une unité — on choisit l'unité. Les sites mortuaires viennent du
  // service morgue (mobiles repliées exclues).
  const hospitals = useArgos((s) => s.hospitals);
  const fieldHosps = useArgos((s) => s.fieldHosps);
  const units = useArgos((s) => s.units);
  const shelters = useArgos((s) => s.catalog.shelters);
  const morgues = useArgos((s) => s.morgues);
  const provinces = useArgos((s) => s.provinces);
  const regions = useMemo(() => regionsOf(provinces), [provinces]);
  // Le directeur d'un hôpital civil ou militaire a son compte : les militaires d'abord.
  const allHospitals = useMemo(() => {
    const mil = (h: (typeof hospitals)[number]) => (h.kind ?? "mil") === "mil";
    return [...hospitals.filter(mil), ...hospitals.filter((h) => !mil(h))];
  }, [hospitals]);
  const neededKinds = requiredAssignments(roles);
  const regionNeeded = mandatoryScopeKeysOf(roles).includes("region");
  const civil = isCivil(roles);
  // Un compte qui tient une morgue mobile la déploie ; les autres ajoutent un site fixe.
  const morgueMobile = roles.includes("resp_mobile_morgue") && !roles.includes("resp_morgue");
  // Un poste qu'on déploie sur une opération n'a pas de portée à saisir ici :
  // on dit où elle se donne, sinon le compte paraît vide à sa première connexion.
  const deployable = roles.some((r) => ROLE_SCOPE_KEY[r] === "incident" && celluleOf(r));
  const entityOptions = (kind: ResponsibilityKind, held: readonly Role[]): { id: string; label: string }[] => {
    if (kind === "hospital") return allHospitals.map((h) => ({ id: h.id, label: `${h.nom} — ${h.ville}` }));
    if (kind === "unit" || kind === "equipment") return units.map((u) => ({ id: u.id, label: `${u.nom} — ${u.ville}` }));
    if (kind === "shelter") return shelters.map((s) => ({ id: s.id, label: `${s.nom} — ${s.ville}` }));
    if (kind === "field_hospital") return fieldHosps.map((h) => ({ id: h.id, label: h.nom }));
    // Un site fixe revient au Responsable Morgue, un site mobile au Responsable
    // Morgue mobile : le serveur refuserait l'inverse, on ne le propose pas.
    if (kind === "morgue") {
      const types = held.flatMap((r) => MORGUE_TYPE_OF_ROLE[r] ?? []);
      return morgues.filter((x) => types.includes(x.kind === "mobile" ? "mobile" : "fixed")).map((x) => ({ id: x.id, label: `${x.nom} — ${x.ville}` }));
    }
    return [];
  };
  /** L'entité déjà donnée au compte dans la nature que tient ce rôle : la deuxième ne peut pas être la même. */
  const firstOf = (r: Role) => {
    const kind = RESPONSIBILITY_OF_ROLE[r];
    return kind && neededKinds.includes(kind) ? assignments[kind] : undefined;
  };
  // Deux niveaux d'erreur : ce qui manque dans un champ se dit SOUS ce champ ;
  // ce que l'API refuse (doublon, portée) se dit au pied du formulaire.
  const [errors, setErrors] = useState<Partial<Record<Champ, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const corrige = (champ: Champ) => {
    setError(null);
    setErrors((e) => {
      if (!e[champ]) return e;
      const n = { ...e };
      delete n[champ];
      return n;
    });
  };

  // Le nom d'utilisateur (identifiant de connexion) n'est modifiable que par le
  // Super Administrateur ; l'API applique la même règle (frontière de sécurité).
  const usernameLocked = editing && !superAdmin;

  const toggleRole = (r: Role) => {
    corrige("roles");
    corrige("second");
    const next = !multiple ? [r] : roles.includes(r) ? roles.filter((x) => x !== r) : [...roles, r];
    setRoles(next);
    // La deuxième entité dépend du rôle : elle ne survit pas à un rôle qui ne l'admet plus.
    const shared = sharedSecondRole(next);
    if (shared ? second?.role !== shared : responsibleRoles(next).length !== 1) setSecond(null);
  };
  const setAssignment = (kind: ResponsibilityKind, v: string) => {
    setAssignments((cur) => ({ ...cur, [kind]: v }));
    corrige("assignments");
    // Un nouveau Responsable Unité affecté à une unité en est, d'ordinaire, le
    // commandant : on le propose (il se retire d'un geste).
    if (!editing && (LEAD_KINDS as readonly string[]).includes(kind) && (leadAuto || !leadOf)) {
      setLeadOf(v.trim() ? { kind: kind as LeadKind, id: v.trim() } : null);
      setLeadAuto(!!v.trim());
    }
  };

  /**
   * Écrit « Responsable de » sur les fiches, une fois le compte enregistré :
   * la nouvelle désignation, et le retrait de l'ancienne si elle change. Un
   * refus n'annule pas le compte ; il est dit.
   */
  const designer = async (who: string) => {
    const same = (a: LeadTarget | null, b: LeadTarget | null) => !!a && !!b && a.kind === b.kind && a.id === b.id;
    const nameOf = (t: LeadTarget) => leadEntities.find((e) => e.kind === t.kind && e.id === t.id)?.nom ?? t.id;
    if (!same(leadInitial, leadOf) || (leadOf && !editing)) {
      if (leadInitial && editing && !same(leadInitial, leadOf)) {
        await sendLead(leadInitial.kind, leadInitial.id, "").catch(() => undefined);
      }
      if (leadOf) {
        const res = await sendLead(leadOf.kind, leadOf.id, who).catch(() => null);
        if (!res || res.error || !res.response.ok) showToast(tpl(lead.of_failed, { name: nameOf(leadOf) }));
        else showToast(tpl(lead.of_done, { title: lead.title[leadOf.kind], name: nameOf(leadOf) }));
      }
    }
    invalidateLeadCandidates();
    void loadDomain();
  };

  /**
   * Phrase d'un refus que le serveur n'explique pas lui-même : un identifiant
   * déjà pris (409) se nomme, tout autre refus donne son code.
   */
  const refus = (status: number | undefined) => (status === 409 ? m.users.dup_matricule : messageEchec(a, status ?? 0));

  const submit = async () => {
    // Un rôle « responsable » sans entité, un wali sans région : refusés par
    // l'API ; on le signale ici pour éviter un aller-retour, sans que ce soit
    // le contrôle. Tout ce qui manque est montré d'un coup, champ par champ.
    const manque: Partial<Record<Champ, string>> = {};
    if (!matricule.trim()) manque.matricule = a.uf_need_username;
    if (!nom.trim()) manque.nom = a.uf_need_name;
    if (roles.length === 0 && !untouched) manque.roles = m.users.need_role;
    if (neededKinds.some((k) => !assignments[k]?.trim())) manque.assignments = m.users.need_assignment;
    if (regionNeeded && !region) manque.region = a.uf_need_region;
    if (secondOffered && (forced ? !second?.id : second && !second.id)) manque.second = a.uf_need_second;
    else if (secondOffered && second?.id && firstOf(second.role) === second.id) manque.second = a.uf_second_same;
    const premier = (["matricule", "nom", "roles", "region", "assignments", "second"] as const).find((c) => manque[c]);
    if (premier) {
      setErrors(manque);
      setError(null);
      // Le focus va au premier champ en défaut : sur téléphone il peut être
      // hors de l'écran, au-dessus du bouton qu'on vient de presser.
      document.getElementById(`${uid}-${premier}`)?.focus();
      return;
    }
    setErrors({});
    setError(null);
    // N'envoyer que ce que les rôles retenus exigent : une clé de trop est
    // refusée comme portée orpheline.
    const payload: AssignmentsBody = {};
    for (const k of neededKinds) payload[k] = assignments[k]!.trim();
    if (regionNeeded) payload.region = region as AssignmentsBody["region"];
    // Une autorité civile n'a pas de grade : on n'en envoie pas, et on efface
    // celui qu'un compte aurait pu porter avant de devenir civil.
    const gradeOut = civil ? "" : grade.trim();
    const held = secondOffered && second?.id ? withSecond(roles, payload, second) : { roles, assignments: payload };
    setBusy(true);
    try {
      if (editing && user) {
        const res = await api.updateUser(user.id, {
          ...(superAdmin && matricule.trim() !== user.matricule ? { matricule: matricule.trim() } : {}),
          nom: nom.trim(),
          prenom: prenom.trim(),
          phone: phone.trim(),
          grade: gradeOut,
          ...(untouched ? {} : held),
        });
        const status = res.response?.status;
        if (res.error || (status !== undefined && status >= 400)) {
          setError(apiMessage(res.error, refus(status)));
          return;
        }
        showToast(m.users.saved_toast);
        await designer(superAdmin && matricule.trim() ? matricule.trim() : user.matricule);
        onDone();
        return;
      }
      const res = await api.createUser({
        matricule: matricule.trim(),
        nom: nom.trim(),
        prenom: prenom.trim() || undefined,
        phone: phone.trim() || undefined,
        grade: gradeOut || undefined,
        ...held,
      });
      // Lus avant tout test : la réponse typée n'a pas de branche d'erreur décrite.
      const { data, error, response } = res;
      if (!data) {
        setError(apiMessage(error, refus(response?.status)));
        return;
      }
      // Le code provisoire n'est PAS répété dans le toast : il s'affiche dans le
      // récapitulatif qui suit, que l'administrateur ferme lui-même.
      showToast(m.users.created_title);
      await designer(data.user.matricule);
      onCreated(data.user, data.tempPassword);
    } catch {
      // Le serveur n'a pas répondu : le formulaire reste ouvert, saisie intacte.
      setError(a.save_unreachable);
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submit();
  };

  /** Identifiant d'un champ, et de son message d'erreur. */
  const fid = (nom: string) => `${uid}-${nom}`;
  const eid = (champ: Champ) => `${uid}-${champ}-erreur`;
  /** Encadré d'une portée (région, entité) : ce que l'API exige pour ce rôle. */
  const PORTEE = "rounded-lg border border-line bg-surface-2 p-3 sm:p-4";

  return (
    <>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
        {/* Identité : nom d'utilisateur, nom, prénom, téléphone, grade */}
        <fieldset className="min-w-0">
          <legend className={LEGEND}>{m.users.identity}</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL} htmlFor={fid("matricule")}>
                {m.users.matricule}
              </label>
              <input
                id={fid("matricule")}
                className={FIELD_CODE}
                placeholder={m.users.matricule_ph}
                value={matricule}
                disabled={usernameLocked}
                onChange={(e) => { setMatricule(e.target.value); corrige("matricule"); }}
                spellCheck={false}
                autoCapitalize="none"
                autoComplete="off"
                dir="ltr"
                required
                aria-invalid={!!errors.matricule}
                aria-describedby={errors.matricule ? eid("matricule") : usernameLocked ? fid("matricule-aide") : undefined}
              />
              {errors.matricule && <FieldError id={eid("matricule")}>{errors.matricule}</FieldError>}
              {usernameLocked && (
                <p id={fid("matricule-aide")} className={HINT}>
                  {m.users.matricule_locked}
                </p>
              )}
            </div>
            <div>
              <label className={LABEL} htmlFor={civil ? undefined : fid("grade")}>
                {m.users.grade}
              </label>
              {civil ? (
                // Le champ ne disparaît pas sans un mot : l'administrateur doit
                // savoir POURQUOI il n'a pas de grade à saisir. Même hauteur
                // que le champ qu'il remplace.
                <p className="flex min-h-10 items-center rounded-lg border border-dashed border-line-strong px-4 text-sm text-fg-2 max-lg:min-h-11">
                  {m.users.civil_no_grade}
                </p>
              ) : (
                <select id={fid("grade")} className={FIELD} value={grade} onChange={(e) => setGrade(e.target.value)}>
                  <option value="">{m.users.grade_none}</option>
                  {/* Un grade propre à un service (« Médecin-Colonel ») n'est pas dans la liste : il se garde. */}
                  {(grade && !(GRADES as readonly string[]).includes(grade) ? [grade, ...GRADES] : GRADES).map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div>
              <label className={LABEL} htmlFor={fid("nom")}>
                {m.users.name}
              </label>
              <input
                id={fid("nom")}
                className={FIELD}
                placeholder={m.users.name_ph}
                value={nom}
                onChange={(e) => { setNom(e.target.value); corrige("nom"); }}
                autoComplete="off"
                required
                aria-invalid={!!errors.nom}
                aria-describedby={errors.nom ? eid("nom") : undefined}
              />
              {errors.nom && <FieldError id={eid("nom")}>{errors.nom}</FieldError>}
            </div>
            <div>
              <label className={LABEL} htmlFor={fid("prenom")}>
                {m.users.firstname}
              </label>
              <input id={fid("prenom")} className={FIELD} placeholder={m.users.firstname_ph} value={prenom} onChange={(e) => setPrenom(e.target.value)} autoComplete="off" />
            </div>
            <div className="sm:col-span-2">
              <label className={LABEL} htmlFor={fid("tel")}>
                {m.users.phone}
              </label>
              <input
                id={fid("tel")}
                className={FIELD_CODE}
                placeholder={m.users.phone_ph}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                dir="ltr"
                inputMode="tel"
                autoComplete="off"
              />
            </div>
          </div>
        </fieldset>

        {/* Rôles : cases à cocher pour le Super Administrateur (plusieurs
            rôles), boutons radio sinon — des champs natifs, donc les flèches
            et la barre d'espace font ce qu'on en attend. */}
        <fieldset className="min-w-0" aria-describedby={errors.roles ? eid("roles") : fid("roles-aide")}>
          <legend className={LEGEND}>{multiple ? m.users.roles_multi : m.users.roles_single}</legend>
          <RolePicker options={options} value={roles} onToggle={toggleRole} multiple={multiple} name={fid("roles")} firstId={fid("roles")} />
          {errors.roles ? (
            <FieldError id={eid("roles")}>{errors.roles}</FieldError>
          ) : (
            <p id={fid("roles-aide")} className={HINT}>
              {untouched ? tpl(a.uf_roles_kept, { roles: user!.roles.map((r) => m.roles[r]).join(", ") }) : multiple ? m.users.multi_hint : m.users.single_hint}
            </p>
          )}
        </fieldset>

        {deployable && <Notice icon={UI_ICONS.flag}>{m.organisation.deployed_hint}</Notice>}

        {/* Territoire : le Wali, la place d'armes et le PC opérationnel répondent
            d'une région. L'API refuse le compte sans, et un second Wali. */}
        {regionNeeded && (
          <fieldset className={PORTEE}>
            <legend className="sr-only">{m.users.region}</legend>
            <label htmlFor={fid("region")} className="flex items-center gap-2 text-sm font-medium text-fg">
              <Icon path={UI_ICONS.shield} size={14} className="shrink-0 text-fg-3" />
              {m.users.region}
            </label>
            <p id={fid("region-aide")} className="mb-3 mt-1 text-[13px] leading-snug text-fg-2">
              {m.users.region_hint}
            </p>
            <select
              id={fid("region")}
              className={FIELD}
              value={region}
              onChange={(e) => { setRegion(e.target.value); corrige("region"); }}
              required
              aria-invalid={!!errors.region}
              aria-describedby={errors.region ? eid("region") : fid("region-aide")}
            >
              <option value="">{m.users.region_none}</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            {errors.region && <FieldError id={eid("region")}>{errors.region}</FieldError>}
          </fieldset>
        )}

        {/* Rattachement : chaque rôle « responsable » exige l'entité dont il répond.
            L'API refuse la création sans, et cantonne ensuite toutes ses actions. */}
        {neededKinds.length > 0 && (
          <fieldset className={PORTEE} aria-describedby={errors.assignments ? eid("assignments") : fid("assignments-aide")}>
            <legend className="sr-only">{m.users.assignment}</legend>
            <div aria-hidden className="flex items-center gap-2 text-sm font-medium text-fg">
              <Icon path={UI_ICONS.shield} size={14} className="shrink-0 text-fg-3" />
              {m.users.assignment}
            </div>
            <p id={fid("assignments-aide")} className="mb-3 mt-1 text-[13px] leading-snug text-fg-2">
              {m.users.assignment_hint}
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {neededKinds.map((kind, i) => {
                const opts = entityOptions(kind, roles.filter((r) => r !== forced));
                const value = assignments[kind] ?? "";
                const creation = kind === "morgue" && morgueMobile ? m.console.morgues.deploy_mobile : creations[kind];
                // Le premier champ porte l'identifiant visé par le renvoi d'erreur.
                const id = i === 0 ? fid("assignments") : fid(`affectation-${kind}`);
                const vide = !!errors.assignments && !value.trim();
                return (
                  <div key={kind} className="min-w-0">
                    <label className={LABEL} htmlFor={id}>
                      {m.users.responsibility[kind]}
                    </label>
                    {/* Le bouton passe sous le champ quand la colonne est trop
                        étroite pour les deux. */}
                    <div className="flex flex-wrap gap-2">
                      {opts.length > 0 ? (
                        <select id={id} className={`${FIELD} min-w-[12rem] flex-1`} value={value} onChange={(e) => setAssignment(kind, e.target.value)} aria-invalid={vide}>
                          <option value="">{m.users.assignment_none}</option>
                          {opts.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        // Aucune entité de cette nature : elle se crée à côté, puis
                        // se choisit ici. Saisir un identifiant n'ouvrait rien, le
                        // serveur refuse une entité qui n'existe pas.
                        <select id={id} className={`${FIELD} min-w-[12rem] flex-1`} disabled aria-invalid={vide}>
                          <option>{m.users.assignment_empty}</option>
                        </select>
                      )}
                      {creation && (
                        // L'entité n'existe pas encore : sa modale s'ouvre ICI, et
                        // l'identifiant créé est affecté au retour.
                        <button
                          type="button"
                          className="btn-secondaire cible-tactile shrink-0 gap-1 px-2.5 text-xs"
                          aria-describedby={fid(`creer-${kind}`)}
                          onClick={() => setCreating(kind)}
                        >
                          <Icon path={UI_ICONS.plus} size={13} />
                          {creation}
                        </button>
                      )}
                    </div>
                    {creation && (
                      <p id={fid(`creer-${kind}`)} className={HINT}>
                        {m.users.entity_missing}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
            {errors.assignments && <FieldError id={eid("assignments")}>{errors.assignments}</FieldError>}
          </fieldset>
        )}

        {secondOffered && (
          <SecondEntityField
            id={fid("second")}
            value={second}
            forced={forced}
            taken={firstOf}
            options={(r) => entityOptions(RESPONSIBILITY_OF_ROLE[r]!, [r])}
            onChange={(next) => { setSecond(next); corrige("second"); }}
            error={errors.second}
          />
        )}

        {/* Responsable de : facultatif, une capacité que ce compte commande ou dirige (ADR 0035). */}
        <fieldset className={PORTEE}>
          <legend className="sr-only">{lead.of_title}</legend>
          <label htmlFor={fid("lead-of")} className="flex items-center gap-2 text-sm font-medium text-fg">
            <Icon path={UI_ICONS.users} size={14} className="shrink-0 text-fg-3" />
            {lead.of_title}
            <span className="text-[11px] font-normal text-fg-3">{m.console.compose.optional}</span>
          </label>
          <p className="mb-3 mt-1 text-[13px] leading-snug text-fg-2">{lead.of_hint}</p>
          <LeadOfPicker
            inputId={fid("lead-of")}
            value={leadOf}
            matricule={user?.matricule}
            onChange={(next) => {
              setLeadOf(next);
              setLeadAuto(false);
            }}
          />
        </fieldset>

        {error && (
          <Notice tone="danger" icon={UI_ICONS.alert} role="alert">
            {/* Le refus peut venir du serveur, dans sa langue : il garde son
                sens d'écriture. */}
            <p dir="auto">{error}</p>
          </Notice>
        )}

        {/* Empilés sous `sm` : deux boutons côte à côte y tiennent mal. */}
        <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
          <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={onClose}>
            {m.users.cancel}
          </button>
          <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={busy} aria-busy={busy}>
            {busy && <Icon path={UI_ICONS.loading} size={15} className="animate-spin motion-reduce:animate-none" />}
            {busy ? a.saving : editing ? m.users.save : m.users.create}
          </button>
        </div>
      </form>

      {/* Création d'entité depuis l'affectation : la même modale qu'ailleurs,
          l'identifiant revient dans le champ. HORS du <form> : l'envoi d'un
          formulaire de ces modales remonterait sinon jusqu'à celui du compte. */}
      <AddUnitModal open={creating === "unit"} onClose={() => setCreating(null)} onCreated={(id) => setAssignment("unit", id)} />
      <AddHospitalModal open={creating === "hospital"} onClose={() => setCreating(null)} onCreated={(id) => setAssignment("hospital", id)} />
      <DeployFieldHospitalModal open={creating === "field_hospital"} onClose={() => setCreating(null)} onDeployed={({ id }) => id && setAssignment("field_hospital", id)} />
      <AddShelterModal open={creating === "shelter"} onClose={() => setCreating(null)} onCreated={(id) => setAssignment("shelter", id)} />
      {creating === "morgue" && morgueMobile && <DeployMobileModal onClose={() => setCreating(null)} onDone={() => setCreating(null)} onCreated={(id) => setAssignment("morgue", id)} />}
      {creating === "morgue" && !morgueMobile && <AddMorgueModal onClose={() => setCreating(null)} onDone={() => setCreating(null)} onCreated={(id) => setAssignment("morgue", id)} />}
    </>
  );
}
