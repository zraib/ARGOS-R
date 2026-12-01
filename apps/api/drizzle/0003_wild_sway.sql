-- État des modules sans table à eux (domaine, comptes rendus, missions, balises, messagerie, météo…),
-- jusqu'ici un fichier JSON par module sous /data : une ligne par module, même nom que le fichier.
CREATE TABLE "state_snapshots" (
	"name" text PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
