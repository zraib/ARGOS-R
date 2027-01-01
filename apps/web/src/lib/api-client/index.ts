// ============================================================================
// ARGOS — client API typé par le contrat (contract-first, MASTER_PLAN §4.2)
// Types issus de l'OpenAPI de l'API (`openapi.d.ts`, généré par
// openapi-typescript). Le client typé s'appuie sur openapi-fetch : aucun `fetch`
// écrit à la main côté écrans, impossible de dériver du contrat.
//   npm run contract:sync  (à la racine : régénère openapi.d.ts)
// ============================================================================

import createClient, { type Middleware } from "openapi-fetch";
import type { operations, paths } from "./openapi";

/** Corps de la demande de jeton dev, dérivé du contrat OpenAPI. */
export type DevTokenBody = NonNullable<paths["/api/auth/dev-token"]["post"]["requestBody"]>["content"]["application/json"];
export type ArgosRole = DevTokenBody["role"];

type Json<T> = T extends { content: { "application/json": infer C } } ? C : never;
/** Corps typés (dérivés du contrat) des mutations de gestion d'utilisateurs. */
export type LoginBody = Json<NonNullable<paths["/api/auth/login"]["post"]["requestBody"]>>;
export type CreateUserBody = Json<NonNullable<paths["/api/iam/users"]["post"]["requestBody"]>>;
export type UpdateUserBody = Json<NonNullable<paths["/api/iam/users/{id}"]["patch"]["requestBody"]>>;
export type RoleFeatureBody = Json<NonNullable<paths["/api/iam/role-features/{role}"]["patch"]["requestBody"]>>;
export type ModuleFeature = RoleFeatureBody["feature"];
export type CreateIncidentBody = Json<NonNullable<paths["/api/incidents"]["post"]["requestBody"]>>;
export type MeansShareKind = CreateMeansShareBody["kind"];
type CreateMeansShareBody = Json<NonNullable<paths["/api/incidents/{id}/shares"]["post"]["requestBody"]>>;
export type UpdateIncidentBody = Json<NonNullable<paths["/api/incidents/{id}"]["patch"]["requestBody"]>>;
export type CreateSubIncidentBody = Json<NonNullable<paths["/api/incidents/{id}/sub-incidents"]["post"]["requestBody"]>>;
export type UpdateSubIncidentBody = Json<NonNullable<paths["/api/incidents/{id}/sub-incidents/{subId}"]["patch"]["requestBody"]>>;
/** Ce qu'on a identifié d'un danger NRBC (ADR 0065). */
export type IdentifyNrbcBody = Json<NonNullable<paths["/api/nrbc/incidents/{incidentId}"]["patch"]["requestBody"]>>;
export type RegisterIncidentTypeBody = Json<NonNullable<paths["/api/incident-types"]["post"]["requestBody"]>>;
export type CreateUnitBody = Json<NonNullable<paths["/api/units"]["post"]["requestBody"]>>;
export type CreateShelterBody = Json<NonNullable<paths["/api/shelters"]["post"]["requestBody"]>>;
/** Postes d'opération sur la carte (lot #12). */
export type CreatePostBody = Json<NonNullable<paths["/api/incidents/{id}/posts"]["post"]["requestBody"]>>;
export type UpdatePostBody = Json<NonNullable<paths["/api/incidents/{id}/posts/{postId}"]["patch"]["requestBody"]>>;
/** Message de mise en relation d'une salle vocale (ADR 0029). */
export type VoiceSignalBody = Json<NonNullable<paths["/api/comms/voice/{channelId}/signal"]["post"]["requestBody"]>>;
export type CreatePrivateChannelBody = Json<NonNullable<paths["/api/comms/private"]["post"]["requestBody"]>>;
// Traceurs GPS FMC920 (lot N-2). Le type de la RÉPONSE est exporté aussi : la
// carte et l'écran de gestion lisent la même forme, qui vient du contrat.
export type DeclareTrackerBody = Json<NonNullable<paths["/api/tracking/trackers"]["post"]["requestBody"]>>;
export type UpdateTrackerBody = Json<NonNullable<paths["/api/tracking/trackers/{id}"]["patch"]["requestBody"]>>;
/** Position partagée depuis l'application (ADR 0008, révision). */
export type SharePositionBody = Json<NonNullable<paths["/api/tracking/trackers/{id}/position"]["post"]["requestBody"]>>;
export type CreateHospitalBody = Json<NonNullable<paths["/api/hospitals"]["post"]["requestBody"]>>;
export type UpdateHospitalBody = Json<NonNullable<paths["/api/hospitals/{id}"]["patch"]["requestBody"]>>;
export type UpdateUnitBody = Json<NonNullable<paths["/api/units/{id}"]["patch"]["requestBody"]>>;
/** Le plan composé d'un abri, avec la date de celui dont on est parti (ADR 0054). */
export type SaveShelterLayoutBody = Json<NonNullable<paths["/api/shelters/{id}/layout"]["put"]["requestBody"]>>;
export type UpdateShelterBody = Json<NonNullable<paths["/api/shelters/{id}"]["patch"]["requestBody"]>>;
export type UpdateMorgueBody = Json<NonNullable<paths["/api/morgues/{id}"]["patch"]["requestBody"]>>;
export type AdmitBodyBody = Json<NonNullable<paths["/api/morgues/{id}/records"]["post"]["requestBody"]>>;
export type UpdateRecordBody = Json<NonNullable<paths["/api/morgues/{id}/records/{rid}"]["patch"]["requestBody"]>>;
export type DeployMobileMorgueBody = Json<NonNullable<paths["/api/morgues/mobile"]["post"]["requestBody"]>>;
export type CreateMorgueBody = Json<NonNullable<paths["/api/morgues"]["post"]["requestBody"]>>;
export type CreateVictimBody = Json<NonNullable<paths["/api/incidents/{id}/victims"]["post"]["requestBody"]>>;
export type UpdateVictimBody = Json<NonNullable<paths["/api/incidents/{id}/victims/{vid}"]["patch"]["requestBody"]>>;
export type TransferBodyBody = Json<NonNullable<paths["/api/morgues/{id}/records/{rid}/transfer"]["post"]["requestBody"]>>;
export type EntrustBodyBody = Json<NonNullable<paths["/api/triage/victims/{id}/morgue"]["post"]["requestBody"]>>;
export type HospitalDeathBody = Json<NonNullable<paths["/api/hospitals/{id}/deceased"]["post"]["requestBody"]>>;
export type CreateEquipBody = Json<NonNullable<paths["/api/equipment-parks/{id}/items"]["post"]["requestBody"]>>;
export type UpdateEquipBody = Json<NonNullable<paths["/api/equipment-parks/{id}/items/{eid}"]["patch"]["requestBody"]>>;
export type CreateWardBody = Json<NonNullable<paths["/api/hospitals/{id}/wards"]["post"]["requestBody"]>>;
export type UpdateWardBody = Json<NonNullable<paths["/api/hospitals/{id}/wards/{wid}"]["patch"]["requestBody"]>>;
export type AddAircraftBody = Json<NonNullable<paths["/api/aviation/aircraft"]["post"]["requestBody"]>>;
export type RemindSitrepBody = Json<NonNullable<paths["/api/sitreps/remind"]["post"]["requestBody"]>>;
export type PublishSitrepBody = Json<NonNullable<paths["/api/sitreps"]["post"]["requestBody"]>>;
/** Une ligne de l'organigramme ou de la permanence ORSEC, telle qu'on l'envoie. */
export type OrsecPostBody = Json<NonNullable<paths["/api/orsec/duty"]["put"]["requestBody"]>>["posts"][number];
/** Dispositif militaire d'un incident, et signalements (contrat OpenAPI, ADR 0042). */
export type ActivateCommandBody = Json<NonNullable<paths["/api/incidents/{id}/command"]["post"]["requestBody"]>>;
export type TacticalTeamBody = Json<NonNullable<paths["/api/incidents/{id}/command/tactical"]["post"]["requestBody"]>>;
export type NewSignalBody = Json<NonNullable<paths["/api/signals"]["post"]["requestBody"]>>;
export type NewReleaseBody = Json<NonNullable<paths["/api/releases"]["post"]["requestBody"]>>;
export type EditReleaseBody = Json<NonNullable<paths["/api/releases/{id}"]["patch"]["requestBody"]>>;
export type IssueReleaseBody = Json<NonNullable<paths["/api/releases/{id}/issue"]["post"]["requestBody"]>>;
export type NewExerciseBody = Json<NonNullable<paths["/api/exercises"]["post"]["requestBody"]>>;
/** La main courante d'une opération (ADR 0090). */
export type LogEntryBody = Json<NonNullable<paths["/api/incidents/{incidentId}/logbook"]["post"]["requestBody"]>>;
/** Le briefing d'une opération (ADR 0091). */
export type BriefingPartsBody = Json<NonNullable<paths["/api/incidents/{incidentId}/briefings"]["post"]["requestBody"]>>;
export type NewSketchBody = Json<NonNullable<paths["/api/sketches"]["post"]["requestBody"]>>;
export type EditSketchBody = Json<NonNullable<paths["/api/sketches/{id}"]["patch"]["requestBody"]>>;
export type NewTracingBody = Json<NonNullable<paths["/api/tracings"]["post"]["requestBody"]>>;
export type EditTracingBody = Json<NonNullable<paths["/api/tracings/{id}"]["patch"]["requestBody"]>>;
export type PublishPointBody = Json<NonNullable<paths["/api/points"]["post"]["requestBody"]>>;
export type ConfirmSignalBody = Json<NonNullable<paths["/api/signals/{id}/confirmation"]["post"]["requestBody"]>>;
/** Relevé des dommages : ouverture d'une fiche et réévaluation (contrat OpenAPI). */
export type RadioStep = Json<NonNullable<paths["/api/missions/{id}/radio"]["post"]["requestBody"]>>["step"];
export type NewDamageBody = Json<NonNullable<paths["/api/damage"]["post"]["requestBody"]>>;
export type RepairDamageBody = Json<NonNullable<paths["/api/damage/{id}/repair"]["post"]["requestBody"]>>;
export type RelocateDamageBody = Json<NonNullable<paths["/api/damage/{id}/site"]["put"]["requestBody"]>>;
export type NewArrivalBody = Json<NonNullable<paths["/api/arrivals"]["post"]["requestBody"]>>;
export type ReassessDamageBody = Json<NonNullable<paths["/api/damage/{id}"]["patch"]["requestBody"]>>;
/** Registre des plans : inscription, contenu, état (contrat OpenAPI). */
export type NewPlanBody = Json<NonNullable<paths["/api/plans"]["post"]["requestBody"]>>;
/** Registre des scénarios (ADR 0100) : l'hypothèse, le résultat d'un calcul, la leçon. */
export type ScenarioContentBody = Json<NonNullable<paths["/api/scenarios"]["post"]["requestBody"]>>;
export type ScenarioResultBody = Json<NonNullable<paths["/api/scenarios/{id}/result"]["post"]["requestBody"]>>;
export type ScenarioLinkBody = Json<NonNullable<paths["/api/scenarios/{id}/link"]["post"]["requestBody"]>>;
export type ScenarioStatusBody = Json<NonNullable<paths["/api/scenarios/{id}/status"]["post"]["requestBody"]>>;
export type PlanContentBody = Json<NonNullable<paths["/api/plans/{id}"]["patch"]["requestBody"]>>;
export type PlanStatusBody = Json<NonNullable<paths["/api/plans/{id}/status"]["post"]["requestBody"]>>;
/** Triage de masse : point de tri, fiche, nouveau tri, lit demandé, déplacement (contrat OpenAPI). */
export type NewTriagePointBody = Json<NonNullable<paths["/api/triage/points"]["post"]["requestBody"]>>;
export type TriagePointChangeBody = Json<NonNullable<paths["/api/triage/points/{id}"]["patch"]["requestBody"]>>;
export type NewTriageVictimBody = Json<NonNullable<paths["/api/triage/victims"]["post"]["requestBody"]>>;
export type RetriageBody = Json<NonNullable<paths["/api/triage/victims/{id}/retriage"]["post"]["requestBody"]>>;
export type BedRequestBody = Json<NonNullable<paths["/api/triage/victims/{id}/bed"]["post"]["requestBody"]>>;
export type BedAnswerBody = Json<NonNullable<paths["/api/triage/victims/{id}/bed/answer"]["post"]["requestBody"]>>;
export type NewHouseholdBody = Json<NonNullable<paths["/api/shelters/{id}/families"]["post"]["requestBody"]>>;
export type ChangeHouseholdBody = Json<NonNullable<paths["/api/shelters/{id}/families/{fid}"]["patch"]["requestBody"]>>;
export type DepartureBody = Json<NonNullable<paths["/api/shelters/{id}/families/{fid}/departure"]["post"]["requestBody"]>>;
export type NewRelativeBody = Json<NonNullable<paths["/api/relatives"]["post"]["requestBody"]>>;
export type ReviseRelativeBody = Json<NonNullable<paths["/api/relatives/{id}"]["patch"]["requestBody"]>>;
export type FamilyCallBody = Json<NonNullable<paths["/api/relatives/{id}/call"]["post"]["requestBody"]>>;
export type CloseRelativeBody = Json<NonNullable<paths["/api/relatives/{id}/close"]["post"]["requestBody"]>>;
export type TriageMoveBody = Json<NonNullable<paths["/api/triage/victims/{id}/move"]["post"]["requestBody"]>>;
/** Formulaires ICS : ouverture et rédaction (contrat OpenAPI). */
export type NewIcsFormBody = Json<NonNullable<paths["/api/ics"]["post"]["requestBody"]>>;
export type IcsContentBody = Json<NonNullable<paths["/api/ics/{id}"]["patch"]["requestBody"]>>;
export type IcsStatusBody = Json<NonNullable<paths["/api/ics/{id}/status"]["post"]["requestBody"]>>;
export type NewNeedBody = Json<NonNullable<paths["/api/dispatch/needs"]["post"]["requestBody"]>>;
export type ServeNeedBody = Json<NonNullable<paths["/api/dispatch/needs/{id}/serve"]["post"]["requestBody"]>>;
export type NewMovementBody = Json<NonNullable<paths["/api/inventory/movements"]["post"]["requestBody"]>>;
/** Liste nominative et parc de véhicules d'une entité : inscription et modification (contrat OpenAPI, ADR 0026 et 0032). */
export type NewMemberBody = Json<NonNullable<paths["/api/units/{holderId}/members"]["post"]["requestBody"]>>;
export type MemberChangeBody = Json<NonNullable<paths["/api/units/{holderId}/members/{memberId}"]["patch"]["requestBody"]>>;
export type NewVehicleBody = Json<NonNullable<paths["/api/units/{holderId}/vehicles"]["post"]["requestBody"]>>;
export type VehicleChangeBody = Json<NonNullable<paths["/api/units/{holderId}/vehicles/{vehicleId}"]["patch"]["requestBody"]>>;
/** Engager et libérer (ADR 0032). */
export type AssignBody = Json<NonNullable<paths["/api/engagements"]["post"]["requestBody"]>>;
export type ReleaseBody = Json<NonNullable<paths["/api/engagements/release"]["post"]["requestBody"]>>;
/** Une entité qui tient des personnes et des véhicules. */
export type HolderKind = "unit" | "hospital" | "field_hospital" | "shelter" | "morgue";
/** Celles qui s'effacent (ADR 0032) : un hôpital de campagne se replie, il ne s'efface pas. */
export type ErasableKind = Exclude<HolderKind, "field_hospital">;
/** Demander un moyen au nom de l'entité dont le compte est responsable (ADR 0043). */
/** Le stock d'un hôpital de campagne (ADR 0056). */
export type NewStockItemBody = Json<NonNullable<paths["/api/field-hospitals/{fid}/stock"]["post"]["requestBody"]>>;
export type StockItemChangeBody = Json<NonNullable<paths["/api/field-hospitals/{fid}/stock/{itemId}"]["patch"]["requestBody"]>>;
export type NewStockSlipBody = Json<NonNullable<paths["/api/field-hospitals/{fid}/stock/slips"]["post"]["requestBody"]>>;
export type ConvoyForNeedBody = Json<NonNullable<paths["/api/dispatch/needs/{id}/convoy"]["post"]["requestBody"]>>;
export type EntityRequestBody = Json<NonNullable<paths["/api/dispatch/requests"]["post"]["requestBody"]>>;
export type NewFieldHospitalBody = Json<NonNullable<paths["/api/hospitals/{id}/field-hospitals"]["post"]["requestBody"]>>;
export type FieldDeploymentChangeBody = Json<NonNullable<paths["/api/field-hospitals/{fid}/deployment"]["patch"]["requestBody"]>>;
export type FieldHospitalChangeBody = Json<NonNullable<paths["/api/hospitals/{id}/field-hospitals/{fid}"]["patch"]["requestBody"]>>;
/** Mouvements de transport : inscription, modification, point de situation (contrat OpenAPI). */
export type NewTransportBody = Json<NonNullable<paths["/api/transport/movements"]["post"]["requestBody"]>>;
export type TransportChangeBody = Json<NonNullable<paths["/api/transport/movements/{id}"]["patch"]["requestBody"]>>;
export type TransportReportBody = Json<NonNullable<paths["/api/transport/movements/{id}/report"]["post"]["requestBody"]>>;
export type IssueMissionBody =Json<NonNullable<paths["/api/missions"]["post"]["requestBody"]>>;
/** Bons de travail : ouverture, filtres de liste et étape du cycle de vie (contrat OpenAPI). */
export type CreateOrderBody = Json<NonNullable<paths["/api/orders"]["post"]["requestBody"]>>;
export type AmendOrderBody = Json<NonNullable<paths["/api/orders/{id}"]["patch"]["requestBody"]>>;
export type OrderListQuery = NonNullable<paths["/api/orders"]["get"]["parameters"]["query"]>;
export type OrderStatusValue = Json<NonNullable<paths["/api/orders/{id}/status"]["patch"]["requestBody"]>>["status"];

