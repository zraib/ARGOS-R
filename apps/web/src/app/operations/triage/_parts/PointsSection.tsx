"use client";

// ============================================================================
// IRIS — les points de tri : une carte par point, ouverts d'abord
//
// Chaque carte dit combien de victimes y ont été triées, par catégorie, et
// combien y sont encore. Fermer et rouvrir se font d'un geste (rien ne se
// perd) ; renommer et retirer passent par une fenêtre.
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { sharePct } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pill } from "@/components/ui/Pill";
import { pointSummary, type TriageBoardView, type TriagePoint } from "@/lib/triage";
import { FieldError } from "@/app/administration/_parts/AdminUI";
import { Swatch } from "./Category";
import { failureText } from "./failure";
import { START, START_ORDER } from "./start";
import type { PointModalMode } from "./PointModal";

export function PointsSection({ board, onModal }: { board: TriageBoardView; onModal: (mode: PointModalMode) => void }) {
  const c = useModules().conduite.triage;
  const ouverts = board.points.filter((p) => p.open).length;
  return (
    <section aria-labelledby="triage-points">
      <h2 id="triage-points" className="surtitre mb-2.5">{c.points_title}</h2>
      {ouverts === 0 && <EmptyState label={c.zones_none} />}
      {board.points.length > 0 && (
        <ul className={`grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 ${ouverts === 0 ? "mt-3" : ""}`}>
          {board.points.map((p) => (
            <PointCard key={p.id} point={p} board={board} onModal={onModal} />
          ))}
        </ul>
      )}
    </section>
  );
}

function PointCard({ point, board, onModal }: { point: TriagePoint; board: TriageBoardView; onModal: (mode: PointModalMode) => void }) {
  const c = useModules().conduite.triage;
  const f = useFormat();
  const change = useArgos((s) => s.changeTriagePoint);
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const sum = pointSummary(point.id, board.victims);

  const basculer = async () => {
    if (busy) return;
    setBusy(true);
    setErreur(null);
    const r = await change(point.id, { open: !point.open });
    setBusy(false);
    if (!r.ok) setErreur(failureText(r.reason, c));
    else showToast(point.open ? c.point_closed_done : c.point_reopened);
  };

  return (
    <li className={`carte flex flex-col gap-3 p-4 ${point.open ? "" : "bg-surface-2/60"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 dir="auto" className="break-words text-sm font-semibold text-fg [text-align:match-parent]">{point.name}</h3>
          <p dir="auto" className="mt-0.5 text-xs text-fg-3 [text-align:match-parent]">
            {tpl(c.opened_by, { name: point.byName || point.by, when: f.dayTime(point.createdAt) })}
          </p>
        </div>
        <span className="shrink-0">
          <Pill tone={point.open ? "green" : "gray"} label={point.open ? c.point_open : c.point_closed} size="sm" />
        </span>
      </div>
      {/* La barre redit en proportion les quatre chiffres écrits dessous : décorative pour un lecteur d'écran. */}
      <div aria-hidden="true" className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-surface-3">
        {START_ORDER.map(
          (col) =>
            sum.byColor[col] > 0 && (
              <div key={col} className={`${START[col].fill} ${START[col].edge}`} style={{ width: `${sharePct(sum.byColor[col], sum.total) ?? 0}%` }} />
            ),
        )}
      </div>
      <dl className="grid grid-cols-4 gap-2">
        {START_ORDER.map((col) => (
          <div key={col} className="min-w-0">
            <dt className="flex items-center gap-1.5 text-xs text-fg-2">
              <Swatch color={col} className="h-2.5 w-2.5" />
              <span className="truncate">{c.names[col]}</span>
            </dt>
            <dd className="mt-0.5 text-xl font-semibold leading-tight tabular-nums text-fg">{f.n(sum.byColor[col])}</dd>
          </div>
        ))}
      </dl>
      <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-fg-2">
        <span>{tpl(c.zone_total, { n: f.n(sum.total) })}</span>
        <span>{tpl(c.on_site, { n: f.n(sum.onSite) })}</span>
      </p>
      {(board.canUpdate || (board.canDelete && sum.total === 0)) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          {board.canUpdate && (
            <>
              <button type="button" className="btn-secondaire min-h-[36px] text-[13px] max-lg:min-h-[44px]" onClick={() => void basculer()} disabled={busy} aria-busy={busy}>
                {point.open ? c.close_point : c.reopen_point}
              </button>
              <button type="button" className="btn-discret min-h-[36px] text-[13px] max-lg:min-h-[44px]" onClick={() => onModal({ kind: "rename", point })} disabled={busy}>
                {c.rename}
              </button>
            </>
          )}
          {board.canDelete && sum.total === 0 && (
            <button
              type="button"
              className="btn-discret ms-auto min-h-[36px] text-[13px] text-red-700 dark:text-danger-400 max-lg:min-h-[44px]"
              onClick={() => onModal({ kind: "remove", point })}
              disabled={busy}
            >
              {c.remove_point}
            </button>
          )}
        </div>
      )}
      {erreur && <FieldError>{erreur}</FieldError>}
    </li>
  );
}
