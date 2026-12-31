import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { CommsForbiddenError, CommsInputError, CommsNotFoundError, CommsStateError } from "@/modules/comms/domain/errors";

/** Erreurs du domaine → codes HTTP. */
export function run<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof CommsInputError) throw new BadRequestException(e.message);
    if (e instanceof CommsNotFoundError) throw new NotFoundException(e.message);
    if (e instanceof CommsForbiddenError) throw new ForbiddenException(e.message);
    if (e instanceof CommsStateError) throw new ConflictException(e.message);
    throw e;
  }
}
