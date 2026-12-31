"use client";

import { useState } from "react";
import { tpl } from "@/lib/i18n/format";
import { useRouter } from "next/navigation";
import { useArgos, useDict, useModules } from "@/lib/store";
import { deployedOn, incidentChannelId, isOnlineAs, responsibleOf, type ResponsibleKind } from "@/lib/responsibles";
import type { Role } from "@/lib/roles";
import { titreOf } from "@/lib/organisation";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { hasPermission } from "@/lib/permissions";
import { LEAD_KINDS, type LeadKind } from "@/lib/leads";
import { DesignateLeadModal, LEAD_UPDATE } from "@/components/responsibility/DesignateLeadModal";
import { HREF } from "@/lib/nav";

// ============================================================================
// Le titulaire d'une entité et son état de connexion, avec de quoi lui parler.
//
// Une seule carte pour la fiche d'une unité, d'un abri, d'un hôpital et pour
// le panneau de sélection de la carte (ton sombre). Le nom vient de « qui
// tient quoi », l'état de connexion du flux de présence — pas d'un drapeau
// stocké : un officier est en ligne quand son poste tient un flux ouvert,
// et il ne l'est plus dès que ce flux tombe.
//
// « Contacter » ouvre la conversation directe EN BULLE, sur l'écran où l'on
// est : un opérateur qui lit la carte, OPSnet ou Hospinet ne la quitte pas
// pour dire un mot au commandant. Le canal de l'opération, lui, reste dans
// le centre de communication — c'est un fil de conduite, pas un aparté.
// ============================================================================

export interface ResponsibleCardProps {
  /** Nature de l'entité — ou `incident` pour un poste déployé (PC ou cellule) : `entityId` est alors l'incident. */
  kind: ResponsibleKind;
  entityId: string;
  /** Pour un poste déployé : le rôle qui tient le poste sur cet incident. */
  role?: Role;
  /** Pour un poste déployé : LE compte, quand plusieurs tiennent le même rôle sur l'opération. */
  matricule?: string;
  /** Incident sur lequel l'entité est engagée : ouvre aussi son canal. */
  incidentId?: string;
  /** `dark` : sur le panneau de la carte, texte clair sur fond sombre. */
  tone?: "light" | "dark";
  /** Sans titulaire, ne rien afficher plutôt qu'un « aucun » (hôpitaux civils). */
  hideIfNone?: boolean;
  className?: string;
  /**
   * Appelé une fois la bulle ouverte : une fiche affichée en MODALE se ferme
   * ici, sinon son voile recouvrirait la conversation qu'on vient d'ouvrir.
   */
  afterContact?: () => void;
  /** Le nom de l'entité, pour le titre de la fenêtre de désignation. */
  entityName?: string;
}

