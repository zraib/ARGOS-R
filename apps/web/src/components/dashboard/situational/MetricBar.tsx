"use client";

import { type IconName, TONE_CLS, type ToneFill } from "@/components/dashboard/situational/shared";
import { Icon } from "@/components/dashboard/situational/Icon";
import { ProgressBar } from "@/components/ui/ProgressBar";

/**
 * Métrique d'un panneau (flux 6 h, ruptures de stock) : pastille d'icône
 * teintée, énoncé, grand chiffre tabulaire, puis la jauge. Posée à même le
 * panneau qui la titre — une tuile de plus n'y ferait qu'un cadre dans un
 * cadre. Le ton vit dans la pastille et le remplissage ; le chiffre reste dans
 * l'encre du texte.
 */
export function MetricBar({
  icon, title, subtitle, big, bigUnit, pct, ton,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  big: string;
  bigUnit?: string;
  pct: number;
  /** Ton de l'état ; la couleur en est déduite, elle ne se saisit pas. */
  ton: ToneFill;
}) {
  const c = TONE_CLS[ton];
  const safePct = Math.max(0, Math.min(100, pct));
  return (
    <div className="flex w-full min-w-0 flex-col gap-3.5">
      <div className="flex w-full min-w-0 items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${c.chip}`}>
          <Icon name={icon} className="h-5 w-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-semibold leading-snug text-fg">{title}</span>
          {/* Le sous-titre peut citer des désignations d'articles : des données, posées dans leur propre sens d'écriture. */}
          <span dir="auto" className="break-words text-xs leading-snug text-fg-2 rtl:text-right">{subtitle}</span>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          <bdi className="text-2xl font-semibold leading-none tabular-nums text-fg">{big}</bdi>
          {bigUnit && <span className="mt-1 text-[11px] font-medium text-fg-3">{bigUnit}</span>}
        </div>
      </div>
      <ProgressBar value={safePct} fill={c.fill} />
    </div>
  );
}
