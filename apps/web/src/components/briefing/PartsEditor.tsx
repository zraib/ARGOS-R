"use client";

import { COMPOSE_INPUT } from "@/components/console/Composer";
import { ComposerStep, FieldNote } from "@/components/console";
import { Icon } from "@/components/ui/Icon";
import { BRIEFING_LIMITS, linesOf, namesIn, PARTS, type Part, type PartTexts } from "@/lib/briefing";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";

/** Assez haut pour se relire sans défiler dans le champ, sans qu'une partie longue chasse les autres. */
const rowsFor = (text: string): number => Math.min(14, Math.max(3, linesOf(text).reduce((a, x) => a + Math.ceil(x.length / 95), 0) + 1));

/** Les six parties à relire et à reprendre, une étape chacune. */
export function PartsEditor({ parts, base, first = 1, forbidden, onChange }: { parts: PartTexts; /** Le texte d'où l'on est parti. */ base: PartTexts; /** Le numéro de la première étape. */ first?: number; /** Les noms qui n'ont pas leur place dans ce texte. */ forbidden?: readonly string[]; onChange: (patch: Partial<PartTexts>) => void }) {
  const b = useModules().briefing;
  return PARTS.map((k: Part, i) => {
    const text = parts[k];
    const named = forbidden ? namesIn(text, forbidden) : [];
    return (
      <ComposerStep key={k} index={first + i} last={i === PARTS.length - 1} title={b.parts[k]} hint={b.compose.part_hint[k]} done={text.trim() !== "" && named.length === 0}>
        <div>
          <textarea
            dir="auto"
            aria-label={b.parts[k]}
            aria-invalid={named.length > 0 || undefined}
            rows={rowsFor(text)}
            maxLength={BRIEFING_LIMITS.part}
            value={text}
            onChange={(e) => onChange({ [k]: e.target.value })}
            className={`${COMPOSE_INPUT} resize-y leading-relaxed`}
          />
          {named.length > 0 && <FieldNote error>{tpl(b.give.names, { list: named.join(b.line.sep) })}</FieldNote>}
          {text !== base[k] && (
            <button type="button" className="btn-discret cible-tactile mt-1 text-xs" onClick={() => onChange({ [k]: base[k] })}>
              <Icon path={UI_ICONS.refresh} size={13} />
              {b.compose.restore}
            </button>
          )}
        </div>
      </ComposerStep>
    );
  });
}

/** Ce que l'aperçu montre d'un texte : combien de points dans chaque partie. */
export function usePartFacts(parts: PartTexts, n: (v: number) => string) {
  const b = useModules().briefing;
  return PARTS.map((k) => {
    const count = linesOf(parts[k]).length;
    return { label: b.parts[k], value: count === 1 ? b.compose.summary_one : tpl(b.compose.summary, { n: n(count) }) };
  });
}
