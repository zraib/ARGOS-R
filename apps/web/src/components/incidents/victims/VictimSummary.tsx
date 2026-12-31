"use client";

import type { ReactNode } from "react";
import { ComposerSummary, SideMark } from "@/components/console";
import { Pill } from "@/components/ui/Pill";
import { useModules } from "@/lib/store";
import type { VictimKind } from "@/lib/types";
import { KIND_TONE } from "./NamedVictims";

/** La personne dont on parle, à droite de la fenêtre. */
export function VictimSummary({ code, name, kind, military, facts }: { code?: string; name: string; kind: VictimKind; military?: boolean; facts: { label: string; value: ReactNode }[] }) {
  const m = useModules();
  return (
    <ComposerSummary
      code={code}
      title={name}
      marks={
        <>
          <Pill tone={KIND_TONE[kind]} label={m.pertes.person.kinds[kind]} size="sm" />
          {military && <SideMark side="military" size="xs" />}
        </>
      }
      facts={facts}
    />
  );
}
