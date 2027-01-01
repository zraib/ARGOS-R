"use client";

// ============================================================================
// IRIS — inscrire un besoin dans la file du répartiteur
//
// On dit à qui l'on demande (le PC FAR pour un moyen militaire, le PC
// opérationnel pour un moyen civil), pour quelle opération, ce qu'il faut et
// avec quelle urgence. Le besoin est placé au point de l'opération ; l'auteur
// et l'heure sont ceux du serveur, qui prévient aussitôt celui à qui l'on
// demande. Inscrit, il est choisi sur le bureau : les unités se classent pour lui.
// ============================================================================

import { useMemo, useState } from "react";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT, COMPOSE_LABEL, SIDE_ICONS, SideMark } from "@/components/console";
import { Pill } from "@/components/ui/Pill";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { NEED_KINDS, NEED_LIMITS, URGENCIES, firstLevel, type QueueKind, type Urgency } from "@/lib/data/dispatch";
import { URGENCY_SIGNAL, URGENCY_TONE } from "@/components/demandes/tones";
import { sideOfRole, type Side } from "@/lib/sides";
import { failureText } from "./failure";

const KIND_ICON: Record<QueueKind, string> = { evac: UI_ICONS.truck, medical: NAV_ICONS.hospitals, unit: NAV_ICONS.res, logistics: NAV_ICONS.dis, shelter: NAV_ICONS.shelters };

export function NewNeedModal({
  open,
  onClose,
  onCreated,
  defaultIncident,
  draft,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (id: string, incidentId: string) => void;
  /** L'opération choisie sur le bureau, proposée d'abord. */
  defaultIncident: string;
  /** Ce que l'écran d'où l'on vient sait déjà du besoin. */
  draft?: { kind: QueueKind; to: Side; label: string };
}) {
  const m = useModules();
  const c = m.conduite.dispatch;
  const r = m.moyens.request;
  const d = m.demandes;
  const role = useArgos((s) => s.role);
  const incidents = useArgos((s) => s.incidents);
  const createNeed = useArgos((s) => s.createNeed);
  const showToast = useArgos((s) => s.showToast);
  const enCours = useMemo(() => incidents.filter((i) => i.st !== "closed"), [incidents]);
  // Un besoin va d'abord à ceux qui affectent les moyens militaires ; un militaire peut aussi demander un moyen civil.
  const [to, setTo] = useState<Side>(draft?.to ?? "military");
  const [incidentId, setIncidentId] = useState("");
  const [kind, setKind] = useState<QueueKind>(draft?.kind ?? "logistics");
  const [urgency, setUrgency] = useState<Urgency>("high");
  const [label, setLabel] = useState(draft?.label ?? "");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // L'opération choisie, sinon celle du bureau, sinon la seule en cours.
  const incident =
    incidentId || (enCours.some((i) => i.id === defaultIncident) ? defaultIncident : enCours.length === 1 ? enCours[0].id : "");
  const chosen = enCours.find((i) => i.id === incident);
  const level = firstLevel("command", to, chosen);
  const texte = label.trim();
  const demandeur = sideOfRole(role);

  const fermer = () => {
    setErreur(null);
    onClose();
  };

  const inscrire = async () => {
    setBusy(true);
    setErreur(null);
    const res = await createNeed({ kind, urgency, label: texte, incidentId: incident, to });
    setBusy(false);
    if (!res.ok) {
      setErreur(failureText(res.reason, c));
      return;
    }
    setLabel("");
    setIncidentId("");
    showToast(tpl(c.need_created, { id: res.id ?? "" }));
    onClose();
    if (res.id) onCreated(res.id, incident);
  };

  return (
    <ComposerModal
      open={open}
      title={c.new_need_title}
      eyebrow={c.need_eyebrow}
      onClose={fermer}
      onSubmit={() => void inscrire()}
      submitLabel={c.submit_need}
      busy={busy}
      error={erreur}
      checks={[
        { key: "incident", label: c.check_incident, ok: incident !== "" },
        { key: "label", label: c.check_label, ok: texte.length > 0 && texte.length <= NEED_LIMITS.label },
      ]}
      preview={
        <ComposerSummary
          title={texte || c.need_untitled}
          marks={
            <>
              <Pill tone={URGENCY_TONE[urgency]} label={d.urgency[urgency]} />
              <SideMark side={to} />
            </>
          }
          facts={[
            { label: r.to_fact, value: d.level[level] },
            { label: c.need_kind, value: d.kind[kind] },
            { label: c.need_incident, value: incident || "—" },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={r.to} done>
        <ChoiceTiles
          label={r.to}
          hideLabel
          columns="grid-cols-1 sm:grid-cols-2"
          tiles={[
            { value: "military", icon: SIDE_ICONS.military, title: d.level[firstLevel("command", "military", chosen)], sub: r.to_military_sub },
            { value: "civil", icon: SIDE_ICONS.civil, title: d.level.pco, sub: demandeur === "civil" ? r.to_civil_own_sub : r.to_civil_sub },
          ]}
          value={to}
          onChange={setTo}
        />
      </ComposerStep>
      <ComposerStep index={2} title={c.need_incident} hint={c.need_point_hint} done={incident !== ""}>
        {enCours.length === 0 ? (
          <p className="text-sm text-fg-2">{c.need_no_incident}</p>
        ) : (
          <select aria-label={c.need_incident} className={COMPOSE_INPUT} value={incident} onChange={(e) => setIncidentId(e.target.value)}>
            {incident === "" && <option value="" disabled>—</option>}
            {enCours.map((i) => (
              <option key={i.id} value={i.id}>{`${i.id} · ${i.titre}`}</option>
            ))}
          </select>
        )}
      </ComposerStep>
      <ComposerStep index={3} last title={c.need_what} hint={c.need_what_hint} done={texte.length > 0}>
        <label className="block">
          <span className={COMPOSE_LABEL}>{c.need_label}</span>
          <input dir="auto" className={COMPOSE_INPUT} value={label} maxLength={NEED_LIMITS.label} placeholder={c.need_label_ph} onChange={(e) => setLabel(e.target.value)} />
        </label>
        <ChoiceTiles
          label={c.need_kind}
          columns="grid-cols-1 sm:grid-cols-2"
          tiles={NEED_KINDS.map((v) => ({ value: v, icon: KIND_ICON[v], title: d.kind[v], sub: d.kind_sub[v] }))}
          value={kind}
          onChange={setKind}
        />
        <ChoiceTiles
          label={c.need_urgency}
          compact
          columns="grid-cols-1 sm:grid-cols-3"
          tiles={URGENCIES.map((u) => ({ value: u, title: d.urgency[u], sub: d.urgency_hint[u], signal: URGENCY_SIGNAL[u] }))}
          value={urgency}
          onChange={setUrgency}
        />
      </ComposerStep>
    </ComposerModal>
  );
}
