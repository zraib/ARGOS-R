// ============================================================================
// IRIS — le dispositif militaire d'un incident et sa clôture (ADR 0042)
//
// Règles pures : l'état d'avant, le geste, l'état d'après. Ni compte, ni HTTP.
//
//   Demander   le Ministère de l'Intérieur déclenche l'intervention ;
//   Activer    le COIA compose le PC FAR et installe le PC tactique ;
//   Installer  le chef du PC FAR ouvre un PC tactique par zone ;
//   Terminer   le chef du PC FAR propose, le COIA met fin.
//
//   Clore      le PC tactique propose, l'autorité valide ou renvoie. Quand
//              personne n'est là pour proposer (aucun PC tactique installé),
//              l'autorité clôt seule, en disant pourquoi.
// ============================================================================

import type { CommandAct, CommandSeat, FarPost, Incident, IncidentClosure, IncidentCommand, TacticalPost } from "@/modules/domain/domain.types";

export const NOTE_MAX = 400;
export const ZONE_MAX = 80;

/** Le geste n'est pas possible dans l'état présent (HTTP 409). */
export class CommandStateError extends Error {}
/** Il manque quelque chose à la demande (HTTP 400). */
export class CommandInputError extends Error {}

type WithCommand = Pick<Incident, "id" | "st" | "archived" | "command" | "closure">;

/** Un PC FAR conduit-il l'incident en ce moment ? */
export function farActive(inc: Pick<Incident, "command">): boolean {
  return !!inc.command?.far && !inc.command.far.ended;
}

/** Où siège le PC FAR qui conduit cet incident : sur le sien, ou sur celui pour lequel il a été activé (ADR 0042). */
export function farBase(incident: Pick<Incident, "id" | "command">): string {
  const far = incident.command?.far;
  return far?.leadId && !far.ended ? far.leadId : incident.id;
}

function isOpen(inc: Pick<Incident, "st" | "archived">): boolean {
  return inc.st !== "closed" && !inc.archived;
}

function requireOpen(inc: WithCommand): void {
  if (!isOpen(inc)) throw new CommandStateError(`L'opération ${inc.id} est close ou archivée.`);
}

function clean(text: string | undefined, max: number, what: string): string {
  const v = (text ?? "").trim();
  if (v.length > max) throw new CommandInputError(`${what} : ${max} caractères au plus.`);
  return v;
}

/** Un geste daté et signé ; une note vide n'est pas gardée. */
export function act(by: string, byName: string, at: string, note?: string): CommandAct {
  const n = clean(note, NOTE_MAX, "La note");
  return { by, byName, at, ...(n ? { note: n } : {}) };
}

export function requestCommand(inc: WithCommand, a: CommandAct): IncidentCommand {
  requireOpen(inc);
  if (farActive(inc)) throw new CommandStateError(`Un PC FAR conduit déjà ${inc.id}.`);
  if (inc.command?.requested && !inc.command.far) throw new CommandStateError(`Le dispositif est déjà demandé pour ${inc.id} : le COIA compose le PC FAR.`);
  // Un PC FAR a existé et a pris fin : la nouvelle demande ouvre un nouveau tour.
  return { requested: a };
}

export function activateFar(inc: WithCommand, a: CommandAct, seats: CommandSeat[]): IncidentCommand {
  requireOpen(inc);
  if (farActive(inc)) throw new CommandStateError(`Un PC FAR conduit déjà ${inc.id}.`);
  if (!seats.some((s) => s.role === "far_chef")) throw new CommandInputError("Un PC FAR s'active avec son chef.");
  return { ...pending(inc), far: { activated: a, seats } };
}

/** Confier un incident de plus à un PC FAR déjà activé. */
export function attachFar(inc: WithCommand, lead: WithCommand, a: CommandAct): IncidentCommand {
  requireOpen(inc);
  if (farActive(inc)) throw new CommandStateError(`Un PC FAR conduit déjà ${inc.id}.`);
  if (lead.id === inc.id || !farActive(lead) || lead.command?.far?.leadId) {
    throw new CommandStateError(`${lead.id} n'a pas de PC FAR à qui confier ${inc.id}.`);
  }
  return { ...pending(inc), far: { activated: a, leadId: lead.id, seats: lead.command?.far?.seats ?? [] } };
}

/** Une demande qui n'a pas encore été servie se garde ; celle d'un tour précédent s'efface. */
function pending(inc: WithCommand): IncidentCommand {
  return inc.command?.requested && !inc.command.far ? { requested: inc.command.requested } : {};
}