export function ResponsibleCard({ kind, entityId, role, matricule, incidentId, tone = "light", hideIfNone = false, className = "", afterContact, entityName }: ResponsibleCardProps) {
  const t = useDict();
  const m = useModules();
  const router = useRouter();
  const responsables = useArgos((s) => s.responsables);
  const online = useArgos((s) => s.rtOnline);
  const comCats = useArgos((s) => s.comCats);
  const sessionUser = useArgos((s) => s.sessionUser);
  const selectChannel = useArgos((s) => s.selectChannel);
  const setActive = useArgos((s) => s.rtSetActiveChannel);
  const startChatWith = useArgos((s) => s.startChatWith);
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [designer, setDesigner] = useState(false);
  const permissions = useArgos((s) => s.permissions);
  // Désigner le responsable d'une capacité (ADR 0035) : là où l'on peut modifier la fiche, hors carte sombre.
  const leadKind = (LEAD_KINDS as readonly string[]).includes(kind) ? (kind as LeadKind) : null;
  const peutDesigner = tone === "light" && !!leadKind && hasPermission(permissions, LEAD_UPDATE[leadKind]);

  // Un poste déployé se retrouve par (incident, rôle) ; une entité par (nature, identifiant).
  const r =
    kind === "incident"
      ? deployedOn(responsables, entityId).find((x) => (matricule ? x.matricule.toLowerCase() === matricule.toLowerCase() && x.role === role : x.role === role))
      : responsibleOf(responsables, kind, entityId);
  if (!r && hideIfNone && !peutDesigner) return null;

  const dark = tone === "dark";
  const kindLabel =
    kind === "incident"
      ? role
        ? m.roles[role]
        : ""
      : { unit: t.resp_kind_unit, hospital: t.resp_kind_hospital, field_hospital: t.resp_kind_field_hospital, shelter: t.resp_kind_shelter, morgue: t.resp_kind_morgue, equipment: t.resp_kind_equipment }[kind];
  const hasChannel = (id: string) => comCats.some((c) => c.chans.some((ch) => ch.id === id));
  const onIncident = incidentId ?? (kind === "incident" ? entityId : undefined);
  const incidentChannel = onIncident ? incidentChannelId(onIncident) : undefined;
  const isMe = !!r && !!sessionUser && r.matricule.toLowerCase() === sessionUser.matricule.toLowerCase();

  const goTo = (id: string) => {
    selectChannel(id);
    setActive(id);
    router.push(HREF.comms);
  };

  /** La conversation directe : ouverte (ou retrouvée) côté serveur, puis sa bulle, ici même. */
  const contact = async () => {
    if (!r || busy) return;
    setBusy(true);
    try {
      await startChatWith(r.matricule);
      afterContact?.();
    } catch (err: unknown) {
      showToast(tpl(t.toast_fail_why, { v: err instanceof Error ? err.message : String(err) }));
    } finally {
      setBusy(false);
    }
  };

  // En ligne SOUS le rôle qui tient la charge : un directeur connecté comme
  // chef de PC tactique n'est pas en ligne comme directeur.
  const en = !!r && isOnlineAs(online, r.matricule, r.role);
  const label = dark ? "text-white/60" : "text-fg-3";
  const strong = dark ? "text-white" : "text-fg";
  const muted = dark ? "text-white/70" : "text-fg-2";
  const frame = dark ? "border-white/12" : "border-line bg-surface-2";
  const enLigne = dark ? "text-emerald-400" : "text-emerald-700 dark:text-emerald-400";

  return (
    <div className={`flex flex-col gap-2.5 rounded-xl border p-3 ${frame} ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <div className={`text-[11px] font-semibold uppercase tracking-[0.08em] ${label}`}>{kindLabel}</div>
        {peutDesigner && (
          <button type="button" className="btn-discret -my-1 text-xs" onClick={() => setDesigner(true)}>
            {r ? m.console.lead.change : m.console.lead.edit}
          </button>
        )}
      </div>
      {designer && leadKind && <DesignateLeadModal kind={leadKind} entityId={entityId} entityName={entityName} onClose={() => setDesigner(false)} />}
      {!r ? (
        <div className={`text-[13px] ${muted}`}>{t.resp_none}</div>
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className={`text-sm font-semibold leading-snug [overflow-wrap:anywhere] ${strong}`}>{r.grade ? `${r.grade} ${r.nom}` : r.nom}</div>
              <div className={`truncate text-xs ${muted}`}>{titreOf(m, r.role, r.fonction)}</div>
            </div>
            {/* L'état se lit au point ET au mot : jamais à la couleur seule. */}
            <span className={`flex shrink-0 items-center gap-1.5 text-xs font-semibold ${en ? enLigne : muted}`}>
              <span className={`h-2 w-2 rounded-full ${en ? "bg-emerald-500" : dark ? "bg-white/40" : "bg-fg-3"}`} aria-hidden="true" />
              {en ? t.cm_online : t.cm_offline}
            </span>
          </div>
          {!isMe && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primaire text-xs" onClick={() => void contact()} disabled={busy}>
                <Icon path={UI_ICONS.hash} size={12} />
                {busy ? t.resp_opening : t.resp_contact}
              </button>
              {incidentChannel && hasChannel(incidentChannel) && (
                <button type="button" className="btn-secondaire text-xs" onClick={() => goTo(incidentChannel)}>
                  {t.resp_incident_channel}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
