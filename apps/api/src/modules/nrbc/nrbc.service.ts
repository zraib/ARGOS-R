import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { DomainService } from "@/modules/domain/domain.service";
import type { Incident } from "@/modules/domain/domain.types";
import { everyoneOn } from "@/modules/domain/on-operation";
import { WeatherService } from "@/modules/domain/weather.service";
import { SUBSTANCE_CATALOG, type SubstanceCatalog } from "@/modules/nrbc/ports/substance-catalog.port";
import { libraryProvenance } from "@/modules/nrbc/infrastructure/substances.data";
import { accountName } from "@/modules/iam/account-name";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import type { Role } from "@/shared/permissions";

/** Ce que la LISTE transporte : tout sauf la fiche, qui pèse trop. */
export type SubstanceSummary = Omit<Substance, "sheet"> & { hasSheet: boolean };

/** Langue d'affichage retenue pour le classement alphabétique. */
export type LibraryLang = "fr" | "en" | "ar";

/** Bibliothèque consultable : la page demandée, le compte réel, l'index A–Z et la provenance. */
export interface SubstanceLibrary {
  substances: SubstanceSummary[];
  /** Nombre d'entrées CORRESPONDANTES, avant le plafond de `limit`. */
  matched: number;
  /** Effectif par lettre sur TOUTE la bibliothèque — alimente l'index A–Z. */
  index: Record<string, number>;
  provenance: ReturnType<typeof libraryProvenance> & {
    origins: { source: string; retrievedAt: string; authorization: string; count: number }[] | null;
  };
}

/**
 * Lettre de classement d'un libellé : première lettre latine, accents ôtés.
 * Tout ce qui n'est pas A–Z — un nom commençant par un chiffre, un tiret ou un
 * caractère arabe — tombe dans « # ». Une entrée invisible dans l'index serait
 * une entrée introuvable au feuilletage.
 */
export function indexLetter(label: string): string {
  const c = label
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .charAt(0)
    .toUpperCase();
  return c >= "A" && c <= "Z" ? c : "#";
}

function summarize(s: Substance): SubstanceSummary {
  const { sheet, ...rest } = s;
  return { ...rest, hasSheet: !!sheet };
}
import { atp45Zones, ergZones } from "@/modules/nrbc/plume/plume.engine";
import {
  PLUME_MODELS,
  type NrbcDetails,
  type NrbcSpill,
  type PlumeHypothesis,
  type PlumeModelId,
  type PlumeResult,
  type PlumeWind,
  type PlumeZone,
  type Substance,
} from "@/modules/nrbc/nrbc.types";

// ============================================================================
// ARGOS — cas d'usage NRBC : du fait déclaré au panache dessinable
//
// Assemble ce que les moteurs purs ne connaissent pas : l'incident (position,
// substance, ampleur), la PRÉVISION de vent au point exact du rejet, et
// l'échéance demandée (H+0 … H+6). Les gabarits eux-mêmes sont dans
// `plume/plume.engine.ts` — purs et testés.
//
// Doctrine d'honnêteté : le vent est une prévision à 10 m au pas horaire, pas
// une mesure au sol ; la réponse transporte l'heure du pas utilisé et le
// panache est toujours présenté comme une ESTIMATION côté interface.
// ============================================================================

/** Au PC opérationnel : ceux qui conduisent, ceux qui expertisent, ceux qui ravitaillent les hôpitaux, et ceux qui parlent au public. */
const CIVIL_TOLD: readonly Role[] = ["pco_secretariat", "pco_operations", "pco_logistique", "pco_technique", "pco_communication"];

/** Fenêtre d'évolution proposée à l'opérateur : H+0 à H+6. */
export const PLUME_MAX_HOUR = 6;

/**
 * Heure locale approchée depuis une heure UTC. Le Maroc (Africa/Casablanca)
 * vit à UTC+1 l'essentiel de l'année — approximation assumée et documentée,
 * utilisée UNIQUEMENT pour trancher jour/nuit (7 h–19 h) dans le choix de la
 * distance ERG. Une erreur d'une heure aux bascules ne change le gabarit
 * qu'aux minutes du crépuscule.
 */
function isLocalDay(utcIso: string): boolean {
  const utcHour = Number(utcIso.slice(11, 13));
  const localHour = (utcHour + 1) % 24;
  return localHour >= 7 && localHour < 19;
}

