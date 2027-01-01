"use client";

import { useMemo } from "react";
import { useArgos } from "@/lib/store";
import {
  formatDate,
  formatDateLong,
  formatDateTime,
  formatDayShort,
  formatDayTime,
  formatMonth,
  formatMonthLong,
  formatNumber,
  formatPercent,
  formatTime,
  formatWeekday,
  formatWeekdayLong,
  formatWhen,
} from "@/lib/i18n/format";

type Instant = Date | number | string;

export interface Formats {
  /** Nombre entier ou décimal, séparateurs de la langue. */
  n: (v: number, opts?: Intl.NumberFormatOptions) => string;
  /** Pourcentage à partir de points : 85 → « 85 % ». */
  pct: (points: number, decimales?: number) => string;
  date: (v: Instant) => string;
  dateLong: (v: Instant) => string;
  time: (v: Instant) => string;
  dateTime: (v: Instant) => string;
  dayTime: (v: Instant) => string;
  /** « 13 déc. » */
  dayShort: (v: Instant) => string;
  /** « sam. 2 » */
  weekday: (v: Instant) => string;
  /** « samedi 2 janvier » */
  weekdayLong: (v: Instant) => string;
  /** « janv. » */
  month: (v: Instant) => string;
  /** « janvier 2027 » */
  monthLong: (v: Instant) => string;
  /** L'heure aujourd'hui, le jour et l'heure sinon. */
  when: (v: Instant) => string;
}

/**
 * Formateurs dans la langue de l'écran. L'objet rendu est STABLE tant que la
 * langue ne change pas : ses fonctions servent de dépendances aux calculs
 * mémorisés.
 */
export function useFormat(): Formats {
  const lang = useArgos((s) => s.lang);
  return useMemo(
    () => ({
      n: (v, opts) => formatNumber(v, opts, lang),
      pct: (points, decimales) => formatPercent(points, decimales, lang),
      date: (v) => formatDate(v, lang),
      dateLong: (v) => formatDateLong(v, lang),
      time: (v) => formatTime(v, lang),
      dateTime: (v) => formatDateTime(v, lang),
      dayTime: (v) => formatDayTime(v, lang),
      dayShort: (v) => formatDayShort(v, lang),
      weekday: (v) => formatWeekday(v, lang),
      weekdayLong: (v) => formatWeekdayLong(v, lang),
      month: (v) => formatMonth(v, lang),
      monthLong: (v) => formatMonthLong(v, lang),
      when: (v) => formatWhen(v, lang),
    }),
    [lang],
  );
}
