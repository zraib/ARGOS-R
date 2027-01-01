"use client";

// ============================================================================
// IRIS — la fiche d'une victime : son parcours, son lit, ses gestes, son
// historique
//
// La fiche est relue dans le magasin à chaque rendu : un geste fait sur un
// autre poste s'y voit aussitôt ; retirée ailleurs, la fenêtre se ferme. Les
// boutons sont ceux que le serveur a rendus avec elle (`gestures`) ; le geste
// attendu vient en premier.
// ============================================================================

import { useEffect, useId, useState } from "react";
import { FactList, SideMark } from "@/components/console";
import { DeathModal } from "@/components/morgue/DeathModal";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Pill } from "@/components/ui/Pill";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import { useHiddenName } from "@/lib/useHiddenName";
import { BED_LATE_MIN, bedWaitMin, historyRows, type TriageColor, type TriageEvent, type TriageGesture, type TriageMove, type TriageVictim } from "@/lib/triage";
import { useNow } from "@/components/incidents/useNow";
import { BedModal } from "./BedModal";
import { Category } from "./Category";
import { EndModal } from "./EndModal";
import { RefuseBedModal } from "./RefuseBedModal";
import { RetriageModal } from "./RetriageModal";
import { STAGE_TONE } from "./tones";
import { useTriageGesture } from "./useTriageGesture";
import { useSpecialtyLabel } from "./VictimFields";
import { VictimPath } from "./VictimPath";

/** Du geste attendu au moins courant. */
const ORDER: readonly TriageGesture[] = ["answer_bed", "arrive", "depart", "admit", "ask_bed", "retriage", "return", "cancel_bed", "release", "entrust"];

type Dialog = "retriage" | "entrust" | "bed" | "refuse" | "release" | "remove";

