// ============================================================================
// IRIS — le monde d'un exercice : un second processus de la même API
//
// Chaque service tient son état en mémoire, seul de son espèce : deux mondes
// dans un même processus finiraient par se toucher. L'exercice tourne donc dans
// le sien, qui n'écoute que la station (127.0.0.1, port libre), écrit ses
// fichiers dans `<données>/exercices/<id>/` et ne connaît ni la base ni les
// secrets du réel (exercise-env.ts).
//
// Les deux se parlent par le canal que Node ouvre entre un processus et son
// enfant : « je réponds sur ce port », « voici les comptes ». Rien d'autre.
// ============================================================================

import { fork, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { Logger } from "@nestjs/common";
import { jwtVerify, SignJWT } from "jose";
import { STATE_SNAPSHOT_DIR, writeSnapshot } from "@/common/dev-store";
import type { ExerciseStart } from "@/modules/exercises/domain/exercise";
import { exerciseEnv } from "@/modules/exercises/infrastructure/exercise-env";
import { ExerciseWorldError, type AccountRegistry, type ExerciseWorld, type StartingState } from "@/modules/exercises/ports/exercises.ports";

/** Ce que l'exercice dit à la station. */
export interface ReadyMessage {
  type: "ready";
  port: number;
}
/** Ce que la station dit à l'exercice. */
export interface AccountsMessage {
  type: "accounts";
  registry: AccountRegistry;
}

/** Démarrer prend quelques secondes ; au-delà, quelque chose ne va pas. */
const START_MS = 90_000;
/** Le temps d'enregistrer avant de partir. */
const STOP_MS = 10_000;
const PASS_FOR = "8h";

interface Running {
  id: string;
  process: ChildProcess;
  port: Promise<number>;
  /** Posé une fois que l'exercice répond. */
  ready?: number;
}

export class ChildProcessWorld implements ExerciseWorld {
  private readonly log = new Logger("Exercice");
  private running: Running | null = null;
  /** Un secret par exercice, tiré au hasard et gardé en mémoire seulement : après un redémarrage de la station, on y rentre de nouveau. */
  private readonly secrets = new Map<string, Uint8Array>();

  constructor(
    private readonly entry: string = join(__dirname, "../../../main.js"),
    private readonly root: string = join(STATE_SNAPSHOT_DIR, "exercices"),
  ) {}

  prepare(id: string, starting: StartingState): void {
    rmSync(this.dirOf(id), { recursive: true, force: true });
    mkdirSync(this.dirOf(id), { recursive: true });
    for (const [name, data] of Object.entries(starting)) writeSnapshot(this.dirOf(id), name, data);
  }

  async run(id: string, start: ExerciseStart): Promise<void> {
    if (this.running?.id !== id) {
      await this.stop();
      this.running = this.launch(id, start);
    }
    await (this.running as Running).port;
  }

  async stop(): Promise<void> {
    const was = this.running;
    if (!was) return;
    this.running = null;
    if (was.process.exitCode !== null || was.process.signalCode !== null) return;
    await new Promise<void>((resolve) => {
      const force = setTimeout(() => was.process.kill("SIGKILL"), STOP_MS);
      was.process.once("exit", () => {
        clearTimeout(force);
        resolve();
      });
      was.process.kill("SIGTERM");
    });
  }

  erase(id: string): void {
    this.secrets.delete(id);
    rmSync(this.dirOf(id), { recursive: true, force: true });
  }

  admit(registry: AccountRegistry): void {
    const message: AccountsMessage = { type: "accounts", registry };
    this.running?.process.send?.(message);
  }

  async pass(username: string, role: string, entity?: string): Promise<string> {
    if (!this.running) throw new ExerciseWorldError("L'exercice ne répond pas.");
    return new SignJWT({ preferred_username: username, role, ...(entity ? { entity } : {}) })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(username)
      .setIssuedAt()
      .setExpirationTime(PASS_FOR)
      .sign(this.secretOf(this.running.id));
  }

  /** Le port de l'exercice, s'il répond. */
  port(): number | undefined {
    return this.running?.ready;
  }

  /** Le compte d'un jeton de l'exercice en cours ; rien si le jeton vient d'ailleurs. */
  async holderOf(token: string): Promise<string | undefined> {
    if (!this.running) return undefined;
    try {
      const { payload } = await jwtVerify(token, this.secretOf(this.running.id));
      return typeof payload.sub === "string" ? payload.sub : undefined;
    } catch {
      return undefined;
    }
  }

  /** L'identifiant vient du registre (`EX-n`) ; on n'en fait jamais un chemin sans le vérifier. */
  private dirOf(id: string): string {
    if (!/^EX-\d+$/.test(id)) throw new ExerciseWorldError(`Identifiant d'exercice invalide : ${id}`);
    return join(this.root, id.toLowerCase());
  }

  private secretOf(id: string): Uint8Array {
    const known = this.secrets.get(id);
    if (known) return known;
    const secret = new TextEncoder().encode(randomBytes(32).toString("hex"));
    this.secrets.set(id, secret);
    return secret;
  }

  private launch(id: string, start: ExerciseStart): Running {
    const secret = new TextDecoder().decode(this.secretOf(id));
    const child = fork(this.entry, [], {
      env: exerciseEnv(process.env, { id, dir: this.dirOf(id), secret, start }),
      execArgv: [],
      stdio: ["ignore", "inherit", "inherit", "ipc"],
    });
    const world: Running = { id, process: child, port: Promise.resolve(0) };
    world.port = new Promise<number>((resolve, reject) => {
      const late = setTimeout(() => {
        child.kill("SIGKILL");
        reject(new ExerciseWorldError("L'exercice n'a pas démarré à temps."));
      }, START_MS);
      child.on("message", (m: ReadyMessage) => {
        if (m?.type !== "ready") return;
        clearTimeout(late);
        world.ready = m.port;
        this.log.log(`Exercice ${id} en marche.`);
        resolve(m.port);
      });
      child.once("exit", (code) => {
        clearTimeout(late);
        world.ready = undefined;
        // Arrêté de lui-même : la prochaine entrée le relance, là où il en était.
        if (this.running === world) {
          this.running = null;
          this.log.error(`Exercice ${id} arrêté (code ${code ?? "?"}).`);
        }
        reject(new ExerciseWorldError("L'exercice s'est arrêté au démarrage."));
      });
    });
    // Le refus est rendu à celui qui attend ; sans personne, il est déjà journalisé.
    world.port.catch(() => undefined);
    return world;
  }
}
