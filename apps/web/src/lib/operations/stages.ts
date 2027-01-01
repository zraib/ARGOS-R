// ============================================================================
// IRIS — où en est une opération, et ce qu'elle attend (ADR 0089)
//
// Cinq étapes, de l'alerte à la clôture, lues sur des faits que la plateforme
// tient déjà : le dispositif, les ordres, les points, la clôture proposée. Rien
// ne se coche à la main. De là se tire UNE chose à faire, et qui la fait : une
// opération dont personne ne sait ce qu'elle attend n'aboutit pas.
//
// Un compte civil ne reçoit pas les moyens militaires qu'on ne lui partage pas
// (ADR 0041). Là où il ne voit aucune unité, la suite n'est ni faite ni à faire :
// elle ne lui est pas visible, et c'est ce que l'écran dit (ADR 0099). La règle
// est la même qu'il y ait des unités cachées ou non, pour n'en rien révéler.
//
// Module pur : ni magasin ni API.
// ============================================================================

import { awaitingFar, commandGestures, farActive, namesChief, tacticalPosts, vacantChief, type CommandAccount, type CommandGesture, type VacantChief } from "@/lib/command";
import { unitsOn } from "@/lib/engagements";
import type { Engagement } from "@/lib/store/shared";
import type { Incident } from "@/lib/types";

export const STAGES = ["alert", "command", "engage", "conduct", "close"] as const;
export type Stage = (typeof STAGES)[number];
/** `unseen` : ce compte ne peut pas le savoir, et on ne lui fait pas croire le contraire. */
export type StageMark = "done" | "now" | "todo" | "unseen";

/** Ce qu'il faut savoir d'une opération, en plus de sa fiche. */
export interface OperationFacts {
  engagements: readonly Engagement[];
  /** Les points écrits par le PC qui la conduit. */
  points: readonly { incidentId: string; at: string; nextAt?: string }[];
  now: number;
  /** Lu par un compte civil : les moyens militaires n'y sont que s'ils lui sont partagés. */
  civil?: boolean;
}

type Op = Pick<Incident, "id" | "st" | "sev" | "archived" | "command" | "closure" | "responders" | "subIncidents">;

/** Les unités d'une opération : toutes, arrivées, et celles dont l'ordre attend une réponse. */
export function unitsAt(i: Op, engagements: readonly Engagement[]): { total: number; onSite: number; unanswered: number } {
  const orders = engagements.filter((e) => e.incidentId === i.id);
  return {
    total: unitsOn(i, engagements).length,
    onSite: orders.filter((e) => e.mission?.milestones.some((m) => m.key === "on_site")).length,
    unanswered: orders.filter((e) => e.state === "issued").length,
  };
}

/**
 * Ce compte civil ne voit aucune unité sur l'opération : il n'y en a pas de
 * civile, et il ne faut pas en conclure que l'opération n'a personne.
 */
export const unitsUnseen = (i: Op, facts: Pick<OperationFacts, "engagements" | "civil">): boolean => !!facts.civil && unitsOn(i, facts.engagements).length === 0;

/** L'état de chaque étape. Une étape sautée reste « à faire » : le schéma montre le manque, il ne le cache pas. */
export function stagesOf(i: Op, facts: Pick<OperationFacts, "engagements" | "civil">): Record<Stage, StageMark> {
  const closed = i.st === "closed";
  const proposed = !!i.closure?.proposed;
  const far = i.command?.far;
  const units = unitsAt(i, facts.engagements);
  const unseen = unitsUnseen(i, facts);
  const mark = (done: boolean, now: boolean): StageMark => (done ? "done" : now && !closed ? "now" : "todo");
  // Sans PC FAR, le PC opérationnel conduit ; savoir s'il a engagé demande de voir les unités.
  const led = !far && !awaitingFar(i) && (closed || i.sev !== "high");
  return {
    alert: "done",
    // Sans PC FAR ni demande d'en activer un, le PC opérationnel conduit : rien ne manque dès qu'il a engagé.
    command: mark(!far ? led && (closed || units.total > 0) : (closed || !!far.ended || (tacticalPosts(i).length > 0 && !vacantChief(i))), farActive(i) || awaitingFar(i) || (led && unseen)),
    // Une unité que la fiche nomme sans ordre est déjà au travail : rien ne dit qu'elle est en route.
    engage: unseen ? "unseen" : mark(units.total > 0 && (units.onSite > 0 || closed || units.unanswered === 0), units.total > 0),
    conduct: unseen && !closed && !proposed ? "unseen" : mark(closed || proposed, units.total > 0),
    close: mark(closed, proposed),
  };
}

