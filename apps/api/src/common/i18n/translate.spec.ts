import "reflect-metadata";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { ConflictException } from "@nestjs/common";
import ts from "typescript";
import { localized } from "@/common/i18n/language.filter";
import { CATALOGUE, langOf, translate } from "@/common/i18n/translate";
import { LABELS, PHRASES } from "@/common/i18n/values";
import { ApiPipe } from "@/common/pipes/api.pipe";
import { POST_LABELS } from "@/modules/domain/post.rules";
import { UpdateShelterDto } from "@/modules/domain/dto";
import { ROLE_LABELS } from "@/shared/permissions";
import { RESPONSIBILITY_LABELS, SCOPE_LABELS } from "@/shared/responsibilities";

const SRC = join(__dirname, "../..");
/** Ce qui ne s'adresse à personne par une erreur : données de démonstration, référentiels, assistant (qui a sa langue), journaux du serveur. */
const APART = /spec\.ts$|generated|demo-|contracts\/|modules\/assistant\/|common\/i18n|scripts|seed|substances|dev-store|\.feed|analytics|openapi|\/dto\.ts|configuration|\/db\/|voice\/infrastructure/;
/** Erreurs qui ne sortent pas du serveur : lecture de trames et de référentiels, erreurs redites par un adaptateur. */
const INSIDE = /^(Error|Codec8Error|SubstanceImportError)$/;
/** Une erreur dont le premier argument est un identifiant ou un état ; sa phrase vient après, ou dans sa classe. */
const CODED = /^(Mission|Order)(NotFound|Transition)Error$/;
/** Phrases écrites une fois dans un fil ou un historique, que tous relisent telles quelles, et codes internes d'un résultat. */
const WRITTEN = new Set([
  "Le PC FAR s'est retiré.",
  "Incident supprimé : engagement clos d'office.",
  "{0} change d'incident : {1}.",
  "Affectation {0} terminée.",
  "Retirée de la fiche de {0}.",
  "Famille : {0}.",
  "Bad Request",
  "inconnu",
  "archivé",
  "indisponible",
]);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? sources(p) : p.endsWith(".ts") && !APART.test(p) ? [p] : [];
  });
}

/** Le texte d'une chaîne, ses variables remplacées par `{0}`, `{1}`… ; `null` si ce n'en est pas une. */
function template(n: ts.Node): { text: string; holes: number } | null {
  if (ts.isStringLiteralLike(n)) return { text: n.text, holes: 0 };
  if (ts.isTemplateExpression(n)) {
    return { text: n.head.text + n.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join(""), holes: n.templateSpans.length };
  }
  if (ts.isParenthesizedExpression(n)) return template(n.expression);
  if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const [a, b] = [template(n.left), template(n.right)];
    if (a && b) return { text: a.text + b.text.replace(/\{(\d+)\}/g, (_, k: string) => `{${Number(k) + a.holes}}`), holes: a.holes + b.holes };
  }
  return null;
}

/** Une phrase adressée à quelqu'un : une majuscule ou une variable au début, un point à la fin. */
const SENTENCE = /^(?:« \{0\} » : [^]+|(?:[«\p{Lu}]|\{0\})[^]*\p{L}{2,} \S+ [^]*)\.$/u;

/** Chaque phrase qu'une erreur peut porter jusqu'à l'écran, et l'endroit qui l'écrit. */
function spoken(): Map<string, string> {
  const found = new Map<string, string>();
  for (const file of sources(SRC)) {
    const src = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    const keep = (text: string, n: ts.Node) => {
      if (!found.has(text) && !WRITTEN.has(text)) found.set(text, `${relative(SRC, file)}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`);
    };
    /** Toutes les phrases qu'une expression peut valoir. */
    const each = (n: ts.Expression): void => {
      if (ts.isConditionalExpression(n)) return [n.whenTrue, n.whenFalse].forEach(each);
      if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) return [n.left, n.right].forEach(each);
      const t = template(n);
      if (t) keep(t.text, n);
    };
    const visit = (n: ts.Node): void => {
      if (ts.isDecorator(n) || ts.isImportDeclaration(n)) return;
      if (ts.isCallExpression(n) && /logger|console|\.log(\.\w+)?$|\.warn$/i.test(n.expression.getText())) return;
      if (ts.isNewExpression(n) && n.arguments?.length && /(Exception|Error)$/.test(n.expression.getText())) {
        const name = n.expression.getText();
        if (INSIDE.test(name)) return;
        if (!CODED.test(name)) each(n.arguments[0]);
        return n.arguments.forEach(visit);
      }
      if (ts.isPropertyAssignment(n) && /^(reason|error)$/.test(n.name.getText())) each(n.initializer);
      const t = template(n);
      if (t && SENTENCE.test(t.text)) keep(t.text, n);
      if (!(t && ts.isBinaryExpression(n))) ts.forEachChild(n, visit);
    };
    visit(src);
  }
  return found;
}

