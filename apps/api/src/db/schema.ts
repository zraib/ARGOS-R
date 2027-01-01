// ============================================================================
// ARGOS — schéma de base de données (Drizzle, PostgreSQL 16 + PostGIS)
// Schéma canonique de l'API. Migrations : `npm run db:generate` (SQL depuis ce
// schéma) puis `npm run db:migrate` (contre Postgres). Utilisé par les dépôts
// Drizzle quand DB_DRIVER=postgres ; sinon dépôts in-memory (Phase 0).
// ============================================================================

import { sql } from "drizzle-orm";
import {
  bigserial, boolean, customType, doublePrecision, index, integer, jsonb,
  pgTable, primaryKey, text, timestamp, uuid,
} from "drizzle-orm/pg-core";

/** Type PostGIS `geometry(Point,4326)` (positions unités/hôpitaux/incidents). */
const geometryPoint = customType<{ data: string }>({
  dataType() {
    return "geometry(Point,4326)";
  },
});

// --- IAM / RBAC ------------------------------------------------------------

export const roles = pgTable("roles", {
  id: text("id").primaryKey(),
  label: text("label").notNull(),
  builtin: boolean("builtin").notNull().default(false),
});

export const permissions = pgTable("permissions", {
  id: text("id").primaryKey(),
  description: text("description"),
});

export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: text("role_id").notNull().references(() => roles.id, { onDelete: "cascade" }),
    permissionId: text("permission_id").notNull().references(() => permissions.id, { onDelete: "cascade" }),
  },
  (t) => ({ pk: primaryKey({ columns: [t.roleId, t.permissionId] }) }),
);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  keycloakId: text("keycloak_id").unique(),
  username: text("username").notNull(),
  name: text("name").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userRoles = pgTable(
  "user_roles",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull().references(() => roles.id),
    scopeType: text("scope_type").notNull().default("national"),
    scopeId: text("scope_id"),
  },
  (t) => ({ pk: primaryKey({ columns: [t.userId, t.role, t.scopeType] }) }),
);

// --- Feature flags ---------------------------------------------------------

export const featureFlags = pgTable("feature_flags", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  updatedBy: text("updated_by"),
});

// --- Audit append-only, chaîné par hash ------------------------------------

export const auditLog = pgTable("audit_log", {
  seq: bigserial("seq", { mode: "number" }).primaryKey(),
  ts: timestamp("ts", { withTimezone: true }).notNull().defaultNow(),
  actor: text("actor").notNull(),
  role: text("role").notNull(),
  method: text("method").notNull(),
  path: text("path").notNull(),
  status: integer("status"),
  prevHash: text("prev_hash").notNull(),
  hash: text("hash").notNull(),
  meta: jsonb("meta"),
});

// --- Structure organisationnelle -------------------------------------------

export const orgZones = pgTable("org_zones", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
});

export const orgUnits = pgTable("org_units", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  city: text("city"),
  zoneId: text("zone_id").references(() => orgZones.id),
  readiness: integer("readiness").notNull().default(0),
  lng: doublePrecision("lng"),
  lat: doublePrecision("lat"),
  location: geometryPoint("location"),
});

export const orgHospitals = pgTable("org_hospitals", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  city: text("city"),
  bedsTotal: integer("beds_total").notNull().default(0),
  bedsOccupied: integer("beds_occupied").notNull().default(0),
  lng: doublePrecision("lng"),
  lat: doublePrecision("lat"),
  location: geometryPoint("location"),
});

// --- Bons de travail (module orders) ---------------------------------------
// Support de `DrizzleOrderRepository`. Le statut et la priorité restent des
// `text` : l'énumération fait autorité dans le domaine (modules/orders/domain),
// pas dans le schéma — un type ENUM Postgres imposerait une migration à chaque
// évolution du cycle de vie.

