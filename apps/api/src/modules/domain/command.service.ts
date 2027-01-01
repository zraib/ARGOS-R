import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import {
  CommandInputError,
  CommandStateError,
  act,
  activateFar,
  attachFar,
  endFar,
  farActive,
  installTactical,
  proposeClosure,
  proposeEnd,
  refuseClosure,
  reopen,
  requestCommand,
  seatHeld,
  seatIn,
  seatOut,
  assertPostFor,
  seatRole,
  seatSwap,
  type SeatWanted,
  validateClosure,
} from "@/modules/domain/command.rules";
import { ClosingService, type StandingEntry } from "@/modules/domain/closing.service";
import { DeploymentService, type DeploymentChange, type DeploymentMove } from "@/modules/domain/deployment.service";
import { DomainService, unitsNamedOn } from "@/modules/domain/domain.service";
import type { CommandAct, CommandSeat, FeedTint, Incident } from "@/modules/domain/domain.types";
import { accountName } from "@/modules/iam/account-name";
import { UsersService } from "@/modules/iam/users.service";
import { NoticesService } from "@/modules/realtime/notices.service";
import type { CommandStep } from "@/modules/realtime/realtime.service";
import { FAR_ROLES, mayDeploy, PCT_ROLES, REGIONAL_ROLES, type ResponsibilityKind } from "@/shared/responsibilities";
import type { MeansKind } from "@/shared/sides";
import type { Role } from "@/shared/permissions";

// ============================================================================
// IRIS — le dispositif militaire et la clôture d'un incident (ADR 0042)
//
// « Le dispositif côté militaire est déclenché depuis le centre opérationnel
// interarmées, qui déclenche un PC FAR pour un incident ou mission. » Le geste
// a trois effets, faits ENSEMBLE ici : la fiche dit qui commande depuis quand,
// chaque officier désigné est déployé (il voit l'opération), et chacun reçoit
// une alerte qui l'y mène.
//
// Les règles sont dans `command.rules.ts`, les droits sur les routes.
// ============================================================================

/** Un poste à composer : le chef est obligatoire, les cellules se complètent plus tard. */
export interface FarTeam {
  chef: string;
  planification?: string;
  operations?: string;
  logistique?: string;
}
export interface TacticalTeam {
  /** Vide : tout l'incident. */
  zone?: string;
  chef: string;
  securite?: string;
  operations?: string;
  logistique?: string;
}
export interface Activation {
  far?: FarTeam;
  /** Confier l'incident à un PC FAR déjà activé pour celui-ci. */
  leadId?: string;
  tactical?: TacticalTeam;
  note?: string;
}

/** Qui agit, tel que la session le donne. */
export interface CommandActor {
  username: string;
  role: Role;
}

/** La gravité, telle que le fil la dit. */
const SEVERITY_SAID: Record<Incident["sev"], string> = { high: "Critique", medium: "Modérée", low: "Faible" };

const FAR_SEATS = { chef: "far_chef", planification: "far_planification", operations: "far_operations", logistique: "far_logistique" } as const;
const PCT_SEATS = { chef: "pct_chef", securite: "pct_securite", operations: "pct_operations", logistique: "pct_logistique" } as const;
/** Ceux qui valident une clôture. */
const CLOSERS: readonly Role[] = ["coia", "strategic", "interieur"];

/** Une règle refusée → son code HTTP. */
function rule<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof CommandInputError) throw new BadRequestException(e.message);
    if (e instanceof CommandStateError) throw new ConflictException(e.message);
    throw e;
  }
}

type Entity = { kind: ResponsibilityKind; id: string };

/** Ceux qui ont mis quelque chose dans l'opération : unités, sites, parcs qui ont prêté du matériel. */
const lenders = (standing: readonly StandingEntry[]): Entity[] => standing.flatMap((e) => [...(e.kind === "equipment" ? [{ kind: "equipment" as const, id: e.id }] : []), ...(e.means ?? [])]);

