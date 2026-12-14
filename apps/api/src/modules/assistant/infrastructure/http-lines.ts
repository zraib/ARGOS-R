// ============================================================================
// IRIS — lecture ligne à ligne d'un corps de réponse HTTP en flux
//
// Ollama répond en NDJSON (un objet JSON par ligne) ; les serveurs compatibles
// OpenAI en Server-Sent Events (`data: {...}`). Les deux se lisent ligne par
// ligne : un fragment réseau peut couper une ligne en deux, on garde la fin
// en attente jusqu'au fragment suivant.
// ============================================================================

export async function forEachLine(body: ReadableStream<Uint8Array>, onLine: (line: string) => void): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) if (line.trim()) onLine(line.trim());
    }
    buffer += decoder.decode();
    if (buffer.trim()) onLine(buffer.trim());
  } finally {
    reader.releaseLock();
  }
}

/** Message lisible tiré d'un corps d'erreur (JSON `{error}` ou texte), borné. */
export function errorText(status: number, body: string): string {
  let short = body.trim().slice(0, 600);
  if (!short) return `HTTP ${status}`;
  try {
    const j = JSON.parse(short) as { error?: unknown; message?: unknown; detail?: unknown };
    const msg = (typeof j.error === "object" && j.error ? (j.error as { message?: unknown }).message : j.error) ?? j.message ?? j.detail;
    if (typeof msg === "string") short = msg;
  } catch {
    /* pas du JSON : on garde le texte */
  }
  if (short.includes("signal: killed")) short = "mémoire saturée (processus tué par le système)";
  else if (short.includes("context size too large")) short = "taille de contexte trop grande pour le modèle";
  else if (short.includes("context window")) short = "la demande dépasse la fenêtre de contexte du modèle";
  return `HTTP ${status} · ${short}`;
}

/** Vrai pour une erreur d'interruption (`AbortController`). */
export function isAbort(e: unknown, signal: AbortSignal): boolean {
  return signal.aborted || (e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError"));
}
