// ============================================================================
// IRIS — cas d'usage du registre des scénarios (ADR 0100)
//
// Inscrire un scénario, modifier son hypothèse, enregistrer le résultat d'un
// calcul, écrire la leçon, relier ce qu'elle a fait écrire, archiver, retirer.
// L'auteur de chaque geste est le compte de la session (nom relu dans le
// registre des comptes) et l'heure celle du serveur : rien de cela ne vient du
// corps de la requête.
//
// L'ÉPREUVE DES MOYENS n'est jamais enregistrée : elle est recalculée à chaque
// lecture, sur les moyens du moment. Des places libres gardées dans une fiche
// seraient fausses le lendemain.
//
// Un compte civil ne lit rien des moyens militaires (ADR 0041) : ni dans
// l'épreuve, ni dans ce qu'un calcul dit avoir atteint, ni dans un texte.
// ============================================================================

import { Inject, Injectable } from "@nestjs/common";
import {
  ScenarioNotFoundError,
  ScenarioValidationError,
  createScenario,
  editScenario,
  linkScenario,
  naturalStatus,
  recordResult,
  removeScenario,
  setScenarioStatus,
  sortScenarios,
  trialQuestion,
  writeLesson,
  type ResultInput,
  type Scenario,
  type ScenarioActor,
  type ScenarioInput,
  type ScenarioLink,
  type ScenarioReach,
  type ScenarioStatus,
  type ScenariosState,
} from "@/modules/simulations/domain/scenarios";
import { reportOf, trialOf, type MeansKind, type MeansReach, type Trial, type TrialReport } from "@/modules/simulations/domain/trial";
import {
  SCENARIOS_CLOCK,
  SCENARIOS_DIRECTORY,
  SCENARIOS_EVENTS,
  SCENARIOS_REGISTERS,
  SCENARIOS_STORE,
  type ScenariosClock,
  type ScenariosDirectory,
  type ScenariosEvents,
  type ScenariosRegisters,
  type ScenariosStore,
} from "@/modules/simulations/ports/scenarios.ports";

/** Le geste est refusé à ce compte (région, ou droit qui ne va pas avec le geste). */
export class ScenarioForbiddenError extends Error {}

/**
 * Ce que le compte voit des moyens. Un compte civil ne voit rien des moyens
 * militaires que le PC FAR n'a pas partagés (ADR 0041) : le registre les lui
 * tait, dans l'épreuve comme dans ce qu'un calcul a enregistré.
 */
export interface MeansSight {
  /** Compte civil : il ne voit pas tous les moyens, et ce qu'il compte n'est pas tout le pays. */
  readonly civil: boolean;
  /** Le compte voit-il ce moyen ? */
  sees(kind: MeansKind, id: string): boolean;
  /** Ce texte nomme-t-il un moyen que le compte ne voit pas ? */
  cites(text: string): boolean;
  /** Le même contenu, ces noms remplacés. */
  mask<T>(value: T): T;
}

/** Ce que le compte de la session a le droit de faire, et ce qu'il lit des moyens. */
export interface ScenariosReader {
  canWrite: boolean;
  canDelete: boolean;
  username: string;
  /** Région du compte, quand il n'en tient qu'une : il ne joue que chez lui. */
  region?: string;
  means: MeansReach;
  sight: MeansSight;
}

/** Ce qu'un calcul dit avoir atteint porte la nature du moyen et l'identifiant de sa fiche (`h:H4`, `u:U7`, `a:AB-01`). */
const REACH_KIND: Partial<Record<ScenarioReach["kind"], MeansKind>> = { hospital: "hospital", unit: "unit", shelter: "shelter" };

/** Un scénario tel que l'écran le reçoit : sa fiche, son épreuve, ce qu'on peut en faire. */
export interface ScenarioView extends Omit<Scenario, "seeded" | "before"> {
  /** Le bilan posé face aux moyens du moment ; recalculé à chaque lecture. */
  trial: Trial;
  /** Ce compte peut modifier cette fiche (droit d'écriture et bonne région). */
  mayWrite: boolean;
  /** L'état que le scénario reprendrait en sortant de l'archive. */
  reopensAs: ScenarioStatus;
}

/** Le registre tel que l'écran le reçoit. */
export interface ScenariosRegisterView {
  scenarios: ScenarioView[];
  canCreate: boolean;
  canDelete: boolean;
  /** La région du compte, quand elle borne ce qu'il peut jouer. */
  region: string | null;
}

@Injectable()
export class ScenariosService {
  private state: ScenariosState;