/** Ceux que la fiche de l'incident nomme, sous-incidents compris. */
const namedOn = (inc: Incident): Entity[] => [
  ...unitsNamedOn(inc).map((id) => ({ kind: "unit" as const, id })),
  ...[inc, ...(inc.subIncidents ?? [])].flatMap((s) => s.responders?.hospitals ?? []).map((id) => ({ kind: "hospital" as const, id })),
  ...(inc.responders?.morgues ?? []).map((id) => ({ kind: "morgue" as const, id })),
];

const blesses = (n: number) => `${n} blessé${n > 1 ? "s" : ""}`;

/** Les blessés, les corps et les sans-abri qui empêchent de clore, dits comme on les dirait au téléphone ; vide si plus personne n'attend. */
function stillWaiting(standing: readonly StandingEntry[]): string {
  const said = ({ kind, count = 0, label }: StandingEntry): string => {
    if (kind === "evacuating") return `${blesses(count)} en route vers un établissement`;
    if (kind === "homeless") return `${count} personne${count > 1 ? "s" : ""} sans abri (${label})`;
    return kind === "body" ? `${count} corps sans morgue au point « ${label} »` : `${blesses(count)} en attente au point « ${label} »`;
  };
  return standing.filter((e) => e.fate === "blocks").map(said).join(", ");
}

@Injectable()
export class CommandService {
  constructor(
    private readonly domain: DomainService,
    private readonly deployment: DeploymentService,
    private readonly users: UsersService,
    private readonly notices: NoticesService,
    private readonly closing: ClosingService,
  ) {
    // Un site ouvert pour l'opération reste ouvert après elle : c'est son responsable qui le ferme, une fois vide.
    const sites = (id: string): StandingEntry[] =>
      this.domain.sitesServing(id).map(({ kind, id, nom, people }) => ({ kind, fate: "stays", id, label: nom, count: people, means: [{ kind, id }] }));
    this.closing.register("les sites", {
      standing: sites,
      retreat: { standing: (id) => sites(id).filter((e) => this.domain.sideOf(e.kind as MeansKind, e.id) === "military") },
    });
    // Un officier déployé, redéployé ou retiré par un autre chemin (la fiche,
    // la carte, une suppression) : la composition des postes le suit.
    this.deployment.follow(
      (move, actor) => this.reseat(move, actor),
      (id, roles, wanted) => {
        const inc = this.domain.findIncident(id);
        if (inc) rule(() => assertPostFor(inc, seatRole(inc, roles, wanted)));
      },
    );
  }

  /** Le Ministère de l'Intérieur déclenche l'intervention : le COIA est prévenu pour composer le PC FAR. */
  request(id: string, actor: CommandActor, note?: string): Incident {
    const inc = this.incident(id);
    const a = this.act(actor, note);
    const command = rule(() => requestCommand(inc, a));
    this.record(inc, { command }, `Dispositif militaire demandé par ${a.byName}`, "bg-danger-500");
    this.tell(this.byRole(["coia"]), inc, "requested", a);
    return this.incident(id);
  }

  /** Le COIA active un PC FAR, ou confie l'incident à celui qui en conduit déjà un autre. */
  activate(id: string, input: Activation, actor: CommandActor): Incident {
    const inc = this.incident(id);
    const a = this.act(actor, input.note);
    if (!input.far === !input.leadId) {
      throw new BadRequestException("Désignez le chef du PC FAR, ou le PC FAR déjà activé à qui confier l'incident.");
    }
    // Tout est vérifié AVANT le premier déploiement : une composition refusée ne laisse rien à moitié fait.
    const farSeats = input.far ? this.seats(input.far, FAR_SEATS) : [];
    const pctSeats = input.tactical ? this.seats(input.tactical, PCT_SEATS) : [];
    this.refuseDoubles([...farSeats, ...pctSeats]);
    let command = rule(() => (input.leadId ? attachFar(inc, this.incident(input.leadId), a) : activateFar(inc, a, farSeats)));
    if (input.tactical) {
      const { zone } = input.tactical;
      const withFar = command;
      command = rule(() => installTactical(inc, withFar, a, zone, pctSeats));
    }
    const chef = command.far?.seats.find((s) => s.role === "far_chef")?.name ?? "";
    this.deployAll(id, [...farSeats, ...pctSeats], actor);
    this.record(
      inc,
      // Un incident qu'un PC FAR prend en main n'est plus seulement ouvert : il est en cours.
      { command, ...(inc.st === "open" ? { st: "prog" as const } : {}) },
      input.leadId ? `PC FAR de ${input.leadId} chargé aussi de ${id} — par ${a.byName}` : `PC FAR activé, chef ${chef} — par ${a.byName}`,
      "bg-or-500",
    );
    this.tell([...command.far!.seats, ...pctSeats].map((s) => s.matricule), inc, "activated", a);
    // Les autorités de la région et le Ministère savent que l'intervention est lancée.
    this.tell(this.partners(inc), inc, "activated", a);
    return this.incident(id);
  }

