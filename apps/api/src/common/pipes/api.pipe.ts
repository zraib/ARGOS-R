// ============================================================================
// IRIS — lire le corps d'une demande, comme le contrat le décrit
//
// `@IsOptional()` laisse passer `null` comme si le champ était absent : un
// `null` entrait alors dans l'état d'un module et le faisait échouer pour tous,
// à chaque lecture suivante. Un champ facultatif s'omet ; seuls ceux que le
// contrat dit « nullable » (retirer une photo, détacher un traceur) l'acceptent.
// ============================================================================

import { BadRequestException, ValidationPipe, type ArgumentMetadata } from "@nestjs/common";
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

export class ApiPipe extends ValidationPipe {
  constructor() {
    super({ whitelist: true, transform: true, forbidNonWhitelisted: true });
  }

  override async transform(value: unknown, metadata: ArgumentMetadata): Promise<unknown> {
    const read: unknown = await super.transform(value, metadata);
    const nulls = metadata.type === "body" ? unexpectedNulls(read) : [];
    if (nulls.length > 0) throw new BadRequestException(nulls.map((field) => `${field} ne peut pas être nul : un champ facultatif s'omet.`));
    return read;
  }
}
