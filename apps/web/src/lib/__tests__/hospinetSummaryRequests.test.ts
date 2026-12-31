import { beforeEach, describe, expect, it, vi } from "vitest";

// ============================================================================
// Synthèse Hospinet — les demandes au modèle.
//
// Le serveur accepte deux demandes en cours par compte. L'écran en envoyait
// une par arrivée de données (hôpitaux, hôpitaux de campagne, services) : la
// troisième était refusée, et ce refus s'affichait « hors ligne » alors que le
// modèle répondait. Ces tests tiennent la parade côté demande : un refus pour
// occupation est réessayé, une demande annulée ne rend rien à afficher.
// ============================================================================

const calls = vi.hoisted(() => ({ answers: [] as unknown[], prompts: [] as string[] }));
vi.mock("@/lib/ai/client", () => ({
  runAssistantTask: async (_task: string, prompt: string, signal?: AbortSignal) => {
    calls.prompts.push(prompt);
    if (signal?.aborted) return { ok: false, text: "", model: "", error: "annulé", durationMs: 0 };
    return calls.answers.shift() ?? { ok: false, text: "", model: "", error: "aucune réponse prévue", durationMs: 0 };
  },
}));

import { aggregateHospitalsFacts, summarizeHospinetFacts, summaryKey, type SummaryWording } from "@/lib/ai/llmHospinetSummary";
import type { Hospital } from "@/lib/types";
import { SANTE_FR } from "@/lib/i18n/areas/sante.fr";

const hop = (id: string, occ: number): Hospital => ({
  id, nom: id, ville: "Rabat", lits: 200, occ, rea: 20, reaOcc: 5, staff: 0, amb: 0, heli: 0, x: 0, y: 0, ll: [-6.84, 34.02],
  reportedAt: "2026-12-01T08:00:00Z",
});

const wording: SummaryWording = {
  t: SANTE_FR.ia_sum,
  etat: { ok: "nominal", tight: "tendu", critical: "saturé" },
  n: (v) => String(v),
  pct: (p) => `${p} %`,
  service: (nom) => nom,
};

const facts = aggregateHospitalsFacts([hop("H1", 150), hop("H2", 50)], []);
const busy = { ok: false, text: "", model: "", error: "Une demande à l'assistant est déjà en cours pour ce compte.", durationMs: 0, busy: true };
// Cite deux chiffres des faits (400 lits, 50 %) : la vérification de conformité l'accepte.
const modelText = `Le réseau compte ${facts.lits} lits ; l'occupation est de ${facts.pct} %.`;
const answer = { ok: true, text: modelText, model: "m", durationMs: 10 };

beforeEach(() => {
  calls.answers = [];
  calls.prompts = [];
});

describe("synthèse Hospinet — demandes au modèle", () => {
  it("réessaie quand le compte est occupé, puis rend le texte du modèle", async () => {
    calls.answers = [busy, answer];
    const res = await summarizeHospinetFacts(facts, wording, { busyRetryMs: [0] });
    expect(calls.prompts).toHaveLength(2);
    expect(res).toEqual({ text: modelText, fallback: false });
  });

  it("garde le calcul direct quand le compte reste occupé au-delà des essais", async () => {
    calls.answers = [busy, busy, busy];
    const res = await summarizeHospinetFacts(facts, wording, { busyRetryMs: [0, 0] });
    expect(calls.prompts).toHaveLength(3);
    expect(res.fallback).toBe(true);
    expect(res.aborted).toBeUndefined();
  });

  it("une demande annulée ne rend rien à afficher", async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    calls.answers = [answer];
    const res = await summarizeHospinetFacts(facts, wording, { signal: ctrl.signal });
    expect(res.aborted).toBe(true);
  });

  it("une annulation pendant l'attente arrête les essais", async () => {
    const ctrl = new AbortController();
    calls.answers = [busy, answer];
    const pending = summarizeHospinetFacts(facts, wording, { signal: ctrl.signal, busyRetryMs: [60_000] });
    await Promise.resolve();
    ctrl.abort();
    const res = await pending;
    expect(res.aborted).toBe(true);
    expect(calls.prompts).toHaveLength(1);
  });

  it("la clé des faits ignore l'heure de leur calcul", () => {
    const again = aggregateHospitalsFacts([hop("H1", 150), hop("H2", 50)], []);
    expect(summaryKey({ ...again, generatedAt: again.generatedAt + 5_000 })).toBe(summaryKey(facts));
    expect(summaryKey(aggregateHospitalsFacts([hop("H1", 151), hop("H2", 50)], []))).not.toBe(summaryKey(facts));
  });
});