export function installTactical(inc: WithCommand, command: IncidentCommand | undefined, a: CommandAct, zoneText: string | undefined, seats: CommandSeat[]): IncidentCommand {
  requireOpen(inc);
  if (!command?.far || command.far.ended) throw new CommandStateError(`Aucun PC FAR ne conduit ${inc.id} : le COIA l'active d'abord.`);
  if (!seats.some((s) => s.role === "pct_chef")) throw new CommandInputError("Un PC tactique s'installe avec son chef.");
  const zone = clean(zoneText, ZONE_MAX, "La zone");
  const others = command.tactical ?? [];
  if (others.length > 0 && !zone) throw new CommandInputError("Un second PC tactique tient une zone : nommez-la.");
  if (others.some((t) => t.zone.toLowerCase() === zone.toLowerCase())) {
    throw new CommandStateError(zone ? `Un PC tactique tient déjà la zone « ${zone} ».` : `Un PC tactique tient déjà ${inc.id}.`);
  }
  const rank = others.reduce((max, t) => Math.max(max, Number.parseInt(t.id.replace(/^PCT-/, ""), 10) || 0), 0) + 1;
  const post: TacticalPost = { id: `PCT-${rank}`, zone, installed: a, seats };
  return { ...command, tactical: [...others, post] };
}

function activeFar(inc: WithCommand): FarPost {
  const far = inc.command?.far;
  if (!far || far.ended) throw new CommandStateError(`Aucun PC FAR ne conduit ${inc.id}.`);
  return far;
}

export function proposeEnd(inc: WithCommand, a: CommandAct): IncidentCommand {
  const far = activeFar(inc);
  if (far.endProposed) throw new CommandStateError("La fin de ce PC FAR est déjà proposée : le COIA décide.");
  return { ...inc.command, far: { ...far, endProposed: a } };
}

export function endFar(inc: WithCommand, a: CommandAct): IncidentCommand {
  const far = activeFar(inc);
  if (!far.endProposed && !a.note) throw new CommandInputError("Le chef du PC FAR n'a rien proposé : dites pourquoi vous y mettez fin.");
  return { ...inc.command, far: { ...far, ended: a } };
}

/** Ce que demande celui qui désigne : le poste à tenir, et le PC tactique où le tenir. */
export interface SeatWanted {
  role?: string;
  postId?: string;
}

const led = (post: TacticalPost) => post.seats.some((s) => s.role === "pct_chef");

/**
 * Le poste qu'un compte vient tenir, parmi ses rôles. Le PC tactique a déjà son
 * chef : celui qui en a aussi les moyens y tient une équipe ; un chef, et rien
 * d'autre, passe par l'installation d'une seconde zone.
 */
export function seatRole(inc: WithCommand, roles: readonly string[], wanted: SeatWanted = {}): string | undefined {
  if (wanted.role) {
    if (!roles.includes(wanted.role)) throw new CommandInputError("Ce compte ne tient pas ce poste.");
    roles = [wanted.role];
  }
  const far = roles.find((r) => r.startsWith("far_"));
  if (far) return far;
  const ground = roles.filter((r) => r.startsWith("pct_"));
  const all = farActive(inc) ? (inc.command?.tactical ?? []) : [];
  const posts = wanted.postId ? all.filter((t) => t.id === wanted.postId) : all;
  if (wanted.postId && posts.length === 0) throw new CommandInputError(`PC tactique inconnu : ${wanted.postId}`);
  if (posts.length === 0 || posts.some((t) => !led(t))) return ground.find((r) => r === "pct_chef") ?? ground[0];
  const team = ground.find((r) => r !== "pct_chef");
  if (!team && ground.length > 0) throw new CommandStateError("Un PC tactique est déjà installé : nommez la zone du second en l'installant.");
  return team;
}

/**
 * Une équipe rejoint un PC tactique, et le PC FAR qui conduit n'en a installé
 * aucun : l'officier quitterait son opération pour une autre où il ne tiendrait
 * rien. Un chef, lui, installe son PC en arrivant.
 */
export function assertPostFor(inc: WithCommand, role: string | undefined): void {
  if (!role?.startsWith("pct_") || role === "pct_chef" || !isOpen(inc) || !farActive(inc)) return;
  if ((inc.command?.tactical ?? []).length === 0) {
    throw new CommandStateError(`Aucun PC tactique n'est installé sur ${inc.id} : désignez d'abord son chef.`);
  }
}

/**
 * Un officier rejoint l'opération : la composition des postes suit. Un chef de
 * PC FAR envoyé là où aucun ne conduit l'active ; un chef de PC tactique envoyé
 * là où il n'y en a pas l'installe. `undefined` : rien à inscrire.
 */
