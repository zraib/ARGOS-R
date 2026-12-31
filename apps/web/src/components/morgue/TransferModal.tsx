"use client";

import { useId, useState } from "react";
import { COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep } from "@/components/console";
import { BodySummary } from "@/components/morgue/BodySummary";
import { MorgueChoice } from "@/components/morgue/MorgueChoice";
import { pickOrDefault } from "@/components/responsibility/formState";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { destinations, levelOf, nearestSites } from "@/lib/morgue";
import { useArgos, useModules } from "@/lib/store";
import type { MorgueSite, MortuaryRecord } from "@/lib/types";

/** Le corps part vers une autre morgue, du plus proche au plus loin ; la réception se confirme là-bas. */
export function TransferModal({ record, sites, records, onClose, onDone }: { record: MortuaryRecord; sites: readonly MorgueSite[]; records: readonly MortuaryRecord[]; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const p = m.pertes.morgue;
  const uid = useId();
  const showToast = useArgos((s) => s.showToast);
  const from = sites.find((s) => s.id === record.mid);
  const choices = destinations(nearestSites(from?.ll, sites, records, { region: from?.region }), from);
  // La valeur affichée et la valeur envoyée restent la même si la liste arrive après l'ouverture.
  const [picked, setPicked] = useState("");
  const toMid = pickOrDefault(picked, choices.map((x) => x.site.id), choices[0]?.site.id);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await api.transferBody(record.mid, record.id, { toMid, note: note.trim() || undefined }).catch(() => null);
    setBusy(false);
    if (!res || res.error || !res.response.ok) {
      const message = (res?.error as { message?: unknown } | undefined)?.message;
      setError(res?.response?.status === 409 && typeof message === "string" ? message : m.morgue.err_denied);
      return;
    }
    showToast(m.morgue.transferred);
    onDone();
  };

  return (
    <ComposerModal
      title={m.morgue.transfer_title}
      eyebrow={tpl(p.transfer_eyebrow, { name: record.reference })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={m.morgue.transfer}
      submitIcon={UI_ICONS.truck}
      busy={busy}
      error={error}
      checks={[{ key: "site", label: p.check_site, ok: !!toMid }]}
      preview={
        <BodySummary
          record={record}
          facts={[
            { label: p.from, value: <span dir="auto">{from?.nom ?? record.mid}</span> },
            { label: p.to, value: <span dir="auto">{sites.find((s) => s.id === toMid)?.nom ?? "—"}</span> },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={p.step_where} hint={from && levelOf(from) === "mobile" ? p.step_where_mobile : p.step_where_hint} done={!!toMid}>
        <MorgueChoice choices={choices} value={toMid} onChange={setPicked} />
      </ComposerStep>
      <ComposerStep index={2} last title={p.step_note} optional={m.console.compose.optional} done={note.trim() !== ""}>
        <div>
          <label htmlFor={`${uid}-note`} className={COMPOSE_LABEL}>{m.morgue.t_note}</label>
          <input id={`${uid}-note`} dir="auto" maxLength={300} className={COMPOSE_INPUT} placeholder={m.morgue.t_note_ph} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}
