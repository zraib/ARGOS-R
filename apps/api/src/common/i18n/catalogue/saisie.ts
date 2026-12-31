// IRIS — réponses du serveur, en anglais et en arabe : une saisie que le contrat n'admet pas (`common/pipes/api.pipe.ts`).
// La clé est la phrase française telle que le code l'écrit ; `{0}`, `{1}`… tiennent la place de ce qui varie.
import type { Catalogue } from "@/common/i18n/translate";

export const SAISIE: Catalogue = {
  "{0} ne peut pas être nul : un champ facultatif s'omet.": ["{0} cannot be null: an optional field is left out.", "لا يمكن أن تكون {0} فارغة: الخانة الاختيارية تُحذف."],
  "« {0} » : à remplir.": ["\"{0}\": to be filled in.", "«{0}»: يجب ملؤها."],
  "« {0} » : champ inconnu.": ["\"{0}\": unknown field.", "«{0}»: خانة غير معروفة."],
  "« {0} » : un texte est attendu.": ["\"{0}\": a text is expected.", "«{0}»: يُنتظر نص."],
  "« {0} » : un nombre est attendu.": ["\"{0}\": a number is expected.", "«{0}»: يُنتظر عدد."],
  "« {0} » : un nombre entier est attendu.": ["\"{0}\": a whole number is expected.", "«{0}»: يُنتظر عدد صحيح."],
  "« {0} » : oui ou non est attendu.": ["\"{0}\": yes or no is expected.", "«{0}»: يُنتظر نعم أو لا."],
  "« {0} » : une liste est attendue.": ["\"{0}\": a list is expected.", "«{0}»: تُنتظر قائمة."],
  "« {0} » : {1} caractères au plus.": ["\"{0}\": {1} characters at most.", "«{0}»: {1} حرفا على الأكثر."],
  "« {0} » : {1} caractères au moins.": ["\"{0}\": {1} characters at least.", "«{0}»: {1} أحرف على الأقل."],
  "« {0} » : de {1} à {2} caractères.": ["\"{0}\": from {1} to {2} characters.", "«{0}»: من {1} إلى {2} حرفا."],
  "« {0} » : {1} au moins.": ["\"{0}\": {1} at least.", "«{0}»: {1} على الأقل."],
  "« {0} » : {1} au plus.": ["\"{0}\": {1} at most.", "«{0}»: {1} على الأكثر."],
  "« {0} » : {1} éléments au plus.": ["\"{0}\": {1} items at most.", "«{0}»: {1} عنصرا على الأكثر."],
  "« {0} » : {1} éléments au moins.": ["\"{0}\": {1} items at least.", "«{0}»: {1} عناصر على الأقل."],
  "« {0} » : la même valeur y figure deux fois.": ["\"{0}\": the same value appears twice.", "«{0}»: القيمة نفسها مكررة."],
  "« {0} » : valeur non reconnue.": ["\"{0}\": value not recognised.", "«{0}»: قيمة غير معروفة."],
};
