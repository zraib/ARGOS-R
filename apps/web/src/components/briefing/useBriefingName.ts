"use client";

import { useCallback } from "react";
import type { BriefingHead } from "@/lib/briefing";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useModules } from "@/lib/store";
import { useAccountSide } from "@/lib/useAccountSide";

/** « Briefing n° 2 », ou « Briefing n° 1 des civils » : chaque côté compte les siens. */
export function useBriefingName(): (x: Pick<BriefingHead, "n" | "side">) => string {
  const v = useModules().briefing.view;
  const { n } = useFormat();
  const side = useAccountSide();
  return useCallback((x) => tpl(x.side === side ? v.number : x.side === "military" ? v.number_military : v.number_civil, { n: n(x.n) }), [v, n, side]);
}
