"use client";

import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { ICON_BTN } from "@/app/administration/_parts/AdminUI";

/** Ligne « libellé / valeur » du récapitulatif, avec copie optionnelle. */
export function SummaryRow({
  label, value, mono, onCopy, copyLabel,
}: {
  label: string;
  value: string;
  mono?: boolean;
  onCopy?: () => void;
  copyLabel?: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="surtitre mb-0.5">{label}</dt>
      <dd className="flex min-h-[32px] items-center gap-1.5">
        {/* Un code se lit de gauche à droite ; un nom suit le sens de ses lettres. */}
        <span className={`min-w-0 break-all text-sm text-fg ${mono ? "font-mono" : ""}`} dir={mono ? "ltr" : "auto"}>
          {value}
        </span>
        {onCopy && (
          <button type="button" title={copyLabel} aria-label={copyLabel} className={ICON_BTN} onClick={onCopy}>
            <Icon path={UI_ICONS.copy} size={13} />
          </button>
        )}
      </dd>
    </div>
  );
}
