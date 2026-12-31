"use client";

// ============================================================================
// IRIS — demander un moyen au nom de son entité (ADR 0043)
//
// Le responsable choisit ce qui manque parmi ce que son type d'entité demande
// le plus souvent, précise en une phrase, dit l'urgence et l'opération. La
// demande va d'elle-même au premier poste qui peut y répondre : l'hôpital de
// rattachement, le PC tactique ou le PC opérationnel (ADR 0045).
// ============================================================================

import { useId, useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { UI_ICONS } from "@/lib/icons";
import { Pill } from "@/components/ui/Pill";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary, Stepper } from "@/components/console";
import { useQuantity } from "@/components/field-hospitals/useFieldStock";
import { SignalButton } from "@/components/command/SignalButton";
import { URGENCIES, firstLevel, type Urgency } from "@/lib/data/dispatch";
import { REQUESTS_OF, REQUEST_KIND, REQUEST_LABEL_MAX, defaultIncident, requestLabel, type PosteKind, type RequestKey } from "@/lib/poste";
import { tpl } from "@/lib/i18n/format";
import { FAMILY_REQUEST, STOCK_MAX, suggested, type StockItem } from "@/lib/stock";
import { URGENCY_SIGNAL, URGENCY_TONE } from "@/components/demandes/tones";

export function RequestModal({
  kind,
  name,
  served,
  supply,
  onClose,
  onSent,
}: {
  kind: PosteKind;
  name: string;
  served: readonly string[];
  /** L'article du stock qui manque (ADR 0056) : la demande le nomme, et son arrivée la refermera. */
  supply?: StockItem;
  onClose: () => void;
  onSent: () => void;
}) {
  const p = useModules().poste;
  const d = useModules().demandes;
  const uid = useId();
  const incidents = useArgos((s) => s.incidents);
  const mine = useArgos((s) => s.myRequests);
  const ask = useArgos((s) => s.askRequest);
  const showToast = useArgos((s) => s.showToast);
  const open = useMemo(() => incidents.filter((i) => !i.archived && i.st !== "closed"), [incidents]);

  const quantity = useQuantity();
  const st = useModules().stock.request;
  const [what, setWhat] = useState<RequestKey | "">(supply ? FAMILY_REQUEST[supply.family] : "");
  const [qty, setQty] = useState(supply ? suggested(supply) : 0);
  const [detail, setDetail] = useState("");
  const [urgency, setUrgency] = useState<Urgency>(supply?.level === "out" ? "urgent" : "high");
  const [incidentId, setIncidentId] = useState(() => defaultIncident(open, served));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const label = supply
    ? tpl(detail.trim() ? st.label_with : st.label, { name: supply.name, n: quantity(supply.unit, qty), detail: detail.trim().replace(/\s+/g, " ") }).slice(0, REQUEST_LABEL_MAX)
    : what
      ? requestLabel(what, p.rq_kinds[what].t, detail, p.rq_label_with)
      : "";
  const said = what !== "other" || detail.trim().length > 0;
  const incident = open.find((i) => i.id === incidentId);

  const send = async () => {
    if (!what || !incident) return;
    setBusy(true);
    setError(null);
    const res = await ask({ kind: REQUEST_KIND[what], urgency, label, incidentId, ...(supply ? { supply: { itemId: supply.id, qty } } : {}) });
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? p.err[res.reason]);
      return;
    }
    showToast(p.rq_sent_toast);
    onClose();
    onSent();
  };

  return (
    <ComposerModal
      title={supply ? st.title : p.rq_title}
      eyebrow={p.rq_eyebrow.replace("{name}", name)}
      onClose={onClose}
      onSubmit={() => void send()}
      submitLabel={p.rq_send}
      submitIcon={UI_ICONS.send}
      busy={busy}
      error={error}
      checks={[
        ...(supply ? [] : [{ key: "what", label: p.rq_check_what, ok: what !== "" }]),
        ...(what === "other" ? [{ key: "detail", label: p.rq_check_detail, ok: said }] : []),
        { key: "incident", label: p.rq_check_incident, ok: !!incident },
      ]}
      preview={
        <ComposerSummary
          title={label || "—"}
          marks={<Pill tone={URGENCY_TONE[urgency]} label={d.urgency[urgency]} size="sm" />}
          facts={[
            ...(mine && incident ? [{ label: p.rq_to, value: mine.hospital?.name ?? d.level[firstLevel("entity", mine.to, incident)] }] : []),
            { label: p.rq_incident, value: <span dir="auto">{incident ? incident.titre : "—"}</span> },
          ]}
        />
      }
    >
      {supply ? (
        <ComposerStep index={1} title={st.step} hint={supply.low > 0 ? st.step_hint : undefined} done>
          <Stepper label={`${supply.name} · ${st.qty}`} value={qty} min={1} max={STOCK_MAX.qty} onChange={setQty} />
        </ComposerStep>
      ) : (
        <ComposerStep index={1} title={p.rq_step_what} hint={p.rq_step_what_hint} done={what !== ""}>
          <ChoiceTiles<RequestKey>
            label={p.rq_step_what}
            hideLabel
            compact
            columns="grid-cols-1 sm:grid-cols-2"
            value={what}
            onChange={(v) => {
              setWhat(v);
              setError(null);
            }}
            tiles={REQUESTS_OF[kind].map((k) => ({ value: k, title: p.rq_kinds[k].t, sub: p.rq_kinds[k].s }))}
          />
        </ComposerStep>
      )}
      <ComposerStep index={2} title={p.rq_step_detail} hint={p.rq_step_detail_hint} done={said && detail.trim().length > 0}>
        <div>
          <label htmlFor={`${uid}-detail`} className={COMPOSE_LABEL}>{what === "other" ? p.rq_detail_required : p.rq_detail}</label>
          <textarea id={`${uid}-detail`} dir="auto" rows={2} className={`${COMPOSE_INPUT} resize-y`} maxLength={REQUEST_LABEL_MAX} placeholder={p.rq_detail_ph} value={detail} onChange={(e) => setDetail(e.target.value)} />
        </div>
      </ComposerStep>
      <ComposerStep index={3} last title={p.rq_step_when} done={!!incident}>
        <ChoiceTiles<Urgency>
          label={p.rq_urgency}
          compact
          columns="grid-cols-1 sm:grid-cols-3"
          value={urgency}
          onChange={setUrgency}
          tiles={URGENCIES.map((u) => ({ value: u, title: d.urgency[u], sub: d.urgency_hint[u], signal: URGENCY_SIGNAL[u] }))}
        />
        {open.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-xl border border-line bg-surface-2/50 p-3">
            <p className="text-[13px] leading-snug text-fg-2">{p.rq_incident_none}</p>
            <SignalButton onOpen={onClose} />
          </div>
        ) : (
          <div>
            <label htmlFor={`${uid}-inc`} className={COMPOSE_LABEL}>{p.rq_incident}</label>
            <select id={`${uid}-inc`} className={COMPOSE_INPUT} value={incidentId} onChange={(e) => setIncidentId(e.target.value)}>
              <option value="" disabled>—</option>
              {open.map((i) => (
                <option key={i.id} value={i.id}>{`${i.id} · ${i.titre}`}</option>
              ))}
            </select>
          </div>
        )}
      </ComposerStep>
    </ComposerModal>
  );
}
