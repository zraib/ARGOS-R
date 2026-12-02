// Aides partagées par les composants de page.tsx (extraites, exportées).
import type { components } from "@/lib/api-client/openapi";

/** Un compte tel que le serveur le montre à l'administration (contrat OpenAPI). */
export type ApiUser = components["schemas"]["ManagedUserPublic"];

export type Tab = "users" | "roles";

/** Nom affiché d'un compte : « Prénom Nom » si le prénom est renseigné. */
export const fullName = (u: { nom: string; prenom?: string }) => (u.prenom ? `${u.prenom} ${u.nom}` : u.nom);
