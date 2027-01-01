"use client";

// ============================================================================
// IRIS — ce qu'un scénario a fait écrire ou jouer : la liste de la fiche, et
// les champs de la fenêtre qui relie (ADR 0100, ADR 0108)
//
// Un exercice ouvert sur le scénario s'y inscrit seul. Le reste se relie à la
// main, en choisissant dans le registre des plans ou des exercices ; un plan
// tenu hors de la station garde sa saisie libre.
// ============================================================================

import { useEffect, useMemo } from "react";
import { SelectField, TextField } from "@/components/console";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { UI_ICONS } from "@/lib/icons";
import { LINK_LIMITS, linkChoices, linkTarget, type LinkRegisters } from "@/lib/scenario-links";
import type { ScenarioLink } from "@/lib/scenarios";
import { useArgos, useModules } from "@/lib/store";

/** Les deux registres qu'un lien peut désigner, lus une fois pour la fiche. */
export function useLinkRegisters(): LinkRegisters {
  const known = useArgos((s) => s.permissions !== null);
  const plans = useArgos((s) => s.plansRegister);
  const board = useArgos((s) => s.exercisesBoard);
  const loadPlans = useArgos((s) => s.loadPlans);
  const loadExercises = useArgos((s) => s.loadExercises);
  useEffect(() => {
    if (!known) return;
    void loadPlans();
    void loadExercises();
  }, [known, loadPlans, loadExercises]);
  return useMemo(() => ({ plans: plans?.plans ?? null, exercises: board?.exercises ?? null }), [plans, board]);
}

/** Les liens d'une fiche : chacun mène à sa fiche quand le registre la tient ; un exercice dit où il en est et ce qu'on en a retenu. */
export function ScenarioLinksList({ links, registers }: { links: readonly ScenarioLink[]; registers: LinkRegisters }) {
  const m = useModules();
  const d = m.simu.scen;
  const x = m.exercice;
  return (
    <ul className="flex flex-col divide-y divide-line/60">
      {links.map((link) => {
        const target = linkTarget(link, registers);
        const played = target?.exercise ?? null;
        const name = (
          <span dir="auto" className="min-w-0 break-words [text-align:match-parent]">{link.label || link.id}</span>
        );
        return (
          <li key={`${link.kind}-${link.id}`} className="flex flex-col gap-1 py-2 text-[13px] first:pt-0 last:pb-0">
            <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <Icon path={link.kind === "exercise" ? UI_ICONS.flag : UI_ICONS.check} size={13} className="shrink-0 self-center text-fg-3" />
              <span className="text-fg-2">{d.link_kind[link.kind]}</span>
              <span dir="ltr" className="font-mono text-xs text-fg-2">{link.id}</span>
              {target ? (
                <ScreenLink href={target.href} text="text-fg" className="min-w-0 font-medium text-sec underline-offset-2 hover:underline">
                  {name}
                </ScreenLink>
              ) : (
                <span className="min-w-0 text-fg">{name}</span>
              )}
              {played && <Pill tone={played.status === "open" ? "amber" : "gray"} label={x.status[played.status]} size="sm" />}
            </span>
            {played && played.status === "closed" && (
              <p dir="auto" className="line-clamp-3 whitespace-pre-line ps-[21px] text-xs leading-relaxed text-fg-2 [text-align:match-parent]">{played.lesson || x.no_lesson}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Valeur du choix « saisie libre » : une référence que le registre ne tient pas. Jamais la référence d'une fiche. */
const FREE = "libre";

/**
 * Les champs du lien. Le registre de la nature choisie propose ses fiches ;
 * « Autre référence » rend la saisie libre, seule offerte quand le compte ne
 * lit pas ce registre ou qu'il n'a plus rien à relier.
 */
export function LinkFields({ link, free, onChange, linked, registers }: { link: ScenarioLink; /** La référence se saisit à la main. */ free: boolean; onChange: (link: ScenarioLink, free: boolean) => void; linked: readonly ScenarioLink[]; registers: LinkRegisters }) {
  const d = useModules().simu.scen;
  const choices = linkChoices(link.kind, registers, linked);
  const typed = free || choices.length === 0;
  const setKind = (kind: ScenarioLink["kind"]) => {
    const [first] = linkChoices(kind, registers, linked);
    onChange(first ? { kind, ...first } : { kind, id: "", label: "" }, !first);
  };
  const pick = (id: string) => {
    const found = choices.find((c) => c.id === id);
    onChange(found ? { kind: link.kind, ...found } : { kind: link.kind, id: "", label: "" }, !found);
  };
  return (
    <div className="flex flex-col gap-4">
      <SelectField label={d.link_kind_label} value={link.kind} options={(["plan", "exercise"] as const).map((k) => ({ value: k, label: d.link_kind[k] }))} onChange={(k) => setKind(k as ScenarioLink["kind"])} />
      {choices.length > 0 && (
        <SelectField
          label={d.link_pick[link.kind]}
          value={typed ? FREE : link.id}
          options={[...choices.map((c) => ({ value: c.id, label: `${c.id} · ${c.label}` })), { value: FREE, label: d.link_other }]}
          onChange={pick}
        />
      )}
      {typed && (
        <>
          <TextField code label={d.link_id_label} value={link.id} placeholder={d.link_id_ph} maxLength={LINK_LIMITS.id} onChange={(id) => onChange({ ...link, id }, true)} hint={choices.length === 0 ? d.link_typed[link.kind] : undefined} />
          <TextField label={d.link_label_label} value={link.label} placeholder={d.link_label_ph} maxLength={LINK_LIMITS.label} onChange={(label) => onChange({ ...link, label }, true)} />
        </>
      )}
    </div>
  );
}

/** Le premier lien qu'une fenêtre propose : un plan du registre s'il y en a un à relier, sinon la saisie libre. */
export function firstLink(registers: LinkRegisters, linked: readonly ScenarioLink[]): { link: ScenarioLink; free: boolean } {
  const [first] = linkChoices("plan", registers, linked);
  return first ? { link: { kind: "plan", ...first }, free: false } : { link: { kind: "plan", id: "", label: "" }, free: true };
}
