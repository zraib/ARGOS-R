"use client";

// ============================================================================
// IRIS — le briefing qu'on a sous les yeux, et ce qu'on peut en faire
//
// La page et la fenêtre flottante le partagent : mêmes versions, mêmes gestes.
// ============================================================================

import { useState } from "react";
import { useBriefingName } from "@/components/briefing/useBriefingName";
import { useBriefings } from "@/components/briefing/useBriefings";
import { useBriefingText } from "@/components/briefing/useBriefingText";
import { copyText } from "@/lib/clipboard";
import { currentOf, plainText, type BriefingView, type PartTexts } from "@/lib/briefing";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { Role } from "@/lib/roles";
import type { Side } from "@/lib/sides";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { useAccountSide } from "@/lib/useAccountSide";

/** Le texte calculé, parmi les versions. */
export const LIVE = "live";

export type DeskWindow = { kind: "sign" } | { kind: "give" | "withdraw"; briefing: BriefingView } | { kind: "show" | "print" };

export function useBriefingDesk(incident: Incident, asked?: string | null) {
  const m = useModules();
  const b = m.briefing;
  const f = useFormat();
  const side: Side = useAccountSide();
  const live = useBriefingText(incident);
  const { data: board, status, retry, reads } = useBriefings(incident.id);
  const exercise = useArgos((s) => s.exercise !== null);
  const showToast = useArgos((s) => s.showToast);
  const [picked, pick] = useState<string | null>(asked ?? null);
  const [theirs, setTheirs] = useState(false);
  const [open, setOpen] = useState<DeskWindow | null>(null);

  const signed = board?.briefings ?? [];
  const current = currentOf(signed, side) ?? signed.find((x) => !x.withdrawn);
  const shown = picked === LIVE ? undefined : (signed.find((x) => x.id === picked) ?? current);
  const other = theirs && shown?.side === side ? shown.given?.parts : undefined;
  const parts: PartTexts = other ?? shown?.parts ?? live.own;
  // Les signatures se lisent d'abord : montrer le calcul puis le remplacer par le texte signé ferait lire deux fois.
  const ready = shown ? true : live.ready && (!reads || status !== "loading" || board !== null);

  const signature = shown ? tpl(b.view.signed, { when: f.when(shown.at), name: shown.byName, role: m.roles[shown.byRole as Role] ?? shown.byRole }) : b.show.unsigned;
  const nameOf = useBriefingName();
  const title = shown ? nameOf(shown) : b.view.live;
  const banner = exercise ? m.exercice.word.toLocaleUpperCase() : null;

  const copy = async () => {
    const head = [banner, `${title} · ${incident.id}`, `${incident.titre}, ${incident.region}`, shown ? signature : `${b.show.unsigned}, ${f.dateTime(Date.now())}`].filter(Boolean).join("\n");
    showToast((await copyText(plainText(head, parts, b.parts))) ? b.view.copied : m.communiques.copy_failed);
  };

  return {
    incident,
    side,
    live,
    signed,
    current,
    shown,
    parts,
    title,
    nameOf,
    signature,
    banner,
    ready,
    reads,
    failed: reads && !board && status === "error",
    retry,
    writes: board?.writes ?? false,
    pick: (key: string) => {
      pick(key);
      setTheirs(false);
    },
    theirs: !!other,
    setTheirs,
    copy,
    open,
    setOpen,
  };
}

export type BriefingDesk = ReturnType<typeof useBriefingDesk>;
