// ============================================================================
// IRIS — les canaux : qui y entre, qui les lit, qui y écrit (ADR 0052)
//
// On n'ouvre pas un canal de conduite, on y ENTRE par sa fonction (réponse 77) :
// un réseau par PC et par liaison entre cellules, un canal par incident. Ces
// canaux ne sont pas enregistrés : ils se DÉDUISENT de l'organisation et des
// opérations en cours. Un PC FAR activé a ses liaisons dans la seconde ; un
// officier relevé n'y est plus ; un incident clos passe en lecture seule.
//
// Deux seules sortes de canal sont créées par quelqu'un : la conversation
// directe, à deux, et le canal privé, sur invitation acceptée.
//
// MILITAIRE PAR DÉFAUT (réponses 75 et 76) : chaque canal dit à qui il est
// ouvert. Un canal militaire n'existe pas pour un compte civil. Un incident a
// donc deux canaux, le militaire et le commun, et ce qui passe de l'un à
// l'autre y est partagé par quelqu'un, jamais par défaut.
// ============================================================================

import { LIAISONS, type LiaisonId } from "@/shared/orsec-organisation";
import type { Role } from "@/shared/permissions";
import { FAR_ROLES, PCT_ROLES, ROLE_RESPONSIBILITY } from "@/shared/responsibilities";
import type { Side } from "@/shared/sides";

/** Un compte, réduit à ce qui décide des canaux où il entre. */
export interface Seat {
  username: string;
  role: Role;
  side: Side;
  /** Sa région : celle de son affectation, ou celle de l'entité qu'il tient. */
  region?: string;
  /** L'opération où il est déployé (PC FAR, PC tactique). */
  incident?: string;
  /** Voit-il cette opération ? */
  reaches(incidentId: string): boolean;
}

/** Une opération, réduite à ce qui en fait naître les canaux. */
export interface Operation {
  id: string;
  titre: string;
  region: string;
  /** Close ou archivée : ses canaux se lisent, on n'y écrit plus. */
  closed: boolean;
  /** Son PC FAR, présent ou passé. `base` : l'incident pour lequel il a été activé. */
  far?: { base: string; ended: boolean };
  tactical: { id: string; zone?: string; seats: string[] }[];
}

/** À qui un canal est ouvert. `joint` : militaires et collaborateurs civils. */
export type Audience = Side | "joint";

export type ChannelKind = "network" | "common" | "military" | "post" | "liaison" | "private" | "direct";

/** Ce qui nomme un canal de conduite ; l'écran le traduit. */
export type ChannelKey =
  | "command" | "civil_authorities" | "pco" | "resp_military" | "resp_civil"
  | "common" | "military" | "far" | "pct"
  | `liaison_${LiaisonId}`;

/** Un canal de conduite, déduit de l'organisation. */
export interface DutyChannel {
  id: string;
  kind: Exclude<ChannelKind, "private" | "direct">;
  key: ChannelKey;
  audience: Audience;
  region?: string;
  incidentId?: string;
  zone?: string;
  /** Les fonctions qui s'y retrouvent, quand le canal est celui d'un PC ou d'une liaison : le plan des transmissions les place. */
  roles?: readonly Role[];
  closed: boolean;
  /** Y entre par sa fonction. */
  seats(seat: Seat): boolean;
  /** Le lit au titre du commandement (réponse 78), et peut y trancher. */
  oversees(seat: Seat): boolean;
}

/** À quel titre un compte est dans un canal. */
export type Basis = "member" | "command" | "observer";

const TOP: readonly Role[] = ["coia", "strategic"];
const PCO: readonly Role[] = ["pco_secretariat", "pco_operations", "pco_logistique", "pco_technique", "pco_communication"];

const isResponsible = (role: Role) => role in ROLE_RESPONSIBILITY;

