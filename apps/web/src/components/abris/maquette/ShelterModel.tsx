"use client";

// ============================================================================
// IRIS — la maquette 3D d'un abri (volet de sa fiche, ADR 0038)
//
// La configuration de la fiche devient un site qu'on parcourt : trois lectures
// (la maquette, l'occupation par tente ou par salle, les services au repère
// Sphère), un toit et des étages qu'on ouvre, l'heure du jour avec le soleil
// du lieu, et un essai d'une autre configuration qui n'enregistre rien.
//
// Ce que l'image affirme est écrit dessous, avec sa source : la fiche, le
// repère, ou l'implantation type. Ouvert à qui lit la fiche ; aucun geste ici
// ne modifie l'abri.
// ============================================================================

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { UI_ICONS } from "@/lib/icons";
import { AGE_STYLE, type AgePart } from "@/components/abris/CapacityBar";
import { shelterPosition } from "@/lib/ai/opsnetAffecteur";
import { asKind, configOf, daylight, DEFAULT_LL, draftOf, placeFacts, sameSite, serviceSpot, simulate, type ServiceKind, type SiteDraft } from "@/lib/maquette";
import type { Shelter } from "@/lib/data/modules";
import { SitePlanView } from "@/components/abris/plan/SitePlanView";
import { planImage } from "@/components/abris/plan/planImage";
import type { PlanHandle } from "@/components/abris/plan/PlanSurface";
import { SiteComposer } from "@/components/abris/composeur/SiteComposer";
import { exportImage } from "./exportImage";
import { HourSlider } from "./HourSlider";
import { PlaceCard } from "./PlaceCard";
import type { Reading, SceneHandle, SceneView, Shot } from "./scene";
import { ShelterStage, type StageLabel, type StageState } from "./ShelterStage";
import { SimulationPanel } from "./SimulationPanel";
import { SiteInventory } from "./SiteInventory";
import { CABIN } from "./swatches";
import { useMaquetteTexts } from "./texts";
import { useSitePlan } from "./useSitePlan";

const ZOOM_IN = "M12 5v14 M5 12h14";
const ZOOM_OUT = "M5 12h14";
const TURN_LEFT = "M3 12a9 9 0 103.2-6.9 M3 3v6h6";
const TURN = Math.PI / 6;
/** Le matin : des ombres longues, qui donnent le relief. */
const MORNING = 10.5;

/** Un bouton posé sur l'image : opaque, il se lit de jour comme de nuit. */
function StageButton({ label, icon, onClick, pressed }: { label: string; icon: string; onClick: () => void; pressed?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={`grid h-9 w-9 place-items-center transition-colors max-lg:h-11 max-lg:w-11 ${pressed ? "bg-sec/15 text-sec" : "text-fg-2 hover:bg-surface-3 hover:text-fg"}`}
    >
      <Icon path={icon} size={16} />
    </button>
  );
}

/** Une option d'affichage : l'œil ouvert ou barré dit l'état, pas la couleur seule. */
function Toggle({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={() => onChange(!on)} className={`btn-discret px-2 py-1.5 text-xs max-lg:min-h-[44px] ${on ? "text-fg" : "text-fg-3"}`}>
      <Icon path={on ? UI_ICONS.eye : UI_ICONS.eyeOff} size={14} />
      {children}
    </button>
  );
}

function Swatch({ children, style, className = "" }: { children: ReactNode; style?: React.CSSProperties; className?: string }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      <span aria-hidden className={`h-2.5 w-3.5 shrink-0 rounded-[3px] ${className}`} style={style} />
      {children}
    </li>
  );
}

/** La vue où l'on était : passer d'un abri à l'autre garde le plan ou la 3D. */
let lastView: "3d" | "2d" = "3d";

