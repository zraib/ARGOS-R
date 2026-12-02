"use client";

/** Ligne libellé / valeur d'une fiche de détail. `tint` colore la valeur quand elle dit un état. */
export function Row({ label, val, tint = "text-fg" }: { label: string; val: string; tint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1 text-[13px]">
      <dt className="text-fg-2">{label}</dt>
      <dd className={`text-end font-semibold tabular-nums ${tint}`}>{val}</dd>
    </div>
  );
}
