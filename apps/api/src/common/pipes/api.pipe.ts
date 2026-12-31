// ============================================================================
// IRIS — lire le corps d'une demande, comme le contrat le décrit
//
// `@IsOptional()` laisse passer `null` comme si le champ était absent : un
// `null` entrait alors dans l'état d'un module et le faisait échouer pour tous,
// à chaque lecture suivante. Un champ facultatif s'omet ; seuls ceux que le
// contrat dit « nullable » (retirer une photo, détacher un traceur) l'acceptent.
//
// Un champ refusé se dit en une phrase, comme tout refus du serveur : la
// bibliothèque de validation ne parle qu'anglais (ADR 0079).
// ============================================================================

import { BadRequestException, ValidationPipe, type ArgumentMetadata, type ValidationError } from "@nestjs/common";
import { DECORATORS } from "@nestjs/swagger/dist/constants";

/** Les champs nuls que le contrat n'admet pas, leur chemin compris. */
function unexpectedNulls(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((x, i) => unexpectedNulls(x, `${path}${i}.`));
  // Un objet libre (la charge d'un ordre) est relu par la règle qui le connaît.
  if (value === null || typeof value !== "object" || Object.getPrototypeOf(value) === Object.prototype) return [];
  return Object.entries(value).flatMap(([key, held]) => {
    if (held !== null) return unexpectedNulls(held, `${path}${key}.`);
    const declared = Reflect.getMetadata(DECORATORS.API_MODEL_PROPERTIES, Object.getPrototypeOf(value) as object, key) as { nullable?: boolean } | undefined;
    return declared?.nullable ? [] : [`${path}${key}`];
  });
}

/** Une règle non tenue, dite avec ses bornes. */
const RULES: Record<string, (field: string, bounds: readonly string[]) => string> = {
  whitelistValidation: (f) => `« ${f} » : champ inconnu.`,
  isDefined: (f) => `« ${f} » : à remplir.`,
  isString: (f) => `« ${f} » : un texte est attendu.`,
  isInt: (f) => `« ${f} » : un nombre entier est attendu.`,
  isNumber: (f) => `« ${f} » : un nombre est attendu.`,
  isBoolean: (f) => `« ${f} » : oui ou non est attendu.`,
  isArray: (f) => `« ${f} » : une liste est attendue.`,
  maxLength: (f, [max]) => `« ${f} » : ${max} caractères au plus.`,
  minLength: (f, [min]) => `« ${f} » : ${min} caractères au moins.`,
  isLength: (f, [min, max]) => `« ${f} » : de ${min} à ${max} caractères.`,
  min: (f, [min]) => `« ${f} » : ${min} au moins.`,
  max: (f, [max]) => `« ${f} » : ${max} au plus.`,
  arrayMaxSize: (f, [max]) => `« ${f} » : ${max} éléments au plus.`,
  arrayMinSize: (f, [min]) => `« ${f} » : ${min} éléments au moins.`,
  arrayUnique: (f) => `« ${f} » : la même valeur y figure deux fois.`,
};

/** Un champ, une phrase : la première règle connue qu'il ne tient pas, dans l'ordre ci-dessus. */
function said(errors: readonly ValidationError[], path = ""): string[] {
  return errors.flatMap((e) => {
    const field = `${path}${e.property}`;
    const under = said(e.children ?? [], `${field}.`);
    const broken = e.constraints;
    if (!broken) return under;
    if (!("whitelistValidation" in broken) && (e.value === undefined || e.value === null || e.value === "")) return [`« ${field} » : à remplir.`, ...under];
    const rule = Object.keys(RULES).find((r) => r in broken);
    // Les bornes ne se lisent que dans la phrase de la bibliothèque, après le nom du champ.
    const bounds = rule ? (broken[rule].replace(e.property, "").match(/-?\d+(?:\.\d+)?/g) ?? []) : [];
    return [rule ? RULES[rule](field, bounds) : `« ${field} » : valeur non reconnue.`, ...under];
  });
}

export class ApiPipe extends ValidationPipe {
  constructor() {
    super({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      validationError: { target: false, value: true },
      exceptionFactory: (errors) => new BadRequestException(said(errors)),
    });
  }

  override async transform(value: unknown, metadata: ArgumentMetadata): Promise<unknown> {
    const read: unknown = await super.transform(value, metadata);
    const nulls = metadata.type === "body" ? unexpectedNulls(read) : [];
    if (nulls.length > 0) throw new BadRequestException(nulls.map((field) => `${field} ne peut pas être nul : un champ facultatif s'omet.`));
    return read;
  }
}