const holes = (s: string) => new Set(s.match(/\{\d+\}/g) ?? []);

describe("Le serveur répond dans la langue de l'écran", () => {
  const said = spoken();

  it("chaque phrase d'un refus a son anglais et son arabe", () => {
    expect(said.size).toBeGreaterThan(600);
    expect([...said].filter(([text]) => !Object.prototype.hasOwnProperty.call(CATALOGUE, text)).map(([text, at]) => `${at} — ${text}`)).toEqual([]);
  });

  it("le catalogue ne garde aucune phrase que le code n'écrit plus", () => {
    expect(Object.keys(CATALOGUE).filter((text) => !said.has(text))).toEqual([]);
  });

  it("une traduction ne nomme que ce que la phrase dit, et n'est pas restée en français", () => {
    for (const [fr, both] of Object.entries(CATALOGUE)) {
      for (const text of both) {
        expect(text.trim()).not.toBe("");
        for (const h of holes(text)) expect([...holes(fr)]).toContain(h);
      }
      expect({ fr, ar: /[\u0600-\u06ff]/.test(both[1]) || holes(fr).size === 2 }).toEqual({ fr, ar: true });
      expect(both[0]).not.toMatch(/[«»éèêàç]| (est|une|les|des|pour) /);
    }
  });

  it("les rôles, natures et postes qui complètent une phrase se traduisent aussi", () => {
    for (const label of [ROLE_LABELS, RESPONSIBILITY_LABELS, SCOPE_LABELS, POST_LABELS].flatMap((t) => Object.values(t))) {
      expect({ label, known: label in LABELS }).toEqual({ label, known: true });
    }
    expect(PHRASES.every(({ said: both }) => both.every((t) => t.length > 0))).toBe(true);
  });

  it("garde les noms, traduit les libellés, les listes et les nombres", () => {
    expect(translate("Canal introuvable.", "en")).toBe("Channel not found.");
    expect(translate("Canal introuvable.", "fr")).toBe("Canal introuvable.");
    expect(translate("Un PC FAR conduit déjà INC-2616.", "en")).toBe("A FAR CP already leads INC-2616.");
    expect(translate("Transition interdite : « en cours » → « annulé ».", "en")).toBe('Step not allowed: "in progress" → "cancelled".');
    expect(translate("Unité introuvable : U-12", "ar")).toBe("الوحدة غير موجودة: U-12");
    expect(translate("Retrait impossible : unité déployée ; 3 articles dans son parc d'équipement ; 2 personnes et 1 véhicule à muter ou retirer.", "en")).toBe(
      "Cannot remove: unit deployed ; items in its equipment park: 3 ; people (2) and vehicles (1) to move or remove.",
    );
    expect(translate("Une phrase que personne n'a traduite.", "en")).toBe("Une phrase que personne n'a traduite.");
  });

  it("une phrase précise passe avant une phrase générale", () => {
    expect(translate("Nom : 80 caractères au plus.", "en")).toBe("Name: 80 characters at most.");
    expect(translate("Motif de l'annulation : requis.", "ar")).toBe("سبب الإلغاء: إلزامي.");
    expect(translate("Il ne reste que 1 place. Orientez la famille vers un autre abri, ou corrigez la capacité de celui-ci.", "en")).toMatch(/^Places left: 1\./);
  });

  it("lit la langue de l'écran, et garde le reste de l'erreur", () => {
    expect([undefined, "", "fr-FR", "de", "en-GB,en;q=0.8", "AR"].map(langOf)).toEqual(["fr", "fr", "fr", "fr", "en", "ar"]);
    const body = new ConflictException({ statusCode: 409, code: "exercise_closed", message: "L'exercice est fermé." }).getResponse();
    expect(localized(body, "en")).toEqual({ statusCode: 409, code: "exercise_closed", message: "The exercise is closed." });
    expect(localized({ statusCode: 400, message: ["Canal introuvable.", "Fichier vide."] }, "en")).toEqual({ statusCode: 400, message: ["Channel not found.", "Empty file."] });
  });

  it("une saisie refusée se dit en une phrase par champ", async () => {
    const read = (body: object) => new ApiPipe().transform(body, { type: "body", metatype: UpdateShelterDto }).catch((e: { response: { message: string[] } }) => e.response.message);
    const [unknown] = (await read({ inconnu: 1 })) as string[];
    expect(unknown).toBe("« inconnu » : champ inconnu.");
    const rows = (await read({ kind: "igloo", hardCapacity: 0 })) as string[];
    expect(rows).toEqual(["« kind » : valeur non reconnue.", "« hardCapacity » : 1 au moins."]);
    expect(rows.map((r) => translate(r, "en"))).toEqual(['"kind": value not recognised.', '"hardCapacity": 1 at least.']);
  });
});
