"use client";

// ============================================================================
// IRIS — surveillance sismique + bandeau d'alerte à deux niveaux
// Sonde périodiquement le flux EMSC (via le store) tant que la couche séismes
// est active. Deux alertes distinctes (seuils réglés dans les Paramètres) :
//   - séisme NATIONAL ≥ seuil : bandeau ROUGE à halo pulsant + sirène bitonale ;
//     les autorités sont notifiées par SMS + e-mail CÔTÉ SERVEUR (indépendant
//     du navigateur) — le bandeau rappelle le nombre d'autorités configurées ;
//   - séisme MONDIAL ≥ seuil : notification neutre, discrète + double bip.
// Monté dans la coquille (visible sur tout écran) : il ne dépend d'aucun
// module de la carte, pour que les écrans sans carte ne la chargent pas.
//
// Les deux niveaux ne se distinguent pas que par la couleur : le titre, le
// rôle annoncé aux lecteurs d'écran (`alert` / `status`) et la ligne sur les
// autorités diffèrent aussi.
// ============================================================================

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { FLUX } from "@/lib/i18n/flux";
import { Icon } from "@/components/ui/Icon";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { pointInMorocco } from "@/lib/map/morocco";
import { playGlobalAlert, playNationalAlert } from "@/lib/sound";
import { HREF, quakeHref } from "@/lib/nav";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useOpens } from "@/lib/useNavContext";

const POLL_MS = 60_000; // 1 min