  /** Un PC tactique de plus, sur sa zone. */
  installTactical(id: string, team: TacticalTeam, actor: CommandActor): Incident {
    const inc = this.incident(id);
    const a = this.act(actor);
    const seats = this.seats(team, PCT_SEATS);
    this.refuseDoubles(seats);
    const command = rule(() => installTactical(inc, inc.command, a, team.zone, seats));
    this.deployAll(id, seats, actor);
    const post = command.tactical![command.tactical!.length - 1];
    this.record(inc, { command }, `${post.id} installé${post.zone ? ` — ${post.zone}` : ""}, chef ${seats[0].name} — par ${a.byName}`, "bg-or-500");
    this.tell([...seats.map((s) => s.matricule), ...this.farOf(inc)], inc, "tactical_installed", { ...a, ...(post.zone ? { note: post.zone } : {}) });
    return this.incident(id);
  }

  /**
   * Relève un officier de l'opération. Celui qui le remplace reprend sa fonction
   * du même geste : tout est vérifié avant, un PC ne reste pas sans chef parce
   * qu'une seconde désignation a échoué (ADR 0078).
   */
  relieve(id: string, matricule: string, actor: CommandActor, successor?: string): DeploymentChange & { successor?: string } {
    if (!successor) return this.deployment.withdraw(id, matricule, actor.username, actor.role);
    const inc = this.incident(id);
    const a = this.act(actor);
    const held = seatHeld(inc, matricule);
    if (!held) throw new BadRequestException(`${matricule} ne tient aucune fonction d'un PC sur ${id} : retirez-le, puis désignez l'autre.`);
    const role = held.seat.role as Role;
    if (!mayDeploy(actor.role, [role])) throw new ForbiddenException(`${held.seat.name} ne relève pas de votre désignation.`);
    const next = this.seatFor(successor, role);
    const command = rule(() => seatSwap(inc, matricule, next));
    const change = this.deployment.withdraw(id, matricule, actor.username, actor.role, { silent: true });
    this.deployment.deploy(id, next.matricule, actor.username, actor.role, { silent: true });
    this.record(inc, { command }, `${next.name} remplace ${held.seat.name} — par ${a.byName}`, "bg-or-500");
    this.mirror(id);
    this.tell([matricule], inc, "relieved", a);
    this.tell([next.matricule], inc, "designated", a, undefined, next);
    this.tellTeam(id, next, held.post?.id, "joined", a);
    return { ...change, successor: next.matricule };
  }

  /** Le chef du PC FAR juge l'opération terminée : le COIA est prévenu. */
  proposeEnd(id: string, actor: CommandActor, note?: string): Incident {
    const inc = this.incident(id);
    const a = this.act(actor, note);
    const command = rule(() => proposeEnd(inc, a));
    this.record(inc, { command }, `Fin du PC FAR proposée par ${a.byName}`, "bg-or-500");
    this.tell(this.byRole(["coia"]), inc, "end_proposed", a);
    return this.incident(id);
  }