export function VictimModal({ id, onClose }: { id: string; onClose: () => void }) {
  const m = useModules();
  const c = m.conduite.triage;
  const e = m.evacuation;
  const d = m.deces;
  const f = useFormat();
  const hidden = useHiddenName();
  const uid = useId();
  const board = useArgos((s) => s.triageBoard);
  const move = useArgos((s) => s.moveTriageVictim);
  const answer = useArgos((s) => s.answerBed);
  const cancelBed = useArgos((s) => s.cancelBed);
  const { busy, error, play } = useTriageGesture();
  const specialtyLabel = useSpecialtyLabel();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const v = board?.victims.find((x) => x.id === id) ?? null;

  useEffect(() => {
    if (board && !v && !busy) onClose();
  }, [board, v, busy, onClose]);

  if (!v || !board) return null;
  const words = { tag: v.tag };
  const go = (step: Exclude<TriageMove, "release">) => void play(() => move(v.id, step), tpl(e.moved[step], words));

  const dead = v.color === "black";
  const buttons: Record<TriageGesture, { label: string; onClick: () => void }[]> = {
    answer_bed: [
      { label: e.reserve, onClick: () => void play(() => answer(v.id, { accept: true }), tpl(e.accepted_done, words)) },
      { label: e.refuse, onClick: () => setDialog("refuse") },
    ],
    arrive: [{ label: e.go.arrive, onClick: () => go("arrive") }],
    depart: [{ label: e.go.depart, onClick: () => go("depart") }],
    admit: [{ label: e.go.admit, onClick: () => go("admit") }],
    ask_bed: [{ label: v.bed || v.refusals?.length ? e.ask_other : e.ask, onClick: () => setDialog("bed") }],
    retriage: [{ label: c.retriage, onClick: () => setDialog("retriage") }],
    return: [{ label: e.go.return, onClick: () => go("return") }],
    cancel_bed: [{ label: v.bed?.state === "reserved" ? e.cancel_reserved : e.cancel_asked, onClick: () => void play(() => cancelBed(v.id), tpl(e.cancelled, words)) }],
    release: [{ label: e.go.release, onClick: () => setDialog("release") }],
    entrust: [{ label: dead ? d.entrust : d.declare_patient, onClick: () => setDialog("entrust") }],
  };
  // D'un mort, on attend d'abord qu'il aille à la morgue ; d'un blessé soigné, c'est le dernier geste.
  const order = dead ? (["entrust", ...ORDER.filter((g) => g !== "entrust")] as const) : ORDER;
  const gestures = order.filter((g) => v.gestures.includes(g)).flatMap((g) => buttons[g].map((b, i) => ({ ...b, key: `${g}-${i}` })));
  // La main est à l'établissement : aucun geste d'ici n'est celui qu'on attend.
  const waiting = v.bed?.state === "asked" && !v.gestures.includes("answer_bed");
  const final = v.stage === "morgue" ? tpl(d.final, { name: hidden(v.destination ?? "") }) : dead ? d.waits : v.stage === "released" ? c.final_released : v.stage === "hospital" && gestures.length === 0 ? c.final_hospital : null;

  return (
    <>
      <Modal open title={v.tag} onClose={busy ? () => {} : onClose} size="xl">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="flex min-w-0 flex-col gap-5">
            <div>
              <p className="surtitre">{e.file_eyebrow}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2">
                <Category color={v.color} />
                <Pill tone={STAGE_TONE[v.stage]} label={c.stages[v.stage]} />
                {v.military && <SideMark side="military" />}
              </div>
            </div>
            <VictimPath victim={v} />
            <BedCard victim={v} />
            {v.note && <p dir="auto" className="whitespace-pre-line break-words text-sm leading-relaxed text-fg [text-align:match-parent]">{v.note}</p>}

            {(gestures.length > 0 || final || board.canDelete) && (
              <div className="flex flex-col gap-3 border-t border-line pt-4">
                {final && <p className="text-xs text-fg-3">{final}</p>}
                {error && <p role="alert" className="text-[13px] font-medium text-red-700 dark:text-danger-400">{error}</p>}
                {(gestures.length > 0 || board.canDelete) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {gestures.map((g, i) => (
                      <button key={g.key} type="button" className={`${i === 0 && !waiting ? "btn-primaire" : "btn-secondaire"} text-sm max-lg:min-h-[44px]`} onClick={g.onClick} disabled={busy}>
                        {g.label}
                      </button>
                    ))}
                    {board.canDelete && (
                      <button type="button" className="btn-discret text-sm text-red-700 dark:text-danger-400 max-lg:min-h-[44px]" onClick={() => setDialog("remove")} disabled={busy}>
                        <Icon path={UI_ICONS.trash} size={14} />
                        {c.remove}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <aside className="flex min-w-0 flex-col gap-5 lg:border-s lg:border-line lg:ps-6">
            <FactList
              facts={[
                { label: c.point_label, value: <bdi>{v.pointName}</bdi> },
                ...(v.incidentId ? [{ label: e.serves.incident, value: <span dir="ltr">{v.incidentId}</span> }] : []),
                { label: c.col_triaged, value: f.dayTime(v.triagedAt) },
                ...(dead ? [] : [{ label: e.need, value: specialtyLabel(v.specialty) || e.specialty_none }]),
              ]}
            />
            <section aria-labelledby={`${uid}-history`} className="flex flex-col gap-2">
              <h3 id={`${uid}-history`} className="surtitre">{c.history}</h3>
              <ol className="flex flex-col">
                {historyRows(v).map(({ e: ev, confirmed }, i) => (
                  <li key={`${ev.at}-${ev.kind}-${i}`} className="border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
                    <Event e={ev} confirmed={confirmed} point={v.pointName} />
                  </li>
                ))}
              </ol>
            </section>
          </aside>
        </div>
      </Modal>
      {dialog === "retriage" && <RetriageModal victim={v} onClose={() => setDialog(null)} />}
      {dialog === "entrust" && <DeathModal victim={v} onClose={() => setDialog(null)} onDone={() => setDialog(null)} />}
      {dialog === "bed" && <BedModal victim={v} onClose={() => setDialog(null)} />}
      {dialog === "refuse" && <RefuseBedModal victim={v} onClose={() => setDialog(null)} />}
      {(dialog === "release" || dialog === "remove") && (
        <EndModal victim={v} gesture={dialog} onClose={() => setDialog(null)} onDone={() => (dialog === "remove" ? onClose() : setDialog(null))} />
      )}
    </>
  );
}

/** Le lit : ce qui est demandé, à qui, depuis quand ; et les refus déjà reçus. */
function BedCard({ victim: v }: { victim: TriageVictim }) {
  const e = useModules().evacuation;
  const hidden = useHiddenName();
  const f = useFormat();
  const now = useNow(30_000);
  if (v.color === "black" || v.stage === "released" || v.stage === "morgue" || (v.stage === "hospital" && !v.bed)) return null;
  const { bed } = v;
  const wait = bedWaitMin(v, now);
  const said = !bed
    ? e.bed_none
    : bed.state === "asked"
      ? tpl(e.bed_asked, { site: hidden(bed.nom), name: bed.byName, when: f.dayTime(bed.at) })
      : bed.answeredByName
        ? tpl(e.bed_reserved_by, { site: hidden(bed.nom), name: bed.answeredByName, when: f.dayTime(bed.answeredAt ?? bed.at) })
        : tpl(e.bed_reserved_auto, { site: hidden(bed.nom) });
  return (
    <section aria-label={e.bed_section} className="flex flex-col gap-2 rounded-xl border border-line bg-surface-2/60 p-3.5">
      <p dir="auto" className="text-[13px] leading-snug text-fg [text-align:match-parent]">{said}</p>
      {wait !== null && wait >= BED_LATE_MIN && <p className="text-xs font-semibold text-amber-800 dark:text-amber-400">{tpl(e.bed_wait, { n: f.n(wait) })}</p>}
      {v.refusals && v.refusals.length > 0 && (
        <div className="border-t border-line pt-2">
          <p className="surtitre">{e.refusals}</p>
          <ul className="mt-1 flex flex-col gap-0.5">
            {v.refusals.map((r) => (
              <li key={`${r.kind}-${r.nom}-${r.at}`} dir="auto" className="text-xs leading-snug text-fg-2 [text-align:match-parent]">
                {tpl(e.refusal, { site: r.nom, reason: r.reason })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Un geste de l'historique : ce qui s'est passé, qui, quand. Un nouveau tri qui garde la catégorie d'avant se lit « confirmé ». */
function Event({ e: ev, confirmed, point }: { e: TriageEvent; confirmed: boolean; point: string }) {
  const m = useModules();
  const c = m.conduite.triage;
  const words = m.evacuation.ev;
  const f = useFormat();
  const hidden = useHiddenName();
  const named = (col: TriageColor | undefined) => (col ? `${c.names[col]} (${c.meanings[col]})` : "—");
  const destination = ev.destination ? hidden(ev.destination) : "—";
  const what = (): string => {
    switch (ev.kind) {
      case "tagged":
        return `${tpl(c.ev_tagged, { color: named(ev.color) })} · ${point}`;
      case "retriaged":
        return tpl(confirmed ? c.ev_confirmed : c.ev_retriaged, { color: named(ev.color) });
      case "moved":
        if (ev.stage === "morgue") return tpl(m.deces.event, { destination });
        return ev.stage === "evacuating" ? tpl(c.ev_evacuating, { destination }) : ev.stage === "hospital" ? tpl(c.ev_hospital, { destination }) : ev.stage === "released" ? c.ev_released : c.ev_site;
      default:
        return tpl(words[ev.kind], { destination, reason: ev.reason ?? "" });
    }
  };
  return (
    <div className="flex flex-col gap-0.5">
      <p dir="auto" className="text-[13px] leading-snug text-fg [text-align:match-parent]">{what()}</p>
      <p dir="auto" className="text-xs text-fg-3 [text-align:match-parent]">{tpl(c.by_at, { name: ev.byName || ev.by, when: f.dayTime(ev.at) })}</p>
    </div>
  );
}