export function QuakeAlert() {
  const lang = useArgos((s) => s.lang);
  const f = FLUX[lang];
  const a = useModules().anticipation;
  const fmt = useFormat();
  const router = useRouter();
  const opens = useOpens();
  const mapOpen = opens(HREF.map);
  const quakesOn = useArgos((s) => s.quakesOn);
  const loadQuakes = useArgos((s) => s.loadQuakes);
  const seisConfig = useArgos((s) => s.seisConfig);
  const loadSeisConfig = useArgos((s) => s.loadSeisConfig);
  const alert = useArgos((s) => s.quakeAlert);
  const dismiss = useArgos((s) => s.dismissQuakeAlert);
  const focusQuake = useArgos((s) => s.focusQuake);

  // Seuils d'alerte chargés une fois (l'enregistrement des Paramètres met à jour le store).
  useEffect(() => {
    if (!seisConfig) void loadSeisConfig();
  }, [seisConfig, loadSeisConfig]);

  // Sondage périodique du flux sismique (détection de nouveaux séismes).
  useEffect(() => {
    if (!quakesOn) return;
    void loadQuakes();
    const id = setInterval(() => void loadQuakes(), POLL_MS);
    return () => clearInterval(id);
  }, [quakesOn, loadQuakes]);

  const isMa = alert ? pointInMorocco(alert.lon, alert.lat) : false;

  // Signature sonore au déclenchement (une fois par alerte), si le poste
  // n'a pas coupé les notifications sonores — lu à l'instant, pas surveillé.
  useEffect(() => {
    if (!alert || !useArgos.getState().sounds.alerts) return;
    if (pointInMorocco(alert.lon, alert.lat)) playNationalAlert();
    else playGlobalAlert();
  }, [alert]);

  if (!alert) return null;
  const view = () => { focusQuake(alert); dismiss(); router.push(HREF.map); };
  const effects = () => { dismiss(); router.push(quakeHref(alert.id)); };
  const nContacts = seisConfig?.contacts.length ?? 0;
  const titre = isMa ? f.alert_ma_title : f.alert_title;

  return (
    // EN HAUT, centré, sous l'en-tête : le bas de l'écran appartient aux
    // boutons flottants et aux conversations. Centrage par flex et non par
    // translation : l'animation d'entrée garde ainsi la main sur `transform`.
    // Le conteneur laisse passer les clics autour du bandeau.
    <div className="pointer-events-none fixed inset-x-0 top-[calc(4.25rem+var(--bandeau))] z-[60] flex animate-fade-in-up justify-center px-3 motion-reduce:animate-none lg:top-[calc(4.75rem+var(--bandeau))]">
      {/* L'ombre portée vit sur l'enveloppe : le halo pulsant anime `box-shadow`
          sur la carte et l'aurait remplacée. */}
      <div className="pointer-events-auto w-full max-w-[26rem] rounded-card shadow-overlay">
      <section
        role={isMa ? "alert" : "status"}
        aria-label={isMa ? a.seis.alert_national : a.seis.alert_world}
        className={`overflow-hidden rounded-card border bg-surface ${
          isMa ? "animate-pulse-ring border-danger-500 motion-reduce:animate-none" : "border-line-strong"
        }`}
      >
        {/* En-tête : aplat rouge pour l'alerte nationale, bandeau neutre sinon. */}
        <header
          className={`flex items-center gap-2.5 py-1.5 pe-1.5 ps-4 ${
            isMa ? "bg-danger-600 text-white" : "border-b border-line bg-surface-2 text-fg"
          }`}
        >
          <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
            {/* Halo pulsant : uniquement pour l'alerte nationale. */}
            {isMa && <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-danger-400 opacity-70 motion-reduce:hidden" />}
            <Icon path={NAV_ICONS.seismic} size={17} strokeWidth={2.2} className={`relative ${isMa ? "" : "text-fg-2"}`} />
          </span>
          <p className={`min-w-0 flex-1 text-[13px] leading-tight ${isMa ? "font-bold uppercase tracking-wide" : "font-semibold"}`}>{titre}</p>
          <button
            type="button"
            onClick={dismiss}
            aria-label={f.alert_dismiss}
            className={`cible-tactile flex shrink-0 items-center justify-center rounded-lg transition-colors lg:min-h-[32px] lg:min-w-[32px] ${
              isMa ? "hover:bg-danger-500" : "text-fg-3 hover:bg-surface-3 hover:text-fg"
            }`}
          >
            <Icon path={UI_ICONS.close} size={15} strokeWidth={2.2} />
          </button>
        </header>

        <div className="flex flex-col gap-3 p-4">
          <div className="flex items-start gap-3.5">
            {/* La magnitude : le premier chiffre que l'opérateur cherche. Rouge
                pour l'alerte nationale (un état), neutre sinon : l'or de
                l'accent ne dit pas un niveau d'alerte. */}
            <div
              role="img"
              aria-label={tpl(a.seis.magnitude, { m: alert.mag.toFixed(1) })}
              className={`flex h-[60px] w-[60px] shrink-0 flex-col items-center justify-center rounded-xl ${
                isMa ? "bg-danger-500/15 text-red-700 dark:text-danger-400" : "bg-surface-3 text-fg"
              }`}
            >
              <span aria-hidden className="text-[11px] font-semibold leading-none">M</span>
              <span aria-hidden className="mt-1 text-2xl font-semibold leading-none tabular-nums">{alert.mag.toFixed(1)}</span>
            </div>
            <div className="min-w-0 flex-1">
              {/* Le nom de région vient du flux, en lettres latines. */}
              <p dir="auto" className="line-clamp-2 text-sm font-semibold leading-snug text-fg rtl:text-right">{alert.region}</p>
              {/* L'heure du séisme, en heure locale : une alerte sans heure ne se situe pas. */}
              <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-xs">
                <span className="text-fg-3">{f.seis_local}</span>
                <time dateTime={alert.time} className="tabular-nums text-fg-2">{fmt.dateTime(alert.time)}</time>
              </p>
              <p className="mt-1 text-[13px] leading-snug text-fg-2">{isMa ? f.alert_ma_body : f.alert_body}</p>
            </div>
          </div>

          {/* Rappel de la notification serveur des autorités (SMS + e-mail). */}
          {isMa && (
            <p className="flex items-start gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-[13px] leading-snug text-fg">
              <Icon
                path={nContacts > 0 ? UI_ICONS.check : UI_ICONS.alert}
                size={15}
                strokeWidth={2.2}
                className={`mt-0.5 shrink-0 ${nContacts > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-amber-800 dark:text-amber-400"}`}
              />
              <span>
                {nContacts > 0 ? (
                  <>
                    {f.alert_ma_sent} <strong className="font-semibold tabular-nums">{nContacts}</strong>
                  </>
                ) : (
                  f.alert_ma_none
                )}
              </span>
            </p>
          )}

          {/* Les deux actions passent à la ligne plutôt que de déborder. */}
          <div className="flex flex-wrap gap-2">
            {mapOpen && (
              <button type="button" className="btn-primaire min-h-[44px] flex-1 text-[13px] sm:min-h-[36px] sm:flex-none" onClick={view}>
                <Icon path={UI_ICONS.map} size={15} /> {f.alert_view}
              </button>
            )}
            {/* Ses effets estimés : seulement pour un séisme du pays, le suivi ne couvre pas le monde. */}
            {isMa && opens(HREF.seismic) && (
              <button type="button" className="btn-secondaire min-h-[44px] text-[13px] sm:min-h-[36px]" onClick={effects}>{a.seis.effects}</button>
            )}
            <button type="button" className="btn-discret min-h-[44px] text-[13px] sm:min-h-[36px]" onClick={dismiss}>
              {f.alert_dismiss}
            </button>
          </div>
        </div>
      </section>
      </div>
    </div>
  );
}