  /**
   * Le COIA met fin au PC FAR : ses officiers, ceux du PC tactique et les unités
   * militaires quittent l'opération. Elle continue sous le PC opérationnel, qui
   * reprend le tri ; ce que lui ne peut pas faire (lever un barrage militaire)
   * l'est donc avant (ADR 0063).
   */
  async end(id: string, actor: CommandActor, note?: string): Promise<Incident> {
    const inc = this.incident(id);
    const a = this.act(actor, note);
    rule(() => endFar(inc, a));
    const held = await this.leaving(inc);
    const led = held.map((h) => h.over).filter((i) => i !== inc);
    for (const { over, standing } of held) {
      const left = standing.filter((e) => e.fate === "blocks");
      if (left.length > 0) throw new ConflictException(`${over.id} : avant de se retirer, le PC FAR ou le PC tactique lève ${left.map((e) => `« ${e.label} »`).join(", ")}. Personne ne pourrait le faire après eux.`);
    }
    const command = rule(() => endFar(inc, a));
    const leaving = [...(inc.command?.far?.leadId ? [] : this.farOf(inc)), ...[inc, ...led].flatMap((i) => this.tacticalOf(i))];
    this.record(inc, { command }, `PC FAR terminé — par ${a.byName}`, "bg-rdia-500");
    for (const other of led) {
      this.record(other, { command: rule(() => endFar(other, { ...a, note: a.note ?? `Fin du PC FAR de ${id}` })) }, `PC FAR terminé — par ${a.byName}`, "bg-rdia-500");
    }
    for (const i of [inc, ...led]) {
      for (const p of this.users.listDeployedOn(i.id)) {
        if (p.roles.some((r) => FAR_ROLES.includes(r as Role) || PCT_ROLES.includes(r as Role))) {
          this.deployment.withdraw(i.id, p.matricule, actor.username, undefined, { silent: true });
        }
      }
    }
    for (const { over, standing } of held) {
      // Close, l'opération n'a plus rien à reprendre ; en cours, elle revient aux civils de la région.
      const heirs = over.st === "closed" ? [] : this.partners(over);
      this.tell(heirs, over, "handed_over", a);
      if (over === inc) this.tell(leaving.filter((m) => !heirs.includes(m)), over, "ended", a);
      this.tellResponsables(lenders(standing.filter((e) => e.fate === "ends")), over, "ended", a, [...leaving, ...heirs]);
      await this.closing.settle(over.id, actor, "far");
    }
    return this.incident(id);
  }

  /** Ce que tient encore un PC FAR qui se retirerait : ici, et dans les opérations qu'il conduit en plus, nommées. */
  async heldByFar(id: string): Promise<StandingEntry[]> {
    const held = await this.leaving(this.incident(id));
    return held.flatMap(({ over, standing }) => (over.id === id ? standing : standing.map((e) => ({ ...e, label: [e.label, over.id].filter(Boolean).join(" · ") }))));
  }

  /** Activé pour cet incident, un PC FAR quitte aussi ceux qu'il conduit en plus. */
  private leaving(inc: Incident): Promise<{ over: Incident; standing: StandingEntry[] }[]> {
    const led = inc.command?.far?.leadId ? [] : this.ledBy(inc.id);
    return Promise.all([inc, ...led].map(async (over) => ({ over, standing: await this.closing.standing(over.id, "far") })));
  }

  /** Le terrain est dit terminé : par le PC tactique, le PC FAR, le PC opérationnel ou le Ministère de l'Intérieur. */
  proposeClosure(id: string, actor: CommandActor, note?: string): Incident {
    const inc = this.incident(id);
    const a = this.act(actor, note);
    const closure = rule(() => proposeClosure(inc, a));
    this.record(inc, { closure }, `Clôture proposée par ${a.byName}`, "bg-or-500");
    this.tell([...this.byRole(CLOSERS), ...this.farOf(inc), ...this.tacticalOf(inc)], inc, "closure_proposed", a);
    return this.incident(id);
  }

