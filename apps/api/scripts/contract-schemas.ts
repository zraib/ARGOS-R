// ============================================================================
// ARGOS — génération des schémas de réponse (TypeScript → JSON Schema)
//
// Lit la liste `ContractTypes` de `src/contracts/index.ts` avec le compilateur
// TypeScript (déjà présent, aucune dépendance ajoutée) et écrit
// `src/contracts/schemas.generated.ts`, fusionné dans le document OpenAPI.
//
//   npm run contract:schemas           — régénère
//   npm run contract:schemas -- --check — échoue si le fichier n'est pas à jour
//
// Couvre ce que le contrat emploie : primitives, littéraux et leurs unions
// (→ enum), null (→ nullable), tableaux, tuples (→ minItems/maxItems),
// objets et interfaces (→ properties/required, commentaires → description),
// signatures d'index (→ additionalProperties), intersections (→ allOf).
// Toute interface ou alias NOMMÉ du projet devient un schéma à part, référencé
// par `$ref` : rien n'est recopié deux fois, les types récursifs se ferment.
// ============================================================================
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as ts from "typescript";

type Schema = Record<string, unknown>;

export function generateSchemas(entry: string, tsconfigPath: string): Record<string, Schema> {
  const config = ts.readConfigFile(tsconfigPath, (p) => ts.sys.readFile(p));
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, resolve(tsconfigPath, ".."));
  const program = ts.createProgram([entry], { ...parsed.options, noEmit: true, incremental: false });
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(entry);
  if (!source) throw new Error(`Point d'entrée introuvable : ${entry}`);
  const moduleSymbol = checker.getSymbolAtLocation(source);
  if (!moduleSymbol) throw new Error(`${entry} n'exporte rien`);

  const schemas: Record<string, Schema> = {};
  /** Symbole → nom de schéma, pour les types nommés déjà rangés (ou en cours). */
  const named = new Map<ts.Symbol, string>();

  const isProjectSymbol = (s: ts.Symbol | undefined): s is ts.Symbol =>
    !!s?.declarations?.length && s.declarations.every((d) => !d.getSourceFile().isDeclarationFile && !d.getSourceFile().fileName.includes("node_modules"));

  const docOf = (s: ts.Symbol): string | undefined => {
    const text = ts.displayPartsToString(s.getDocumentationComment(checker)).trim();
    return text || undefined;
  };

  /** Le symbole qui NOMME ce type dans le projet (alias ou interface), s'il y en a un. */
  const namingSymbol = (t: ts.Type): ts.Symbol | undefined => {
    if (isProjectSymbol(t.aliasSymbol) && !t.aliasTypeArguments?.length) return t.aliasSymbol;
    const s = t.getSymbol();
    if (s && s.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.Class) && isProjectSymbol(s)) return s;
    return undefined;
  };

  const register = (symbol: ts.Symbol, name: string, t: ts.Type): void => {
    named.set(symbol, name);
    const body = describe(t, true);
    const doc = docOf(symbol);
    schemas[name] = doc ? { description: doc, ...body } : body;
  };

  const refTo = (t: ts.Type): Schema | undefined => {
    const s = namingSymbol(t);
    if (!s) return undefined;
    let name = named.get(s);
    if (!name) {
      // Deux types homonymes de modules différents : le second reste en ligne.
      if (schemas[s.name] || [...named.values()].includes(s.name)) return undefined;
      register(s, s.name, t);
      name = s.name;
    }
    return { $ref: `#/components/schemas/${name}` };
  };

  const literalUnion = (types: readonly ts.Type[]): Schema | undefined => {
    // Valeurs triées : l'ordre interne des unions dépend du compilateur, pas du code.
    if (types.every((t) => t.isStringLiteral())) return { type: "string", enum: types.map((t) => (t as ts.StringLiteralType).value).sort() };
    if (types.every((t) => t.isNumberLiteral())) return { type: "number", enum: types.map((t) => (t as ts.NumberLiteralType).value) };
    return undefined;
  };

  function describe(t: ts.Type, root = false): Schema {
    if (!root) {
      const ref = refTo(t);
      if (ref) return ref;
    }
    const f = t.flags;
    if (f & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) return {};
    if (f & ts.TypeFlags.String) return { type: "string" };
    if (f & ts.TypeFlags.Number) return { type: "number" };
    if (f & ts.TypeFlags.Boolean) return { type: "boolean" };
    if (f & ts.TypeFlags.BooleanLiteral) return { type: "boolean" };
    if (t.isStringLiteral()) return { type: "string", enum: [t.value] };
    if (t.isNumberLiteral()) return { type: "number", enum: [t.value] };
    if (f & ts.TypeFlags.Null) return { nullable: true };

    if (t.isUnion()) {
      const parts = t.types.filter((p) => !(p.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void)));
      const nullable = parts.some((p) => p.flags & ts.TypeFlags.Null);
      let rest = parts.filter((p) => !(p.flags & ts.TypeFlags.Null));
      // `boolean` se présente comme true | false.
      const hasTrue = rest.some((p) => p.flags & ts.TypeFlags.BooleanLiteral && checker.typeToString(p) === "true");
      const hasFalse = rest.some((p) => p.flags & ts.TypeFlags.BooleanLiteral && checker.typeToString(p) === "false");
      let boolSchema: Schema[] = [];
      if (hasTrue && hasFalse) {
        rest = rest.filter((p) => !(p.flags & ts.TypeFlags.BooleanLiteral));
        boolSchema = [{ type: "boolean" }];
      }
      const lit = rest.length > 0 && boolSchema.length === 0 ? literalUnion(rest) : undefined;
      let body: Schema;
      if (lit) body = lit;
      else {
        const options = [...rest.map((p) => describe(p)), ...boolSchema];
        body = options.length === 1 ? options[0] : { anyOf: options };
      }
      return nullable ? (body.$ref ? { allOf: [body], nullable: true } : { ...body, nullable: true }) : body;
    }
    if (t.isIntersection()) return { allOf: t.types.map((p) => describe(p)) };

    if (checker.isTupleType(t)) {
      const elems = checker.getTypeArguments(t as ts.TypeReference).map((p) => describe(p));
      const same = elems.every((e) => JSON.stringify(e) === JSON.stringify(elems[0]));
      return { type: "array", items: same ? elems[0] ?? {} : { anyOf: elems }, minItems: elems.length, maxItems: elems.length };
    }
    if (checker.isArrayType(t)) {
      const [item] = checker.getTypeArguments(t as ts.TypeReference);
      return { type: "array", items: item ? describe(item) : {} };
    }

    if (f & ts.TypeFlags.Object) {
      const properties: Record<string, Schema> = {};
      const required: string[] = [];
      for (const prop of checker.getPropertiesOfType(t)) {
        const decl = prop.valueDeclaration ?? prop.declarations?.[0];
        const pt = decl ? checker.getTypeOfSymbolAtLocation(prop, decl) : checker.getTypeOfSymbol(prop);
        if (pt.getCallSignatures().length) continue; // méthodes : hors contrat de données
        const s = describe(pt);
        const doc = docOf(prop);
        properties[prop.name] = doc && !s.$ref ? { ...s, description: doc } : s;
        if (!(prop.flags & ts.SymbolFlags.Optional)) required.push(prop.name);
      }
      const body: Schema = { type: "object", properties };
      if (required.length) body.required = required;
      const index = checker.getIndexInfoOfType(t, ts.IndexKind.String);
      if (index) body.additionalProperties = describe(index.type);
      return body;
    }
    throw new Error(`Type non pris en charge par le contrat : ${checker.typeToString(t)}`);
  }

  // La liste du contrat : les propriétés de l'interface `ContractTypes`.
  const list = checker.getExportsOfModule(moduleSymbol).find((e) => e.name === "ContractTypes");
  if (!list) throw new Error(`${entry} doit exporter l'interface ContractTypes`);
  const listType = checker.getDeclaredTypeOfSymbol(list.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(list) : list);
  for (const prop of checker.getPropertiesOfType(listType)) {
    const t = checker.getTypeOfSymbol(prop);
    const symbol = namingSymbol(t);
    if (!symbol) throw new Error(`ContractTypes.${prop.name} doit être un type nommé du projet (interface ou alias)`);
    if (named.has(symbol)) {
      // Rangé plus tôt sous son propre nom (référencé par un autre type) : même nom attendu.
      if (named.get(symbol) !== prop.name) throw new Error(`ContractTypes.${prop.name} : le type s'appelle ${named.get(symbol)}`);
      continue;
    }
    register(symbol, prop.name, t);
  }
  return Object.fromEntries(Object.keys(schemas).sort().map((k) => [k, schemas[k]]));
}

