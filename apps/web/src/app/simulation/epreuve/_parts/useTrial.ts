"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useArgos } from "@/lib/store";
import { messageOf } from "@/lib/store/slices/roster";
import { flawOf, queryOf, type TrialQuestion, type TrialReport } from "@/lib/trial";

/** Où en est la lecture : `denied` quand le serveur la refuse, `invalid` quand il refuse la question, `error` quand il ne répond pas. */
export type TrialStatus = "idle" | "loading" | "ready" | "denied" | "invalid" | "error";

export interface TrialReading {
  report: TrialReport | null;
  status: TrialStatus;
  /** L'heure à laquelle les moyens ont été lus. */
  at: Date | null;
  /** Le motif écrit par le serveur, dans la langue de l'écran. */
  message?: string;
  /** Relit les moyens pour la même question. */
  refresh: () => void;
}

/** Le temps laissé à la frappe avant d'interroger le serveur. */
const PAUSE_MS = 300;

/**
 * Le rapport d'une question, relu à chaque changement. Rien n'est gardé : le
 * serveur lit les moyens dans l'état où ils se déclarent à cet instant. Une
 * réponse partie avant la question courante est ignorée.
 */
export function useTrial(question: TrialQuestion): TrialReading {
  const permissions = useArgos((s) => s.permissions);
  const [state, setState] = useState<Omit<TrialReading, "refresh">>({ report: null, status: "idle", at: null });
  const [tick, setTick] = useState(0);
  const turn = useRef(0);
  const { region, toll } = question;
  const { injured, urgent, dead, sheltered, units } = toll;

  useEffect(() => {
    const mine = ++turn.current;
    const asked = { injured, urgent, dead, sheltered, units };
    // Droits pas encore lus, région pas choisie, ou bilan que le serveur refuserait : on n'interroge pas.
    if (permissions === null) return;
    if (!region || flawOf(asked)) return setState({ report: null, status: "idle", at: null });
    setState((s) => ({ ...s, status: "loading" }));
    const timer = setTimeout(async () => {
      try {
        const res = await api.getScenarioTrial(queryOf(region, asked));
        if (mine !== turn.current) return;
        if (res.data) return setState({ report: res.data, status: "ready", at: new Date() });
        const code = res.response.status;
        const message = messageOf(res.error);
        if (code === 400 || code === 401 || code === 403) return setState({ report: null, at: null, status: code === 400 ? "invalid" : "denied", ...(message ? { message } : {}) });
        // Serveur en panne : le dernier rapport lu reste, avec son heure ; l'écran dit qu'il date.
        setState((s) => ({ report: s.report, at: s.at, status: "error" }));
      } catch {
        if (mine === turn.current) setState((s) => ({ report: s.report, at: s.at, status: "error" }));
      }
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [permissions, region, injured, urgent, dead, sheltered, units, tick]);

  const refresh = useCallback(() => setTick((n) => n + 1), []);
  return { ...state, refresh };
}