export function seatIn(inc: WithCommand, seat: CommandSeat, a: CommandAct, postId?: string): IncidentCommand | undefined {
  if (!isOpen(inc)) return undefined;
  if (!farActive(inc)) return seat.role === "far_chef" ? activateFar(inc, a, [seat]) : undefined;
  const command = inc.command!;
  const far = command.far!;
  const has = (seats: CommandSeat[]) => seats.some((s) => s.matricule === seat.matricule);
  if (seat.role.startsWith("far_")) {
    return has(far.seats) ? undefined : { ...command, far: { ...far, seats: [...far.seats, seat] } };
  }
  if (!seat.role.startsWith("pct_")) return undefined;
  const posts = command.tactical ?? [];
  if (posts.some((t) => has(t.seats))) return undefined;
  if (posts.length === 0) return seat.role === "pct_chef" ? installTactical(inc, command, a, "", [seat]) : undefined;
  // Un chef reprend le PC tactique qui n'en a plus ; une équipe complète le
  // premier. Un chef de trop passe par l'installation d'une zone (`seatRole`).
  const asked = posts.findIndex((t) => t.id === postId);
  const at = asked >= 0 ? asked : seat.role === "pct_chef" ? posts.findIndex((t) => !led(t)) : 0;
  if (at < 0) return undefined;
  return { ...command, tactical: posts.map((t, k) => (k === at ? { ...t, seats: [...t.seats, seat] } : t)) };
}

/** Un officier quitte l'opération. Un PC tactique que plus personne ne tient disparaît. */
export function seatOut(inc: WithCommand, matricule: string): IncidentCommand | undefined {
  if (!farActive(inc)) return undefined;
  const command = inc.command!;
  const without = (seats: CommandSeat[]) => seats.filter((s) => s.matricule !== matricule);
  const tactical = (command.tactical ?? []).map((t) => ({ ...t, seats: without(t.seats) })).filter((t) => t.seats.length > 0);
  return { ...command, far: { ...command.far!, seats: without(command.far!.seats) }, ...(command.tactical ? { tactical } : {}) };
}

/** La fonction que tient cet officier, et le PC tactique où il la tient. */
export function seatHeld(inc: WithCommand, matricule: string): { seat: CommandSeat; post?: TacticalPost } | undefined {
  if (!farActive(inc)) return undefined;
  const of = (seats: CommandSeat[]) => seats.find((s) => s.matricule === matricule);
  const far = of(inc.command!.far!.seats);
  if (far) return { seat: far };
  const post = inc.command!.tactical?.find((t) => of(t.seats));
  return post && { seat: of(post.seats)!, post };
}

/** Un officier en remplace un autre : même fonction, même PC, sans que le poste reste vide entre les deux. */
export function seatSwap(inc: WithCommand, matricule: string, next: CommandSeat): IncidentCommand {
  requireOpen(inc);
  if (!seatHeld(inc, matricule)) throw new CommandInputError("Ce compte ne tient aucune fonction d'un PC : retirez-le, puis désignez l'autre.");
  if (seatHeld(inc, next.matricule)) throw new CommandStateError(`${next.name} tient déjà une fonction sur ${inc.id}.`);
  const swap = (seats: CommandSeat[]) => seats.map((s) => (s.matricule === matricule ? next : s));
  const command = inc.command!;
  return {
    ...command,
    far: { ...command.far!, seats: swap(command.far!.seats) },
    ...(command.tactical ? { tactical: command.tactical.map((t) => ({ ...t, seats: swap(t.seats) })) } : {}),
  };
}

export function proposeClosure(inc: WithCommand, a: CommandAct): IncidentClosure {
  requireOpen(inc);
  if (inc.closure?.proposed) throw new CommandStateError(`La clôture de ${inc.id} est déjà proposée.`);
  if (!a.note) throw new CommandInputError("Dites où en est le terrain : c'est ce que lira celui qui valide.");
  return { proposed: a };
}

export function refuseClosure(inc: WithCommand, a: CommandAct): IncidentClosure {
  requireOpen(inc);
  if (!inc.closure?.proposed) throw new CommandStateError(`Aucune clôture n'est proposée pour ${inc.id}.`);
  if (!a.note) throw new CommandInputError("Dites ce qui reste à faire : c'est ce que lira celui qui l'a proposée.");
  return { refused: a };
}

export function validateClosure(inc: WithCommand, a: CommandAct): IncidentClosure {
  requireOpen(inc);
  // Toujours à deux (réponse 66), qu'un PC tactique tienne le terrain ou non.
  const proposed = inc.closure?.proposed;
  if (!proposed) {
    throw new CommandStateError(`La clôture de ${inc.id} se propose d'abord : PC tactique, PC FAR, PC opérationnel ou Ministère de l'Intérieur.`);
  }
  if (proposed.by.toLowerCase() === a.by.toLowerCase()) throw new CommandStateError("Celui qui propose la clôture ne la valide pas.");
  return { proposed, validated: a };
}

export function reopen(inc: WithCommand, a: CommandAct): IncidentClosure {
  if (inc.st !== "closed") throw new CommandStateError(`${inc.id} n'est pas clos.`);
  if (inc.archived) throw new CommandStateError(`${inc.id} est archivé : sortez-le des archives d'abord.`);
  if (!a.note) throw new CommandInputError("Dites pourquoi l'incident est rouvert.");
  return {};
}
