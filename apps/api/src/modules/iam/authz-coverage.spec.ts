import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { globSync } from "node:fs";

// ============================================================================
// COUVERTURE DES GARDES — chaque route déclare ce qu'elle exige, ou dit
// explicitement qu'elle n'exige rien.
//
// La garde RBAC laisse passer toute route sans `@RequirePermission`. Ce test
// transforme un audit fait une fois à la main en une exigence permanente : une
// route ajoutée sans permission ET sans `@SelfService()` casse la suite.
// C'est ainsi que les quatre routes ouvertes du centre de communication auraient
// été vues le jour même, et non des mois plus tard.
// ============================================================================

const RACINE = join(__dirname, "..");
const ROUTE = /@(Get|Post|Patch|Put|Delete|Sse)\(/;

function blocsDeRoute(source: string): { route: string; bloc: string }[] {
  // Un bloc va du verbe au nom de la méthode, à la même marge : un décorateur
  // écrit sur plusieurs lignes n'y échappe pas.
  const re = /^(?:[ \t]*@\w+\([^\n]*\)[^\n]*\n)*([ \t]*)@(Get|Post|Patch|Put|Delete|Sse)\((?:"([^"]*)")?\)[^\n]*(\n[\s\S]*?)\n\1(?:async\s+)?(\w+)\s*\(/gm;
  return [...source.matchAll(re)].map((m) => ({ route: `${m[2].toUpperCase()} ${m[3] ?? ""} → ${m[5]}`, bloc: m[0] }));
}

describe("couverture des gardes", () => {
  const fichiers = globSync("**/*.controller.ts", { cwd: RACINE }).map((f) => join(RACINE, f));

  it("trouve les contrôleurs", () => {
    expect(fichiers.length).toBeGreaterThan(5);
  });

  it("chaque route porte @RequirePermission ou @SelfService — jamais le silence", () => {
    const manquantes: string[] = [];
    for (const f of fichiers) {
      for (const { route, bloc } of blocsDeRoute(readFileSync(f, "utf8"))) {
        if (!ROUTE.test(bloc)) continue;
        const ok = bloc.includes("@RequirePermission(") || bloc.includes("@SelfService()") || bloc.includes("@Public(");
        if (!ok) manquantes.push(`${relative(RACINE, f)} : ${route}`);
      }
    }
    expect(manquantes).toEqual([]);
  });

  it("@SelfService ne recouvre QUE le compte de l'appelant ou une référence publique", () => {
    // Liste blanche NOMMÉE : ajouter une route ici est une décision relue, pas un réflexe.
    const admises = new Set([
      "iam/iam.controller.ts : GET me → me",
      "iam/auth.controller.ts : GET profile → profile",
      "iam/auth.controller.ts : PATCH profile → updateProfile",
      "iam/auth.controller.ts : POST select-role → selectRole",
      "iam/auth.controller.ts : POST change-password → changePassword",
      // Fin de session : ne touche que la présence du compte appelant.
      "iam/auth.controller.ts : POST logout → logout",
      // Références lues par TOUT poste pour composer son menu : les modules
      // coupés pour tous (interrupteurs) et ceux que chaque rôle voit (matrice).
      // Aucune ne porte de compte ; leur écriture reste gardée par une permission.
      "flags/flags.controller.ts : GET  → all",
      "iam/users.controller.ts : GET role-features → roleFeatures",
      "domain/http/dashboard.controller.ts : GET reference → reference",
      // Catalogue : la route est ouverte, son contenu ne l'est pas — chaque section
      // est filtrée par la permission de son module (`CatalogService.forReader`,
      // prouvé par `catalog-reader.spec.ts`).
      "domain/http/dashboard.controller.ts : GET catalog → catalogAll",
      // Relevés de capacité : même règle, chaque série suit la permission de son
      // registre (`openSeries`, prouvé par `capacity-history.authz.spec.ts`).
      "capacity-history/http/capacity-history.controller.ts : GET history → view",
      // Partage de position par l'application (ADR 0008, révision) : un compte ne
      // lit et ne verse que SON partage — la propriété est vérifiée par le service.
      "tracking/http/tracking.controller.ts : GET trackers/mine → mine",
      "tracking/http/tracking.controller.ts : POST trackers/mine → openMine",
      "tracking/http/tracking.controller.ts : DELETE trackers/mine/position → stopMine",
      "tracking/http/tracking.controller.ts : POST trackers/:id/position → share",
    ]);
    const vues: string[] = [];
    for (const f of fichiers) {
      for (const { route, bloc } of blocsDeRoute(readFileSync(f, "utf8"))) {
        if (bloc.includes("@SelfService()")) vues.push(`${relative(RACINE, f)} : ${route}`);
      }
    }
    // Jest n'a pas de second argument « message » : on rend la liste des écarts.
    expect(vues.filter((v) => !admises.has(v))).toEqual([]);
    expect(vues.length).toBe(admises.size);
  });
});
