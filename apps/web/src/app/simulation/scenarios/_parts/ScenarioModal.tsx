"use client";

// ============================================================================
// IRIS — la fiche d'un scénario : l'hypothèse, le résultat, l'épreuve des
// moyens, la leçon, et ce qu'elle a fait écrire
//
// La fiche est relue dans le magasin à chaque rendu : un geste fait sur un
// autre poste s'y voit aussitôt, et un scénario retiré ailleurs ferme la
// fenêtre. Les boutons sont ceux que le serveur acceptera : la leçon après le
// calcul, le lien après la leçon, la modification dans la région du compte.
// Un exercice s'ouvre sur la fiche (ADR 0108) : il s'y inscrit seul.
// ============================================================================

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { Pill } from "@/components/ui/Pill";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { HREF, exercisePlayHref, substanceHref } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";
import { AreaField, ComposerModal, ComposerStep, RecordAction, RecordModal, RecordNote, RecordSection } from "@/components/console";
import { failureText } from "@/components/scenarios/failure";
import { TrialTable } from "@/components/scenarios/TrialTable";
import { mayPlay } from "@/lib/scenario-links";
import { footprintOf } from "@/lib/scenario-footprint";
import { trialHref } from "@/lib/trial";
import { STATUS_TONE, useScenarioWords } from "@/components/scenarios/words";
import type { ScenariosResult } from "@/lib/store/slices/scenarios";
import { SCENARIO_LIMITS, bodyOf, contentOf, hasToll, type Scenario, type ScenarioDraft, type ScenarioEvent, type ScenarioHazard, type ScenarioLink } from "@/lib/scenarios";
import { ScenarioFields, ScenarioSheet, useScenarioChecks } from "./ScenarioFields";
import { LinkFields, ScenarioLinksList, firstLink, useLinkRegisters } from "./ScenarioLinks";

// La carte ne se charge que pour une fiche dont le résultat a laissé des contours.
const FootprintMap = dynamic(() => import("@/components/scenarios/FootprintMap").then((x) => x.FootprintMap), {
  ssr: false,
  loading: () => <div aria-hidden className="h-56 w-full rounded-xl border border-line bg-surface-2/50 sm:h-64" />,
});

type Mode = "view" | "edit" | "lesson" | "link" | "remove";

/** L'écran où le modèle d'un aléa se joue avec l'hypothèse d'une fiche (`?scenario=`). */
const MODEL_SCREEN: Record<ScenarioHazard, string> = { quake: HREF.simQuake, plume: HREF.simNrbc, tsunami: HREF.simTsunami, fire: HREF.simFire, flood: HREF.simFlood };

/** Le contenu a-t-il changé ? Sans changement, le serveur refuse la modification. */
function changed(draft: ScenarioDraft, from: Scenario): boolean {
  return JSON.stringify(draft) !== JSON.stringify(contentOf(from));
}

