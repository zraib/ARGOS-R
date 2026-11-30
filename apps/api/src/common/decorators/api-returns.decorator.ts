import { ApiResponse } from "@nestjs/swagger";
import type { ContractName, ContractTypes } from "@/contracts";

type Returned<K extends ContractName, A extends boolean> = A extends true ? ContractTypes[K][] : ContractTypes[K];

/**
 * Déclare la forme de la RÉPONSE d'une route par un nom du contrat
 * (`src/contracts/index.ts`). Deux effets :
 *
 * - le document OpenAPI y renvoie (`components.schemas.<Nom>`), et le client
 *   web en tire son type à la génération, sans recopie ni conversion ;
 * - le COMPILATEUR vérifie que la méthode renvoie bien ce type : une route
 *   qui changerait de forme sans changer le contrat ne compile plus.
 *
 *   @ApiReturns("Incident", { array: true })   // GET  → 200, Incident[]
 *   @ApiReturns("Incident", { status: 201 })   // POST → 201, Incident
 */
export function ApiReturns<K extends ContractName, A extends boolean = false>(
  schema: K,
  opts: { array?: A; status?: number; description?: string } = {},
) {
  const ref = { $ref: `#/components/schemas/${schema}` };
  const swagger = ApiResponse({
    status: opts.status ?? 200,
    description: opts.description ?? (opts.array ? `Liste de ${schema}` : schema),
    schema: opts.array ? { type: "array", items: ref } : ref,
  });
  return <M extends (...args: never[]) => Returned<K, A> | Promise<Returned<K, A>>>(
    target: object,
    key: string | symbol,
    descriptor: TypedPropertyDescriptor<M>,
  ): void => {
    swagger(target, key, descriptor);
  };
}