@Injectable()
export class NrbcService {
  constructor(
    private readonly domain: DomainService,
    private readonly weather: WeatherService,
    @Inject(SUBSTANCE_CATALOG) private readonly catalog: SubstanceCatalog,
    private readonly users: UsersService,
    private readonly notices: NoticesService,
  ) {}

  /** Catalogue des substances (sélecteur du wizard + fiche incident). */
  async substances(): Promise<Substance[]> {
    return this.catalog.list();
  }

  /**
   * Bibliothèque consultable (lot N-3) : recherche libre + état de provenance.
   *
   * La recherche porte AUSSI sur les synonymes, le numéro ONU et le CAS : sur
   * une intervention, ce qui est lu sur l'étiquette orange d'une citerne est un
   * numéro, pas un nom français. Chercher « 1017 » ou « UN1017 » doit trouver le
   * chlore.
   *
   * L'état de provenance est renvoyé AVEC la liste, jamais séparément : une
   * bibliothèque dont on ignore ce qui est vérifié se lit comme si tout l'était.
   */
  async library(
    query?: string,
    opts: { letter?: string; limit?: number; lang?: LibraryLang } = {},
  ): Promise<SubstanceLibrary> {
    const all = await this.catalog.list();
    const lang = opts.lang ?? "fr";
    const nom = (x: Substance) => x.labels[lang] || x.labels.fr;
    const q = query?.trim().toLowerCase().replace(/^un\s*/i, "");
    const substances = !q
      ? all
      : all.filter((x) =>
          [
            x.un,
            x.cas ?? "",
            x.ergGuide,
            x.labels.fr,
            x.labels.en,
            x.labels.ar,
            ...(x.synonyms ?? []),
          ]
            .join(" ")
            .toLowerCase()
            .includes(q),
        );
    // L'index compte sur la bibliothèque ENTIÈRE, jamais sur le résultat filtré :
    // une lettre grisée parce que la recherche en cours ne la ramène pas ferait
    // croire qu'elle est vide.
    const index: Record<string, number> = {};
    for (const x of all) {
      const l = indexLetter(nom(x));
      index[l] = (index[l] ?? 0) + 1;
    }

    // Feuilletage alphabétique. Cumulable avec la recherche : chercher « acide »
    // puis cliquer « C » doit donner les acides classés en C, pas repartir de zéro.
    const parLettre = opts.letter
      ? substances.filter((x) => indexLetter(nom(x)) === opts.letter)
      : substances;

    // Tri alphabétique stable sur la langue affichée — sans quoi l'ordre est
    // celui du fichier source, illisible au feuilletage.
    const triees = [...parLettre].sort((a, b) => nom(a).localeCompare(nom(b), lang));

    // Plafond serveur. La bibliothèque entière pèse 2,2 Mo de résumés : renvoyer
    // tout à chaque frappe est inutilisable sur une liaison de campagne. Le
    // compte réel voyage à part (`matched`) pour que l'écran puisse le dire.
    const limit = Math.max(1, Math.min(opts.limit ?? 200, 1000));

    // La provenance décrit TOUTE la bibliothèque, pas la seule page filtrée :
    // sinon une recherche qui ne ramène que des fiches vérifiées laisserait
    // croire que la bibliothèque entière l'est.
    return {
      // Résumés SANS la fiche. Le référentiel complet pèse 22 Mo de texte : la
      // liste entière deviendrait une réponse de plusieurs dizaines de méga-
      // octets, sur un poste de commandement dont la liaison peut être
      // médiocre. La fiche se demande à l'ouverture (`GET /nrbc/substances/:id`).
      substances: triees.slice(0, limit).map(summarize),
      matched: triees.length,
      index,
      // L'origine du jeu SOUS LICENCE voyage avec la provenance : une
      // bibliothèque enrichie dont on ignore d'où vient l'enrichissement aurait
      // l'air complète, ce qui est pire que d'être incomplète.
      provenance: { ...libraryProvenance(all), origins: this.catalog.origin?.() ?? null },
    };
  }

  /** Fiche d'une substance, ou `null` si l'identifiant est inconnu. */
  async substance(id: string): Promise<Substance | null> {
    return this.catalog.findById(id);
  }

