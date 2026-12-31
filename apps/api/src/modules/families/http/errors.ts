import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { FamilyConflictError, FamilyNotFoundError, FamilyValidationError } from "@/modules/families/domain/households";
import { RelativeConflictError, RelativeNotFoundError, RelativeValidationError } from "@/modules/families/domain/relatives";

/** Erreurs du domaine → codes HTTP. */
export function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof FamilyValidationError || e instanceof RelativeValidationError) throw new BadRequestException(e.message);
    if (e instanceof FamilyNotFoundError || e instanceof RelativeNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof FamilyConflictError || e instanceof RelativeConflictError) throw new ConflictException(e.message);
    throw e;
  }
}