export function ScenarioModal({ id, onClose }: { id: string; onClose: () => void }) {
  const m = useModules();
  const d = m.simu.scen;
  const w = useScenarioWords();
  const f = useFormat();
  const register = useArgos((s) => s.scenariosRegister);
  const editScenario = useArgos((s) => s.editScenario);
  const writeScenarioLesson = useArgos((s) => s.writeScenarioLesson);
  const linkScenario = useArgos((s) => s.linkScenario);
  const setScenarioStatus = useArgos((s) => s.setScenarioStatus);
  const deleteScenario = useArgos((s) => s.deleteScenario);
  const showToast = useArgos((s) => s.showToast);
  const board = useArgos((s) => s.exercisesBoard);
  const registers = useLinkRegisters();
  const opens = useOpens();
  const s = register?.scenarios.find((x) => x.id === id) ?? null;
  const [mode, setMode] = useState<Mode>("view");
  const [draft, setDraft] = useState<ScenarioDraft | null>(null);
  const [lesson, setLesson] = useState("");
  const [link, setLink] = useState<ScenarioLink>({ kind: "plan", id: "", label: "" });
  /** La référence du lien se saisit à la main : le registre ne la tient pas. */
  const [freeLink, setFreeLink] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checks = useScenarioChecks(draft ?? { name: "", hazard: s?.hazard ?? "quake", place: { ll: null }, params: {}, toll: { injured: 0, urgent: 0, dead: 0, sheltered: 0, units: 0 } });

  // Retiré sur un autre poste : plus rien à montrer.
  useEffect(() => {
    if (register && !s && !busy) onClose();
  }, [register, s, busy, onClose]);

  if (!s || !register) return null;

  const play = async (act: () => Promise<ScenariosResult>, toast: string) => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    const r = await act();
    setBusy(false);
    if (!r.ok) {
      setError(failureText(r, d));
      return false;
    }
    showToast(toast);
    return true;
  };
  const open = (next: Mode) => {
    setError(null);
    if (next === "edit") setDraft(contentOf(s));
    if (next === "lesson") setLesson(s.lesson?.text ?? "");
    if (next === "link") {
      const first = firstLink(registers, s.links);
      setLink(first.link);
      setFreeLink(first.free);
    }
    setMode(next);
  };
  const save = async () => {
    if (!draft || !checks.every((c) => c.ok)) return;
    if (await play(() => editScenario(s.id, bodyOf(draft)), d.saved)) setMode("view");
  };
  const conclude = async () => {
    if (lesson.trim().length === 0) return;
    if (await play(() => writeScenarioLesson(s.id, lesson.trim()), d.lesson_saved)) setMode("view");
  };
  const attach = async () => {
    if (!link.id.trim() || !link.label.trim()) return;
    if (await play(() => linkScenario(s.id, { ...link, id: link.id.trim(), label: link.label.trim() }), d.link_saved)) setMode("view");
  };
  const remove = async () => {
    if (await play(() => deleteScenario(s.id), d.remove_done)) onClose();
  };

  const eyebrow = m.fenetres.eb.scenario;
  const marks = <Pill tone={STATUS_TONE[s.status]} label={w.status(s.status)} size="sm" />;
  const sheet = <ScenarioSheet code={s.id} value={contentOf(s)} marks={marks} />;

  if (mode === "edit" && draft)
    return (
      <ComposerModal
        title={tpl(m.fenetres.edit_title, { what: d.edit, name: s.name })}
        eyebrow={eyebrow}
        onClose={() => open("view")}
        onSubmit={() => void save()}
        submitLabel={d.edit_submit}
        cancelLabel={d.cancel}
        busy={busy}
        error={error}
        checks={[...checks, { key: "changed", label: m.fenetres.ck.changed, ok: changed(draft, s) }]}
        preview={<ScenarioSheet code={s.id} value={draft} from={s} marks={marks} />}
      >
        <ScenarioFields value={draft} onChange={setDraft} lockHazard={s.result !== null} />
      </ComposerModal>
    );

  if (mode === "lesson")
    return (
      <ComposerModal
        size="lg"
        title={`${d.lesson_write} — ${s.id}`}
        eyebrow={m.fenetres.eb.lesson}
        onClose={() => open("view")}
        onSubmit={() => void conclude()}
        submitLabel={d.lesson_submit}
        cancelLabel={d.cancel}
        busy={busy}
        error={error}
        checks={[{ key: "text", label: d.lesson_label, ok: lesson.trim().length > 0 }]}
        preview={sheet}
      >
        <ComposerStep index={1} last title={d.lesson} hint={d.lesson_hint} done={lesson.trim().length > 0}>
          <AreaField
            label={d.lesson_label}
            value={lesson}
            maxLength={SCENARIO_LIMITS.lesson}
            placeholder={d.lesson_ph}
            onChange={setLesson}
            hint={lesson.length > SCENARIO_LIMITS.lesson * 0.8 ? tpl(d.chars, { n: f.n(lesson.length), max: f.n(SCENARIO_LIMITS.lesson) }) : undefined}
          />
        </ComposerStep>
      </ComposerModal>
    );

  if (mode === "link")
    return (
      <ComposerModal
        size="lg"
        title={`${d.link_add} — ${s.id}`}
        eyebrow={m.fenetres.eb.scenario_link}
        onClose={() => open("view")}
        onSubmit={() => void attach()}
        submitLabel={d.link_submit}
        cancelLabel={d.cancel}
        busy={busy}
        error={error}
        checks={[
          { key: "id", label: d.link_id_label, ok: link.id.trim().length > 0 },
          { key: "label", label: d.link_label_label, ok: link.label.trim().length > 0 },
        ]}
        preview={sheet}
      >
        <ComposerStep index={1} last title={d.links} done={link.id.trim().length > 0 && link.label.trim().length > 0}>
          <LinkFields
            link={link}
            free={freeLink}
            linked={s.links}
            registers={registers}
            onChange={(next, free) => {
              setLink(next);
              setFreeLink(free);
            }}
          />
        </ComposerStep>
      </ComposerModal>
    );

  if (mode === "remove")
    return (
      <ComposerModal
        danger
        size="lg"
        title={`${d.remove} — ${s.id}`}
        eyebrow={m.fenetres.eb.erase}
        onClose={() => open("view")}
        onSubmit={() => void remove()}
        submitLabel={d.remove_yes}
        submitIcon={UI_ICONS.trash}
        cancelLabel={d.cancel}
        busy={busy}
        error={error}
        preview={sheet}
      >
        <ComposerStep index={1} last title={m.fenetres.step.effect} done>
          <p className="text-[13px] leading-relaxed text-fg-2">{tpl(d.remove_ask, { name: s.name })}</p>
        </ComposerStep>
      </ComposerModal>
    );

  const r = s.result;
  // Ce que le résultat a laissé de contours, rangé pour la carte de la fiche ; `null` quand il n'en a laissé aucun.
  const fp = r ? footprintOf(r.zones, s.place.ll) : null;
  const zoneText = (z: { key: string; km2?: number }) => `${w.zone({ key: z.key, ring: [] })}${z.km2 ? ` (${tpl(d.unit.km2, { v: f.n(Math.round(z.km2 * 10) / 10) })})` : ""}`;
  const zoneNames = r ? r.zones.map(zoneText).join(" · ") : "";
  const toll = hasToll(s.toll);
  // Le modèle de l'aléa se joue sur la carte, avec l'hypothèse de cette fiche ; le résultat revient s'y enregistrer.
  const model = MODEL_SCREEN[s.hazard];
  const compute = model && s.status !== "archived" && opens(model) ? `${model}?scenario=${s.id}` : null;
  // Jouer la fiche en exercice : à qui en ouvre, tant qu'aucun ne tourne. Dans un exercice, le registre des exercices ne se lit pas : le bouton n'y est pas.
  const play_ = mayPlay(board, s.status) && opens(HREF.exercises) ? exercisePlayHref(s.id) : null;
  // Un rejet qui nomme une substance du référentiel mène à sa fiche (ADR 0109).
  const substance = s.hazard === "plume" && typeof s.params.substanceId === "string" && s.params.substanceId && opens(HREF.chemlib) ? substanceHref(s.params.substanceId) : null;
  return (
    <RecordModal
      title={`${s.id} · ${s.name}`}
      eyebrow={eyebrow}
      onClose={onClose}
      error={error}
      summary={sheet}
      actions={
        <>
          {compute && r === null && <RecordAction tone="main" icon={UI_ICONS.play} label={d.compute} href={compute} />}
          {s.mayWrite && s.status !== "archived" && r !== null && s.lesson === null && <RecordAction tone="main" icon={UI_ICONS.edit} label={d.lesson_write} disabled={busy} onClick={() => open("lesson")} />}
          {compute && r !== null && <RecordAction icon={UI_ICONS.play} label={d.recompute} href={compute} />}
          {play_ && <RecordAction icon={UI_ICONS.flag} label={d.play} href={play_} />}
          {substance && <RecordAction icon={NAV_ICONS.chemlib} label={d.substance_sheet} href={substance} />}
          {s.mayWrite && s.status === "used" && <RecordAction icon={UI_ICONS.plus} label={d.link_add} disabled={busy} onClick={() => open("link")} />}
          {s.mayWrite && s.status !== "archived" && <RecordAction icon={UI_ICONS.edit} label={d.edit} disabled={busy} onClick={() => open("edit")} />}
          {s.mayWrite && (
            <RecordAction
              icon={UI_ICONS.archive}
              label={s.status === "archived" ? d.reopen : d.archive}
              disabled={busy}
              onClick={() => void play(() => setScenarioStatus(s.id, s.status === "archived" ? s.reopensAs : "archived"), s.status === "archived" ? d.reopen_done : d.archive_done)}
            />
          )}
          {register.canDelete && <RecordAction tone="danger" icon={UI_ICONS.trash} label={d.remove} disabled={busy} onClick={() => open("remove")} />}
        </>
      }
    >
      {/* Ce que la fiche attend de qui peut l'écrire ; à qui ne fait que lire, elle dit où elle en est. */}
      {s.status === "archived" ? (
        <RecordNote>{tpl(d.reopen_as, { state: w.status(s.reopensAs) })}</RecordNote>
      ) : !s.mayWrite ? (
        <RecordNote>{d.status_what[s.status]}</RecordNote>
      ) : (
        !(s.status === "used" && s.links.length > 0) && <RecordNote warn={s.status !== "draft"}>{d.who[s.status]}</RecordNote>
      )}
      {!s.mayWrite && register.region && <RecordNote>{tpl(d.region_only, { region: register.region })}</RecordNote>}

      <RecordSection title={d.result} side={r ? w.model(r.model) : w.models(s.hazard)}>
        {r === null ? (
          <p className="text-[13px] leading-relaxed text-fg-2">{s.history.some((e) => e.kind === "computed") ? `${d.result_stale} ${d.result_none_body}` : d.result_none_body}</p>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-fg-2">
              {tpl(d.result_at, { d: f.dayTime(r.at), who: r.byName || r.by })} · {d.model_note}
            </p>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {r.figures.map((fig) => (
                <li key={fig.key} className="rounded-xl border border-line bg-surface-2/50 px-3 py-2">
                  <span className="block text-[11px] leading-snug text-fg-3">{w.figure(fig)}</span>
                  <span dir="ltr" className="block font-mono text-sm font-semibold tabular-nums text-fg">{w.figureValue(fig)}</span>
                </li>
              ))}
              <li className="rounded-xl border border-line bg-surface-2/50 px-3 py-2">
                <span className="block text-[11px] leading-snug text-fg-3">{d.exposed}</span>
                {r.exposed === null ? (
                  <span className="block text-xs leading-snug text-fg-2">{d.exposed_unknown}</span>
                ) : (
                  <span dir="ltr" className="block font-mono text-sm font-semibold tabular-nums text-fg">{tpl(d.unit.people, { v: f.n(r.exposed) })}</span>
                )}
              </li>
            </ul>
            {fp ? (
              // L'emprise telle qu'elle a été enregistrée : on la lit ici, on la rejoue sur la carte du simulateur (ADR 0111).
              <figure className="flex flex-col gap-2">
                <FootprintMap footprint={fp} place={s.place.ll} placeLabel={tpl(d.footprint_place, { place: s.place.label || s.place.province || s.name })} label={tpl(d.footprint_alt, { zones: zoneNames })} />
                <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-2">
                  {[...fp.zones].reverse().map((z) => (
                    <span key={z.key} className="flex items-center gap-1.5">
                      <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: z.color }} />
                      {zoneText(z)}
                    </span>
                  ))}
                </figcaption>
              </figure>
            ) : (
              r.zones.length > 0 && (
                <p className="text-xs text-fg-2">
                  {d.zones} : {zoneNames}
                </p>
              )
            )}
            <div>
              <p className="surtitre mb-1.5">{d.reached}</p>
              {r.reached.length === 0 ? (
                <p className="text-[13px] text-fg-2">{d.reached_none}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-line/60">
                  {r.reached.slice(0, 12).map((x) => (
                    <li key={`${x.kind}-${x.id}`} className="flex items-baseline justify-between gap-3 py-1.5 first:pt-0 last:pb-0">
                      <span dir="auto" className="min-w-0 break-words text-[13px] leading-snug text-fg [text-align:match-parent]">{w.reach(x)}</span>
                      <span className="shrink-0 text-xs tabular-nums text-fg-2">
                        {[w.reachValue(x), x.minutes === null ? "" : x.minutes === 0 ? d.reach_now : tpl(d.reach_at, { d: w.minutes(x.minutes) })].filter(Boolean).join(" · ") || d.reach_undated}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </RecordSection>

      <RecordSection title={d.trial} side={toll ? w.toll(s.toll) : undefined}>
        <p className="mb-2 text-xs leading-snug text-fg-3">{d.trial_hint}</p>
        <TrialTable trial={s.trial} region={s.place.region ?? null} hasToll={toll} />
        {toll && s.place.region && (
          <ScreenLink href={trialHref(s.place.region, s.toll)} className="mt-2 inline-flex min-h-[44px] items-center gap-1 text-[13px] font-medium text-sec underline-offset-2 hover:underline sm:min-h-0">
            {d.trial_where}
            <Icon path={UI_ICONS.chevronRight} size={13} strokeWidth={2.2} className="rtl:rotate-180" aria-hidden />
          </ScreenLink>
        )}
      </RecordSection>

      <RecordSection title={d.lesson}>
        {s.lesson === null ? (
          <p className="text-[13px] text-fg-2">{r === null ? d.lesson_needs_result : d.lesson_none}</p>
        ) : (
          <div className="flex flex-col gap-1">
            <p dir="auto" className="whitespace-pre-line break-words text-sm leading-relaxed text-fg [text-align:match-parent]">{s.lesson.text}</p>
            <p className="text-xs text-fg-2">{tpl(d.lesson_at, { d: f.dayTime(s.lesson.at), who: s.lesson.byName || s.lesson.by })}</p>
          </div>
        )}
      </RecordSection>

      <RecordSection title={d.links} side={s.links.length > 0 ? f.n(s.links.length) : undefined}>
        {s.links.length === 0 ? (
          <p className="text-[13px] text-fg-2">{d.links_none}</p>
        ) : (
          <ScenarioLinksList links={s.links} registers={registers} />
        )}
      </RecordSection>

      {s.note && (
        <RecordSection title={d.step_note}>
          <p dir="auto" className="whitespace-pre-line break-words text-sm leading-relaxed text-fg [text-align:match-parent]">{s.note}</p>
        </RecordSection>
      )}

      <RecordSection title={d.history}>
        <ol className="flex flex-col">
          {[...s.history].reverse().map((e, i) => (
            <li key={`${e.at}-${e.kind}-${i}`} className="border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
              <Event e={e} />
            </li>
          ))}
        </ol>
      </RecordSection>
    </RecordModal>
  );
}

/** Un geste du journal : ce qui s'est passé, qui, quand. */
function Event({ e }: { e: ScenarioEvent }) {
  const d = useModules().simu.scen;
  const w = useScenarioWords();
  const f = useFormat();
  const extra =
    e.kind === "edited" && e.fields?.length
      ? tpl(d.event_fields, { list: e.fields.map((x) => d.field[x]).join(", ") })
      : e.kind === "computed" && e.model
        ? w.model(e.model)
        : e.kind === "status" && e.status
          ? w.status(e.status)
          : e.kind === "linked" && e.link
            ? `${d.link_kind[e.link.kind]} ${e.link.id}`
            : "";
  return (
    <div className="flex flex-col gap-0.5">
      <p dir="auto" className="text-sm leading-snug text-fg [text-align:match-parent]">
        {w.event(e)}
        {extra && <span className="font-normal text-fg-2"> · {extra}</span>}
      </p>
      <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">{tpl(d.by_at, { who: e.byName || e.by, d: f.dayTime(e.at) })}</p>
    </div>
  );
}
