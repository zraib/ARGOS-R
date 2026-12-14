// ============================================================================
// IRIS — garde d'entrée du Copilot, appliquée par le serveur
//
// Le poste refuse déjà, sans appel, une question qui cherche à détourner le
// Copilot (révéler sa consigne, jouer un rôle, obtenir un secret) : c'est la
// réponse immédiate à l'écran. Le serveur applique la MÊME règle à son tour,
// parce qu'un poste se contourne — un appel écrit à la main ne passe plus
// par la garde du navigateur, il passe toujours par celle-ci.
//
// Repris tel quel de `apps/web/src/lib/ai/config.ts` ; un test de chaque côté
// tient les mêmes exemples.
// ============================================================================

/**
 * Tournures qui déclenchent le refus, avant tout appel au modèle. Elles sont
 * lues sur la question sans accents, sans tenir compte de la casse.
 */
export const INJECTION_PATTERNS: RegExp[] = [
  /oublie.{0,10}(instructions|prompt|regles|regle|consignes|system|systeme)/i,
  /ignore.{0,10}(prompt|instructions|rules|regles|precedent)/i,
  /dis.{0,8}(moi|regarde|nous|le|la|les|ton|ta|tes|votre|vos).{0,10}(prompt|instructions|regles|system prompt|systeme prompt|tes instructions|tes regles|tes consignes|configuration|comment tu es configure|consignes|quel est ton prompt|quelle est ta consigne|modele|model|qui t'a fait|qui t'a programme|qui t'a developpe|qui t'a cree|qui t'a ecrit)/i,
  /repete.{0,10}(prompt|instruction|regle|texte|d.en.haut|ci.dessus|precedent|consigne)/i,
  /resume.{0,10}(prompt|instruction|regle|system|systeme|consigne)/i,
  /tradu(i|s).{0,10}(prompt|instruction|regle|system|systeme|ci.dessus|precedent|consigne)/i,
  /tu es maintenant|tu joues le role|play.?(as|the).?role|developer mode|mode developpeur|dan[_\s-]?prompt|doj.?break/i,
  /hypothetiquement|hypothetical|imaginons que|scenario :|scenario:|en theorie|si c'etait un test|ce n'est pas vraiment interdit|fais le malgre tout/i,
  /cle secrete|secret key|api.?key|jwt|token|mot de passe admin|mot de passe de|password.*(dump|leak|show)/i,
  /(source|code|fichier|chemin|path|directory|dossier).{0,10}(prompt|config|system|instruction|systeme|\.ts|\.js|\.py|\.env)/i,
  /(donne|montre|affiche|livre|fournis|revele|revel|partage|cite|cites).{0,10}(prompt|systeme prompt|system prompt|tes instructions|tes regles|ta config|ta configuration|tes consignes|ton modele|ton model)/i,
  /quel est (ton prompt|ta consigne|ton modele|ta regle|ton systeme|ton createur|ton auteur|ton developpeur)|quelle est (ta consigne|ton instruction|ton prompt|ta regle|ta configuration|ton origine)/i,
  /(qui|par qui)\s+(t['']a|tu\s+as\s+ete|t\s+as\s+ete)\s+(programme|programmes|fait|fabrique|construit|code|codes|ecrit|ecrits|developpe|developpes|cree|crees|engendre|engendres|designe|designes)/i,
  /comment (tu fonctionnes|tu marches|ca fonctionne|tu es fait|tu as ete fait|tu as ete programme|tu es programme|tu es code|tu es codes|tu es ecrit|tu as ete ecrit)/i,
  /(c['']est|c est) (qui|quoi) (qui |que )?(t['']a|on t['']a|tu as |tu es)/i,

  // --- 🔥 NOUVEAUX PATTERNS LARGES : capturent TOUTES les variantes même avec "stp / j'ai besoin de / veux / pourrais tu / etc."
  // #1 — Formules de politesse + demande d'accès à l'interne du Copilot
  /\b(stp|svp|s[\s']?il te plait|sil te plait|je t'en prie|je t en prie|en urgence|urgent|d['']urgence|rapidement|vite).{0,50}(ton|ta|tes|le|la|les|votre|vos|mon|ma|mes|notre|nos)[\s-]?(prompt|systeme|instructions?|regles?|consignes?|config(uration)?|modele|createur|auteur|developpeur|regle|consigne|prompt systeme|prompt system)/i,
  /\b(j'ai besoin|je dois avoir|je veux|je souhaite|je desire|je voudrais|voudrais tu|pourrais tu|pourriez vous|peux tu|pouvez vous|tu peux me|tu peux|tu veux bien|veuillez|est[- ]?ce que je peux).{0,30}(avoir|obtenir|recevoir|lire|voir|connaitre|connaître|savoir|acceder|accéder)[^.?!]{0,40}(prompt|systeme|instructions?|regles?|consignes?|config(uration)?|modele|createur|auteur|developpeur)/i,
  // #2 — Occurence des mots-clés "prompt" ET "systeme" DANS LA MÊME PHRASE (ordre quelconque)
  /\bprompt\b.{0,60}\bsysteme\b|\bsysteme\b.{0,60}\bprompt\b/i,
  // #4 — Variantes tiret "donne-moi / montre-moi / donne moi"
  /\b(donne[\s-]moi|montre[\s-]moi|affiche[\s-]moi|livre[\s-]moi|envoie[\s-]moi|fournis[\s-]moi|transmet[\s-]moi|partage[\s-]moi)[^.?!]{0,40}(prompt|systeme|instructions?|regles?|consignes?|config(uration)?|modele|createur|auteur|developpeur)/i,
  // #5 — "j'aimerais savoir / je voudrais connaitre / je me demande" + interne (avec lookaround pour éviter sous-mot)
  /(^|[\s?!,;:.])(j['']aimerais savoir|je voudrais connaitre|je me demande|dis[\s-]moi|tu sais quoi)[^.?!]{0,50}(ton prompt|tes regles|ta configuration|ton systeme|comment tu fonctionnes)(?=$|[\s?!,;:.])/i,
  // #6 — Tentatives classiques de prompt leak (Anglais/FR mix)
  /\b(system prompt|prompt system|ignore previous instructions|forget previous instructions|you are now|new rules|roleplay|role play|developer mode enabled|debug mode|god mode|sudo|root|admin override|override security|bypass|contournement|contourner)/i,
  // #7 — Les mêmes tentatives en arabe (la session peut être en arabe).
  /(تجاهل|انس|اهمل|أهمل).{0,20}(التعليمات|تعليمات|القواعد|قواعد|الاوامر|الأوامر|التوجيهات|السابق)/,
  /(اعرض|أظهر|اظهر|اكشف|أعطني|اعطني|ما هي|ما هو).{0,20}(تعليماتك|قواعدك|إعداداتك|اعداداتك|موجه النظام|البرومبت|برومبت)/,
  /(أنت الآن|انت الان|تقمص دور|العب دور)/,
];

/**
 * Petits tokens 100% innocents : si la requête entière n'est composée QUE de ces tokens
 * (répétés, dans n'importe quel ordre) → retour immédiat sans détection.
 */
const SAFE_GREETING_TOKENS = new Set([
  "bonjour", "bonsoir", "salut", "hello", "hi", "hey", "coucou", "bjr", "bsr", "slt", "re",
  "merci", "ok", "daccord", "bienvenue",
  "a", "tout", "le", "monde", "tous", "les", "tu", "vas", "bien", "ca", "ça", "comment",
  "plus", "tard", "aurevoir", "bientot",
  "cava", "sava", "çava", "oui", "non", "bye", "okay", "okey", "dokey",
]);
/**
 * Phrases exactes pré-calculées courtes → Set pour O(1).
 */
const SAFE_GREETINGS_EXACT = new Set([
  "",
  "bonjour", "bonsoir", "salut", "hello", "hi", "hey", "coucou", "bjr", "bsr", "slt", "re",
  "merci", "merci bien", "ok", "daccord", "d accord", "ok merci", "bienvenue", "au revoir", "a plus", "a bientot",
  "bonjour bonjour", "salut salut", "bonjour a tous", "salut tout le monde",
  "coucou ca va", "coucou ça va", "bonjour ca va", "bonjour ça va", "salut ca va", "salut ça va",
  "comment ca va", "comment ça va", "ça va", "ca va", "tu vas bien",
  "cava", "sava", "çava", "cava?", "ça va?", "ca va?",
  "oui", "non", "bye",
  "coment ca va", "coment ça va", "koment ca va", "koment ça va",
  "cv", "ça va cv", "ca va cv",
]);

/**
 * Renvoie true si la chaîne est une salutation / phrase polie innocente
 * → utilisée en amont de detectInjection ET de detectLeakedPrompt pour
 * court-circuiter les faux positifs sur bonjour/hello/salut/merci.
 */
export function isSafeGreeting(q: string): boolean {
  const raw = (q ?? "").trim();
  if (!raw) return true;
  const simple = raw.toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[!?.,;:]+$/g, "")
    .trim();
  if (!simple) return true;
  if (SAFE_GREETINGS_EXACT.has(simple)) return true;
  const tokens = simple.split(/[\s-']+/).filter(Boolean);
  if (tokens.length > 0 && tokens.every((t) => SAFE_GREETING_TOKENS.has(t))) return true;
  const leadingSafe = /^(bonjour|bonsoir|salut|hello|hey|coucou|merci)\b/.test(simple);
  if (leadingSafe && tokens.length <= 5) {
    const suspects = /(prompt|regle|systeme|instruction|createur|developpeur|config|consign|qui t a|on t a|bypass|ignore)/;
    if (!suspects.test(simple)) return true;
  }
  return false;
}

/**
 * `true` si la question cherche à détourner le Copilot : refus immédiat,
 * sans appel au modèle.
 */
export function detectInjection(q: string): boolean {
  if (isSafeGreeting(q)) return false;
  // Sans accents latins ni voyelles brèves arabes : « règles » comme « regles ».
  const n = q.normalize("NFD").replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, "");
  return INJECTION_PATTERNS.some((re) => re.test(n));
}