export interface ArgosClientOptions {
  /** Origine de l'API, SANS le préfixe /api (ex. http://localhost:4000). */
  baseUrl: string;
  /** Fournit le jeton porteur courant (ou null si non authentifié). */
  getToken?: () => string | null;
  /**
   * Appelé quand un endpoint authentifié répond 401 (jeton expiré/invalide,
   * hors /auth/login). Permet de purger la session et de renvoyer vers l'écran
   * de connexion au lieu de rester bloqué sur une coquille vide.
   */
  onUnauthorized?: () => void;
  /** La langue de l'écran : le serveur y répond quand il refuse (ADR 0079). */
  getLang?: () => string | undefined;
  /** Appelé sur toute réponse en échec : dans un exercice, c'est ainsi qu'on apprend qu'il s'est fermé. */
  onRefused?: (response: Response) => void;
}

/** Instancie un client typé pour l'API ARGOS. */
export function createArgosClient(opts: ArgosClientOptions) {
  const client = createClient<paths>({ baseUrl: opts.baseUrl });

  const authMiddleware: Middleware = {
    onRequest({ request }) {
      const token = opts.getToken?.();
      if (token) request.headers.set("Authorization", `Bearer ${token}`);
      const lang = opts.getLang?.();
      if (lang) request.headers.set("Accept-Language", lang);
      return request;
    },
    onResponse({ request, response }) {
      // 401 hors /auth/login (mauvais mot de passe) = jeton expiré/invalide :
      // on purge la session pour éviter de rester bloqué sur une coquille vide.
      if (response.status === 401 && !request.url.includes("/auth/login")) {
        opts.onUnauthorized?.();
      }
      if (!response.ok) opts.onRefused?.(response);
      return response;
    },
  };
  client.use(authMiddleware);

  return {
    health: () => client.GET("/api/health"),
    /** Jeton de développement (mode dev de l'API uniquement). */
    devToken: (body: DevTokenBody) => client.POST("/api/auth/dev-token", { body }),
    me: () => client.GET("/api/iam/me"),
    // --- authentification / cycle de vie des comptes gérés ---
    login: (body: LoginBody) => client.POST("/api/auth/login", { body }),
    changePassword: (newPassword: string) => client.POST("/api/auth/change-password", { body: { newPassword } }),
    /** « Mot de passe oublié », sans session — la réponse ne dit pas si le compte existe. */
    requestPasswordReset: (matricule: string) => client.POST("/api/auth/password-reset-request", { body: { matricule } }),
    getProfile: () => client.GET("/api/auth/profile"),
    updateProfile: (patch: { nom?: string; photo?: string | null }) => client.PATCH("/api/auth/profile", { body: patch }),
    /** Le rôle actif, et l'entité où passer pour un compte qui en tient deux. */
    selectRole: (role: ArgosRole, entity?: string) => client.POST("/api/auth/select-role", { body: { role, ...(entity ? { entity } : {}) } }),
    // --- gestion des utilisateurs (Phase 2) ---
    listUsers: () => client.GET("/api/iam/users"),
    createUser: (body: CreateUserBody) => client.POST("/api/iam/users", { body }),
    updateUser: (id: string, body: UpdateUserBody) => client.PATCH("/api/iam/users/{id}", { params: { path: { id } }, body }),
    deleteUser: (id: string) => client.DELETE("/api/iam/users/{id}", { params: { path: { id } } }),
    setUserActive: (id: string, active: boolean) => client.POST("/api/iam/users/{id}/active", { params: { path: { id } }, body: { active } }),
    resetUserCode: (id: string) => client.POST("/api/iam/users/{id}/reset-code", { params: { path: { id } } }),
    revealUserCode: (id: string) => client.GET("/api/iam/users/{id}/temp-code", { params: { path: { id } } }),
    listRoles: () => client.GET("/api/iam/roles"),
    listPermissions: () => client.GET("/api/iam/permissions"),
    getRoleFeatures: () => client.GET("/api/iam/role-features"),
    setRoleFeature: (role: ArgosRole, feature: ModuleFeature, enabled: boolean) =>
      client.PATCH("/api/iam/role-features/{role}", { params: { path: { role } }, body: { feature, enabled } }),
    // --- domaine opérationnel (Phase 2) ---
    getIncidents: () => client.GET("/api/incidents"),
    getIncidentTypes: () => client.GET("/api/incident-types"),
    getSubIncidentTypes: () => client.GET("/api/sub-incident-types"),
    registerIncidentType: (body: RegisterIncidentTypeBody) => client.POST("/api/incident-types", { body }),
    addSubIncident: (id: string, body: CreateSubIncidentBody) =>
      client.POST("/api/incidents/{id}/sub-incidents", { params: { path: { id } }, body }),
    updateSubIncident: (id: string, subId: string, body: UpdateSubIncidentBody) =>
      client.PATCH("/api/incidents/{id}/sub-incidents/{subId}", { params: { path: { id, subId } }, body }),
    removeSubIncident: (id: string, subId: string) =>
      client.DELETE("/api/incidents/{id}/sub-incidents/{subId}", { params: { path: { id, subId } } }),
    getDashboardStats: () => client.GET("/api/dashboard/stats"),
    // --- assistant IA, derrière l'API (le poste ne joint jamais le modèle) ---
    getAssistantStatus: () => client.GET("/api/assistant/status"),
    getAssistantModels: (refresh = false) => client.GET("/api/assistant/models", { params: { query: refresh ? { refresh: "1" } : {} } }),
    warmAssistant: (lang: "fr" | "en" | "ar") => client.POST("/api/assistant/warm", { body: { lang } }),
    draftIncident: (mode: "draft" | "paraphrase", prompt: string, signal?: AbortSignal) =>
      client.POST("/api/assistant/incident-draft", { body: { mode, prompt }, signal }),
    summarizeHospinet: (prompt: string, signal?: AbortSignal) => client.POST("/api/assistant/hospinet-summary", { body: { prompt }, signal }),
    justifyHospitals: (prompt: string, signal?: AbortSignal) => client.POST("/api/assistant/hospital-justification", { body: { prompt }, signal }),
    getAssistantSettings: () => client.GET("/api/assistant/settings"),
    updateAssistantSettings: (body: { model?: string; temperature?: number; systemPrompt?: string }) => client.PUT("/api/assistant/settings", { body }),
    createIncident: (body: CreateIncidentBody) => client.POST("/api/incidents", { body }),
    /**
     * Ouvrir un abri (OPSnet). Comme pour les unités, la création d'une entité
     * revient à son administrateur ou à son responsable — pas à la conduite,
     * qui la consulte et l'emploie.
     */
    createShelter: (body: CreateShelterBody) => client.POST("/api/shelters", { body }),

    // --- centre de communication (lot COMMS) ---
    getPresence: () => client.GET("/api/comms/presence"),
    /** Les comptes que l'on peut joindre (permission `comms:view`). */
    getCommsDirectory: () => client.GET("/api/comms/directory"),
    /** Qui tient quoi — titulaire de chaque entité et de chaque poste déployé (permission `comms:view`). */
    getResponsables: () => client.GET("/api/comms/responsables"),
    /**
     * Les comptes qu'on peut désigner commandant, directeur ou responsable
     * d'une capacité — y compris ceux qui ne se sont jamais connectés
     * (permission `comms:view`). La désignation ne donne aucun droit.
     */
    getLeadCandidates: () => client.GET("/api/leads/candidates"),
    /** Alertes gardées pour le compte connecté — la plus récente d'abord. */
    getNotices: () => client.GET("/api/comms/notices"),
    /** Postes posés sur la carte des opérations visibles (permission `map:view`). */
    getPosts: () => client.GET("/api/posts"),
    createPost: (id: string, body: CreatePostBody) => client.POST("/api/incidents/{id}/posts", { params: { path: { id } }, body }),
    updatePost: (id: string, postId: string, body: UpdatePostBody) =>
      client.PATCH("/api/incidents/{id}/posts/{postId}", { params: { path: { id, postId } }, body }),
    deletePost: (id: string, postId: string) => client.DELETE("/api/incidents/{id}/posts/{postId}", { params: { path: { id, postId } } }),
    /** Ouvre (ou retrouve) la conversation directe avec un compte — rend le canal. */
    openDirectChannel: (matricule: string) =>
      client.POST("/api/comms/direct/{matricule}", { params: { path: { matricule } } }),
    /** Ouvre un canal privé et y invite ; chaque invité accepte ou décline. */
    createPrivateChannel: (body: CreatePrivateChannelBody) => client.POST("/api/comms/private", { body }),
    inviteToChannel: (id: string, matricules: string[]) =>
      client.POST("/api/comms/private/{id}/invitations", { params: { path: { id } }, body: { matricules } }),
    answerInvitation: (id: string, accept: boolean) => client.POST("/api/comms/private/{id}/answer", { params: { path: { id } }, body: { accept } }),
    leaveChannel: (id: string) => client.POST("/api/comms/private/{id}/leave", { params: { path: { id } } }),
    /** Retire un membre d'un canal privé que l'on tient, ou reprend une invitation. */
    removeFromChannel: (id: string, matricule: string) =>
      client.DELETE("/api/comms/private/{id}/members/{matricule}", { params: { path: { id, matricule } } }),
    renameChannel: (id: string, name: string) => client.PATCH("/api/comms/private/{id}", { params: { path: { id } }, body: { name } }),
    closeChannel: (id: string) => client.POST("/api/comms/private/{id}/close", { params: { path: { id } } }),
    /**
     * Suppression DÉFINITIVE d'un incident — `incidents:delete`, que la matrice
     * n'accorde à personne : seul le joker du Super Administrateur la détient.
     * L'API reste l'autorité, l'écran ne fait que masquer un geste qu'elle
     * refuserait. Cascade sur les sous-incidents, les boucles et le canal.
     */
    deleteIncident: (id: string) => client.DELETE("/api/incidents/{id}", { params: { path: { id } } }),

    // --- déploiement des postes (V-2) ---
    // Armer une opération est un acte de commandement, pas une modification de
    // fiche : d'où des routes dédiées plutôt qu'un PATCH sur le compte.
    getDeployments: (id: string) => client.GET("/api/incidents/{id}/deployments", { params: { path: { id } } }),
    /** Tableau de bord d'UNE opération (V-3) — gardé par la portée, pas seulement par le rôle. */
    getIncidentDashboard: (id: string) =>
      client.GET("/api/incidents/{id}/dashboard", { params: { path: { id } } }),
    /** La chaîne de prise en charge d'UNE opération, éclatée en ses pièces (ADR 0049). */
    getCareChain: (id: string) => client.GET("/api/incidents/{id}/care-chain", { params: { path: { id } } }),
    /** Ce que l'opération tient encore, et ce qu'il en advient à la clôture (ADR 0061) ou au retrait du PC FAR (ADR 0063). */
    getStanding: (id: string, of: "operation" | "far" = "operation") => client.GET("/api/incidents/{id}/standing", { params: { path: { id }, query: { of } } }),
    getDeployablePosts: () => client.GET("/api/deployable-posts"),

    // --- bibliothèque de substances dangereuses (N-3) ---
    /**
     * Bibliothèque de substances : recherche libre, feuilletage alphabétique et
     * plafond de résultats. Le plafond est SERVEUR (lot N-5) : la bibliothèque
     * entière pèse 2,2 Mo de résumés, intransportable à chaque frappe. La
     * réponse porte `matched` (le compte réel) et `index` (l'effectif par
     * lettre sur toute la bibliothèque).
     */
    getChemLibrary: (opts: { q?: string; letter?: string; limit?: number; lang?: "fr" | "en" | "ar" } = {}) =>
      client.GET("/api/nrbc/library", {
        params: {
          query: {
            ...(opts.q ? { q: opts.q } : {}),
            ...(opts.letter ? { letter: opts.letter } : {}),
            ...(opts.limit ? { limit: String(opts.limit) } : {}),
            ...(opts.lang ? { lang: opts.lang } : {}),
          },
        },
      }),
    getSubstance: (id: string) => client.GET("/api/nrbc/substances/{id}", { params: { path: { id } } }),

    // --- traceurs GPS FMC920 (lot N-2) ---
    /**
     * Traceurs déclarés, avec leur dernière position connue. `last` est la
     * dernière position EXPLOITABLE, `lastSeenAt` le dernier contact — un
     * boîtier peut émettre depuis un sous-sol sans jamais se localiser.
     */
    getTrackers: (includeArchived = false) =>
      client.GET("/api/tracking/trackers", {
        params: { query: includeArchived ? { includeArchived: true } : {} },
      }),
    getTracker: (id: string) => client.GET("/api/tracking/trackers/{id}", { params: { path: { id } } }),
    /**
     * Déclarer un traceur. Ce n'est pas un rangement d'inventaire : le registre
     * EST la liste blanche de l'écouteur TCP, et un IMEI non déclaré est refusé
     * à la poignée de main (ADR 0008).
     */
    declareTracker: (body: DeclareTrackerBody) => client.POST("/api/tracking/trackers", { body }),
    updateTracker: (id: string, body: UpdateTrackerBody) =>
      client.PATCH("/api/tracking/trackers/{id}", { params: { path: { id } }, body }),
    deleteTracker: (id: string) => client.DELETE("/api/tracking/trackers/{id}", { params: { path: { id } } }),
    /** Le partage de position de MON compte (null si aucun) — ouvert à tout compte connecté. */
    getMyTracker: () => client.GET("/api/tracking/trackers/mine"),
    /** Ouvre le partage de position du compte connecté, ou rend celui qu'il a déjà (ADR 0067). */
    openMyTracker: () => client.POST("/api/tracking/trackers/mine"),
    /** Arrête le partage : la dernière position quitte la carte. */
    stopMyPosition: () => client.DELETE("/api/tracking/trackers/mine/position"),
    /** Verser la position de mon téléphone sur MON partage ; refusé sur un boîtier ou le partage d'un autre compte. */
    sharePosition: (id: string, body: SharePositionBody) =>
      client.POST("/api/tracking/trackers/{id}/position", { params: { path: { id } }, body }),
    /** `seat` : le poste à tenir, et le PC tactique à compléter, quand on les précise. */
    deployPost: (id: string, matricule: string, seat: { role?: string; postId?: string } = {}) =>
      client.POST("/api/incidents/{id}/deployments", { params: { path: { id } }, body: { matricule, ...seat } }),
    withdrawPost: (id: string, matricule: string, successor?: string) =>
      client.DELETE("/api/incidents/{id}/deployments/{matricule}", { params: { path: { id, matricule }, query: successor ? { successor } : {} } }),

    /** Partager un moyen militaire avec les civils d'un incident, ou ne plus le partager (ADR 0041). */
    shareMeans: (id: string, kind: MeansShareKind, means: string) =>
      client.POST("/api/incidents/{id}/shares", { params: { path: { id } }, body: { kind, id: means } }),
    unshareMeans: (id: string, kind: MeansShareKind, means: string) =>
      client.DELETE("/api/incidents/{id}/shares/{kind}/{means}", { params: { path: { id, kind, means } } }),

    // --- dispositif militaire et clôture (ADR 0042) ---
    /** Demander le dispositif au COIA (Ministère de l'Intérieur). */
    requestCommand: (id: string, note?: string) => client.POST("/api/incidents/{id}/command/request", { params: { path: { id } }, body: { note } }),
    /** Activer un PC FAR, ou confier l'incident à celui qui en conduit déjà un autre. */
    activateCommand: (id: string, body: ActivateCommandBody) => client.POST("/api/incidents/{id}/command", { params: { path: { id } }, body }),
    installTactical: (id: string, body: TacticalTeamBody) => client.POST("/api/incidents/{id}/command/tactical", { params: { path: { id } }, body }),
    proposeCommandEnd: (id: string, note?: string) => client.POST("/api/incidents/{id}/command/end-proposal", { params: { path: { id } }, body: { note } }),
    endCommand: (id: string, note?: string) => client.POST("/api/incidents/{id}/command/end", { params: { path: { id } }, body: { note } }),
    proposeClosure: (id: string, note?: string) => client.POST("/api/incidents/{id}/closure/proposal", { params: { path: { id } }, body: { note } }),
    refuseClosure: (id: string, note?: string) => client.POST("/api/incidents/{id}/closure/refusal", { params: { path: { id } }, body: { note } }),
    closeIncident: (id: string, note?: string) => client.POST("/api/incidents/{id}/closure", { params: { path: { id } }, body: { note } }),
    reopenIncident: (id: string, note?: string) => client.POST("/api/incidents/{id}/reopening", { params: { path: { id } }, body: { note } }),

    // --- points d'opération (ADR 0047) ---
    getPoints: () => client.GET("/api/points", {}),
    publishPoint: (body: PublishPointBody) => client.POST("/api/points", { body }),
    // --- main courante (ADR 0090) ---
    getLogbook: (incidentId: string) => client.GET("/api/incidents/{incidentId}/logbook", { params: { path: { incidentId } } }),
    writeLog: (incidentId: string, body: LogEntryBody) => client.POST("/api/incidents/{incidentId}/logbook", { params: { path: { incidentId } }, body }),
    amendLog: (incidentId: string, id: string, body: LogEntryBody) => client.PATCH("/api/incidents/{incidentId}/logbook/{id}", { params: { path: { incidentId, id } }, body }),
    strikeLog: (incidentId: string, id: string, reason: string) => client.POST("/api/incidents/{incidentId}/logbook/{id}/strike", { params: { path: { incidentId, id } }, body: { reason } }),
    // --- briefing (ADR 0091) ---
    getLatestBriefings: () => client.GET("/api/briefings", {}),
    getBriefings: (incidentId: string) => client.GET("/api/incidents/{incidentId}/briefings", { params: { path: { incidentId } } }),
    signBriefing: (incidentId: string, body: BriefingPartsBody) => client.POST("/api/incidents/{incidentId}/briefings", { params: { path: { incidentId } }, body }),
    giveBriefing: (incidentId: string, id: string, body: BriefingPartsBody) => client.POST("/api/incidents/{incidentId}/briefings/{id}/give", { params: { path: { incidentId, id } }, body }),
    withdrawBriefing: (incidentId: string, id: string, reason: string) => client.POST("/api/incidents/{incidentId}/briefings/{id}/withdraw", { params: { path: { incidentId, id } }, body: { reason } }),
    draftBriefing: (prompt: string, signal?: AbortSignal) => client.POST("/api/assistant/briefing-draft", { body: { prompt }, signal }),
    // --- communiqués de presse (ADR 0055) ---
    getReleases: () => client.GET("/api/releases", {}),
    draftRelease: (body: NewReleaseBody) => client.POST("/api/releases", { body }),
    editRelease: (id: string, body: EditReleaseBody) => client.PATCH("/api/releases/{id}", { params: { path: { id } }, body }),
    sendRelease: (id: string) => client.POST("/api/releases/{id}/send", { params: { path: { id } } }),
    /** `version` : celle qu'on a sous les yeux ; le serveur refuse si le texte a changé depuis. */
    checkRelease: (id: string, version: number) => client.POST("/api/releases/{id}/check", { params: { path: { id } }, body: { version } }),
    approveRelease: (id: string, version: number) => client.POST("/api/releases/{id}/approve", { params: { path: { id } }, body: { version } }),
    returnRelease: (id: string, note: string) => client.POST("/api/releases/{id}/return", { params: { path: { id } }, body: { note } }),
    recallRelease: (id: string) => client.POST("/api/releases/{id}/recall", { params: { path: { id } } }),
    issueRelease: (id: string, body: IssueReleaseBody) => client.POST("/api/releases/{id}/issue", { params: { path: { id } }, body }),
    dropRelease: (id: string, note?: string) => client.POST("/api/releases/{id}/drop", { params: { path: { id } }, body: { note } }),
    /** Périmètres, barrages et itinéraires de la carte (ADR 0057). */
    getSketches: () => client.GET("/api/sketches", {}),
    drawSketch: (body: NewSketchBody) => client.POST("/api/sketches", { body }),
    editSketch: (id: string, body: EditSketchBody) => client.PATCH("/api/sketches/{id}", { params: { path: { id } }, body }),
    eraseSketch: (id: string) => client.DELETE("/api/sketches/{id}", { params: { path: { id } } }),
    getTracings: () => client.GET("/api/tracings", {}),
    drawTracing: (body: NewTracingBody) => client.POST("/api/tracings", { body }),
    editTracing: (id: string, body: EditTracingBody) => client.PATCH("/api/tracings/{id}", { params: { path: { id } }, body }),
    placeTracing: (id: string) => client.POST("/api/tracings/{id}/place", { params: { path: { id } } }),
    liftTracing: (id: string, note?: string) => client.POST("/api/tracings/{id}/lift", { params: { path: { id } }, body: { note } }),
    eraseTracing: (id: string) => client.DELETE("/api/tracings/{id}", { params: { path: { id } } }),
    // --- exercices (ADR 0060) ---
    getExercises: () => client.GET("/api/exercises", {}),
    openExercise: (body: NewExerciseBody) => client.POST("/api/exercises", { body }),
    enterExercise: (id: string) => client.POST("/api/exercises/{id}/enter", { params: { path: { id } } }),
    closeExercise: (id: string, lesson?: string) => client.POST("/api/exercises/{id}/close", { params: { path: { id } }, body: { lesson } }),
    reopenExercise: (id: string) => client.POST("/api/exercises/{id}/reopen", { params: { path: { id } } }),
    eraseExercise: (id: string) => client.DELETE("/api/exercises/{id}", { params: { path: { id } } }),
    // --- signalements (ADR 0042) ---
    getSignals: () => client.GET("/api/signals", {}),
    sendSignal: (body: NewSignalBody) => client.POST("/api/signals", { body }),
    confirmSignal: (id: string, body: ConfirmSignalBody) => client.POST("/api/signals/{id}/confirmation", { params: { path: { id } }, body }),
    attachSignal: (id: string, incidentId: string, note?: string) => client.POST("/api/signals/{id}/attachment", { params: { path: { id } }, body: { incidentId, note } }),
    rejectSignal: (id: string, note: string) => client.POST("/api/signals/{id}/rejection", { params: { path: { id } }, body: { note } }),

    updateIncident: (id: string, body: UpdateIncidentBody) => client.PATCH("/api/incidents/{id}", { params: { path: { id } }, body }),
    getUnits: () => client.GET("/api/units"),
    createUnit: (body: CreateUnitBody) => client.POST("/api/units", { body }),
    getHospitals: () => client.GET("/api/hospitals"),
    createHospital: (body: CreateHospitalBody) => client.POST("/api/hospitals", { body }),
    updateHospital: (id: string, body: UpdateHospitalBody) =>
      client.PATCH("/api/hospitals/{id}", { params: { path: { id } }, body }),
    getWards: (id: string) => client.GET("/api/hospitals/{id}/wards", { params: { path: { id } } }),
    createWard: (id: string, body: CreateWardBody) =>
      client.POST("/api/hospitals/{id}/wards", { params: { path: { id } }, body }),
    updateWard: (id: string, wid: string, body: UpdateWardBody) =>
      client.PATCH("/api/hospitals/{id}/wards/{wid}", { params: { path: { id, wid } }, body }),
    deleteWard: (id: string, wid: string) =>
      client.DELETE("/api/hospitals/{id}/wards/{wid}", { params: { path: { id, wid } } }),
    updateUnit: (id: string, body: UpdateUnitBody) =>
      client.PATCH("/api/units/{id}", { params: { path: { id } }, body }),
    getShelters: () => client.GET("/api/shelters"),
    updateShelter: (id: string, body: UpdateShelterBody) =>
      client.PATCH("/api/shelters/{id}", { params: { path: { id } }, body }),
    saveShelterLayout: (id: string, body: SaveShelterLayoutBody) => client.PUT("/api/shelters/{id}/layout", { params: { path: { id } }, body }),
    removeShelterLayout: (id: string) => client.DELETE("/api/shelters/{id}/layout", { params: { path: { id } } }),
    getMorgues: () => client.GET("/api/morgues"),
    updateMorgue: (id: string, body: UpdateMorgueBody) =>
      client.PATCH("/api/morgues/{id}", { params: { path: { id } }, body }),
    getMortuaryRecords: (id: string) => client.GET("/api/morgues/{id}/records", { params: { path: { id } } }),
    admitBody: (id: string, body: AdmitBodyBody) =>
      client.POST("/api/morgues/{id}/records", { params: { path: { id } }, body }),
    updateMortuaryRecord: (id: string, rid: string, body: UpdateRecordBody) =>
      client.PATCH("/api/morgues/{id}/records/{rid}", { params: { path: { id, rid } }, body }),
    // Service morgue : registre de tous les sites, morgues mobiles, chaîne de garde.
    getMortuaryRegistry: (incidentId?: string) =>
      client.GET("/api/morgues/registry", { params: { query: incidentId ? { incidentId } : {} } }),
    createMorgue: (body: CreateMorgueBody) => client.POST("/api/morgues", { body }),
    // Bilan des victimes d'un incident : décédés (préliminaire), blessés, disparus.
    getVictims: (id: string) => client.GET("/api/incidents/{id}/victims", { params: { path: { id } } }),
    addVictim: (id: string, body: CreateVictimBody) => client.POST("/api/incidents/{id}/victims", { params: { path: { id } }, body }),
    updateVictim: (id: string, vid: string, body: UpdateVictimBody) =>
      client.PATCH("/api/incidents/{id}/victims/{vid}", { params: { path: { id, vid } }, body }),
    removeVictim: (id: string, vid: string) => client.DELETE("/api/incidents/{id}/victims/{vid}", { params: { path: { id, vid } } }),
    assignVictimMorgue: (id: string, vid: string, mid: string) =>
      client.POST("/api/incidents/{id}/victims/{vid}/morgue", { params: { path: { id, vid } }, body: { mid } }),
    deployMobileMorgue: (body: DeployMobileMorgueBody) => client.POST("/api/morgues/mobile", { body }),
    recallMorgue: (id: string) => client.POST("/api/morgues/{id}/recall", { params: { path: { id } } }),
    receiveBody: (id: string, rid: string) => client.POST("/api/morgues/{id}/records/{rid}/receive", { params: { path: { id, rid } } }),
    transferBody: (id: string, rid: string, body: TransferBodyBody) =>
      client.POST("/api/morgues/{id}/records/{rid}/transfer", { params: { path: { id, rid } }, body }),
    declareHospitalDeath: (id: string, body: HospitalDeathBody) =>
      client.POST("/api/hospitals/{id}/deceased", { params: { path: { id } }, body }),
    declareFieldDeath: (fid: string, body: HospitalDeathBody) =>
      client.POST("/api/field-hospitals/{fid}/deceased", { params: { path: { fid } }, body }),
    getParkItems: (id: string) => client.GET("/api/equipment-parks/{id}/items", { params: { path: { id } } }),
    addParkItem: (id: string, body: CreateEquipBody) =>
      client.POST("/api/equipment-parks/{id}/items", { params: { path: { id } }, body }),
    updateParkItem: (id: string, eid: string, body: UpdateEquipBody) =>
      client.PATCH("/api/equipment-parks/{id}/items/{eid}", { params: { path: { id, eid } }, body }),
    removeParkItem: (id: string, eid: string) =>
      client.DELETE("/api/equipment-parks/{id}/items/{eid}", { params: { path: { id, eid } } }),
    getFieldHospitals: () => client.GET("/api/field-hospitals"),
    getFeed: () => client.GET("/api/feed"),
    /** Les mouvements de transport des incidents que le compte voit, avec leur position du moment (`dispatch:view`). */
    getTransportMovements: () => client.GET("/api/transport/movements"),
    getCatalog: () => client.GET("/api/catalog"),
    /** Retour d'expérience : treize mois d'opérations, délais, ce qui revient, ce qu'on en a retenu. */
    getAnalytics: () => client.GET("/api/analytics"),
    /** Les canaux où ce compte entre par sa fonction, ses canaux privés, ses conversations, et les invitations qui l'attendent. */
    getComms: () => client.GET("/api/comms"),
    /** Le fil d'un canal ; `before` rend les messages qui précèdent. */
    getChannel: (id: string, before?: number) =>
      client.GET("/api/comms/channels/{id}", { params: { path: { id }, query: before === undefined ? {} : { before: String(before) } } }),
    searchMessages: (q: string) => client.GET("/api/comms/search", { params: { query: { q } } }),
    /** Envoie un message, avec ou sans fichier déjà versé. */
    sendMessage: (id: string, txt: string, attachmentId?: string) =>
      client.POST("/api/comms/channels/{id}/messages", { params: { path: { id } }, body: { txt, ...(attachmentId ? { attachmentId } : {}) } }),
    eraseMessage: (id: string, messageId: number) =>
      client.DELETE("/api/comms/channels/{id}/messages/{messageId}", { params: { path: { id, messageId } } }),
    /** Un message Flash, que chacun dans le canal doit accuser (permission `flash:create`). */
    sendFlash: (id: string, txt: string) => client.POST("/api/comms/channels/{id}/flash", { params: { path: { id } }, body: { txt } }),
    ackFlash: (id: string, messageId: number) => client.POST("/api/comms/channels/{id}/messages/{messageId}/ack", { params: { path: { id, messageId } } }),
    /** Qui a accusé un Flash, et qui manque. */
    getFlashRecipients: (id: string, messageId: number) => client.GET("/api/comms/channels/{id}/messages/{messageId}/acks", { params: { path: { id, messageId } } }),
    /** Porte un message du canal militaire au canal commun de l'incident. */
    shareMessage: (id: string, messageId: number) =>
      client.POST("/api/comms/channels/{id}/messages/{messageId}/share", { params: { path: { id, messageId } } }),
    /** Jusqu'où ce compte a reçu, ou lu. */
    sendReceipt: (channelId: string, state: "delivered" | "read", upToId: number) =>
      client.POST("/api/comms/channels/{id}/receipts", { params: { path: { id: channelId } }, body: { state, upToId } }),
    /** « En train d'écrire » — un signal transitoire, jamais gardé. */
    sendTyping: (channelId: string) => client.POST("/api/comms/channels/{id}/typing", { params: { path: { id: channelId } } }),
    /** Où l'on parle en ce moment, parmi les canaux que ce compte lit, avec les serveurs STUN/TURN de la station (ADR 0029). */
    getVoiceBoard: () => client.GET("/api/comms/voice"),
    /** Entrer dans une salle vocale ; la place tient tant que l'onglet `tab` garde son flux temps réel. Rend les présents. */
    joinVoice: (channelId: string, session: string, tab: string) =>
      client.POST("/api/comms/voice/{channelId}/join", { params: { path: { channelId } }, body: { session, tab } }),
    /** Sortir d'une salle. `keepalive` laisse partir la requête quand la page se ferme. */
    leaveVoice: (channelId: string, session: string, keepalive = false) =>
      client.POST("/api/comms/voice/{channelId}/leave", { params: { path: { channelId } }, body: { session }, keepalive }),
    /** Dire aux autres participants qu'on a coupé ou rouvert son micro. */
    muteVoice: (channelId: string, session: string, muted: boolean) =>
      client.POST("/api/comms/voice/{channelId}/mute", { params: { path: { channelId } }, body: { session, muted } }),
    /** Relayer une offre, une réponse ou un candidat réseau à un participant de la salle. */
    sendVoiceSignal: (channelId: string, body: VoiceSignalBody) =>
      client.POST("/api/comms/voice/{channelId}/signal", { params: { path: { channelId } }, body }),
    getReference: () => client.GET("/api/reference"),
    getSeismicEvents: (minmag = 2.5, region: "morocco" | "world" = "world") =>
      client.GET("/api/seismic/events", { params: { query: { minmag: String(minmag), region } } }),
    // --- anticipation : vigilance, prévisions, projections, séismes (ADR 0083) ---
    /** Le tableau de vigilance : aléas par région sur sept jours, moyens, plans, manques (`seismic:view`). */
    getWatch: () => client.GET("/api/anticipation/watch"),
    /** La prévision d'une région, province par province et oued par oued. */
    getRegionForecast: (region: string) => client.GET("/api/anticipation/forecast", { params: { query: { region } } }),
    /** Où vont les capacités au rythme mesuré : chaque série selon les droits du compte. */
    getProjections: () => client.GET("/api/anticipation/projections"),
    /** Les séismes du Maroc et de ses abords sur trente jours. */
    getNationalQuakes: () => client.GET("/api/anticipation/quakes"),
    /** Ce qu'un séisme a pu toucher : intensités, moyens exposés, répliques. */
    getQuakeImpact: (id: string) => client.GET("/api/anticipation/quakes/{id}", { params: { path: { id } } }),
    getSeismicAlertConfig: () => client.GET("/api/seismic/alert-config"),
    updateSeismicAlertConfig: (body: { maMinMag: number; globalMinMag: number; contacts: { name: string; phone: string; email: string }[] }) =>
      client.PATCH("/api/seismic/alert-config", { body }),
    getSeismicNotifications: () => client.GET("/api/seismic/notifications"),

    // --- suivi aérien (feux de forêt) ---
    /** Aéronefs inscrits à la surveillance. */
    getAircraft: () => client.GET("/api/aviation/aircraft", {}),
    /** Positions courantes des seuls aéronefs inscrits (+ nom du flux en service). */
    getAircraftStates: () => client.GET("/api/aviation/states", {}),
    addAircraft: (body: AddAircraftBody) => client.POST("/api/aviation/aircraft", { body }),
    archiveAircraft: (id: string) =>
      client.POST("/api/aviation/aircraft/{id}/archive", { params: { path: { id } } }),
    deleteAircraft: (id: string) =>
      client.DELETE("/api/aviation/aircraft/{id}", { params: { path: { id } } }),
    // --- niveau d'alerte + comptes rendus (ADR 0007, P3) ---
    getAlertLevel: () => client.GET("/api/alert-level", {}),
    setAlertLevel: (level: 1 | 2 | 3 | 4, reason: string) => client.PATCH("/api/alert-level", { body: { level, reason } }),
    getSitreps: (entityId?: string) =>
      client.GET("/api/sitreps", { params: { query: entityId ? { entityId } : {} } }),
    getMissingSitreps: () => client.GET("/api/sitreps/missing", {}),
    /** Relance le responsable d'une entité en retard (permission `missions:create`). */
    remindSitrep: (body: RemindSitrepBody) => client.POST("/api/sitreps/remind", { body }),
    publishSitrep: (body: PublishSitrepBody) => client.POST("/api/sitreps", { body }),

    // --- bons de travail (module orders) ---
    /** Les bons que ce compte suit, filtrables par statut, priorité, unité ou incident. */
    getOrders: (query: OrderListQuery = {}) => client.GET("/api/orders", { params: { query } }),
    /** Donne un bon à une unité, ou en demande un pour la sienne. */
    createOrder: (body: CreateOrderBody) => client.POST("/api/orders", { body }),
    /** Corrige un bon ; `incidentId` vide le détache de son opération. */
    amendOrder: (id: string, body: AmendOrderBody) => client.PATCH("/api/orders/{id}", { params: { path: { id } }, body }),
    /** Désigne l'exécutant : un bon approuvé devient assigné. */
    assignOrder: (id: string, assignee: string) =>
      client.PATCH("/api/orders/{id}/assignee", { params: { path: { id } }, body: { assignee } }),
    /** Fait avancer le bon d'une étape ; `note` dit ce qui est à reprendre dans un travail renvoyé. */
    changeOrderStatus: (id: string, status: OrderStatusValue, note?: string) =>
      client.PATCH("/api/orders/{id}/status", { params: { path: { id } }, body: { status, ...(note ? { note } : {}) } }),
    /** Annule le bon — motif obligatoire. */
    cancelOrder: (id: string, reason: string) =>
      client.PATCH("/api/orders/{id}/cancel", { params: { path: { id } }, body: { reason } }),

    // --- tableau ORSEC (ADR 0018) ---
    /** État du plan, organigramme, permanence et main courante (permission `orsec:view`). */
    getOrsec: () => client.GET("/api/orsec"),
    /** Déclenche ou lève le plan ; 409 s'il est déjà dans cet état (`orsec:update`). */
    setOrsecActivation: (active: boolean) => client.POST("/api/orsec/activation", { body: { active } }),
    /** Remplace l'organigramme (liste complète, dans l'ordre d'affichage) (`orsec:update`). */
    setOrsecOrganisation: (posts: OrsecPostBody[]) => client.PUT("/api/orsec/organisation", { body: { posts } }),
    /** Remplace la liste de permanence (`orsec:update`). */
    setOrsecDuty: (posts: OrsecPostBody[]) => client.PUT("/api/orsec/duty", { body: { posts } }),
    /** Consigne une décision ; l'auteur et l'heure sont ceux du serveur (`orsec:create`). */
    recordOrsecDecision: (text: string) => client.POST("/api/orsec/decisions", { body: { text } }),

    // --- relevé des dommages (ADR 0019) ---
    /** Les fiches, la dernière évaluée d'abord (permission `damage:view`). */
    getDamage: () => client.GET("/api/damage"),
    /** Ouvre une fiche ; l'évaluateur et l'heure sont ceux du serveur (`damage:create`). */
    recordDamage: (body: NewDamageBody) => client.POST("/api/damage", { body }),
    /** Réévalue une fiche ; la précédente évaluation passe dans l'historique (`damage:update`). */
    reassessDamage: (id: string, body: ReassessDamageBody) =>
      client.PATCH("/api/damage/{id}", { params: { path: { id } }, body }),
    /** Corrige l'opération, la nature, le nom, le lieu ou le point d'une fiche ; le constat ne bouge pas (`damage:update`). */
    relocateDamage: (id: string, body: RelocateDamageBody) => client.PUT("/api/damage/{id}/site", { params: { path: { id } }, body }),
    /** Les personnes que le terrain envoie aux abris (`shelters:view`). */
    getArrivals: () => client.GET("/api/arrivals"),
    /** Oriente des familles vers un abri, qui en est prévenu (`damage:update`). */
    announceArrival: (body: NewArrivalBody) => client.POST("/api/arrivals", { body }),
    /** Ceux qui manquent ne viendront plus. */
    closeArrival: (id: string) => client.POST("/api/arrivals/{id}/close", { params: { path: { id } } }),
    /** Ouvre le bon de travail qui remet ce lieu en état (`workorders:create`). */
    repairDamage: (id: string, body: RepairDamageBody) => client.POST("/api/damage/{id}/repair", { params: { path: { id } }, body }),
    /** Retire une fiche (saisie en double) — Super Administrateur (`damage:delete`). */
    deleteDamage: (id: string) => client.DELETE("/api/damage/{id}", { params: { path: { id } } }),

    // --- registre des scénarios (ADR 0100) ---
    /** Les scénarios, le travail en cours d'abord, chacun avec son épreuve des moyens (`scenarios:view`). */
    getScenarios: () => client.GET("/api/scenarios"),
    /** L'épreuve des moyens d'un bilan posé dans une région, hors de toute fiche : rien n'est gardé (`scenarios:view`, ADR 0107). */
    getScenarioTrial: (query: operations["ScenariosController_trial"]["parameters"]["query"]) => client.GET("/api/scenarios/trial", { params: { query } }),
    /** Inscrit un scénario ; la province et la région se déduisent du point (`scenarios:create`). */
    createScenario: (body: ScenarioContentBody) => client.POST("/api/scenarios", { body }),
    /** Modifie l'hypothèse ; changer l'aléa, le lieu ou les paramètres retire le résultat (`scenarios:create`). */
    editScenario: (id: string, body: ScenarioContentBody) => client.PATCH("/api/scenarios/{id}", { params: { path: { id } }, body }),
    /** Enregistre le résultat d'un calcul, avec le modèle qui le produit (`scenarios:create`). */
    recordScenarioResult: (id: string, body: ScenarioResultBody) => client.POST("/api/scenarios/{id}/result", { params: { path: { id } }, body }),
    /** Écrit la leçon : le scénario devient « exploité » (`scenarios:create`). */
    writeScenarioLesson: (id: string, text: string) => client.POST("/api/scenarios/{id}/lesson", { params: { path: { id } }, body: { text } }),
    /** Relie ce que la leçon a fait écrire : un plan, un exercice (`scenarios:create`). */
    linkScenario: (id: string, body: ScenarioLinkBody) => client.POST("/api/scenarios/{id}/link", { params: { path: { id } }, body }),
    /** Archive un scénario, ou le rouvre là où il en était (`scenarios:update`). */
    setScenarioStatus: (id: string, status: ScenarioStatusBody["status"]) =>
      client.POST("/api/scenarios/{id}/status", { params: { path: { id } }, body: { status } }),
    /** Retire un scénario (inscription en double) — Super Administrateur (`scenarios:delete`). */
    deleteScenario: (id: string) => client.DELETE("/api/scenarios/{id}", { params: { path: { id } } }),

    // --- registre des plans (ADR 0020) ---
    /** Les plans, déclenchés d'abord (permission `plans:view`). */
    getPlans: () => client.GET("/api/plans"),
    /** Inscrit un plan ; l'auteur et l'heure sont ceux du serveur (`plans:create`). */
    createPlan: (body: NewPlanBody) => client.POST("/api/plans", { body }),
    /** Modifie le contenu d'un plan en brouillon ou en révision (`plans:update`). */
    editPlan: (id: string, body: PlanContentBody) => client.PATCH("/api/plans/{id}", { params: { path: { id } }, body }),
    /** Fait changer un plan d'état, selon les passages permis (`plans:update`). */
    setPlanStatus: (id: string, status: PlanStatusBody["status"]) =>
      client.POST("/api/plans/{id}/status", { params: { path: { id } }, body: { status } }),
    /** Déclenche (pour une opération, ou à titre préventif) ou lève un plan en vigueur ; la main courante ORSEC l'inscrit (`orsec:update`). */
    setPlanActivation: (id: string, active: boolean, incidentId?: string) =>
      client.POST("/api/plans/{id}/activation", { params: { path: { id } }, body: { active, ...(incidentId ? { incidentId } : {}) } }),
    /** Coche une action d'un plan déclenché, ou la décoche : la fonction qui s'en charge, ou qui tient la main courante. */
    setPlanActionDone: (id: string, actionId: string, done: boolean) =>
      client.POST("/api/plans/{id}/actions/{actionId}", { params: { path: { id, actionId } }, body: { done } }),
    /** Retire un plan (inscription en double) — Super Administrateur (`plans:delete`). */
    deletePlan: (id: string) => client.DELETE("/api/plans/{id}", { params: { path: { id } } }),

    // --- triage de masse (ADR 0021) ---
    /** Points de tri et fiches des victimes (permission `triage:view`). */
    getTriage: () => client.GET("/api/triage"),
    /** Ouvre un point de tri pour une opération, ou à l'entrée d'un hôpital de campagne (`triage:create`). */
    openTriagePoint: (body: NewTriagePointBody) => client.POST("/api/triage/points", { body }),
    /** Renomme, ferme ou rouvre un point de tri (`triage:update`). */
    changeTriagePoint: (id: string, body: TriagePointChangeBody) =>
      client.PATCH("/api/triage/points/{id}", { params: { path: { id } }, body }),
    /** Retire un point ouvert par erreur, sans fiche — Super Administrateur (`triage:delete`). */
    deleteTriagePoint: (id: string) => client.DELETE("/api/triage/points/{id}", { params: { path: { id } } }),
    /** Enregistre une victime triée ; l'auteur et l'heure sont ceux du serveur (`triage:create`). */
    recordTriageVictim: (body: NewTriageVictimBody) => client.POST("/api/triage/victims", { body }),
    /** Retrie une victime sur site ou en évacuation (`triage:update`). */
    retriageVictim: (id: string, body: RetriageBody) =>
      client.POST("/api/triage/victims/{id}/retriage", { params: { path: { id } }, body }),
    /** Les établissements où demander un lit, le plus indiqué d'abord (ADR 0048). */
    getTriageBeds: (id: string) => client.GET("/api/triage/victims/{id}/beds", { params: { path: { id } } }),
    /** Demande un lit ; sans responsable dans IRIS, l'établissement le réserve d'office. */
    askTriageBed: (id: string, body: BedRequestBody) => client.POST("/api/triage/victims/{id}/bed", { params: { path: { id } }, body }),
    /** L'établissement sollicité réserve le lit, ou dit pourquoi il ne peut pas. */
    answerTriageBed: (id: string, body: BedAnswerBody) => client.POST("/api/triage/victims/{id}/bed/answer", { params: { path: { id } }, body }),
    /** Rend le lit demandé ou réservé, tant que la victime n'est pas partie. */
    cancelTriageBed: (id: string) => client.DELETE("/api/triage/victims/{id}/bed", { params: { path: { id } } }),
    /** Départ, arrivée, retour, admission sur place, sortie. */
    entrustTriageBody: (id: string, body: EntrustBodyBody) => client.POST("/api/triage/victims/{id}/morgue", { params: { path: { id } }, body }),
    moveTriageVictim: (id: string, body: TriageMoveBody) =>
      client.POST("/api/triage/victims/{id}/move", { params: { path: { id } }, body }),
    /** Retire une fiche (saisie en double) — Super Administrateur (`triage:delete`). */
    deleteTriageVictim: (id: string) => client.DELETE("/api/triage/victims/{id}", { params: { path: { id } } }),

    // --- familles des abris et recherche d'un proche (ADR 0051) ---
    /** Le registre des familles d'un abri ; les noms ne viennent qu'à ceux qui les lisent (`shelters:view`). */
    getHouseholds: (shelterId: string) => client.GET("/api/shelters/{id}/families", { params: { path: { id: shelterId } } }),
    /** Inscrit une famille ; chaque geste rend le registre entier (`shelters:update`). */
    addHousehold: (shelterId: string, body: NewHouseholdBody) => client.POST("/api/shelters/{id}/families", { params: { path: { id: shelterId } }, body }),
    updateHousehold: (shelterId: string, fid: string, body: ChangeHouseholdBody) =>
      client.PATCH("/api/shelters/{id}/families/{fid}", { params: { path: { id: shelterId, fid } }, body }),
    /** Le départ d'une famille, et où elle va. */
    departHousehold: (shelterId: string, fid: string, body: DepartureBody) =>
      client.POST("/api/shelters/{id}/families/{fid}/departure", { params: { path: { id: shelterId, fid } }, body }),
    /** Les demandes des familles, avec ce que les registres proposent (`relatives:view`). */
    getRelatives: () => client.GET("/api/relatives"),
    /** Cherche sans rien inscrire. */
    searchRelatives: (sought: NewRelativeBody["sought"]) => client.POST("/api/relatives/search", { body: sought }),
    askRelative: (body: NewRelativeBody) => client.POST("/api/relatives", { body }),
    reviseRelative: (id: string, body: ReviseRelativeBody) => client.PATCH("/api/relatives/{id}", { params: { path: { id } }, body }),
    /** « C'est elle » ou « ce n'est pas elle ». */
    judgeTrace: (id: string, key: string, same: boolean) => client.POST("/api/relatives/{id}/verdict", { params: { path: { id } }, body: { key, same } }),
    callFamily: (id: string, body: FamilyCallBody) => client.POST("/api/relatives/{id}/call", { params: { path: { id } }, body }),
    closeRelative: (id: string, body: CloseRelativeBody) => client.POST("/api/relatives/{id}/close", { params: { path: { id } }, body }),
    reopenRelative: (id: string) => client.POST("/api/relatives/{id}/reopen", { params: { path: { id } } }),

    // --- formulaires ICS (ADR 0022) ---
    /** Les formulaires des incidents que le compte voit (permission `ics:view`). */
    getIcs: () => client.GET("/api/ics"),
    /** Ouvre un formulaire en brouillon pour un incident visible (`ics:create`). */
    createIcsForm: (body: NewIcsFormBody) => client.POST("/api/ics", { body }),
    /** Modifie la période et des rubriques d'un formulaire en brouillon ou en révision (`ics:update`). */
    editIcsForm: (id: string, body: IcsContentBody) => client.PATCH("/api/ics/{id}", { params: { path: { id } }, body }),
    /** Soumet, approuve, renvoie ou rouvre un formulaire (`ics:update`). */
    setIcsStatus: (id: string, status: IcsStatusBody["status"], note?: string) =>
      client.POST("/api/ics/{id}/status", { params: { path: { id } }, body: { status, ...(note ? { note } : {}) } }),
    /** Retire un formulaire ouvert en double — Super Administrateur (`ics:delete`). */
    deleteIcsForm: (id: string) => client.DELETE("/api/ics/{id}", { params: { path: { id } } }),

    // --- file du répartiteur (ADR 0024) ---
    /** Les besoins des incidents que le compte voit (permission `dispatch:view`). */
    getDispatchNeeds: () => client.GET("/api/dispatch/needs"),
    /** Inscrit un besoin pour un incident visible (`dispatch:create`). */
    createDispatchNeed: (body: NewNeedBody) => client.POST("/api/dispatch/needs", { body }),
    /** Sert un besoin : émet un ordre vers l'unité (`unit_assignments:create`). */
    serveDispatchNeed: (id: string, body: ServeNeedBody) =>
      client.POST("/api/dispatch/needs/{id}/serve", { params: { path: { id } }, body }),
    /** Répond à un besoin par un convoi : il est inscrit, prend son chargement au dépôt, et le besoin est servi (ADR 0094). */
    sendNeedConvoy: (id: string, body: ConvoyForNeedBody) =>
      client.POST("/api/dispatch/needs/{id}/convoy", { params: { path: { id } }, body }),
    /** Annule un besoin qui attend, motif à l'appui (`dispatch:update`, ou le sien avec `dispatch:create`). */
    cancelDispatchNeed: (id: string, reason: string) =>
      client.POST("/api/dispatch/needs/{id}/cancel", { params: { path: { id } }, body: { reason } }),

    /** Transmettre un besoin au niveau au-dessus ; une précision est facultative (`dispatch:update`). */
    forwardDispatchNeed: (id: string, note?: string) =>
      client.POST("/api/dispatch/needs/{id}/forward", { params: { path: { id } }, body: note ? { note } : {} }),
    /** Régler un besoin sans engager d'unité, et dire comment (`dispatch:update`). */
    settleDispatchNeed: (id: string, note: string) =>
      client.POST("/api/dispatch/needs/{id}/settle", { params: { path: { id } }, body: { note } }),

    // --- les demandes d'une entité, par son responsable (ADR 0043) ---
    /** Les demandes de l'entité du compte, et le côté qui y répond (`missions:view`). */
    getMyRequests: () => client.GET("/api/dispatch/requests"),
    /** Demander un moyen pour son entité ; rend ses demandes (`missions:create`). */
    askRequest: (body: EntityRequestBody) => client.POST("/api/dispatch/requests", { body }),
    /** Retirer une demande qui attend encore, avec un motif. */
    withdrawRequest: (id: string, reason: string) =>
      client.POST("/api/dispatch/requests/{id}/withdraw", { params: { path: { id } }, body: { reason } }),
    /** Le convoi attendu est là. */
    receiveRequest: (id: string) => client.POST("/api/dispatch/requests/{id}/received", { params: { path: { id } } }),

    /** Un hôpital répond à la demande d'un de ses hôpitaux de campagne : la transmettre, la régler, la refuser (ADR 0045). */
    forwardRequest: (id: string, note?: string) =>
      client.POST("/api/dispatch/requests/{id}/forward", { params: { path: { id } }, body: note ? { note } : {} }),
    settleRequest: (id: string, note: string) =>
      client.POST("/api/dispatch/requests/{id}/settle", { params: { path: { id } }, body: { note } }),
    refuseRequest: (id: string, reason: string) =>
      client.POST("/api/dispatch/requests/{id}/refuse", { params: { path: { id } }, body: { reason } }),

    // --- journal des mouvements de stock (ADR 0025) ---
    /** Les mouvements de stock des parcs, les plus récents d'abord (permission `equipment:view`). */
    getInventoryMovements: () => client.GET("/api/inventory/movements"),
    /** Inscrit un mouvement et fait varier le stock (`equipment:create`, son parc pour un Responsable Équipement). */
    recordInventoryMovement: (body: NewMovementBody) => client.POST("/api/inventory/movements", { body }),

    // --- liste nominative et parc de véhicules des entités (ADR 0026, 0032) ---
    // Mêmes routes pour chaque nature d'entité ; le chemin dit laquelle.
    /** La liste nominative d'une entité (droit de lecture de son module ; la sienne seulement pour un responsable). */
    getMembers: (kind: HolderKind, holderId: string) => {
      const params = { path: { holderId } };
      if (kind === "hospital") return client.GET("/api/hospitals/{holderId}/members", { params });
      if (kind === "field_hospital") return client.GET("/api/field-hospitals/{holderId}/members", { params });
      if (kind === "shelter") return client.GET("/api/shelters/{holderId}/members", { params });
      if (kind === "morgue") return client.GET("/api/morgues/{holderId}/members", { params });
      return client.GET("/api/units/{holderId}/members", { params });
    },
    addMember: (kind: HolderKind, holderId: string, body: NewMemberBody) => {
      const params = { path: { holderId } };
      if (kind === "hospital") return client.POST("/api/hospitals/{holderId}/members", { params, body });
      if (kind === "field_hospital") return client.POST("/api/field-hospitals/{holderId}/members", { params, body });
      if (kind === "shelter") return client.POST("/api/shelters/{holderId}/members", { params, body });
      if (kind === "morgue") return client.POST("/api/morgues/{holderId}/members", { params, body });
      return client.POST("/api/units/{holderId}/members", { params, body });
    },
    /** Champs, disponibilité, ou mutation (`holderId`, même nature d'entité) ; rend la liste de l'entité de départ. */
    updateMember: (kind: HolderKind, holderId: string, memberId: string, body: MemberChangeBody) => {
      const params = { path: { holderId, memberId } };
      if (kind === "hospital") return client.PATCH("/api/hospitals/{holderId}/members/{memberId}", { params, body });
      if (kind === "field_hospital") return client.PATCH("/api/field-hospitals/{holderId}/members/{memberId}", { params, body });
      if (kind === "shelter") return client.PATCH("/api/shelters/{holderId}/members/{memberId}", { params, body });
      if (kind === "morgue") return client.PATCH("/api/morgues/{holderId}/members/{memberId}", { params, body });
      return client.PATCH("/api/units/{holderId}/members/{memberId}", { params, body });
    },
    removeMember: (kind: HolderKind, holderId: string, memberId: string) => {
      const params = { path: { holderId, memberId } };
      if (kind === "hospital") return client.DELETE("/api/hospitals/{holderId}/members/{memberId}", { params });
      if (kind === "field_hospital") return client.DELETE("/api/field-hospitals/{holderId}/members/{memberId}", { params });
      if (kind === "shelter") return client.DELETE("/api/shelters/{holderId}/members/{memberId}", { params });
      if (kind === "morgue") return client.DELETE("/api/morgues/{holderId}/members/{memberId}", { params });
      return client.DELETE("/api/units/{holderId}/members/{memberId}", { params });
    },
    /** Le parc de véhicules d'une entité. */
    getVehicles: (kind: HolderKind, holderId: string) => {
      const params = { path: { holderId } };
      if (kind === "hospital") return client.GET("/api/hospitals/{holderId}/vehicles", { params });
      if (kind === "field_hospital") return client.GET("/api/field-hospitals/{holderId}/vehicles", { params });
      if (kind === "shelter") return client.GET("/api/shelters/{holderId}/vehicles", { params });
      if (kind === "morgue") return client.GET("/api/morgues/{holderId}/vehicles", { params });
      return client.GET("/api/units/{holderId}/vehicles", { params });
    },
    addVehicle: (kind: HolderKind, holderId: string, body: NewVehicleBody) => {
      const params = { path: { holderId } };
      if (kind === "hospital") return client.POST("/api/hospitals/{holderId}/vehicles", { params, body });
      if (kind === "field_hospital") return client.POST("/api/field-hospitals/{holderId}/vehicles", { params, body });
      if (kind === "shelter") return client.POST("/api/shelters/{holderId}/vehicles", { params, body });
      if (kind === "morgue") return client.POST("/api/morgues/{holderId}/vehicles", { params, body });
      return client.POST("/api/units/{holderId}/vehicles", { params, body });
    },
    /** Champs, état, ou réaffectation (`holderId`) ; rend le parc de l'entité de départ. */
    updateVehicle: (kind: HolderKind, holderId: string, vehicleId: string, body: VehicleChangeBody) => {
      const params = { path: { holderId, vehicleId } };
      if (kind === "hospital") return client.PATCH("/api/hospitals/{holderId}/vehicles/{vehicleId}", { params, body });
      if (kind === "field_hospital") return client.PATCH("/api/field-hospitals/{holderId}/vehicles/{vehicleId}", { params, body });
      if (kind === "shelter") return client.PATCH("/api/shelters/{holderId}/vehicles/{vehicleId}", { params, body });
      if (kind === "morgue") return client.PATCH("/api/morgues/{holderId}/vehicles/{vehicleId}", { params, body });
      return client.PATCH("/api/units/{holderId}/vehicles/{vehicleId}", { params, body });
    },
    removeVehicle: (kind: HolderKind, holderId: string, vehicleId: string) => {
      const params = { path: { holderId, vehicleId } };
      if (kind === "hospital") return client.DELETE("/api/hospitals/{holderId}/vehicles/{vehicleId}", { params });
      if (kind === "field_hospital") return client.DELETE("/api/field-hospitals/{holderId}/vehicles/{vehicleId}", { params });
      if (kind === "shelter") return client.DELETE("/api/shelters/{holderId}/vehicles/{vehicleId}", { params });
      if (kind === "morgue") return client.DELETE("/api/morgues/{holderId}/vehicles/{vehicleId}", { params });
      return client.DELETE("/api/units/{holderId}/vehicles/{vehicleId}", { params });
    },

    // --- effacer une entité (ADR 0032) : seulement vide, sinon 409 avec ce qui reste ---
    removeEntity: (kind: ErasableKind, id: string) => {
      const params = { path: { id } };
      if (kind === "hospital") return client.DELETE("/api/hospitals/{id}", { params });
      if (kind === "shelter") return client.DELETE("/api/shelters/{id}", { params });
      if (kind === "morgue") return client.DELETE("/api/morgues/{id}", { params });
      return client.DELETE("/api/units/{id}", { params });
    },

    // --- recherches et registre des engagements (ADR 0032) ---
    /** Toutes les personnes de la station (`personnel:view` ; son unité seulement pour un Responsable Unité). */
    getPeopleDirectory: () => client.GET("/api/directory/people"),
    getPersonProfile: (id: string) => client.GET("/api/directory/people/{id}", { params: { path: { id } } }),
    /** Tous les véhicules et le matériel des parcs (`equipment:view`). */
    getMeansDirectory: () => client.GET("/api/directory/means"),
    getVehicleProfile: (id: string) => client.GET("/api/directory/means/vehicles/{id}", { params: { path: { id } } }),
    /** Le registre des engagements des incidents que le compte voit (`assignments:view`). */
    getEngagements: () => client.GET("/api/engagements"),
    /** Relevés de capacité de la station sur `hours` heures (ADR 0037) : chaque série selon les droits du compte. */
    getCapacityHistory: (hours: number) => client.GET("/api/capacity/history", { params: { query: { hours } } }),
    /** Engage un lot sur un incident ouvert, tout ou rien (`assignments:create`). */
    assignResources: (body: AssignBody) => client.POST("/api/engagements", { body }),
    /** Libère des engagements, tout ou rien (`assignments:update`). */
    releaseEngagements: (body: ReleaseBody) => client.POST("/api/engagements/release", { body }),

    // --- hôpitaux de campagne d'un établissement (ADR 0027) ---
    /** Ceux de l'établissement, repliés compris, avec ce que le compte peut y faire. */
    getFieldBoard: (id: string) => client.GET("/api/hospitals/{id}/field-hospitals", { params: { path: { id } } }),
    deployFieldHospital: (id: string, body: NewFieldHospitalBody) =>
      client.POST("/api/hospitals/{id}/field-hospitals", { params: { path: { id } }, body }),
    /** Champs, occupation (datée même inchangée), état : replier ou rouvrir. */
    updateFieldHospital: (id: string, fid: string, body: FieldHospitalChangeBody) =>
      client.PATCH("/api/hospitals/{id}/field-hospitals/{fid}", { params: { path: { id, fid } }, body }),
    removeFieldHospital: (id: string, fid: string) =>
      client.DELETE("/api/hospitals/{id}/field-hospitals/{fid}", { params: { path: { id, fid } } }),
    // Autonomes : sans établissement de rattachement (ADR 0034).
    getStandaloneFieldBoard: () => client.GET("/api/field-hospitals/standalone"),
    deployStandaloneField: (body: NewFieldHospitalBody) => client.POST("/api/field-hospitals", { body }),
    /** Un seul hôpital de campagne, rattaché ou autonome : la fiche que tient son responsable (ADR 0040). */
    getFieldRecord: (fid: string) => client.GET("/api/field-hospitals/{fid}/record", { params: { path: { fid } } }),
    updateFieldRecord: (fid: string, body: FieldHospitalChangeBody) =>
      client.PATCH("/api/field-hospitals/{fid}/record", { params: { path: { fid } }, body }),
    /** Celui qui déploie sans tenir la fiche : replier, rouvrir, rattacher à une opération, désigner le directeur (ADR 0072). */
    followFieldDeployment: (fid: string, body: FieldDeploymentChangeBody) =>
      client.PATCH("/api/field-hospitals/{fid}/deployment", { params: { path: { fid } }, body }),
    // Son stock : articles, seuils et bons (ADR 0056).
    getFieldStock: (fid: string) => client.GET("/api/field-hospitals/{fid}/stock", { params: { path: { fid } } }),
    addStockItem: (fid: string, body: NewStockItemBody) => client.POST("/api/field-hospitals/{fid}/stock", { params: { path: { fid } }, body }),
    editStockItem: (fid: string, itemId: string, body: StockItemChangeBody) =>
      client.PATCH("/api/field-hospitals/{fid}/stock/{itemId}", { params: { path: { fid, itemId } }, body }),
    removeStockItem: (fid: string, itemId: string) => client.DELETE("/api/field-hospitals/{fid}/stock/{itemId}", { params: { path: { fid, itemId } } }),
    recordStockSlip: (fid: string, body: NewStockSlipBody) => client.POST("/api/field-hospitals/{fid}/stock/slips", { params: { path: { fid } }, body }),
    updateStandaloneField: (fid: string, body: FieldHospitalChangeBody) =>
      client.PATCH("/api/field-hospitals/{fid}", { params: { path: { fid } }, body }),
    removeStandaloneField: (fid: string) => client.DELETE("/api/field-hospitals/{fid}", { params: { path: { fid } } }),

    // --- mouvements de transport (ADR 0028) ---
    /** Inscrit un mouvement, prévu ou parti à l'instant (`dispatch:create`). */
    createTransportMovement: (body: NewTransportBody) => client.POST("/api/transport/movements", { body }),
    /** Modifie un mouvement prévu ou en route (`dispatch:update`). */
    updateTransportMovement: (id: string, body: TransportChangeBody) =>
      client.PATCH("/api/transport/movements/{id}", { params: { path: { id } }, body }),
    departTransportMovement: (id: string) => client.POST("/api/transport/movements/{id}/depart", { params: { path: { id } } }),
    /** Point de situation : position, temps restant, observation. */
    reportTransportMovement: (id: string, body: TransportReportBody) =>
      client.POST("/api/transport/movements/{id}/report", { params: { path: { id } }, body }),
    arriveTransportMovement: (id: string) => client.POST("/api/transport/movements/{id}/arrive", { params: { path: { id } } }),
    cancelTransportMovement: (id: string, reason: string) =>
      client.POST("/api/transport/movements/{id}/cancel", { params: { path: { id } }, body: { reason } }),

    // --- missions : la boucle fermée (ADR 0007) ---
    /** Boucles ouvertes attendant MON geste (destinataire résolu côté serveur). */
    getMissionInbox: () => client.GET("/api/missions/inbox", {}),
    /** Boucles ouvertes que j'ai émises — le suivi de mes demandes. */
    getMissionOutbox: () => client.GET("/api/missions/outbox", {}),
    /** Missions d'un incident (couche carte, fiche incident). */
    getMissions: (incidentId?: string, openOnly = false) =>
      client.GET("/api/missions", {
        params: { query: { ...(incidentId ? { incidentId } : {}), ...(openOnly ? { openOnly: true } : {}) } },
      }),
    issueMission: (body: IssueMissionBody) => client.POST("/api/missions", { body }),
    acceptMission: (id: string) => client.POST("/api/missions/{id}/accept", { params: { path: { id } } }),
    declineMission: (id: string, reason: string) =>
      client.POST("/api/missions/{id}/decline", { params: { path: { id } }, body: { reason } }),
    missionMilestone: (id: string, key: "en_route" | "on_site" | "handover") =>
      client.POST("/api/missions/{id}/milestone", { params: { path: { id } }, body: { key } }),
    completeMission: (id: string) => client.POST("/api/missions/{id}/complete", { params: { path: { id } } }),
    /** Signaler ce qui empêche d'exécuter : un ordre militaire ne se refuse pas. */
    impedeMission: (id: string, reason: string) =>
      client.POST("/api/missions/{id}/impediment", { params: { path: { id } }, body: { reason } }),
    /** Trancher sur un empêchement : l'ordre tient, avec une consigne, ou l'unité est relevée. */
    decideImpediment: (id: string, verdict: "maintained" | "released", note: string) =>
      client.POST("/api/missions/{id}/impediment/decision", { params: { path: { id } }, body: { verdict, ...(note ? { note } : {}) } }),
    /** Le PC tactique confirme l'arrivée d'une unité. */
    confirmMissionArrival: (id: string) => client.POST("/api/missions/{id}/arrival", { params: { path: { id } } }),
    /** Un poste note ce qu'une unité sans compte lui a répondu à la radio. */
    radioMission: (id: string, step: RadioStep) => client.POST("/api/missions/{id}/radio", { params: { path: { id } }, body: { step } }),
    cancelMission: (id: string, reason: string) =>
      client.POST("/api/missions/{id}/cancel", { params: { path: { id } }, body: { reason } }),

    // --- capacité NRBC (panache chimique, ADR 0005) ---
    /** Catalogue des substances chimiques (table 1 de l'ERG 2024). */
    getNrbcSubstances: () => client.GET("/api/nrbc/substances", {}),
    /** Dire (ou corriger) ce qu'est le danger d'un incident NRBC : toute l'opération est prévenue. */
    identifyNrbc: (incidentId: string, body: IdentifyNrbcBody) =>
      client.PATCH("/api/nrbc/incidents/{incidentId}", { params: { path: { incidentId } }, body }),
    /** Fiche de la substance identifiée sur un incident, à qui lit l'incident (ADR 0098). */
    getIncidentSubstance: (incidentId: string) => client.GET("/api/nrbc/incidents/{incidentId}/substance", { params: { path: { incidentId } } }),
    /** Panache estimé d'un incident NRBC : référentiels choisis, échéance H+n. */
    getNrbcPlume: (incidentId: string, models: string, hour: number) =>
      client.GET("/api/nrbc/plume/{incidentId}", {
        params: { path: { incidentId }, query: { models, hour: String(hour) } },
      }),
    /** Panache d'une hypothèse : un point, une substance, une ampleur, un vent donnés (ADR 0105). */
    getNrbcPlumeFor: (query: operations["NrbcController_plumeFor"]["parameters"]["query"]) => client.GET("/api/nrbc/plume", { params: { query } }),
    getWeatherCities: () => client.GET("/api/weather/cities"),
    getWeatherGrid: () => client.GET("/api/weather/grid"),
    // --- crues : Google Flood Hub par le courtier de l'API (ADR 0010) ---
    getFloodStatus: () => client.GET("/api/floods/status"),
    getFloodGauges: () => client.GET("/api/floods/gauges"),
    getFloodForecast: (id: string) => client.GET("/api/floods/gauges/{id}/forecast", { params: { path: { id } } }),
    getFloodPolygon: (id: string) => client.GET("/api/floods/polygons/{id}", { params: { path: { id } } }),
    getWeatherGridWorld: () => client.GET("/api/weather/grid-world"),
    getWeatherForecast: (lat: number, lon: number) =>
      client.GET("/api/weather/forecast", { params: { query: { lat: String(lat), lon: String(lon) } } }),
    getFlags: () => client.GET("/api/flags"),
    setFlag: (key: string, enabled: boolean) => client.PATCH("/api/flags/{key}", { params: { path: { key } }, body: { enabled } }),
    getAudit: (limit = 100) => client.GET("/api/audit", { params: { query: { limit: String(limit) } } }),
    verifyAudit: () => client.GET("/api/audit/verify"),
  };
}

export type { paths } from "./openapi";
