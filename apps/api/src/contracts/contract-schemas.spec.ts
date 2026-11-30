import { CONTRACT_SCHEMAS } from "@/contracts/schemas.generated";

// ============================================================================
// Le contrat des réponses : la traduction des types en schémas garde ce dont
// le poste a besoin (tuples de coordonnées, énumérations, champs facultatifs,
// références entre types).
//
// Ces tests lisent le fichier GÉNÉRÉ, sans importer le générateur : un import
// de `scripts/` ferait entrer ce dossier dans la compilation de production et
// déplacerait `dist/main.js` vers `dist/src/main.js` (l'image Docker ne
// démarrerait plus). La fraîcheur du fichier est vérifiée par
// `npm run contract:check`, lancé en CI.
// ============================================================================

describe("Contrat des réponses — schémas générés depuis les types", () => {
  type S = { type?: string; properties?: Record<string, S>; required?: string[]; items?: S; enum?: unknown[]; minItems?: number; maxItems?: number; $ref?: string };
  const schemas = CONTRACT_SCHEMAS as Record<string, S>;
  const incident = schemas.Incident;

  it("une coordonnée [lng, lat] reste un couple de nombres", () => {
    expect(incident.properties?.ll).toEqual({ type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 });
  });

  it("les unions de littéraux deviennent des énumérations", () => {
    expect(incident.properties?.sev).toMatchObject({ type: "string", enum: ["high", "low", "medium"] });
  });

  it("un champ facultatif n'est pas requis, un champ obligatoire l'est", () => {
    expect(incident.required).toEqual(expect.arrayContaining(["id", "titre", "sev", "ll"]));
    expect(incident.required).not.toContain("adresse");
  });

  it("un type nommé référencé devient un schéma à part, par $ref", () => {
    expect(incident.properties?.subIncidents).toMatchObject({ type: "array", items: { $ref: "#/components/schemas/SubIncident" } });
    expect(schemas.SubIncident).toBeDefined();
  });
});
