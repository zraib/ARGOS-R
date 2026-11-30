-- Comptes de la station (iam_accounts, iam_settings), et la table des bons de travail :
-- utilisée par le module orders depuis son adaptateur PostgreSQL, elle ne figurait dans
-- aucune migration. IF NOT EXISTS : une base où elle aurait été créée à la main reste valide.
CREATE TABLE "iam_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"matricule" text NOT NULL,
	"roles" text[] NOT NULL,
	"disabled" boolean DEFAULT false NOT NULL,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "iam_accounts_matricule_unique" UNIQUE("matricule")
);
--> statement-breakpoint
CREATE TABLE "iam_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "work_orders" (
	"id" text PRIMARY KEY NOT NULL,
	"subject" text NOT NULL,
	"unit" text NOT NULL,
	"assignee" text DEFAULT '' NOT NULL,
	"priority" text NOT NULL,
	"status" text NOT NULL,
	"sla" text NOT NULL,
	"created_label" text NOT NULL,
	"incident_id" text,
	"cancel_reason" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
