import type { ReactNode } from "react";

/** Une mesure de la situation de base : libellé, valeur, précision éventuelle. À poser dans un `<dl>`. */
export function BaselineStat({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface-2 px-3 py-2">
      <dt className="truncate text-xs text-fg-2">{label}</dt>
      {/* `dir="auto"` : un chiffre seul ou un rapport se lit de gauche à droite, même
          en arabe — sinon « 55 / 100 » s'afficherait « 100 / 55 » ; une valeur
          écrite en arabe garde son sens. Chiffres à chasse fixe, dans la police du texte. */}
      <dd dir="auto" className="mt-0.5 truncate text-sm font-semibold tabular-nums text-fg rtl:text-right">
        {value}
      </dd>
      {sub && <dd className="mt-0.5 text-[11px] leading-snug text-fg-3">{sub}</dd>}
    </div>
  );
}