  /** L'autorité renvoie la proposition, avec ce qui reste à faire. */
  refuseClosure(id: string, actor: CommandActor, note?: string): Incident {
    const inc = this.incident(id);
    const a = this.act(actor, note);
    const proposer = inc.closure?.proposed?.by;
    const closure = rule(() => refuseClosure(inc, a));
    this.record(inc, { closure }, `Clôture renvoyée par ${a.byName}`, "bg-danger-500");
    this.tell([...(proposer ? [proposer] : []), ...this.tacticalOf(inc)], inc, "closure_refused", a);
    return this.incident(id);
  }

  /**
   * L'autorité clôt l'incident : ses unités sont relevées, ce qui n'a pas
   * commencé s'annule, et chacun de ceux qui y servaient l'apprend (ADR 0061).
   * Le PC FAR reste en place : son chef en propose la fin.
   */
  async close(id: string, actor: CommandActor, note?: string): Promise<Incident> {
    const inc = this.incident(id);
    const a = this.act(actor, note);
    rule(() => validateClosure(inc, a));
    const standing = await this.closing.standing(id);
    const waiting = stillWaiting(standing);
    if (waiting) throw new ConflictException(`${id} ne se clôt pas encore : ${waiting}. Renvoyez la proposition, ou attendez qu'ils soient pris en charge.`);
    const closure = rule(() => validateClosure(inc, a));
    this.record(inc, { closure, st: "closed" }, `Incident clos — validé par ${a.byName}`, "bg-rdia-500");
    const command = [...this.farOf(inc), ...this.tacticalOf(inc), ...this.partners(inc), ...this.byRole(["coia"])];
    this.tell(command, inc, "closed", a);
    this.tellResponsables([...lenders(standing), ...namedOn(inc)], inc, "closed", a, command);
    await this.closing.settle(id, actor);
    return this.incident(id);
  }

  reopen(id: string, actor: CommandActor, note?: string): Incident {
    const inc = this.incident(id);
    const a = this.act(actor, note);
    const closure = rule(() => reopen(inc, a));
    this.record(inc, { closure, st: "prog" }, `Incident rouvert par ${a.byName}`, "bg-danger-500");
    this.tell([...this.farOf(inc), ...this.tacticalOf(inc), ...this.partners(inc), ...this.byRole(["coia"])], inc, "reopened", a);
    return this.incident(id);
  }

  /**
   * La gravité a changé sur la fiche : le fil le dit. Devenu critique, l'incident
   * peut demander un PC FAR ou des renforts : ceux qui en décident et ceux qui
   * le conduisent l'apprennent aussitôt.
   */
  regraded(inc: Incident, actor: CommandActor): void {
    const a = this.act(actor);
    this.record(inc, {}, `Gravité passée à « ${SEVERITY_SAID[inc.sev]} » par ${a.byName}`, inc.sev === "high" ? "bg-danger-500" : "bg-or-500");
    if (inc.sev !== "high") return;
    this.tell([...this.farOf(inc), ...this.tacticalOf(inc), ...this.partners(inc), ...this.byRole(["coia", "strategic"])], inc, "aggravated", a);
  }

  /** Les incidents qu'un PC FAR conduit en plus de celui pour lequel il a été activé. */
  ledBy(leadId: string): Incident[] {
    return this.domain.listIncidents().filter((i) => farActive(i) && i.command?.far?.leadId === leadId);
  }

  /**
   * Un officier du PC FAR déclare un second incident : son PC FAR le conduit
   * aussi, sans quoi il perdrait de vue celui qu'il vient de déclarer.
   */
  takeOn(inc: Incident, leadId: string, actor: CommandActor): Incident {
    const lead = this.incident(leadId);
    const root = lead.command?.far?.leadId ?? leadId;
    const command = rule(() => attachFar(inc, this.incident(root), this.act(actor)));
    this.record(inc, { command }, `PC FAR de ${root} chargé aussi de ${inc.id}`, "bg-or-500");
    return this.incident(inc.id);
  }

