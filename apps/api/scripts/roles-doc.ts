/**
 * Tableaux de `docs/roles-et-droits.md`, écrits depuis le code (ADR 0040).
 *
 *   npm run docs:roles
 *
 * Seul le texte entre les deux repères est remplacé : l'introduction reste
 * écrite à la main. Un tableau recopié à la main finit toujours par mentir.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CELLULES } from "../src/shared/orsec-organisation";
import { FEATURE_LABELS, FEATURES, ROLES, ROLE_LABELS, roleHasPermission, type Role } from "../src/shared/permissions";
import { ROLE_RESPONSIBILITY, ROLE_SCOPE_KEY } from "../src/shared/responsibilities";

const FICHIER = join(__dirname, "../../../docs/roles-et-droits.md");
const DEBUT = "<!-- tableaux écrits par `npm run docs:roles`, ne pas modifier à la main -->";
const FIN = "<!-- fin des tableaux -->";

/** Les colonnes : l'état-major et les trois postes de commandement, puis les responsables. */
const RESP = ROLES.filter((r) => ROLE_RESPONSIBILITY[r]);
const GROUPES: readonly (readonly [string, readonly Role[]])[] = [
  ["Station et autorités", ROLES.filter((r) => !CELLULES.some((c) => c.role === r) && !RESP.includes(r) && r !== "superadmin")],
  ["PC opérationnel", CELLULES.filter((c) => c.echelon === "pco").map((c) => c.role)],
  ["PC tactique", CELLULES.filter((c) => c.echelon === "pct").map((c) => c.role)],
  ["PC FAR", CELLULES.filter((c) => c.echelon === "far").map((c) => c.role)],
  ["Responsables d'entité", RESP],
];

const LETTRES = [["view", "L"], ["create", "A"], ["update", "M"], ["archive", "R"]] as const;
const droits = (role: Role, feature: (typeof FEATURES)[number]) =>
  LETTRES.filter(([action]) => roleHasPermission(role, `${feature}:${action}`)).map(([, l]) => l).join(" ") || "·";
const court = (r: Role) => ROLE_LABELS[r].split(" · ").pop()!.replace(/^Responsable /, "");

const portee = (r: Role): string => {
  const entite = ROLE_RESPONSIBILITY[r];
  if (entite) return ROLE_SCOPE_KEY[r] === "incident" ? "son entité, et l'opération où il est déployé" : "son entité";
  return ROLE_SCOPE_KEY[r] === "region" ? "sa région" : ROLE_SCOPE_KEY[r] === "incident" ? "l'opération où il est déployé" : "tout le pays";
};

const lignes: string[] = ["", "### Qui tient quoi", "", "| Rôle | Identifiant | Voit | Fonctions possibles |", "| --- | --- | --- | --- |"];
for (const r of ROLES) {
  const f = CELLULES.find((c) => c.role === r)?.fonctions.map((x) => x.label).join(", ");
  lignes.push(`| ${ROLE_LABELS[r]} | \`${r}\` | ${portee(r)} | ${f || "—"} |`);
}
for (const [titre, roles] of GROUPES) {
  lignes.push("", `### ${titre}`, "", `| Fonctionnalité | ${roles.map(court).join(" | ")} |`, `| --- |${roles.map(() => " :---: |").join("")}`);
  for (const f of FEATURES) {
    const cases = roles.map((r) => droits(r, f));
    // Une ligne que personne n'ouvre dans ce groupe n'apprend rien.
    if (cases.some((c) => c !== "·")) lignes.push(`| ${FEATURE_LABELS[f]} | ${cases.join(" | ")} |`);
  }
}

const doc = readFileSync(FICHIER, "utf8");
const i = doc.indexOf(DEBUT);
const j = doc.indexOf(FIN);
if (i < 0 || j < i) throw new Error(`Repères absents de ${FICHIER}`);
writeFileSync(FICHIER, `${doc.slice(0, i + DEBUT.length)}\n${lignes.join("\n")}\n\n${doc.slice(j)}`);
console.log(`docs/roles-et-droits.md : ${ROLES.length} rôles, ${FEATURES.length} fonctionnalités`);
