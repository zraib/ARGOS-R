"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { typeIcon } from "@/lib/helpers";
import { incidentHref } from "@/lib/nav";
import { useArgos } from "@/lib/store";
import type { Incident } from "@/lib/types";

/** L'en-tête d'un écran qui parle d'une seule opération : laquelle, et ce qu'on fait ici. */
export function OperationHead({ incident: i, children }: { incident: Incident; /** Les gestes de l'écran, le principal en dernier. */ children: ReactNode }) {
  const incidentTypes = useArgos((s) => s.incidentTypes);
  return (
    <header className="carte flex flex-col gap-4 p-4 sm:p-5 xl:flex-row xl:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3.5">
        <span aria-hidden className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${i.sev === "high" ? "bg-danger-500/15 text-red-700 dark:text-danger-400" : "bg-surface-3 text-fg-2"}`}>
          <Icon path={typeIcon(i.type, incidentTypes)} size={22} />
        </span>
        <div className="min-w-0">
          <p className="text-xs text-fg-2"><span className="font-mono text-fg-3">{i.id}</span> · <bdi>{i.region}</bdi></p>
          <h2 dir="auto" className="break-words text-lg font-semibold leading-tight tracking-tight text-fg [text-align:match-parent]">
            <Link href={incidentHref(i.id)} className="underline-offset-4 hover:underline">{i.titre}</Link>
          </h2>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">{children}</div>
    </header>
  );
}
