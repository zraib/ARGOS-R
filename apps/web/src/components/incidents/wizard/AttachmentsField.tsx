"use client";

import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useDict } from "@/lib/store";
import { labelCls } from "./styles";

/** Pièces jointes : seuls les noms sont retenus dans le brouillon (le versement viendra avec MinIO). */
export function AttachmentsField({ files, onAdd }: { files: string[]; onAdd: (names: string[]) => void }) {
  const t = useDict();
  return (
    <div>
      <span className={labelCls}>{t.f_attach}</span>
      {/* Le champ fichier reste dans l'ordre de tabulation (masqué à l'œil, pas
          au clavier) : la zone entière en est l'étiquette et prend son focus. */}
      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong p-5 text-fg-2 transition-colors focus-within:border-accent focus-within:text-fg hover:border-accent/70 hover:bg-surface-2 hover:text-fg">
        <Icon path={UI_ICONS.upload} size={22} strokeWidth={1.6} />
        <span className="text-center text-xs">{t.f_attach_hint}</span>
        <input type="file" className="sr-only" multiple aria-label={t.f_attach} onChange={(e) => onAdd(Array.from(e.target.files ?? []).map((x) => x.name))} />
      </label>
      {files.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {files.map((name, i) => (
            <li key={`${name}-${i}`} className="flex max-w-full items-center gap-1.5 rounded-md bg-surface-3 px-2 py-1 text-xs font-medium text-fg">
              <Icon path={UI_ICONS.paperclip} size={12} className="shrink-0 text-fg-3" />
              <span className="truncate">{name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
