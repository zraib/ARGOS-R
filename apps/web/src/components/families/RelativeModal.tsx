"use client";

// ============================================================================
// IRIS — une famille appelle : qui elle cherche, qui elle est, où la rappeler
//
// Pendant qu'elle parle, l'aperçu montre ce que les registres trouvent déjà
// pour le nom écrit. La même fenêtre corrige la demande.
// ============================================================================

import { useEffect, useRef, useState } from "react";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { TraceBody } from "@/components/families/trace";
import { useFamilyGesture } from "@/components/families/useFamilyGesture";
import { api } from "@/lib/api";
import { callable, FAMILY_LIMITS, soughtName, type RelativeRequest, type RelativesBoard, type TraceHit } from "@/lib/families";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";

/** Le temps de finir un mot avant de chercher. */
const PAUSE_MS = 350;
const SHOWN = 4;

type Sought = RelativeRequest["sought"];

/** Ce que les registres trouvent pendant la saisie ; `null` tant qu'aucun nom n'est écrit. */
function useLiveSearch(sought: Sought): TraceHit[] | null {
  const [hits, setHits] = useState<TraceHit[] | null>(null);
  const turn = useRef(0);
  const key = sought.lastName ? JSON.stringify([sought.lastName, sought.firstName, sought.sex, sought.age]) : "";
  const latest = useRef(sought);
  latest.current = sought;
  useEffect(() => {
    const mine = ++turn.current;
    if (!key) {
      setHits(null);
      return;
    }
    const timer = setTimeout(async () => {
      const res = await api.searchRelatives(latest.current).catch(() => null);
      if (mine === turn.current && res?.data) setHits(res.data);
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [key]);
  return hits;
}

export function RelativeModal({ request, opensFor, proposed, onClose, onSaved }: { request?: RelativeRequest; opensFor: readonly string[]; /** L'opération proposée d'abord. */ proposed?: string; onClose: () => void; onSaved: (board: RelativesBoard) => void }) {
  const m = useModules();
  const f = m.familles;
  const r = f.request;
  const optional = m.console.compose.optional;
  const incidents = useArgos((s) => s.incidents);
  const { busy, error, play } = useFamilyGesture();
  const was = request?.sought;
  const [lastName, setLastName] = useState(was?.lastName ?? "");
  const [firstName, setFirstName] = useState(was?.firstName ?? "");
  const [sex, setSex] = useState<"m" | "f" | "">(was?.sex ?? "");
  const [age, setAge] = useState(was?.age === undefined ? "" : String(was.age));
  const [lastSeen, setLastSeen] = useState(was?.lastSeen ?? "");
  const [marks, setMarks] = useState(was?.marks ?? "");
  const [caller, setCaller] = useState(request?.caller.name ?? "");
  const [phone, setPhone] = useState(request?.caller.phone ?? "");
  const [link, setLink] = useState(request?.caller.link ?? "");
  const [incidentId, setIncidentId] = useState(request?.incidentId ?? opensFor.find((id) => id === proposed) ?? opensFor[0] ?? "");

  const years = /^\d{1,3}$/.test(age.trim()) && Number(age) <= 120 ? Number(age) : undefined;
  const sought: Sought = {
    lastName: lastName.trim(),
    ...(firstName.trim() ? { firstName: firstName.trim() } : {}),
    ...(sex ? { sex } : {}),
    ...(years === undefined ? {} : { age: years }),
    ...(lastSeen.trim() ? { lastSeen: lastSeen.trim() } : {}),
    ...(marks.trim() ? { marks: marks.trim() } : {}),
  };
  const callerNow = { name: caller.trim(), phone: phone.trim(), ...(link.trim() ? { link: link.trim() } : {}) };
  const hits = useLiveSearch(sought);
  const canonical = (s: Sought, c: RelativeRequest["caller"]) => [s.lastName, s.firstName, s.sex, s.age, s.lastSeen, s.marks, c.name, c.phone, c.link].map((x) => x ?? "").join("\n");
  const changed = !request || canonical(sought, callerNow) !== canonical(request.sought, request.caller);
  const personDone = !!sought.lastName;
  const callerDone = !!callerNow.name && callable(callerNow.phone);

  const submit = async () => {
    const data = await play(
      () => (request ? api.reviseRelative(request.id, { sought, caller: callerNow }) : api.askRelative({ incidentId, sought, caller: callerNow })),
      request ? r.saved : r.asked,
    );
    if (data) onSaved(data);
  };

  const champ = (label: string, value: string, set: (v: string) => void, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block min-w-0">
      <span className={COMPOSE_LABEL}>{label}</span>
      <input dir="auto" autoComplete="off" className={COMPOSE_INPUT} maxLength={FAMILY_LIMITS.nameChars} value={value} onChange={(e) => set(e.target.value)} {...extra} />
    </label>
  );

  return (
    <ComposerModal
      size="2xl"
      title={request ? r.edit : r.new}
      eyebrow={tpl(r.eyebrow, { name: request?.incidentId ?? incidentId })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={request ? r.submit_edit : r.submit}
      submitIcon={request ? UI_ICONS.check : UI_ICONS.search}
      busy={busy}
      error={error}
      checks={[
        { key: "last", label: r.check_last, ok: personDone },
        { key: "caller", label: r.check_caller, ok: !!callerNow.name },
        { key: "phone", label: r.check_phone, ok: callable(callerNow.phone) },
        ...(request ? [{ key: "change", label: r.check_change, ok: changed }] : []),
      ]}
      previewHint={r.already_hint}
      preview={
        <>
          <ComposerSummary code={request?.id} title={personDone ? soughtName(sought) : "—"} />
          <div aria-live="polite">
            <p className="surtitre">{r.already}</p>
            {hits === null ? (
              <p className="mt-1.5 text-xs text-fg-3">{r.already_type}</p>
            ) : hits.length === 0 ? (
              <p className="mt-1.5 text-xs leading-relaxed text-fg-2">{r.already_none}</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-2">
                {hits.slice(0, SHOWN).map((h) => (
                  <li key={h.key} className="rounded-lg border border-line bg-surface p-2.5">
                    <TraceBody trace={h} closeness={h.closeness} compact />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      }
    >
      <ComposerStep index={1} title={r.step_sought} hint={r.step_sought_hint} done={personDone}>
        <div className="grid gap-4 sm:grid-cols-2">
          {champ(r.last, lastName, setLastName)}
          {champ(r.first, firstName, setFirstName)}
        </div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
          <ChoiceTiles
            label={r.sex}
            compact
            columns="grid-cols-3"
            value={sex || "unknown"}
            onChange={(v: "m" | "f" | "unknown") => setSex(v === "unknown" ? "" : v)}
            tiles={[
              { value: "m", title: r.m },
              { value: "f", title: r.f },
              { value: "unknown", title: f.detail.unknown },
            ]}
          />
          {champ(r.age, age, (v) => setAge(v.replace(/\D/g, "").slice(0, 3)), { inputMode: "numeric" })}
        </div>
      </ComposerStep>
      <ComposerStep index={2} title={r.step_clues} optional={optional} done={!!sought.lastSeen || !!sought.marks}>
        {champ(r.seen, lastSeen, setLastSeen, { placeholder: r.seen_ph, maxLength: FAMILY_LIMITS.noteChars })}
        {champ(r.marks, marks, setMarks, { placeholder: r.marks_ph, maxLength: FAMILY_LIMITS.noteChars })}
      </ComposerStep>
      <ComposerStep index={3} title={r.step_caller} hint={r.step_caller_hint} done={callerDone} last={!!request || opensFor.length < 2}>
        <div className="grid gap-4 sm:grid-cols-2">
          {champ(r.caller, caller, setCaller)}
          {champ(r.phone, phone, setPhone, { type: "tel", inputMode: "tel", dir: "ltr", maxLength: FAMILY_LIMITS.phoneChars })}
        </div>
        {champ(`${r.link} (${optional})`, link, setLink, { placeholder: r.link_ph })}
      </ComposerStep>
      {!request && opensFor.length > 1 && (
        <ComposerStep index={4} last title={r.step_incident} done={!!incidentId}>
          <ChoiceTiles
            label={r.step_incident}
            hideLabel
            compact
            columns="sm:grid-cols-2"
            value={incidentId}
            onChange={setIncidentId}
            tiles={opensFor.map((id) => ({ value: id, title: incidents.find((i) => i.id === id)?.titre ?? id, sub: id }))}
          />
        </ComposerStep>
      )}
    </ComposerModal>
  );
}