/** L'étape où en est l'opération : la plus avancée qui est en cours, sinon la première qui manque ; pour qui ne voit pas la suite, la dernière qu'il connaît. */
export function stageOf(i: Op, facts: Pick<OperationFacts, "engagements" | "civil">): Stage {
  const marks = stagesOf(i, facts);
  if (i.st === "closed") return "close";
  if (marks.conduct === "unseen") return "command";
  return [...STAGES].reverse().find((s) => marks[s] === "now") ?? STAGES.find((s) => marks[s] === "todo") ?? "conduct";
}

export type NextKey = "closure" | "end" | "dissolve" | "activate" | "far_chief" | "tactical" | "pct_chief" | "units" | "units_civil" | "answer" | "point" | "conduct";

export interface NextStep {
  key: NextKey;
  /** Le geste de dispositif que CE compte peut faire pour avancer ; absent quand c'est à un autre, ou quand il se fait ailleurs. */
  gesture?: CommandGesture;
  /** La fonction de chef à pourvoir, quand ce compte désigne celui qui la tiendra. */
  seat?: VacantChief;
  /** Quelqu'un attend, ou rien n'avance sans cela. Faux : à envisager, l'opération suit son cours. */
  pressing: boolean;
  /** Le PC FAR conduit, et ce compte civil ne voit pas ce qu'il attend : on dit qui conduit, pas que rien n'est en attente. */
  led?: true;
}

/** Au-delà, un PC FAR qui n'a pas écrit laisse le COIA sans nouvelles. */
const SILENCE_MS = 4 * 3_600_000;

/** Ce que l'opération attend maintenant : une seule chose, la première qui bloque la suite. */
export function nextStep(i: Op, facts: OperationFacts, me: CommandAccount): NextStep | null {
  if (i.archived) return null;
  const mine = commandGestures(i, me);
  const step = (key: NextKey, gesture?: CommandGesture, pressing = true): NextStep => ({ key, pressing, ...(gesture && mine.includes(gesture) ? { gesture } : {}) });
  // Close, l'opération n'a pas fini tant que son PC FAR est debout : ses officiers restent désignés.
  if (i.st === "closed") return farActive(i) ? step("dissolve", "end") : null;
  if (i.closure?.proposed) return step("closure", "closure");
  if (farActive(i) && i.command?.far?.endProposed) return step("end", "end");
  const units = unitsAt(i, facts.engagements);
  const led = farActive(i);
  if (awaitingFar(i)) return step("activate", "activate");
  // Critique et sans PC FAR : au COIA d'en juger ; cela ne presse plus si des unités y sont déjà.
  if (!led && !i.command?.far && i.sev === "high") return step("activate", "activate", units.total === 0);
  // Un PC sans chef ne conduit rien : ni ordre validé, ni point écrit, ni clôture proposée.
  const vacant = led ? vacantChief(i) : undefined;
  const chief = (key: NextKey, v: VacantChief): NextStep => ({ key, pressing: true, ...(namesChief(me, v.role) ? { seat: v } : {}) });
  if (vacant?.role === "far_chef") return chief("far_chief", vacant);
  if (led && tacticalPosts(i).length === 0) return step("tactical", "tactical");
  if (vacant) return chief("pct_chief", vacant);
  const conduct = step("conduct", undefined, false);
  // Un compte civil ne voit ni toutes les unités du PC FAR, ni tous ses points.
  const ledByFar: NextStep = facts.civil ? { ...conduct, led: true } : conduct;
  if (unitsUnseen(i, facts)) return led ? ledByFar : step("units_civil");
  if (units.total === 0) return step("units");
  if (units.unanswered > 0) return step("answer");
  if (led) {
    const last = facts.points.filter((p) => p.incidentId === i.id).sort((a, b) => b.at.localeCompare(a.at))[0];
    const due = last ? Date.parse(last.nextAt ?? "") || Date.parse(last.at) + SILENCE_MS : 0;
    if (due < facts.now) return facts.civil ? ledByFar : step("point");
  }
  return conduct;
}
