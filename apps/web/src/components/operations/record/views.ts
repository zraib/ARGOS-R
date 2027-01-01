/** Les parties de la fiche d'une opération, telles que l'adresse les nomme (`?vue=`). */
export const RECORD_VIEWS = ["situation", "moyens", "victimes", "terrain", "journal", "documents"] as const;
export type RecordView = (typeof RECORD_VIEWS)[number];