  /** La composition des postes suit un déploiement ou un retrait fait par un autre chemin. */
  private reseat(move: DeploymentMove, actor: string): void {
    const a = act(actor, this.nameOf(actor), new Date().toISOString());
    const left = this.domain.findIncident(move.withdrawn ? move.incidentId : (move.previousIncidentId ?? ""));
    const held = left && seatHeld(left, move.matricule);
    const without = left && seatOut(left, move.matricule);
    if (left && without) {
      this.domain.recordCommand(left.id, { command: without });
      this.mirror(left.id);
    }
    // Appelé ailleurs ou retiré, il laisse une fonction à pourvoir ; une relève ou la fin du PC FAR préviennent elles-mêmes.
    if (left && held && !(move.withdrawn && move.composed)) this.tellTeam(left.id, held.seat, held.post?.id, "left", a);
    if (move.withdrawn && !move.composed && left) this.tell([move.matricule], left, "relieved", a);
    if (move.withdrawn || move.composed) return;
    const inc = this.domain.findIncident(move.incidentId);
    if (!inc) return;
    const seat = this.seatOf(inc, move.matricule, move.seat);
    const command = seat && rule(() => seatIn(inc, seat, a, move.seat?.postId));
    if (command) {
      this.domain.recordCommand(inc.id, { command });
      this.mirror(inc.id);
    }
    this.tell([move.matricule], inc, "designated", a, undefined, seat);
    if (seat && command) this.tellTeam(inc.id, seat, seatHeld(this.incident(inc.id), seat.matricule)?.post?.id, "joined", a);
  }

  /** Les opérations qu'un PC FAR conduit en plus de la sienne montrent la même composition que lui. */
  private mirror(leadId: string): void {
    const seats = this.domain.findIncident(leadId)?.command?.far?.seats;
    if (!seats) return;
    for (const led of this.ledBy(leadId)) this.domain.recordCommand(led.id, { command: { ...led.command, far: { ...led.command!.far!, seats } } });
  }

  /** Une fonction change de mains : son chef le sait ; quand c'est le chef qui change, tout son PC, et le chef du PC FAR pour le terrain. */
  private tellTeam(id: string, seat: CommandSeat, postId: string | undefined, step: CommandStep, a: CommandAct): void {
    const inc = this.incident(id);
    const far = inc.command?.far?.seats ?? [];
    const pc = postId ? (inc.command?.tactical?.find((t) => t.id === postId)?.seats ?? []) : far;
    const chefs = (seats: CommandSeat[]) => seats.filter((s) => s.role.endsWith("_chef"));
    const to = seat.role.endsWith("_chef") ? [...pc, ...chefs(far)] : chefs(pc);
    this.tell(to.map((s) => s.matricule).filter((m) => m !== seat.matricule), inc, step, a, undefined, seat);
  }

  private record(inc: Incident, patch: Parameters<DomainService["recordCommand"]>[1], line: string, tone: FeedTint): void {
    this.domain.recordCommand(inc.id, patch, `${inc.id} — ${line}`, tone);
  }

  private act(actor: CommandActor, note?: string): CommandAct {
    return rule(() => act(actor.username, this.nameOf(actor.username), new Date().toISOString(), note));
  }

  private nameOf(username: string): string {
    return accountName(this.users, username);
  }

  private seatOf(inc: Incident, matricule: string, wanted?: SeatWanted): CommandSeat | undefined {
    const u = this.users.listDeployable().find((x) => x.matricule === matricule);
    const role = u && rule(() => seatRole(inc, u.roles, wanted));
    return u && role ? { matricule: u.matricule, name: this.nameOf(u.matricule), role } : undefined;
  }

  /** Chaque poste nommé est tenu par un compte qui a CE rôle ; sinon la composition est refusée. */
  private seats<K extends string>(team: Partial<Record<NoInfer<K>, string>>, roles: Record<K, Role>): CommandSeat[] {
    return (Object.keys(roles) as K[]).flatMap((k) => {
      const matricule = team[k]?.trim();
      return matricule ? [this.seatFor(matricule, roles[k])] : [];
    });
  }