  constructor(
    @Inject(SCENARIOS_STORE) private readonly store: ScenariosStore,
    @Inject(SCENARIOS_DIRECTORY) private readonly directory: ScenariosDirectory,
    @Inject(SCENARIOS_EVENTS) private readonly events: ScenariosEvents,
    @Inject(SCENARIOS_REGISTERS) private readonly registers: ScenariosRegisters,
    @Inject(SCENARIOS_CLOCK) private readonly clock: ScenariosClock,
  ) {
    this.state = this.store.load();
  }

  // --- lectures -------------------------------------------------------------

  view(reader: ScenariosReader): ScenariosRegisterView {
    const means = this.registers.means();
    return {
      scenarios: sortScenarios(this.state.scenarios).map((s) => this.viewOf(s, reader, means)),
      canCreate: reader.canWrite,
      canDelete: reader.canDelete,
      region: reader.region ?? null,
    };
  }

  /** Les scénarios tels qu'un autre module les lit (accueil de section, Copilot). */
  facts(): readonly Pick<Scenario, "id" | "name" | "hazard" | "place" | "status" | "updatedAt">[] {
    return this.state.scenarios.map(({ id, name, hazard, place, status, updatedAt }) => ({ id, name, hazard, place, status, updatedAt }));
  }

  /** Un scénario nommé, pour un autre module (un exercice qui part de lui). */
  find(id: string): Scenario | undefined {
    return this.state.scenarios.find((s) => s.id === id);
  }

  /**
   * Le registre qu'un exercice emporte (ADR 0108) : la fiche jouée, seule, avec
   * son hypothèse, son résultat et son bilan. La marque « donnée de
   * démonstration » tombe : dans l'exercice, cette fiche est celle qu'on joue.
   * Le numéro suivant reste celui de la station, pour qu'une fiche créée dans
   * l'exercice ne prenne jamais la référence d'une fiche du réel.
   */
  exerciseStart(id: string): ScenariosState | undefined {
    const played = this.find(id);
    if (!played) return undefined;
    const { seeded: _seeded, ...sheet } = played;
    return { ...this.state, scenarios: [sheet] };
  }

  // --- écritures ------------------------------------------------------------

  create(input: ScenarioInput, reader: ScenariosReader): ScenariosRegisterView {
    this.mayWrite(reader);
    const place = this.settle(input);
    this.inRegion(place.region, reader);
    return this.commit(createScenario(this.state, { ...input, place }, this.actor(reader), this.at()), reader);
  }

  edit(id: string, input: ScenarioInput, reader: ScenariosReader): ScenariosRegisterView {
    this.mayWrite(reader);
    this.ownScenario(id, reader);
    const place = this.settle(input);
    this.inRegion(place.region, reader);
    return this.commit(editScenario(this.state, id, { ...input, place }, this.actor(reader), this.at()), reader);
  }

  /**
   * Enregistrer ce qu'un calcul a rendu. Le front d'un feu et la lame d'une
   * crue se calculent au poste, sur le relief : c'est lui qui apporte les
   * chiffres. Le panache et le séisme viennent du serveur (`compute`).
   */
  record(id: string, result: ResultInput, reader: ScenariosReader): ScenariosRegisterView {
    this.mayWrite(reader);
    this.ownScenario(id, reader);
    return this.commit(recordResult(this.state, id, result, this.actor(reader), this.at()), reader);
  }

  lesson(id: string, text: string, reader: ScenariosReader): ScenariosRegisterView {
    this.mayWrite(reader);
    this.ownScenario(id, reader);
    return this.commit(writeLesson(this.state, id, text, this.actor(reader), this.at()), reader);
  }

  link(id: string, link: ScenarioLink, reader: ScenariosReader): ScenariosRegisterView {
    this.mayWrite(reader);
    this.ownScenario(id, reader);
    return this.commit(linkScenario(this.state, id, link, this.actor(reader), this.at()), reader);
  }

  setStatus(id: string, status: unknown, reader: ScenariosReader): ScenariosRegisterView {
    this.mayWrite(reader);
    this.ownScenario(id, reader);
    return this.commit(setScenarioStatus(this.state, id, status, this.actor(reader), this.at()), reader);
  }

  remove(id: string, reader: ScenariosReader): ScenariosRegisterView {
    if (!reader.canDelete) throw new ScenarioForbiddenError("Retirer un scénario revient au Super Administrateur.");
    this.ownScenario(id, reader);
    return this.commit(removeScenario(this.state, id), reader);
  }

