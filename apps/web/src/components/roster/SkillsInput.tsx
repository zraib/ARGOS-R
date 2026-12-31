"use client";

// ============================================================================
// IRIS — saisie des compétences d'une personne : des étiquettes, une entrée
// libre, et les compétences déjà connues de la liste proposées à la frappe.
// ============================================================================

import { useId, useState, type KeyboardEvent } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { COMPOSE_INPUT, COMPOSE_LABEL, FieldNote } from "@/components/console";
import { ROSTER_LIMITS, cleanSkills } from "@/lib/roster";

export function SkillsInput({
  value,
  onChange,
  known = [],
  label,
}: {
  value: readonly string[];
  onChange: (skills: string[]) => void;
  /** Compétences déjà inscrites ailleurs, proposées à la frappe. */
  known?: readonly string[];
  label: string;
}) {
  const r = useModules().capacite.roster;
  const uid = useId();
  const [text, setText] = useState("");
  const full = value.length >= ROSTER_LIMITS.skills;

  const push = (raw: string) => {
    const parts = raw.split(",").map((x) => x.trim()).filter(Boolean);
    if (parts.length === 0) return;
    onChange(cleanSkills([...value, ...parts]));
    setText("");
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      push(text);
    } else if (e.key === "Backspace" && text === "" && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };
  const proposals = [...new Set(known)].filter((k) => !value.some((v) => v.toLocaleLowerCase() === k.toLocaleLowerCase())).slice(0, 40);

  return (
    <div>
      <label htmlFor={`${uid}-skill`} className={COMPOSE_LABEL}>{label}</label>
      <div className={`${COMPOSE_INPUT} flex min-h-[2.5rem] flex-wrap items-center gap-1.5 py-1.5`}>
        {value.map((s) => (
          <span key={s} className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2 py-0.5 text-xs font-medium text-fg">
            <bdi>{s}</bdi>
            <button
              type="button"
              className="rounded text-fg-2 hover:text-fg focus-visible:outline focus-visible:outline-2"
              aria-label={tpl(r.skill_remove, { skill: s })}
              onClick={() => onChange(value.filter((x) => x !== s))}
            >
              <Icon path={UI_ICONS.close} size={12} />
            </button>
          </span>
        ))}
        {!full && (
          <input
            id={`${uid}-skill`}
            dir="auto"
            list={`${uid}-known`}
            className="min-w-[8rem] flex-1 bg-transparent text-sm outline-none"
            value={text}
            maxLength={ROSTER_LIMITS.skill}
            placeholder={value.length === 0 ? r.skills_placeholder : ""}
            autoComplete="off"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            onBlur={() => push(text)}
          />
        )}
      </div>
      <datalist id={`${uid}-known`}>
        {proposals.map((k) => (
          <option key={k} value={k} />
        ))}
      </datalist>
      <FieldNote>{r.skills_hint}</FieldNote>
    </div>
  );
}
