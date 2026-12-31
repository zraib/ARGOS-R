import "reflect-metadata";
import type { NextFunction, Request, Response } from "express";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { ConfigService } from "@nestjs/config";
import { SwaggerModule } from "@nestjs/swagger";
import { Logger } from "nestjs-pino";
import { AppModule } from "@/app.module";
import { useDatabaseForState } from "@/common/dev-store";
import configuration from "@/config/configuration";
import { connectDatabase } from "@/db/connect";
import { exerciseProxy, EXERCISE_PREFIX } from "@/modules/exercises/infrastructure/world.proxy";
import { servesExercise } from "@/modules/exercises/infrastructure/exercise-env";
import { serveExercise } from "@/modules/exercises/infrastructure/seat";
import { EXERCISE_ACCOUNTS, EXERCISE_WORLD } from "@/modules/exercises/ports/exercises.ports";
import { buildOpenApiConfig, withContractSchemas } from "@/openapi";

async function bootstrap() {
  // AVANT NEST, en DB_DRIVER=postgres : la base est ouverte et migrée, et l'état
  // des modules sans table à eux (domaine, missions, messagerie…) en est relu.
  // Les services le lisent dans leur constructeur, et Nest les construit en
  // parallèle : seule cette étape garantit qu'aucun ne démarre sur le jeu de
  // démonstration faute d'avoir attendu la base. (`.env` est déjà chargé :
  // l'import d'AppModule a lu la configuration.)
  const { dbDriver, databaseUrl } = configuration();
  if (dbDriver === "postgres") await useDatabaseForState((await connectDatabase(databaseUrl)).db);

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  const config = app.get(ConfigService);

  app.setGlobalPrefix("api");

  // Cache HTTP des lectures (voir docs/archive/PERF_AUDIT.md § F-05). Express émet déjà un
  // ETag et répond 304 sur If-None-Match ; on rend la politique EXPLICITE :
  // `no-cache` = le navigateur stocke mais REVALIDE à chaque requête. Fenêtre
  // de péremption nulle — un poste de commandement ne voit jamais une situation
  // périmée, il économise seulement le re-transfert d'octets identiques
  // (ex. /hospitals : 31 Ko → 0 tant que la liste n'a pas changé). `private` :
  // réponses authentifiées, jamais de cache partagé.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method === "GET") res.setHeader("Cache-Control", "private, no-cache");
    next();
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  // CORS : liste stricte en production. En mode dev, on accepte AUSSI les
  // origines du réseau privé (localhost, 192.168.x, 10.x, 172.16-31.x, *.local)
  // pour pouvoir tester depuis un téléphone du LAN — sinon le préflight repart
  // sans Access-Control-Allow-Origin et l'écran de connexion conclut à tort
  // « API injoignable ».
  const allowList = config.get<string[]>("corsOrigins") ?? [];
  const devMode = process.env.AUTH_MODE !== "keycloak" && process.env.NODE_ENV !== "production";
  const privateLan = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|[a-z0-9-]+\.local)(:\d+)?$/i;
  app.enableCors({
    origin: (origin, cb) => {
      // Requêtes sans origine (curl, santé, outillage) : autorisées.
      if (!origin) return cb(null, true);
      if (allowList.includes(origin) || (devMode && privateLan.test(origin))) return cb(null, true);
      return cb(null, false);
    },
    credentials: true,
  });

  // L'exercice est un monde à part (ADR 0060) : ce processus en est un, ou il
  // en tient la porte. Avant les lecteurs de corps : la porte passe la demande
  // telle qu'elle arrive.
  const exercise = servesExercise();
  if (!exercise) app.use(EXERCISE_PREFIX, exerciseProxy(app.get(EXERCISE_WORLD), app.get(EXERCISE_ACCOUNTS)));

  // Corps JSON jusqu'à 512 Ko (100 Ko par défaut) : une question au Copilot
  // porte les données que le compte peut lire, et l'arabe ou les accents
  // comptent deux ou trois octets par caractère. L'assistant borne lui-même
  // chaque conversation (`LIMITS`, 90 000 caractères).
  app.useBodyParser("json", { limit: "512kb" });

  // OpenAPI (contract-first) : documentation interactive + JSON pour générer le
  // client frontend (`packages/api-client`).
  if (!exercise) {
    const doc = withContractSchemas(SwaggerModule.createDocument(app, buildOpenApiConfig()));
    SwaggerModule.setup("api/docs", app, doc, { jsonDocumentUrl: "api/openapi.json" });
  }

  // Arrêt propre : SIGTERM déclenche les crochets d'arrêt (écriture de l'état
  // en attente, en base et en fichiers, voir DatabaseModule).
  app.enableShutdownHooks();

  if (exercise) return serveExercise(app);

  const port = config.get<number>("port") ?? 3005;
  await app.listen(port);
  app.get(Logger).log(`ARGOS API démarrée sur http://localhost:${port}/api (docs: /api/docs)`);
}

void bootstrap();