export const workOrders = pgTable("work_orders", {
  id: text("id").primaryKey(),
  subject: text("subject").notNull(),
  unit: text("unit").notNull(),
  assignee: text("assignee").notNull().default(""),
  priority: text("priority").notNull(),
  status: text("status").notNull(),
  sla: text("sla").notNull(),
  createdLabel: text("created_label").notNull(),
  incidentId: text("incident_id"),
  cancelReason: text("cancel_reason"),
  /** La fiche de dommage que le travail remet en état (ADR 0095). */
  damageId: text("damage_id"),
  /** L'unité du registre ; vide pour les bons d'avant l'ADR 0066, qui n'avaient que son nom. */
  unitId: text("unit_id"),
  openedBy: text("opened_by"),
  returnReason: text("return_reason"),
  lateAlertedAt: timestamp("late_alerted_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// --- Comptes de la station (module iam) --------------------------------------
// Support de `DrizzleIamStore`. Le registre des comptes vivait dans
// l'instantané JSON `iam.json` ; il est ici, une ligne par compte.
//
// Les champs que la base doit garantir ou filtrer ont leur colonne (identifiant,
// matricule unique, rôles, état) ; la fiche complète du compte est gardée telle
// quelle dans `data` — le service en reste la seule autorité, et un champ ajouté
// au compte n'impose pas de migration. Les anciennes tables `users`/`user_roles`
// (prévues pour Keycloak) ne sont pas réutilisées : leur forme ne porte ni code
// temporaire, ni empreinte de mot de passe, ni affectation.

export const iamAccounts = pgTable("iam_accounts", {
  id: text("id").primaryKey(),
  matricule: text("matricule").notNull().unique(),
  roles: text("roles").array().notNull(),
  disabled: boolean("disabled").notNull().default(false),
  data: jsonb("data").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Réglages du registre (matrice des fonctions par rôle) — une ligne par clé. */
export const iamSettings = pgTable("iam_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// --- Incidents (module domain) ------------------------------------------------
// Support de `DrizzleIncidentsStore`. Les incidents, leurs victimes nommées et
// les postes posés sur leur carte vivaient dans l'instantané JSON `domain.json`.
//
// Même règle que les comptes : colonnes pour ce que la base doit filtrer
// (région, statut, archivage, incident de rattachement), fiche complète dans
// `data`. Les sous-incidents restent DANS la fiche de leur incident : ils n'ont
// pas d'existence propre et se lisent toujours avec lui. Pas de clé étrangère
// des victimes vers l'incident : le service tient ces règles, et une victime
// n'est jamais écrite sans son incident.

export const incidents = pgTable("incidents", {
  id: text("id").primaryKey(),
  region: text("region").notNull(),
  status: text("status").notNull(),
  archived: boolean("archived").notNull().default(false),
  data: jsonb("data").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const incidentVictims = pgTable(
  "incident_victims",
  {
    id: text("id").primaryKey(),
    incidentId: text("incident_id").notNull(),
    kind: text("kind").notNull(),
    data: jsonb("data").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("incident_victims_incident_idx").on(t.incidentId)],
);

export const incidentPosts = pgTable(
  "incident_posts",
  {
    id: text("id").primaryKey(),
    incidentId: text("incident_id").notNull(),
    kind: text("kind").notNull(),
    data: jsonb("data").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("incident_posts_incident_idx").on(t.incidentId)],
);

/** Réglages du domaine (version du jeu de démonstration des incidents…) — une ligne par clé. */
export const domainSettings = pgTable("domain_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// --- État des autres modules ----------------------------------------------------
// Support de l'instantané d'état (`common/dev-store.ts`) en DB_DRIVER=postgres.
// Ce qui n'a pas de table à soi (unités, hôpitaux, abris, morgues, matériel,
// fil d'activité, comptes rendus, niveau d'alerte, messagerie, missions,
// balises, types d'incident, alertes sismiques, seuils de crue, météo) vivait
// dans un fichier JSON par module sous /data : c'est maintenant une ligne par
// module ici, sous le même nom (`domain`, `sitreps`, `missions`…). Le service
// de chaque module en reste la seule autorité ; la ligne est son état complet,
// réécrit d'un bloc après chaque changement.

export const stateSnapshots = pgTable("state_snapshots", {
  name: text("name").primaryKey(),
  data: jsonb("data").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