  /** Fiche de la substance identifiée sur un incident. Sans substance, ou retirée du catalogue, il n'y a rien à lire. */
  async substanceOf(incidentId: string): Promise<Substance> {
    const id = this.domain.findIncident(incidentId)?.nrbc?.substanceId;
    const substance = id ? await this.catalog.findById(id) : null;
    if (!substance) throw new NotFoundException(`Aucune substance du catalogue n'est identifiée sur ${incidentId}.`);
    return substance;
  }

  /**
   * Identifier la nature du danger, ou la corriger (ADR 0065). À la déclaration
   * on ne sait souvent que « nuage suspect » : la plaque orange se lit ensuite.
   * Les distances en dépendent, donc tous ceux de l'opération l'apprennent.
   */
  async identify(incidentId: string, sent: NrbcDetails, by: string): Promise<Incident> {
    const incident = this.domain.findIncident(incidentId);
    if (!incident) throw new NotFoundException(`Incident ${incidentId} introuvable.`);
    if (incident.type !== "nrbc" && !incident.nrbc) throw new ConflictException(`${incidentId} n'est pas un incident NRBC : changez d'abord sa nature sur sa fiche.`);
    if (incident.st === "closed" || incident.archived) throw new ConflictException(`${incidentId} est clos.`);
    // Substance, ampleur et rejet n'ont de sens que pour la famille chimique.
    const nrbc: NrbcDetails =
      sent.family === "C"
        ? { family: "C", ...(sent.substanceId ? { substanceId: sent.substanceId } : {}), ...(sent.spill ? { spill: sent.spill } : {}), ...(sent.release ? { release: sent.release } : {}) }
        : { family: sent.family };
    const substance = nrbc.substanceId ? await this.catalog.findById(nrbc.substanceId) : null;
    if (nrbc.substanceId && !substance) throw new BadRequestException(`Substance inconnue : ${nrbc.substanceId}`);
    const was = incident.nrbc;
    const same = was?.family === nrbc.family && was.substanceId === nrbc.substanceId && was.spill === nrbc.spill && was.release === nrbc.release;
    const saved = this.domain.updateIncident(incidentId, { nrbc });
    if (!saved || same) return saved ?? incident;
    const isolationM = (nrbc.spill === "small" ? substance?.small : substance?.large)?.isolationM;
    const named = substance ? `${substance.labels.fr}${substance.un ? ` (UN ${substance.un})` : ""}` : `famille ${nrbc.family}`;
    this.domain.pushFeed(`Danger NRBC identifié : ${named}${isolationM ? `, isolement ${isolationM} m` : ""}`, "bg-danger-500", incidentId);
    // Le COIA aussi : la nature du danger décide d'un PC FAR, ou des renforts à lui donner.
    const told = [...everyoneOn(this.domain, this.users, saved, CIVIL_TOLD), ...this.users.listByRole("coia").map((u) => u.matricule)];
    const to = [...new Set(told.map((m) => m.toLowerCase()))].filter((m) => m !== by.toLowerCase());
    if (to.length > 0) {
      this.notices.push(to, {
        kind: "hazard", incidentId, titre: saved.titre, family: nrbc.family,
        ...(substance ? { substance: { fr: substance.labels.fr, en: substance.labels.en, ar: substance.labels.ar } } : {}),
        ...(isolationM ? { isolationM } : {}),
        byName: accountName(this.users, by),
      });
    }
    return saved;
  }

  /**
   * Panache d'un incident NRBC à l'échéance H+`hour`, pour les référentiels
   * demandés. La direction retenue est celle du pas de prévision correspondant
   * — c'est ce qui fait « évoluer » le panache quand l'opérateur balaie les
   * échéances.
   */
  async plume(incidentId: string, models: PlumeModelId[], hour: number): Promise<PlumeResult> {
    const incident = this.domain.listIncidents().find((i) => i.id === incidentId);
    if (!incident) throw new NotFoundException(`Incident ${incidentId} introuvable.`);
    if (!incident.nrbc) throw new BadRequestException(`L'incident ${incidentId} n'a pas de volet NRBC.`);
    if (incident.nrbc.family !== "C") {
      // ATP-45 couvre aussi B et N, mais avec d'autres gabarits — hors des
      // phases 1-3 (ADR 0005). Ne rien dessiner vaut mieux qu'un gabarit faux.
      throw new BadRequestException("Le panache n'est disponible que pour la famille chimique (C) dans cette phase.");
    }
    const substance = incident.nrbc.substanceId ? await this.catalog.findById(incident.nrbc.substanceId) : null;
    // Planification prudente : sans ampleur déclarée, on retient le grand
    // déversement (l'enveloppe), jamais l'hypothèse optimiste.
    const spill = incident.nrbc.spill ?? "large";

    const [lon, lat] = incident.ll;
    const wind = await this.windAt(lat, lon, hour);
    return this.drawn(incidentId, [lon, lat], substance, spill, wind, models, hour);
  }

