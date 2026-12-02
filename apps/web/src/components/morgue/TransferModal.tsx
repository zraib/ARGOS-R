"use client";

import { useState, type FormEvent } from "react";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Modal } from "@/components/ui/Modal";
import { FIELD, FormError, LABEL } from "@/components/responsibility/Shared";
import { nearestSites } from "@/lib/morgue";
import { pickOrDefault } from "@/components/responsibility/formState";
import type { MorgueSite, MortuaryRecord } from "@/lib/types";

/** Le corps part vers un autre site — du plus proche au plus loin, avec ses places libres ; la réception se confirme là-bas. */
export function TransferModal({
  record, sites, records, onClose, onDone,
}: {
  record: MortuaryRecord;
  sites: readonly MorgueSite[];
  records: readonly MortuaryRecord[];
  onClose: () => void;
  onDone: () => void;
}) {
  const m = useModules();
  const showToast = useArgos((s) => s.showToast);
  const origine = sites.find((s) => s.id === record.mid);
  const choix = nearestSites(origine?.ll, sites, records, { region: origine?.region }).filter((x) => x.site.id !== record.mid);
  // Destination : le site choisi, sinon le mieux placé — la valeur affichée
  // et la valeur envoyée restent la même si la liste arrive après l'ouverture.
  const [choisi, setChoisi] = useState("");
  const toMid = pickOrDefault(choisi, choix.map((x) => x.site.id), choix[0]?.site.id);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!toMid) return;
    setBusy(true);
    try {
      const res = await api.transferBody(record.mid, record.id, { toMid, note: note.trim() || undefined });
      const code = res.response?.status;
      if (res.error || (code !== undefined && code >= 400)) {
        setError(code === 409 ? `${m.morgue.err_conflict} ${(res.error as { message?: string } | undefined)?.message ?? ""}` : m.morgue.err_denied);
        return;
      }
      showToast(m.morgue.transferred);
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} size="md" title={`${m.morgue.transfer_title} — ${record.reference}`}>
      <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
        <label className="block">
          <span className={LABEL}>{m.morgue.t_to}</span>
          <select className={FIELD} value={toMid} onChange={(e) => setChoisi(e.target.value)}>
            {choix.map(({ site, km, free }) => (
              <option key={site.id} value={site.id} disabled={free <= 0}>
                {site.nom} · {km !== null ? `${Math.round(km)} km · ` : ""}{free} {m.morgue.t_free}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={LABEL}>{m.morgue.t_note}</span>
          <input className={FIELD} placeholder={m.morgue.t_note_ph} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret cible-tactile text-sm" onClick={onClose}>{m.resp.cancel}</button>
          <button type="submit" className="btn-primaire cible-tactile text-sm" disabled={busy || !toMid}>
            {busy ? m.resp.saving : m.morgue.transfer}
          </button>
        </div>
      </form>
    </Modal>
  );
}