  /** Relier un exercice à son scénario, depuis le module des exercices. */
  noteExercise(id: string, exerciseId: string, label: string, username: string): void {
    const actor = { username, name: this.directory.nameOf(username) };
    try {
      this.state = linkScenario(this.state, id, { kind: "exercise", id: exerciseId, label }, actor, this.at());
      this.store.save(this.state);
      this.events.changed();
    } catch {
      // Un scénario retiré entre-temps ne doit pas faire échouer l'ouverture d'un exercice.
    }
  }

  /**
   * L'épreuve des moyens d'un bilan posé, hors de toute fiche (ADR 0107) : ce
   * qu'une région aurait à fournir si ce bilan s'ajoutait. Rien n'est gardé.
   * Comme l'épreuve d'une fiche, elle ne compte et ne nomme que les moyens que
   * le compte voit (ADR 0041).
   */
  trial(question: { region?: unknown; toll?: unknown }, reader: ScenariosReader): TrialReport {
    const { region, toll } = trialQuestion(question);
    const seen = this.registers.means().filter((m) => reader.sight.sees(m.kind, m.id));
    return reportOf(toll, seen, region, reader.means, reader.sight.civil);
  }

  // --- règles de service -----------------------------------------------------

  private viewOf(s: Scenario, reader: ScenariosReader, means: ReturnType<ScenariosRegisters["means"]>): ScenarioView {
    const { seeded: _seeded, before: _before, ...rest } = s;
    const { sight } = reader;
    // L'épreuve ne compte que les moyens que le compte voit : un civil n'y lit pas la capacité militaire.
    const seen = means.filter((m) => sight.sees(m.kind, m.id));
    const result = s.result ? { ...s.result, reached: s.result.reached.filter((r) => this.shows(r, sight, means)) } : null;
    // Un nom resté dans un texte libre (nom du scénario, note, leçon) est remplacé : la fiche reste lisible sans lui.
    return sight.mask({
      ...rest,
      result,
      trial: trialOf(s.toll, seen, s.place.region, reader.means),
      mayWrite: reader.canWrite && this.sameRegion(s.place.region, reader),
      reopensAs: naturalStatus(s),
    });
  }

  /**
   * Ce compte lit-il ce que le calcul a atteint ? Un hôpital, une unité ou un
   * abri se jugent sur leur fiche ; ce qui n'en a plus (moyen retiré, résultat
   * enregistré avant que l'identifiant soit celui de la fiche) se juge sur son nom.
   */
  private shows(r: ScenarioReach, sight: MeansSight, means: ReturnType<ScenariosRegisters["means"]>): boolean {
    if (sight.cites(r.name)) return false;
    const kind = REACH_KIND[r.kind];
    if (!kind) return true;
    const id = r.id.replace(/^[a-z]:/, "");
    return !means.some((m) => m.kind === kind && m.id === id) || sight.sees(kind, id);
  }

  /** La province et la région du point, quand la saisie ne les donne pas : c'est le territoire qui tranche. */
  private settle(input: ScenarioInput): { label: string; province: string; region: string; ll: [number, number] } {
    const place = input.place ?? ({} as ScenarioInput["place"]);
    const ll = place.ll;
    if (!Array.isArray(ll) || ll.length !== 2) throw new ScenarioValidationError("Le scénario a besoin d'un point sur la carte.");
    const found = this.registers.placeAt(ll as [number, number]);
    const province = place.province || found?.province || "";
    const region = this.registers.regionOf(province) ?? found?.region ?? place.region ?? "";
    return { label: place.label ?? "", province, region, ll: ll as [number, number] };
  }

  private mayWrite(reader: ScenariosReader): void {
    if (!reader.canWrite) throw new ScenarioForbiddenError("Jouer un scénario revient à ceux qui préparent la décision.");
  }

  private sameRegion(region: string, reader: ScenariosReader): boolean {
    return !reader.region || reader.region === region;
  }

  private inRegion(region: string, reader: ScenariosReader): void {
    if (!this.sameRegion(region, reader)) throw new ScenarioForbiddenError(`Ce compte ne joue que la région ${reader.region}.`);
  }

  /** Le scénario existe, et il est de la région du compte. */
  private ownScenario(id: string, reader: ScenariosReader): Scenario {
    const s = this.state.scenarios.find((x) => x.id === id);
    if (!s) throw new ScenarioNotFoundError(`Scénario ${id} introuvable.`);
    this.inRegion(s.place.region, reader);
    return s;
  }

  private actor(reader: ScenariosReader): ScenarioActor {
    return { username: reader.username, name: this.directory.nameOf(reader.username) };
  }

  private at(): string {
    return this.clock.now().toISOString();
  }

  private commit(state: ScenariosState, reader: ScenariosReader): ScenariosRegisterView {
    this.state = state;
    this.store.save(state);
    this.events.changed();
    return this.view(reader);
  }
}