/** Contenu du module généré, stable d'une exécution à l'autre. */
export function renderSchemasModule(schemas: Record<string, Schema>): string {
  return [
    "// FICHIER GÉNÉRÉ — ne pas modifier à la main.",
    "// Source : src/contracts/index.ts · régénérer : npm run contract:schemas",
    "",
    `export const CONTRACT_SCHEMAS: Record<string, object> = ${JSON.stringify(schemas, null, 2)};`,
    "",
  ].join("\n");
}

if (require.main === module) {
  const root = resolve(__dirname, "..");
  const out = join(root, "src/contracts/schemas.generated.ts");
  const content = renderSchemasModule(generateSchemas(join(root, "src/contracts/index.ts"), join(root, "tsconfig.json")));
  if (process.argv.includes("--check")) {
    let current = "";
    try {
      current = readFileSync(out, "utf8");
    } catch {
      /* absent : en retard */
    }
    if (current !== content) {
      console.error("src/contracts/schemas.generated.ts n'est pas à jour : lancer `npm run contract:schemas` puis commiter.");
      process.exit(1);
    }
    console.log("schémas du contrat : à jour");
  } else {
    writeFileSync(out, content, "utf8");
    console.log(`schémas du contrat : ${Object.keys(JSON.parse(content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1))).length} écrits dans src/contracts/schemas.generated.ts`);
  }
}
