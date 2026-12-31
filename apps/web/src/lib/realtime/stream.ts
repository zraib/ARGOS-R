import { API_BASE, exerciseLost, getStoredToken } from "@/lib/api";
import { tabId } from "@/lib/realtime/tab";

// ============================================================================
// ARGOS — lecture du flux temps réel (lot COMMS)
//
// POURQUOI PAS `EventSource`. L'API native du navigateur ne sait pas porter
// d'en-tête : il faudrait passer le jeton porteur en paramètre d'URL. Une URL
// se retrouve dans les journaux du serveur, dans l'historique, dans l'en-tête
// `Referer` — un jeton d'accès à un poste de commandement n'a rien à y faire.
// On lit donc le flux par `fetch`, qui accepte les en-têtes, et on découpe le
// protocole SSE à la main : une trentaine de lignes contre une fuite de jeton.
//
// LA RECONNEXION EST OBLIGATOIRE, PAS OPTIONNELLE. Une liaison de campagne
// tombe ; un écran de commandement qui cesse silencieusement de recevoir est
// pire qu'un écran vide, parce qu'il continue d'AVOIR L'AIR à jour. Le délai
// croît puis se stabilise, et l'état de la connexion est remonté à l'appelant
// pour être DIT à l'écran.
// ============================================================================

export type StreamStatus = "connecting" | "open" | "closed";

export interface StreamEvent {
  kind: string;
  data: unknown;
}

/** Délais de reprise, en millisecondes. Le dernier se répète indéfiniment. */
const RECULS = [1_000, 2_000, 5_000, 10_000, 30_000];

export interface StreamHandle {
  close: () => void;
}

/**
 * Ouvre le flux et rappelle à chaque événement.
 *
 * `onStatus` est appelé à chaque changement d'état : c'est ce qui permet à
 * l'écran de dire « reconnexion… » au lieu de laisser croire au temps réel.
 */
export function openRealtimeStream(
  onEvent: (e: StreamEvent) => void,
  onStatus: (s: StreamStatus) => void,
): StreamHandle {
  let vivant = true;
  let essai = 0;
  let controller: AbortController | null = null;
  let minuteur: ReturnType<typeof setTimeout> | null = null;

  const boucle = async (): Promise<void> => {
    if (!vivant) return;
    const token = getStoredToken();
    if (!token) {
      // Sans jeton, inutile de marteler le serveur : on retentera au prochain
      // recul, le temps qu'une session s'ouvre.
      planifier();
      return;
    }

    onStatus("connecting");
    controller = new AbortController();
    try {
      const res = await fetch(`${API_BASE}/api/comms/stream?tab=${tabId()}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
        signal: controller.signal,
      });
      // Dans un exercice : fermé, ou jeton à reprendre.
      if (!res.ok) void exerciseLost(res);
      // UN REFUS PERMANENT NE SE RETENTE PAS. 403 : le compte n'a pas
      // `comms:view` — réessayer toutes les secondes ne le lui donnera jamais,
      // et martèlerait le serveur pour chaque utilisateur concerné jusqu'à la
      // fermeture de l'onglet. 401 : la session est finie, le client HTTP la
      // purge déjà de son côté. Dans les deux cas on s'arrête ET on le dit.
      if (res.status === 401 || res.status === 403) {
        vivant = false;
        onStatus("closed");
        return;
      }
      if (!res.ok || !res.body) throw new Error(`flux refusé : ${res.status}`);

      onStatus("open");
      essai = 0;

      const reader = res.body.getReader();
      const decodeur = new TextDecoder();
      let tampon = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        tampon += decodeur.decode(value, { stream: true });

        // Le protocole SSE sépare les événements par une LIGNE VIDE. Découper
        // sur autre chose couperait un message au milieu de son JSON.
        let coupe: number;
        while ((coupe = tampon.indexOf("\n\n")) !== -1) {
          const brut = tampon.slice(0, coupe);
          tampon = tampon.slice(coupe + 2);
          const e = parseSseBlock(brut);
          if (e) onEvent(e);
        }
      }
      throw new Error("flux clos par le serveur");
    } catch (err) {
      // Une interruption VOULUE (fermeture de l'écran) n'est pas une panne :
      // la signaler ferait clignoter « reconnexion » à chaque navigation.
      if (!vivant || (err as Error)?.name === "AbortError") return;
      onStatus("closed");
      planifier();
    }
  };

  const planifier = () => {
    if (!vivant) return;
    const delai = RECULS[Math.min(essai++, RECULS.length - 1)];
    minuteur = setTimeout(() => void boucle(), delai);
  };

  void boucle();

  return {
    close: () => {
      vivant = false;
      if (minuteur) clearTimeout(minuteur);
      controller?.abort();
      onStatus("closed");
    },
  };
}

/** Découpe un bloc SSE (`event:` + `data:`) en événement exploitable. Exportée pour être testée seule. */
export function parseSseBlock(bloc: string): StreamEvent | null {
  let kind = "message";
  const lignes: string[] = [];
  for (const ligne of bloc.split("\n")) {
    if (ligne.startsWith(":")) continue; // commentaire de maintien en vie
    if (ligne.startsWith("event:")) kind = ligne.slice(6).trim();
    else if (ligne.startsWith("data:")) lignes.push(ligne.slice(5).trim());
  }
  if (lignes.length === 0) return null;
  try {
    return { kind, data: JSON.parse(lignes.join("\n")) };
  } catch {
    // Un bloc illisible est ignoré, pas propagé : mieux vaut manquer un
    // événement que remonter une donnée qu'on n'a pas su lire.
    return null;
  }
}