/** Un nom de région réduit à ce qu'un identifiant accepte. */
export function slug(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Les réseaux permanents, hors de toute opération. `regions` : celles où au moins un compte sert. */
export function standingNetworks(regions: readonly string[]): DutyChannel[] {
  const network = (id: string, key: ChannelKey, audience: Audience, seats: DutyChannel["seats"], oversees: DutyChannel["oversees"], region?: string): DutyChannel => ({
    id, kind: "network", key, audience, closed: false, seats, oversees, ...(region ? { region } : {}),
  });
  return [
    network("n-commandement", "command", "military", (s) => TOP.includes(s.role) || s.role === "place_arme" || s.role === "far_chef", () => false),
    network("n-autorites-civiles", "civil_authorities", "civil", (s) => s.role === "interieur" || s.role === "wali" || s.role === "pco_secretariat", (s) => TOP.includes(s.role)),
    ...regions.flatMap((region) => {
      const here = (s: Seat) => s.region === region;
      return [
        network(`n-pco-${slug(region)}`, "pco", "civil", (s) => here(s) && (s.role === "wali" || PCO.includes(s.role)), (s) => TOP.includes(s.role) || s.role === "interieur", region),
        network(
          `n-resp-militaires-${slug(region)}`, "resp_military", "military",
          (s) => here(s) && s.side === "military" && (isResponsible(s.role) || s.role === "place_arme"), (s) => TOP.includes(s.role), region,
        ),
        network(
          `n-resp-civils-${slug(region)}`, "resp_civil", "civil",
          (s) => here(s) && s.side === "civil" && (isResponsible(s.role) || ["pco_secretariat", "pco_operations", "pco_logistique"].includes(s.role)),
          (s) => TOP.includes(s.role) || s.role === "interieur" || (s.role === "wali" && here(s)), region,
        ),
      ];
    }),
  ];
}

/**
 * Les canaux d'une opération : le commun et le militaire dès la déclaration ;
 * le PC FAR, ses PC tactiques et les cinq liaisons dès l'activation (réponse 24).
 */
export function operationChannels(op: Operation): DutyChannel[] {
  const prefix = `i-${op.id.toLowerCase()}`;
  const base = { incidentId: op.id, closed: op.closed } as const;
  const farHere = (s: Seat) => FAR_ROLES.includes(s.role) && s.incident === op.far?.base;
  const pctHere = (s: Seat) => PCT_ROLES.includes(s.role) && s.incident === op.id;
  const chefFar = (s: Seat) => s.role === "far_chef" && farHere(s);
  const channels: DutyChannel[] = [
    { ...base, id: `${prefix}-commun`, kind: "common", key: "common", audience: "joint", seats: (s) => s.reaches(op.id), oversees: () => false },
    { ...base, id: `${prefix}-militaire`, kind: "military", key: "military", audience: "military", seats: (s) => s.reaches(op.id), oversees: () => false },
  ];
  if (!op.far) return channels;
  const closed = op.closed || op.far.ended;
  const post = { ...base, kind: "post", audience: "military", closed } as const;
  // Un PC FAR qui conduit plusieurs incidents n'a qu'un réseau : celui de l'incident pour lequel il a été activé.
  if (op.far.base === op.id) channels.push({ ...post, id: `${prefix}-far`, key: "far", roles: FAR_ROLES, seats: farHere, oversees: (s) => TOP.includes(s.role) });
  op.tactical.forEach((t, i) => {
    channels.push({
      ...post, id: `${prefix}-${t.id.toLowerCase()}`, key: "pct", roles: PCT_ROLES, ...(t.zone ? { zone: t.zone } : {}),
      // Un officier du PC tactique sans poste nommé rejoint le premier.
      seats: (s) => pctHere(s) && (t.seats.includes(s.username.toLowerCase()) || (i === 0 && !op.tactical.some((x) => x.seats.includes(s.username.toLowerCase())))),
      oversees: (s) => TOP.includes(s.role) || chefFar(s),
    });
  });
  for (const l of LIAISONS) {
    const roles: readonly Role[] = l.roles;
    const seats = (s: Seat) => roles.includes(s.role) && (farHere(s) || pctHere(s) || (PCO.includes(s.role) && s.region === op.region));
    channels.push({
      ...base, closed, id: `${prefix}-l-${l.id}`, kind: "liaison", key: `liaison_${l.id}`, roles, audience: "joint", seats,
      // Deux cellules en désaccord : les chefs de leurs PC tranchent, puis le COIA et le Wali (réponse 20).
      oversees: (s) => TOP.includes(s.role) || s.role === "interieur" || (s.role === "wali" && s.region === op.region) || chefFar(s) || (s.role === "pct_chef" && pctHere(s)),
    });
  }
  return channels;
}

/** Un compte de ce côté peut-il être dans un canal ouvert à cette audience ? */
export function admits(audience: Audience, side: Side): boolean {
  // Les militaires lisent un canal civil quand leur commandement les y autorise ; un civil n'est jamais dans un canal militaire.
  return audience !== "military" || side === "military";
}

/** À quel titre ce compte est dans ce canal ; `undefined` : pour lui, il n'existe pas. */
export function dutyBasis(channel: DutyChannel, seat: Seat): Basis | undefined {
  if (admits(channel.audience, seat.side)) {
    if (channel.seats(seat)) return "member";
    if (channel.oversees(seat)) return "command";
  }
  return seat.role === "superadmin" ? "observer" : undefined;
}

/** L'incident d'un canal d'opération, lu dans son identifiant. */
export function incidentOfChannel(channelId: string): string | undefined {
  const m = /^i-([a-z]+-\d+)-/.exec(channelId);
  return m?.[1].toUpperCase();
}
