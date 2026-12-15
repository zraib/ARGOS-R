"use client";

// ============================================================================
// IRIS — main courante du plan ORSEC
//
// Les décisions s'y ajoutent et ne s'y modifient pas : l'auteur et l'heure sont
// ceux du serveur, jamais ceux que le poste prétendrait. Le déclenchement et la
// levée du plan s'y inscrivent d'eux-mêmes. Les entrées se lisent par jour, la
// plus récente en haut.
// ============================================================================

import { useId, useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { EmptyState } from "@/components/ui/EmptyState";
import { UI_ICONS } from "@/lib/icons";
import type { OrsecBoardView, OrsecEntry } from "@/lib/orsec";
import { FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { failureText } from "./failure";

/** Bornes du serveur (`ORSEC_LIMITS`). */
const MIN_CHARS = 3;
const MAX_CHARS = 1000;

/** Regroupe les entrées par jour local, dans l'ordre reçu (le plus récent d'abord). */
function parJour(entries: OrsecEntry[]): { jour: string; at: string; entries: OrsecEntry[] }[] {
  const groupes: { jour: string; at: string; entries: OrsecEntry[] }[] = [];
  for (const e of entries) {
    const d = new Date(e.at);
    const jour = Number.isNaN(d.getTime()) ? "?" : `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const dernier = groupes[groupes.length - 1];
    if (dernier && dernier.jour === jour) dernier.entries.push(e);
    else groupes.push({ jour, at: e.at, entries: [e] });
  }
  return groupes;
}

export function JournalPanel({ board, className }: { board: OrsecBoardView; className?: string }) {
  const m = useModules();
  const a = m.anticipation.orsec;
  const fmt = useFormat();
  const recordOrsecDecision = useArgos((s) => s.recordOrsecDecision);
  const showToast = useArgos((s) => s.showToast);
  const uid = useId();
  const [texte, setTexte] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const jours = useMemo(() => parJour(board.journal), [board.journal]);
  const longueur = texte.trim().length;

  const consigner = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (busy) return;
    if (longueur < MIN_CHARS) {
      setErreur(a.err_short);
      return;
    }
    setBusy(true);
    setErreur(null);
    const r = await recordOrsecDecision(texte.trim());
    setBusy(false);
    if (r.ok) {
      setTexte("");
      showToast(a.recorded);
    } else {
      setErreur(failureText(r.reason, a));
    }
  };

  return (
    <Panel title={a.journal} className={className}>
      <div className="flex flex-col gap-4">
        {board.canRecord && (
          <form onSubmit={(e) => void consigner(e)} className="flex flex-col gap-2 border-b border-line pb-4" noValidate>
            <label htmlFor={`${uid}-decision`} className={LABEL}>
              {a.journal_field}
            </label>
            <textarea
              id={`${uid}-decision`}
              rows={2}
              dir="auto"
              className="input-champ resize-y text-base leading-relaxed md:text-[13px]"
              placeholder={a.journal_ph}
              value={texte}
              maxLength={MAX_CHARS}
              aria-invalid={erreur ? true : undefined}
              aria-describedby={`${uid}-hint${erreur ? ` ${uid}-err` : ""}`}
              onChange={(e) => {
                setTexte(e.target.value);
                if (erreur) setErreur(null);
              }}
              onKeyDown={(e) => {
                // Ctrl/⌘ + Entrée consigne sans quitter le clavier.
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void consigner(e);
              }}
            />
            {erreur && <FieldError id={`${uid}-err`}>{erreur}</FieldError>}
            <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
              <p id={`${uid}-hint`} className={`${HINT} mt-0 min-w-0 flex-1 basis-56`}>
                {a.journal_hint}
                {texte.length > MAX_CHARS * 0.8 && <span className="ms-1 tabular-nums">({tpl(a.chars, { n: texte.length, max: MAX_CHARS })})</span>}
              </p>
              <button type="submit" className="btn-primaire min-h-[36px] px-3 text-[13px] max-lg:min-h-[44px]" disabled={busy || longueur === 0} aria-busy={busy}>
                <Icon path={UI_ICONS.check} size={14} />
                {a.record}
              </button>
            </div>
          </form>
        )}

        {board.journal.length === 0 ? (
          <EmptyState label={m.orsec.decisions_empty} />
        ) : (
          <div className="flex flex-col gap-4">
            {jours.map((g) => (
              <section key={g.jour} aria-label={fmt.dateLong(g.at)}>
                <h3 className="surtitre mb-2">{fmt.dateLong(g.at)}</h3>
                <ol className="flex flex-col">
                  {g.entries.map((e) => {
                    // Le plan ORSEC (déclenché, levé), ou un plan du registre : l'écran
                    // nomme le geste ; pour un plan du registre, le texte dit lequel.
                    const plan = e.kind !== "decision";
                    const declenche = e.kind === "activation" || e.kind === "plan_activation";
                    const titre =
                      e.kind === "activation"
                        ? a.entry_activation
                        : e.kind === "stand_down"
                          ? a.entry_stand_down
                          : e.kind === "plan_activation"
                            ? a.entry_plan_activation
                            : a.entry_plan_stand_down;
                    return (
                      <li key={e.id} className="flex gap-3 border-b border-line/60 py-2.5 first:pt-0 last:border-b-0 last:pb-0 sm:gap-4">
                        <time dateTime={e.at} className="w-12 shrink-0 pt-0.5 font-mono text-xs tabular-nums text-fg-3">
                          {fmt.time(e.at)}
                        </time>
                        <div className="min-w-0 flex-1">
                          {plan ? (
                            <>
                              <p className="flex items-center gap-2 text-sm font-semibold leading-snug text-fg">
                                <Icon path={declenche ? UI_ICONS.alert : UI_ICONS.power} size={14} className="shrink-0 text-fg-2" />
                                {titre}
                              </p>
                              {e.text && (
                                <p dir="auto" className="mt-0.5 break-words text-sm leading-snug text-fg [text-align:match-parent]">{e.text}</p>
                              )}
                            </>
                          ) : (
                            <p dir="auto" className="whitespace-pre-line break-words text-sm leading-snug text-fg rtl:text-right">
                              {e.text}
                            </p>
                          )}
                          <p dir="auto" className="mt-1 text-xs font-medium text-fg-2 rtl:text-right">{e.authorName || e.author}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
            {board.journalTotal > board.journal.length && (
              <p className="text-xs text-fg-3">{tpl(a.journal_partial, { n: fmt.n(board.journal.length), total: fmt.n(board.journalTotal) })}</p>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}
