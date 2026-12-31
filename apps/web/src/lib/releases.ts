// ============================================================================
// IRIS — les communiqués de presse (réponse 80, ADR 0055)
//
// « La Cellule communication rédige, le PC FAR vérifie ce qui touche aux
// militaires, le Wali approuve. » Le serveur dit ce que chacun peut faire de
// chaque communiqué (`may`) ; ici, on le range et on raconte où il en est.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";

type Schemas = components["schemas"];
export type ReleaseView = Schemas["ReleaseView"];
export type ReleasesBoardView = Schemas["ReleasesBoardView"];
export type ReleaseStage = ReleaseView["stage"];
export type ReleaseStep = ReleaseView["steps"][number];
export type ReleaseAct = ReleaseView["may"][number];
export type ReleaseOutlet = NonNullable<ReleaseView["outlets"]>[number];

/** Dans l'ordre du circuit ; un brouillon abandonné en est sorti. */
export const RELEASE_STAGES = ["draft", "check", "approval", "approved", "out", "dropped"] as const satisfies readonly ReleaseStage[];
export const RELEASE_OUTLETS = ["agency", "broadcast", "online", "local"] as const satisfies readonly ReleaseOutlet[];
export const RELEASE_LIMITS = { title: 160, text: 4000, note: 500 } as const;

export const CIRCUIT = ["written", "check", "approval", "out"] as const;
export type CircuitKey = (typeof CIRCUIT)[number];

export interface CircuitStep {
  key: CircuitKey;
  /** `skip` : le texte ne parle pas des militaires, il va droit au Wali. */
  state: "done" | "now" | "todo" | "skip";
  /** Le geste qui a fait passer l'étape. */
  by?: ReleaseStep;
}

/** Où en est le texte actuel. Repris ou renvoyé, il recommence : seuls comptent les pas du dernier envoi. */
export function circuitOf(r: Pick<ReleaseView, "stage" | "steps" | "checkFor">): CircuitStep[] {
  const writing = r.stage === "draft" || r.stage === "dropped";
  const lap = writing ? [] : r.steps.slice(r.steps.map((s) => s.step).lastIndexOf("sent"));
  const did = (step: ReleaseStep["step"]) => lap.find((s) => s.step === step);
  const row = (key: CircuitKey, now: boolean, by: ReleaseStep | undefined): CircuitStep => ({ key, state: by ? "done" : now ? "now" : "todo", ...(by ? { by } : {}) });
  return [
    row("written", r.stage === "draft", did("sent")),
    !writing && !r.checkFor ? { key: "check", state: "skip" } : row("check", r.stage === "check", did("checked")),
    row("approval", r.stage === "approval", did("approved")),
    row("out", r.stage === "approved", did("out")),
  ];
}

/** Le dernier renvoi, tant que le texte n'est pas reparti. */
export function returnedFor(r: Pick<ReleaseView, "stage" | "steps">): ReleaseStep | undefined {
  const last = r.steps.at(-1);
  return r.stage === "draft" && last?.step === "returned" ? last : undefined;
}

/** Ce qui attend ce compte, le plus ancien d'abord. */
export function awaitingMe(board: ReleasesBoardView | null): ReleaseView[] {
  return (board?.releases ?? []).filter((r) => r.awaitsMe).sort((a, b) => since(a).localeCompare(since(b)));
}

/** Depuis quand le communiqué est à l'étape où il est. */
export function since(r: Pick<ReleaseView, "steps" | "at">): string {
  return r.steps.at(-1)?.at ?? r.at;
}

/** Le communiqué tel qu'on le colle dans un courriel ou une dépêche. */
export function releaseText(r: Pick<ReleaseView, "title" | "text">): string {
  return `${r.title}\n\n${r.text}\n`;
}
