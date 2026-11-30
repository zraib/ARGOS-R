import { DocumentBuilder, type OpenAPIObject } from "@nestjs/swagger";
import { CONTRACT_SCHEMAS } from "@/contracts/schemas.generated";

/** Métadonnées OpenAPI de l'API ARGOS (contract-first). */
export function buildOpenApiConfig() {
  return new DocumentBuilder()
    .setTitle("ARGOS API")
    .setDescription("API du poste de commandement ARGOS — Phase 0/1 : IAM/RBAC (default-deny), audit chaîné, feature flags.")
    .setVersion("0.1.0")
    .addBearerAuth({ type: "http", scheme: "bearer", bearerFormat: "JWT" }, "bearer")
    .addTag("health", "Sondes de disponibilité")
    .addTag("auth", "Authentification")
    .addTag("iam", "Identités, rôles et permissions")
    .addTag("audit", "Journal d'audit inviolable")
    .addTag("flags", "Feature flags")
    .build();
}

/**
 * Ajoute au document les schémas du contrat des réponses
 * (`src/contracts/schemas.generated.ts`), auxquels `@ApiReturns` renvoie.
 */
export function withContractSchemas(doc: OpenAPIObject): OpenAPIObject {
  return {
    ...doc,
    components: { ...doc.components, schemas: { ...doc.components?.schemas, ...(CONTRACT_SCHEMAS as NonNullable<NonNullable<OpenAPIObject["components"]>["schemas"]>) } },
  };
}