  /**
   * Panache d'une HYPOTHÈSE (ADR 0105) : un point, une substance, une ampleur
   * et un vent donnés, sans incident ni prévision. Les mêmes gabarits que pour
   * un incident, par la même fonction : une fiche du registre et une opération
   * en cours ne peuvent pas tracer deux panaches différents du même rejet.
   */
  async hypothesis(h: PlumeHypothesis, models: PlumeModelId[]): Promise<PlumeResult> {
    const substance = h.substanceId ? await this.catalog.findById(h.substanceId) : null;
    if (h.substanceId && !substance) throw new BadRequestException(`Substance inconnue : ${h.substanceId}`);
    const wind: PlumeWind = { speedKmh: h.windKmh, fromDeg: h.windFromDeg, time: null, isDay: !h.night };
    return this.drawn(null, h.ll, substance, h.spill, wind, models, 0);
  }

  /** Les zones des référentiels demandés, et ce qui les explique. */
  private drawn(
    incidentId: string | null,
    source: [number, number],
    substance: Substance | null,
    spill: NrbcSpill,
    wind: PlumeWind | null,
    models: PlumeModelId[],
    hour: number,
  ): PlumeResult {
    const wanted = models.length > 0 ? models : [...PLUME_MODELS];
    const zones: PlumeZone[] = [];
    if (wanted.includes("atp45")) {
      zones.push(...atp45Zones(source, wind?.speedKmh ?? null, wind?.fromDeg ?? null));
    }
    if (wanted.includes("erg") && substance) {
      // Une substance du catalogue peut ne PAS porter de distances ERG : sa
      // fiche opérationnelle est renseignée, la table 1 ne l'est pas encore
      // (lot N-3). Le gabarit ERG est alors simplement indisponible pour elle —
      // on ne dessine pas un périmètre inventé sous prétexte d'avoir quelque
      // chose à montrer.
      const distances = spill === "small" ? substance.small : substance.large;
      if (distances) {
        zones.push(...ergZones(source, distances, wind?.isDay ?? true, wind?.fromDeg ?? null));
      }
    }

    return {
      incidentId,
      substance: substance
        ? {
            id: substance.id,
            un: substance.un,
            ergGuide: substance.ergGuide,
            labels: substance.labels,
            ergVerified: substance.ergVerified,
            // Le client doit pouvoir distinguer « pas de gabarit ERG demandé »
            // de « gabarit demandé mais distances inconnues » : sans cela, une
            // carte sans cercle laisse croire à une panne.
            hasErgDistances: !!(substance.small && substance.large),
          }
        : null,
      spill,
      hour,
      wind,
      zones,
      // ERG sans substance déclarée = rien à dessiner : le modèle est retiré de
      // la réponse pour que l'interface explique l'absence au lieu de la subir.
      models: wanted.filter((m) => m !== "erg" || substance !== null),
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Vent prévu au point du rejet, au pas horaire H+`hour`. `null` quand la
   * prévision est indisponible — le panache dégrade alors en zones non
   * directionnelles au lieu d'inventer une direction.
   */
  private async windAt(lat: number, lon: number, hour: number): Promise<PlumeWind | null> {
    const series = await this.weather.pointSeries(lat, lon);
    if (!series || series.times.length === 0) return null;
    // Les heures Open-Meteo sont en UTC au format « YYYY-MM-DDTHH:00 » : on
    // cale H+0 sur le pas de l'heure UTC courante, puis on décale de `hour`.
    const nowKey = new Date().toISOString().slice(0, 13);
    let base = series.times.findIndex((t) => t.slice(0, 13) === nowKey);
    if (base < 0) base = 0;
    const idx = Math.min(base + hour, series.times.length - 1);
    const time = series.times[idx];
    return {
      speedKmh: series.wind[idx] ?? 0,
      fromDeg: series.windDir[idx] ?? 0,
      time,
      isDay: isLocalDay(time),
    };
  }
}