export function ShelterModel({ shelter, staff, vehicles, mayCompose = false }: { shelter: Shelter; staff: number; vehicles?: number; /** Le poste peut modifier cet abri, donc composer son plan. */ mayCompose?: boolean }) {
  const t = useDict();
  const mo = useModules();
  const q = mo.maquette;
  const { n, date } = useFormat();
  const lang = useArgos((s) => s.lang);
  const cities = useArgos((s) => s.cities);
  const showToast = useArgos((s) => s.showToast);
  const text = useMaquetteTexts();

  // --- la configuration : la fiche, ou l'essai en cours ---
  const record = configOf(shelter, { staff, vehicles });
  const [draft, setDraft] = useState<SiteDraft | null>(null);
  const tried = draft ? simulate(record, draft) : record;
  const simulating = draft !== null && !sameSite(tried, record);
  const plan = useSitePlan(tried, draft ? 180 : 0);
  const reference = useSitePlan(record);

  // --- la vue ---
  const [flat, setFlat] = useState(lastView === "2d");
  const [composing, setComposing] = useState(false);
  const [reading, setReading] = useState<Reading>("model");
  const [cutWanted, setCut] = useState<number | null>(null);
  const [hour, setHour] = useState(MORNING);
  const [people, setPeople] = useState(true);
  const [tags, setTags] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [state, setState] = useState<StageState>("loading");
  const [full, setFull] = useState(false);
  const [day] = useState(() => new Date());
  const sceneRef = useRef<SceneHandle | null>(null);
  const frameRef = useRef<HTMLElement>(null);
  const planRef = useRef<PlanHandle | null>(null);
  // Un poste sans 3D garde le vrai plan, pas une image fixe.
  const sheet = flat || state === "flat";
  const live = state === "live" && !sheet;

  const cut = cutWanted === null ? null : Math.min(cutWanted, plan.levels - 1);
  /** Le plan est une coupe : il montre toujours un étage. */
  const level = cut ?? 0;
  const view = useMemo<SceneView>(() => ({ reading, cut, hour, people }), [reading, cut, hour, people]);
  const facts = placeFacts(plan, picked);
  // Une salle d'un étage qu'on vient de retirer n'est plus désignée.
  const selected = facts && (cut === null || facts.level <= cut) ? facts : null;

  const ll = shelterPosition(shelter, cities);
  const [lng, lat] = ll ?? DEFAULT_LL;
  const where = useMemo<[number, number]>(() => [lng, lat], [lng, lat]);
  const sun = useMemo(() => daylight(day, where), [day, where]);
  const labels = useMemo<StageLabel[]>(() => (tags ? text.labels(plan, { reading, cut: sheet ? level : cut }) : []), [tags, text, plan, reading, cut, sheet, level]);

  const onHandle = useCallback((handle: SceneHandle | null) => {
    sceneRef.current = handle;
    if (!handle) setSpinning(false);
  }, []);
  const spin = (on: boolean) => {
    setSpinning(on);
    sceneRef.current?.spin(on);
  };
  const shoot = (shot: Shot) => {
    spin(false);
    sceneRef.current?.shot(shot);
  };
  const goTo = (code: string) => {
    if (!code) return setPicked(null);
    const p = plan.places.find((v) => v.code === code);
    if (!p) return;
    // Un étage caché s'ouvre pour montrer la salle demandée.
    if (plan.levels > 1 && cut !== p.level) setCut(p.level);
    setPicked(code);
    spin(false);
    sceneRef.current?.select(code, true);
    planRef.current?.centre(p.x, p.z, Math.max(p.w, p.d));
  };
  const see = (kind: ServiceKind) => {
    spin(false);
    const at = sheet ? serviceSpot(plan, kind) : null;
    if (at) planRef.current?.centre(at.x, at.z, at.span);
    // L'éclairage se juge la nuit, de haut.
    if (kind === "lighting") {
      setHour(21);
      sceneRef.current?.shot("overview");
    } else {
      const spot = serviceSpot(plan, kind);
      if (spot) sceneRef.current?.flyTo(spot.x, spot.z, spot.span);
    }
    frameRef.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  // --- plein écran ---
  const [canFull, setCanFull] = useState(false);
  useEffect(() => {
    setCanFull(document.fullscreenEnabled === true);
    const onChange = () => setFull(document.fullscreenElement !== null && document.fullscreenElement === frameRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFull = () => {
    if (full) void document.exitFullscreen().catch(() => {});
    else void frameRef.current?.requestFullscreen().catch(() => {});
  };

  const show = (v: "3d" | "2d") => {
    lastView = v;
    setFlat(v === "2d");
    spin(false);
  };

  const save = async () => {
    const drawing = sheet ? planRef.current?.svg() : null;
    const root = sheet ? drawing?.parentElement?.parentElement : frameRef.current?.querySelector<HTMLElement>("[data-scene]");
    const shot = drawing ? planImage(drawing) : sceneRef.current?.snapshot();
    if (!root || !shot) return;
    try {
      await exportImage({
        shot,
        root,
        title: `${shelter.nom} (${shelter.ville})`,
        code: shelter.id,
        lines: [`${simulating ? `${q.sim_on} · ` : ""}${text.summary(plan)}`, `${date(day)} · ${plan.composed ? q.src_plan : q.src_layout}`],
        file: `${sheet ? "plan" : "maquette"}-${shelter.id}-${day.toISOString().slice(0, 10)}.png`,
        rtl: lang === "ar",
      });
    } catch {
      showToast(q.image_failed);
    }
  };

  // --- choix du toit et de l'étage ---
  const [closed, opened] = plan.form === "camp" ? [q.cut_tents_closed, q.cut_tents_open] : plan.form === "hybrid" ? [q.cut_both_closed, q.cut_both_open] : [q.cut_closed, q.cut_open];
  const cuts: SegmentedOption<string>[] =
    plan.levels > 1
      ? // Sur le plan à plat, il n'y a pas de toit à fermer : seulement un étage à choisir.
        [...(sheet ? [] : [{ value: "-", label: closed }]), ...Array.from({ length: plan.levels }, (_, i) => plan.levels - 1 - i).map((l) => ({ value: String(l), label: text.floor(l) }))]
      : [
          { value: "-", label: closed },
          { value: "0", label: opened },
        ];
  const readings: SegmentedOption<Reading>[] = [
    { value: "model", label: q.r_model },
    { value: "occupancy", label: q.r_occupancy },
    { value: "services", label: q.r_services },
  ];
  const ages: { key: AgePart; label: string; show: boolean }[] = [
    { key: "children", label: t.ops_children, show: tried.children > 0 },
    { key: "adults", label: t.ops_adults, show: tried.adults > 0 },
    { key: "elderly", label: t.ops_elderly, show: tried.elderly > 0 },
    { key: "unknown", label: mo.entites.ab.legend_unknown, show: tried.occupants > tried.children + tried.adults + tried.elderly },
  ];
  const drawn = plan.drawnBeds < plan.capacity;

  return (
    <div className="flex flex-col gap-4">
      <section ref={frameRef} aria-labelledby="maquette-titre" className={`carte flex min-w-0 flex-col overflow-hidden ${full ? "h-full rounded-none border-0" : ""}`}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h3 id="maquette-titre" className="flex items-center gap-2 text-[13px] font-semibold tracking-tight text-fg">
              {full ? shelter.nom : q.title}
              {simulating && <span className="rounded-full border border-amber-500/60 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-400">{q.sim_on}</span>}
            </h3>
            <p className="text-xs text-fg-3">{plan.composed ? tpl(q.hint_composed, { by: shelter.layout?.by ?? "—", date: shelter.layout ? date(shelter.layout.at) : "—" }) : q.hint}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {mayCompose && (
              <button type="button" className="btn-primaire px-3 py-1.5 text-[13px] max-lg:min-h-[44px]" onClick={() => setComposing(true)}>
                <Icon path={UI_ICONS.edit} size={14} />
                {shelter.layout ? mo.composeur.edit : mo.composeur.open}
              </button>
            )}
            <button type="button" aria-pressed={draft !== null} className="btn-secondaire px-3 py-1.5 text-[13px] max-lg:min-h-[44px]" onClick={() => setDraft(draft ? null : draftOf(record))}>
              <Icon path={UI_ICONS.sliders} size={14} />
              {q.sim}
            </button>
            {(live || sheet) && (
              <button type="button" title={q.image} className="btn-discret px-2 py-1.5 text-[13px] max-lg:min-h-[44px] max-sm:min-w-[44px]" onClick={() => void save()}>
                <Icon path={UI_ICONS.download} size={14} />
                <span className="max-sm:sr-only">{q.image}</span>
              </button>
            )}
            {canFull && (
              <button type="button" aria-pressed={full} title={full ? q.fullscreen_exit : q.fullscreen} className="btn-discret px-2 py-1.5 text-[13px] max-lg:min-h-[44px] max-sm:min-w-[44px]" onClick={toggleFull}>
                <Icon path={UI_ICONS.expand} size={14} />
                <span className={full ? "" : "max-sm:sr-only"}>{full ? q.fullscreen_exit : q.fullscreen}</span>
              </button>
            )}
          </div>
        </div>
        {draft && <SimulationPanel draft={draft} onChange={(patch) => setDraft((d) => (d ? { ...d, ...patch } : d))} onKind={(kind) => setDraft((d) => (d ? asKind(record, d, kind) : d))} onReset={() => setDraft(draftOf(record))} changed={simulating} />}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-4 py-2.5 sm:px-5">
          {state !== "flat" && (
            <Segmented
              options={[
                { value: "3d", label: q.view_3d },
                { value: "2d", label: q.view_2d },
              ]}
              value={sheet ? "2d" : "3d"}
              onChange={show}
              label={q.view}
            />
          )}
          <Segmented options={readings} value={reading} onChange={setReading} label={q.reading} />
          {live && (
            <div role="group" aria-label={q.camera} className="flex flex-wrap items-center gap-0.5 sm:ms-auto">
              {(["overview", "plan", "ground"] as const).map((shot) => (
                <button key={shot} type="button" className="btn-discret px-2 py-1.5 text-xs max-lg:min-h-[44px]" onClick={() => shoot(shot)}>
                  {q[`shot_${shot}`]}
                </button>
              ))}
            </div>
          )}
        </div>

        {sheet && (
          <SitePlanView
            plan={plan}
            reading={reading}
            level={level}
            selected={selected?.code ?? null}
            onPick={setPicked}
            labels={labels}
            description={tpl(q.aria_plan, { name: shelter.nom, summary: text.summary(plan) })}
            own={full}
            handleRef={planRef}
            className={`border-y border-line ${full ? "min-h-0 flex-1" : "aspect-square max-h-[72vh] sm:aspect-[16/10]"}`}
          >
            {selected && <PlaceCard plan={plan} facts={selected} onClose={() => setPicked(null)} className="absolute bottom-3 end-3 start-3 sm:start-auto sm:w-64" />}
          </SitePlanView>
        )}
        {/* La scène reste montée derrière le plan : y revenir ne reconstruit rien. */}
        <ShelterStage
          plan={plan}
          view={view}
          ll={where}
          day={day}
          labels={labels}
          selected={selected?.code ?? null}
          onPick={setPicked}
          onHandle={onHandle}
          onState={setState}
          description={tpl(q.aria, { name: shelter.nom, summary: text.summary(plan) })}
          loadingText={q.loading}
          wheelAlways={full}
          className={`border-y border-line ${sheet ? "hidden" : ""} ${full ? "min-h-0 flex-1" : "aspect-square max-h-[72vh] sm:aspect-[16/10]"}`}
        >
          {live && (
            <>
              <div className="absolute end-3 top-3 flex flex-col divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface/95 shadow-card">
                <StageButton label={q.zoom_in} icon={ZOOM_IN} onClick={() => sceneRef.current?.zoom(0.72)} />
                <StageButton label={q.zoom_out} icon={ZOOM_OUT} onClick={() => sceneRef.current?.zoom(1.38)} />
                <StageButton label={q.turn_left} icon={TURN_LEFT} onClick={() => sceneRef.current?.orbit(-TURN, 0)} />
                <StageButton label={q.turn_right} icon={UI_ICONS.refresh} onClick={() => sceneRef.current?.orbit(TURN, 0)} />
                <StageButton label={spinning ? q.spin_stop : q.spin} icon={spinning ? UI_ICONS.pause : UI_ICONS.play} pressed={spinning} onClick={() => spin(!spinning)} />
              </div>
              <div role="img" aria-label={q.north} title={q.north} className="absolute start-3 top-3 grid h-9 w-9 place-items-center rounded-full border border-line bg-surface/95 shadow-card">
                {/* L'aiguille suit la caméra : la scène écrit son cap dans `--cap`. */}
                <svg viewBox="0 0 24 24" width={24} height={24} aria-hidden style={{ transform: "rotate(var(--cap, 0rad))" }}>
                  <path d="M12 2.5l3.4 9.5H8.6z" className="fill-red-600 dark:fill-red-500" />
                  <path d="M12 21.5L8.6 12h6.8z" className="fill-fg-3/60" />
                </svg>
              </div>
            </>
          )}
          {selected && <PlaceCard plan={plan} facts={selected} onClose={() => setPicked(null)} className="absolute bottom-3 end-3 start-3 sm:end-auto sm:w-64" />}
        </ShelterStage>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-5">
          {plan.form !== "unknown" && (live || plan.levels > 1) && (
            <Segmented options={cuts} value={cut === null ? (sheet ? "0" : "-") : String(cut)} onChange={(v) => setCut(v === "-" ? null : Number(v))} label={sheet ? q.level : q.cut} />
          )}
          {sheet && (
            <Toggle on={tags} onChange={setTags}>
              {q.labels}
            </Toggle>
          )}
          {live && (
            <>
              <div role="group" aria-label={q.show} className="flex items-center gap-0.5">
                <Toggle on={people} onChange={setPeople}>
                  {q.people}
                </Toggle>
                <Toggle on={tags} onChange={setTags}>
                  {q.labels}
                </Toggle>
              </div>
              <HourSlider hour={hour} onChange={setHour} sun={sun} />
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line px-4 py-2.5 sm:px-5">
          <ul aria-label={q.legend} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-fg-2">
            {reading !== "occupancy" && live && people && (
              <>
                {ages.filter((a) => a.show).map((a) => (
                  <Swatch key={a.key} style={a.key === "unknown" ? undefined : AGE_STYLE[a.key]} className={a.key === "unknown" ? "bg-gray-300" : ""}>
                    {a.label}
                  </Swatch>
                ))}
                {tried.staff > 0 && <Swatch className="bg-sec">{q.legend_staff}</Swatch>}
                {plan.figures.length > 0 && <li className="text-fg-3">{plan.perFigure > 1 ? tpl(q.figure_n, { n: n(plan.perFigure) }) : q.figure_one}</li>}
              </>
            )}
            {reading === "occupancy" && (
              <>
                <Swatch className="bg-sec">{q.legend_used}</Swatch>
                <Swatch className="border border-dashed border-line-strong">{q.legend_free}</Swatch>
              </>
            )}
            {sheet && reading !== "occupancy" && (
              <>
                {plan.tentModels.length > 0 && <Swatch className="border border-or-700 bg-or-100 dark:border-or-500 dark:bg-or-900">{q.l_tent}</Swatch>}
                {plan.wings.length + plan.halls.length > 0 && <Swatch className="border-2 border-fg bg-surface">{q.l_building}</Swatch>}
                <Swatch className="border border-blue-700 bg-blue-600/35 dark:border-blue-300 dark:bg-blue-400/40">{q.s_toilets}</Swatch>
                <Swatch className="rounded-full border border-blue-700 bg-blue-500/25 dark:border-blue-300">{q.l_water}</Swatch>
                <Swatch className="border border-serie-4 bg-serie-4/15">{q.l_service}</Swatch>
                <Swatch className="bg-line-strong/70">{q.l_road}</Swatch>
                {plan.masts.length > 0 && <Swatch className="!w-2.5 rounded-full border border-amber-700 bg-amber-400 dark:border-amber-200">{q.l_mast}</Swatch>}
              </>
            )}
            {reading === "services" && live && (
              <>
                <Swatch style={{ backgroundColor: CABIN.now }}>{plan.composed ? q.s_toilets : `${q.s_toilets} : ${q.legend_now.toLocaleLowerCase()}`}</Swatch>
                {!plan.composed && plan.sizing.toilets.full > plan.sizing.toilets.now && (
                  <Swatch className="border border-line-strong" style={{ backgroundColor: CABIN.later }}>
                    {q.legend_full}
                  </Swatch>
                )}
              </>
            )}
            {Object.keys(plan.missing).length > 0 && reading !== "occupancy" && <Swatch className="border-2 border-amber-500">{q.legend_missing}</Swatch>}
          </ul>
          <label className="flex min-w-0 items-center gap-2 text-xs text-fg-2 max-sm:w-full">
            <span className="shrink-0">{q.find}</span>
            <select className="input-champ min-w-0 py-1.5 text-base max-sm:flex-1 sm:w-64 md:text-[13px]" value={selected?.code ?? ""} onChange={(e) => goTo(e.target.value)}>
              <option value="">{q.find_ph}</option>
              {plan.groups.map((g, gi) => (
                <optgroup key={g.code} label={text.group(plan, g.code)}>
                  {plan.places.map((p) => (p.group === gi ? <option key={p.code} value={p.code}>{text.cell(p)}</option> : null))}
                </optgroup>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-1 border-t border-line px-4 py-2.5 text-[11px] leading-snug text-fg-3 sm:px-5">
          {state === "flat" && <p role="status">{q.flat}</p>}
          <p>{sheet ? q.keys_plan : q.keys}</p>
          {plan.form === "unknown" && <p className="text-xs text-amber-800 dark:text-amber-400">{q.unknown_kind}</p>}
          {plan.overflow > 0 && <p className="text-xs text-red-700 dark:text-danger-400">{tpl(q.overflow, { n: n(plan.overflow) })}</p>}
          {drawn && <p>{tpl(q.clipped, { n: n(plan.drawnBeds), c: n(plan.capacity) })}</p>}
        </div>
      </section>

      <SiteInventory plan={plan} reference={simulating ? reference : null} onSee={live || sheet ? see : undefined} />
      {composing && (
        <SiteComposer
          name={shelter.nom}
          config={record}
          saved={shelter.layout ?? null}
          shelterId={shelter.id}
          ll={where}
          onClose={() => setComposing(false)}
        />
      )}
    </div>
  );
}