  private seatFor(matricule: string, role: Role): CommandSeat {
    const u = this.users.listDeployable().find((x) => x.matricule.toLowerCase() === matricule.toLowerCase());
    if (!u) throw new NotFoundException(`Compte inconnu : ${matricule}`);
    if (!u.roles.includes(role)) throw new BadRequestException(`${matricule} ne tient pas ce poste.`);
    return { matricule: u.matricule, name: this.nameOf(u.matricule), role };
  }

  private refuseDoubles(seats: CommandSeat[]): void {
    const twice = seats.find((s, i) => seats.findIndex((x) => x.matricule === s.matricule) !== i);
    if (twice) throw new BadRequestException(`${twice.name} est désigné à deux postes.`);
  }

  private deployAll(id: string, seats: CommandSeat[], actor: CommandActor): void {
    for (const s of seats) this.deployment.deploy(id, s.matricule, actor.username, actor.role, { silent: true });
  }

  private farOf(inc: Incident): string[] {
    const at = inc.command?.far?.leadId ?? inc.id;
    return this.users.listDeployedOn(at).filter((u) => u.roles.some((r) => FAR_ROLES.includes(r as Role))).map((u) => u.matricule);
  }

  private tacticalOf(inc: Incident): string[] {
    return this.users.listDeployedOn(inc.id).filter((u) => u.roles.some((r) => PCT_ROLES.includes(r as Role))).map((u) => u.matricule);
  }

  private byRole(roles: readonly Role[]): string[] {
    return roles.flatMap((r) => this.users.listByRole(r)).map((u) => u.matricule);
  }

  /** Les partenaires civils et la Place d'Armes : les autorités de la région et le Ministère. */
  private partners(inc: Incident): string[] {
    return [...this.users.listByRegion(inc.region, REGIONAL_ROLES).map((u) => u.matricule), ...this.byRole(["interieur"])];
  }

  /**
   * Les responsables de ces entités. Un compte prévenu à un autre titre
   * (`except`) ne l'est pas deux fois.
   */
  private tellResponsables(entities: readonly Entity[], inc: Incident, step: CommandStep, a: CommandAct, except: readonly string[]): void {
    const known = new Set(except.map((m) => m.toLowerCase()));
    const holds = new Map<string, Set<string>>();
    for (const { kind, id } of entities) {
      for (const m of this.users.holdersOf(kind, id).map((x) => x.toLowerCase())) {
        if (!known.has(m)) holds.set(m, (holds.get(m) ?? new Set()).add(id));
      }
    }
    // Un compte qui tient deux entités passe à la bonne en ouvrant l'alerte.
    const groups = new Map<string, { to: string[]; about: string[] }>();
    for (const [m, ids] of holds) {
      const about = [...ids];
      const key = about.join("\n");
      groups.set(key, { about, to: [...(groups.get(key)?.to ?? []), m] });
    }
    for (const { to, about } of groups.values()) this.tell(to, inc, step, a, about);
  }

  /** Prévient ces comptes d'un pas du dispositif — jamais celui qui vient de le faire. */
  private tell(matricules: string[], inc: Incident, step: CommandStep, a: CommandAct, about?: string[], seat?: CommandSeat): void {
    const to = [...new Set(matricules.map((m) => m.toLowerCase()))].filter((m) => m !== a.by.toLowerCase());
    if (to.length === 0) return;
    this.notices.push(to, {
      kind: "command",
      step,
      incidentId: inc.id,
      titre: inc.titre,
      byName: a.byName,
      ...(about ? { about } : {}),
      ...(seat ? { seat: { name: seat.name, role: seat.role } } : {}),
      ...(a.note ? { note: a.note } : {}),
    });
  }

  private incident(id: string): Incident {
    const inc = this.domain.findIncident(id);
    if (!inc) throw new NotFoundException(`Incident inconnu : ${id}`);
    return inc;
  }
}

