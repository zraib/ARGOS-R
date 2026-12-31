// ============================================================================
// IRIS — une erreur part vers l'écran dans sa langue (ADR 0079)
//
// L'écran dit sa langue dans `Accept-Language`. Seul le message change : le
// code, le statut et les autres champs d'une erreur restent les mêmes.
// ============================================================================

import { ArgumentsHost, Catch, HttpException } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import type { Request } from "express";
import { langOf, translate, type Lang } from "@/common/i18n/translate";

/** Le corps d'une erreur, son message (une phrase, ou une par champ) dans la langue demandée. */
export function localized(body: string | object, lang: Lang): string | object {
  if (typeof body === "string") return translate(body, lang);
  const { message } = body as { message?: unknown };
  if (typeof message === "string") return { ...body, message: translate(message, lang) };
  if (Array.isArray(message)) return { ...body, message: message.map((m: unknown) => (typeof m === "string" ? translate(m, lang) : m)) };
  return body;
}

@Catch(HttpException)
export class LanguageFilter extends BaseExceptionFilter {
  override catch(error: HttpException, host: ArgumentsHost): void {
    const lang = host.getType() === "http" ? langOf(host.switchToHttp().getRequest<Request>().headers["accept-language"]) : "fr";
    super.catch(lang === "fr" ? error : new HttpException(localized(error.getResponse(), lang), error.getStatus(), { cause: error }), host);
  }
}
