"use client";

import { AreaField, ComposerStep } from "@/components/console";
import { Icon } from "@/components/ui/Icon";
import { ICS_LIMITS, ICS_SECTIONS, type IcsKind } from "@/lib/ics";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";

/** Assez haut pour se relire sans défiler dans le champ. */
const rowsOf = (v: string) => Math.min(14, Math.max(3, v.split("\n").reduce((a, x) => a + Math.max(1, Math.ceil(x.length / 90)), 0) + 1));

/** Le nom d'une rubrique. */
export function useSectionLabel(): (kind: IcsKind, key: string) => string {
  const { sections } = useModules().conduite.ics;
  return (kind, key) => (sections[kind] as Record<string, string>)[key] ?? key;
}

/**
 * Les rubriques à relire et à corriger, une étape chacune. `live` : ce que la
 * plateforme écrirait à l'instant ; quand le texte s'en écarte, un geste le
 * reprend. `back` dit ce que ce geste rend.
 */
export function FormFields({ kind, sections, live, back, first, onChange }: { kind: IcsKind; sections: Record<string, string>; live: Record<string, string>; back: string; first: number; onChange: (key: string, text: string) => void }) {
  const m = useModules();
  const c = m.conduite.ics;
  const w = m.fiches.compose;
  const { n } = useFormat();
  const label = useSectionLabel();
  const keys = ICS_SECTIONS[kind];
  return keys.map((k, i) => {
    const text = sections[k] ?? "";
    const known = (live[k] ?? "").trim();
    return (
      <ComposerStep key={k} index={first + i} last={i === keys.length - 1} title={label(kind, k)} hint={k === "channels" && known ? w.radio : undefined} done={!!text.trim()}>
        <div>
          <AreaField
            hideLabel
            label={label(kind, k)}
            rows={rowsOf(text)}
            value={text}
            maxLength={ICS_LIMITS.section}
            onChange={(v) => onChange(k, v)}
            hint={!text.trim() && !known ? w.unknown : text.length > ICS_LIMITS.section * 0.8 ? tpl(c.chars, { n: n(text.length), max: n(ICS_LIMITS.section) }) : undefined}
          />
          {known && text.trim() !== known && (
            <button type="button" className="btn-discret cible-tactile mt-1 text-xs" onClick={() => onChange(k, live[k])}>
              <Icon path={UI_ICONS.refresh} size={13} />
              {back}
            </button>
          )}
        </div>
      </ComposerStep>
    );
  });
}
