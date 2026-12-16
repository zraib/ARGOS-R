// ============================================================================
// IRIS — insigne d'une famille (console de réseau)
//
// Un sigle en capitales dans un cadre fin : FAR, GR, DGSN, PC pour les corps ;
// MIL, CHU, CHR, CHP pour les établissements ; TENTES, DUR pour les abris.
// L'insigne dit À QUELLE FAMILLE appartient une fiche, jamais un état : il
// reste neutre (aucune couleur d'état), comme le veut le design system.
// ============================================================================

import { Icon } from "@/components/ui/Icon";

type Size = "xs" | "sm" | "md" | "lg";

const BOX: Record<Size, string> = {
  xs: "h-5 min-w-[1.5rem] px-1 text-[10px]",
  sm: "h-6 min-w-[2rem] px-1.5 text-[11px]",
  md: "h-10 min-w-[2.5rem] px-1 text-[11px]",
  lg: "h-14 min-w-[3.5rem] px-1.5 text-[13px]",
};

export function Insignia({ code, icon, size = "sm", title }: { code: string; icon?: string; size?: Size; title?: string }) {
  const block = size === "md" || size === "lg";
  return (
    <span
      title={title}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-md border border-line-strong bg-surface-2 font-mono font-semibold uppercase tracking-[0.08em] text-fg-2 ${BOX[size]} ${block ? "flex-col gap-0.5 rounded-xl" : ""}`}
    >
      {block && icon && <Icon path={icon} size={size === "lg" ? 18 : 14} className="text-sec" />}
      <span dir="ltr" className="leading-none">{code}</span>
      {title && <span className="sr-only">{title}</span>}
    </span>
  );
}
