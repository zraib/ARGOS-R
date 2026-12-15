"use client";

// ============================================================================
// IRIS — la fiche d'une victime : catégorie, parcours, gestes, historique
//
// La fiche est relue dans le magasin à chaque rendu : un geste fait sur un
// autre poste s'y voit aussitôt. Une fiche retirée ailleurs ferme la fenêtre.
// Les boutons sont ceux que le serveur acceptera : nouveau tri sur site ou en
// évacuation, passages d'étape permis, rien pour un décès constaté ni une
// victime partie.
// ============================================================================

import { useEffect, useId, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import {
  TRIAGE_LIMITS,
  canRetriage,
  knownDestinations,
  historyRows,
  nextStages,
  pointName,
  retriageColors,
  type TriageColor,
  type TriageEvent,
  type TriageStage,
} from "@/lib/triage";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { Category } from "./Category";
import { ColorPicker } from "./ColorPicker";
import { failureText } from "./failure";
import { STAGE_TONE } from "./tones";

type Mode = { kind: "view" } | { kind: "retriage" } | { kind: "move"; to: TriageStage } | { kind: "remove" };

export function VictimModal({ id, onClose }: { id: string; onClose: () => void }) {
  const m = useModules();
  const c = m.conduite.triage;
  const fmt = useFormat();
  const uid = useId();
  const board = useArgos((s) => s.triageBoard);
  const retriage = useArgos((s) => s.retriageVictim);
  const move = useArgos((s) => s.moveTriageVictim);
  const remove = useArgos((s) => s.deleteTriageVictim);
  const showToast = useArgos((s) => s.showToast);
  const v = board?.victims.find((x) => x.id === id) ?? null;
  const [mode, setMode] = useState<Mode>({ kind: "view" });
  const [color, setColor] = useState<TriageColor | null>(null);
  const [note, setNote] = useState("");
  const [destination, setDestination] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  // Retirée sur un autre poste : plus rien à montrer.
  useEffect(() => {
    if (board && !v && !busy) onClose();
  }, [board, v, busy, onClose]);

  if (!v || !board) return null;
  const passages = nextStages(v);
  const destinations = knownDestinations(board.victims);

  /** Joue un geste ; en cas d'échec, la raison s'affiche dans la fenêtre. */
  const jouer = async (geste: () => Promise<{ ok: true } | { ok: false; reason: Parameters<typeof failureText>[0] }>, toast: string) => {
    if (busy) return false;
    setBusy(true);
    setErreur(null);
    const r = await geste();
    setBusy(false);
    if (!r.ok) {
      setErreur(failureText(r.reason, c));
      return false;
    }
    showToast(toast);
    return true;
  };

  const ouvrirRetri = () => {
    setColor(v.color);
    setNote(v.note);
    setErreur(null);
    setMode({ kind: "retriage" });
  };

  const ouvrirPassage = (to: TriageStage) => {
    setDestination(to === "hospital" ? v.destination : "");
    setErreur(null);
    setMode({ kind: "move", to });
  };

  const annuler = () => {
    setErreur(null);
    setMode({ kind: "view" });
  };

  const retrier = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (color === null) return;
    if (await jouer(() => retriage(v.id, { color, note: note.trim() }), c.retriaged)) setMode({ kind: "view" });
  };

  const passer = async (ev: { preventDefault: () => void }, to: TriageStage) => {
    ev.preventDefault();
    const d = destination.trim();
    if (to === "evacuating" && !d) return;
    const body = to === "evacuating" || to === "hospital" ? { stage: to, ...(d ? { destination: d } : {}) } : { stage: to };
    if (await jouer(() => move(v.id, body), c.moved[to])) setMode({ kind: "view" });
  };

  const retirer = async () => {
    if (await jouer(() => remove(v.id), c.removed)) onClose();
  };

  const final = v.stage === "hospital" ? c.final_hospital : v.stage === "released" ? c.final_released : null;

  return (
    <Modal open title={v.tag} onClose={busy ? () => {} : onClose} size="md">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Category color={v.color} />
          <Pill tone={STAGE_TONE[v.stage]} label={c.stages[v.stage]} />
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Champ label={c.point_label} value={pointName(board.points, v.pointId)} />
          <Champ label={c.col_triaged} value={fmt.dayTime(v.triagedAt)} mono />
          {v.destination && <Champ label={c.destination_label} value={v.destination} />}
        </dl>
        {v.note && <p dir="auto" className="whitespace-pre-line break-words text-sm leading-relaxed text-fg [text-align:match-parent]">{v.note}</p>}

        {mode.kind === "retriage" && (
          <form className="flex flex-col gap-3 rounded-lg border border-line p-3" onSubmit={(e) => void retrier(e)} noValidate>
            <div>
              <p aria-hidden className={LABEL}>{c.color_label}</p>
              <ColorPicker label={c.color_label} colors={retriageColors(v)} value={color} onChange={setColor} />
              <p className={HINT}>{v.stage === "evacuating" ? c.retriage_no_black : c.retriage_hint}</p>
            </div>
            <div>
              <label htmlFor={`${uid}-note`} className={LABEL}>{c.note_label}</label>
              <textarea
                id={`${uid}-note`}
                dir="auto"
                rows={2}
                className={`${FIELD} resize-y`}
                value={note}
                maxLength={TRIAGE_LIMITS.note}
                placeholder={c.note_ph}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            {erreur && <FieldError>{erreur}</FieldError>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={annuler} disabled={busy}>
                {c.cancel}
              </button>
              <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={busy || color === null} aria-busy={busy}>
                <Icon path={UI_ICONS.check} size={14} />
                {c.submit_retriage}
              </button>
            </div>
          </form>
        )}

        {mode.kind === "move" && (
          <form className="flex flex-col gap-3 rounded-lg border border-line p-3" onSubmit={(e) => void passer(e, mode.to)} noValidate>
            <p className="text-sm font-semibold text-fg">{c.go[mode.to]}</p>
            {(mode.to === "evacuating" || mode.to === "hospital") && (
              <div>
                <label htmlFor={`${uid}-dest`} className={LABEL}>{c.destination_label}</label>
                <input
                  id={`${uid}-dest`}
                  dir="auto"
                  className={FIELD}
                  list={`${uid}-dests`}
                  value={destination}
                  maxLength={TRIAGE_LIMITS.destination}
                  placeholder={c.destination_ph}
                  onChange={(e) => setDestination(e.target.value)}
                  autoFocus
                />
                <datalist id={`${uid}-dests`}>
                  {destinations.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
                {mode.to === "hospital" && <p className={HINT}>{c.destination_hint}</p>}
              </div>
            )}
            {erreur && <FieldError>{erreur}</FieldError>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={annuler} disabled={busy}>
                {c.cancel}
              </button>
              <button
                type="submit"
                className="btn-primaire text-sm max-lg:min-h-[44px]"
                disabled={busy || (mode.to === "evacuating" && destination.trim() === "")}
                aria-busy={busy}
              >
                <Icon path={UI_ICONS.check} size={14} />
                {c.submit_move}
              </button>
            </div>
          </form>
        )}

        {mode.kind === "remove" && (
          <div role="alert" className="flex flex-col gap-3 rounded-lg border border-danger-500/40 p-3">
            <p className="text-sm leading-relaxed text-fg">{tpl(c.remove_confirm, { tag: v.tag })}</p>
            {erreur && <FieldError>{erreur}</FieldError>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={annuler} disabled={busy}>
                {c.cancel}
              </button>
              <button type="button" className="btn-danger text-sm max-lg:min-h-[44px]" onClick={() => void retirer()} disabled={busy} aria-busy={busy}>
                <Icon path={UI_ICONS.trash} size={14} />
                {c.remove_yes}
              </button>
            </div>
          </div>
        )}

        {mode.kind === "view" && (board.canUpdate || board.canDelete) && (
          <div className="flex flex-col gap-3 border-t border-line pt-4">
            {board.canUpdate && (
              <>
                {final ? (
                  <p className={`${HINT} mt-0`}>{final}</p>
                ) : (
                  v.color === "black" && <p className={`${HINT} mt-0`}>{c.black_hint}</p>
                )}
                {(canRetriage(v) || passages.length > 0) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {passages.map((to, i) => (
                      <button
                        key={to}
                        type="button"
                        className={`${i === 0 ? "btn-primaire" : "btn-secondaire"} text-sm max-lg:min-h-[44px]`}
                        onClick={() => ouvrirPassage(to)}
                        disabled={busy}
                      >
                        {c.go[to]}
                      </button>
                    ))}
                    {canRetriage(v) && (
                      <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={ouvrirRetri} disabled={busy}>
                        <Icon path={UI_ICONS.edit} size={14} />
                        {c.retriage}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
            {erreur && <FieldError>{erreur}</FieldError>}
            {board.canDelete && (
              <div>
                <button
                  type="button"
                  className="btn-discret text-sm text-red-700 dark:text-danger-400 max-lg:min-h-[44px]"
                  onClick={() => { setErreur(null); setMode({ kind: "remove" }); }}
                  disabled={busy}
                >
                  <Icon path={UI_ICONS.trash} size={14} />
                  {c.remove}
                </button>
              </div>
            )}
          </div>
        )}

        <section aria-labelledby={`${uid}-history`} className="flex flex-col gap-2">
          <h3 id={`${uid}-history`} className="surtitre">{c.history}</h3>
          <ol className="flex flex-col">
            {historyRows(v).map(({ e, confirmed }, i) => (
              <li key={`${e.at}-${e.kind}-${i}`} className="border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
                <Event e={e} confirmed={confirmed} point={pointName(board.points, v.pointId)} />
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Modal>
  );
}

function Champ({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="surtitre">{label}</dt>
      <dd className={`mt-0.5 break-words text-sm text-fg ${mono ? "font-mono tabular-nums" : ""}`}><bdi>{value}</bdi></dd>
    </div>
  );
}

/**
 * Un geste de l'historique : ce qui s'est passé, qui, quand. Un nouveau tri
 * qui garde la catégorie d'avant se lit « confirmé ».
 */
function Event({ e, confirmed, point }: { e: TriageEvent; confirmed: boolean; point: string }) {
  const c = useModules().conduite.triage;
  const fmt = useFormat();
  const nom = (col: TriageColor | undefined) => (col ? `${c.names[col]} (${c.meanings[col]})` : "—");
  let quoi: string;
  if (e.kind === "tagged") quoi = `${tpl(c.ev_tagged, { color: nom(e.color) })} · ${point}`;
  else if (e.kind === "retriaged") quoi = tpl(confirmed ? c.ev_confirmed : c.ev_retriaged, { color: nom(e.color) });
  else if (e.stage === "evacuating") quoi = tpl(c.ev_evacuating, { destination: e.destination ?? "—" });
  else if (e.stage === "hospital") quoi = tpl(c.ev_hospital, { destination: e.destination ?? "—" });
  else if (e.stage === "released") quoi = c.ev_released;
  else quoi = c.ev_site;
  const fort = e.kind !== "moved" && e.color === "red";
  return (
    <div className="flex flex-col gap-0.5">
      <p dir="auto" className={`text-sm leading-snug text-fg [text-align:match-parent] ${fort ? "font-semibold" : ""}`}>
        {quoi}
      </p>
      <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">{tpl(c.by_at, { name: e.byName || e.by, when: fmt.dayTime(e.at) })}</p>
    </div>
  );
}
