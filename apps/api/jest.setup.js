// ============================================================================
// ARGOS — isolation des tests vis-à-vis des données locales sous licence
//
// Depuis le lot N-3d, l'application charge au démarrage les jeux de substances
// déposés dans `apps/api/data/` — jusqu'à 25 Mo de fiches. Chaque fichier de
// test instancie sa propre application : la suite entière relisait et analysait
// ces mégaoctets une fois par fichier, ce qui l'a fait passer de quelques
// secondes à plus d'une minute par suite, et a rendu la gate instable.
//
// Plus grave que la lenteur : le VERDICT des tests dépendait alors de ce qu'un
// opérateur avait versé sur sa machine. Un test qui change de résultat selon le
// poste ne prouve plus rien.
//
// Les tests pointent donc un répertoire vide : ils s'exécutent contre la
// bibliothèque LIVRÉE AVEC LE CODE, la seule que le dépôt garantisse.
// ============================================================================
const { mkdtempSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");

process.env.NRBC_DATA_DIR = mkdtempSync(join(tmpdir(), "argos-nrbc-tests-"));

// Même raison que pour les substances : les pièces jointes des tests ne doivent
// pas s'écrire dans le dépôt. Un dossier temporaire par exécution, jeté avec lui.
process.env.ARGOS_ATTACHMENTS_DIR = require("node:fs").mkdtempSync(
  require("node:path").join(require("node:os").tmpdir(), "argos-att-"),
);

// L'assistant ne parle à AUCUN runtime de langage pendant les tests : un poste
// qui fait tourner Ollama ne doit pas changer le verdict (ni la durée) de la
// suite. Les tests de l'assistant lancent leur propre faux runtime.
process.env.LLM_URL = "off";

// L'application de test écoute sur 127.0.0.1 dès son démarrage, une fois pour
// toutes. Sans cela, supertest ouvre un port par requête sur TOUTES les
// adresses puis appelle 127.0.0.1 : sur macOS ce port peut déjà y être tenu par
// un autre programme du poste, et c'est LUI qui répondait — un 404 au hasard,
// jamais dans le même test. Demandé sur cette adresse, le port est libre.
const { NestApplication } = require("@nestjs/core");
const { init } = NestApplication.prototype;
NestApplication.prototype.init = async function initEtEcoute() {
  const app = await init.call(this);
  const serveur = this.getHttpServer();
  if (!serveur.listening) await new Promise((ok, ko) => serveur.once("error", ko).listen(0, "127.0.0.1", ok));
  return app;
};

// La vigie des aléas interroge des services extérieurs dès le démarrage : les
// suites HTTP montent l'application entière et n'ont pas à les solliciter.
process.env.HAZARD_WATCH = "off";
