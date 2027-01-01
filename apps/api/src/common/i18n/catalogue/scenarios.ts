// IRIS — réponses du serveur, en anglais et en arabe : registre des scénarios (ADR 0100).
// La clé est la phrase française telle que le code l'écrit ; `{0}`, `{1}`… tiennent la place de ce qui varie.
import type { Catalogue } from "@/common/i18n/translate";

export const SCENARIOS: Catalogue = {
  "Retirer un scénario revient au Super Administrateur.": [
    "Removing a scenario is for the Super Administrator.",
    "حذف السيناريو من اختصاص المدير العام.",
  ],
  "Le scénario a besoin d'un point sur la carte.": [
    "The scenario needs a point on the map.",
    "يحتاج السيناريو إلى نقطة على الخريطة.",
  ],
  "Jouer un scénario revient à ceux qui préparent la décision.": [
    "Playing a scenario is for those who prepare the decision.",
    "تشغيل السيناريو من اختصاص من يُعدّون القرار.",
  ],
  "Ce compte ne joue que la région {0}.": [
    "This account only plays the {0} region.",
    "هذا الحساب لا يشغّل إلا جهة {0}.",
  ],
  "Scénario {0} introuvable.": [
    "Scenario {0} not found.",
    "السيناريو {0} غير موجود.",
  ],
  "Bilan hors bornes.": [
    "Toll out of bounds.",
    "الحصيلة خارج الحدود.",
  ],
  "Les urgences absolues sont comprises dans les blessés.": [
    "Absolute emergencies are counted within the injured.",
    "الحالات المستعجلة القصوى محسوبة ضمن الجرحى.",
  ],
  "Ampleur du déversement inconnue.": [
    "Unknown spill size.",
    "حجم الانسكاب غير معروف.",
  ],
  "Source de la crue inconnue.": [
    "Unknown flood source.",
    "مصدر الفيضان غير معروف.",
  ],
  "Paramètre « {0} » : un nombre est attendu.": [
    "Parameter “{0}”: a number is expected.",
    "المعطى «{0}»: يُنتظر رقم.",
  ],
  "Paramètre « {0} » hors bornes ({1} à {2}).": [
    "Parameter “{0}” out of bounds ({1} to {2}).",
    "المعطى «{0}» خارج الحدود (من {1} إلى {2}).",
  ],
  "Paramètre « {0} » manquant pour cet aléa.": [
    "Parameter “{0}” missing for this hazard.",
    "المعطى «{0}» ناقص بالنسبة لهذا الخطر.",
  ],
  "Le scénario a besoin d'une province.": [
    "The scenario needs a province.",
    "يحتاج السيناريو إلى إقليم.",
  ],
  "Le scénario a besoin d'un nom.": [
    "The scenario needs a name.",
    "يحتاج السيناريو إلى اسم.",
  ],
  "Ce scénario est archivé : le rouvrir d'abord.": [
    "This scenario is archived: reopen it first.",
    "هذا السيناريو مؤرشف: أعد فتحه أولا.",
  ],
  "Rien n'a changé.": [
    "Nothing has changed.",
    "لم يتغير شيء.",
  ],
  "Ce modèle ne va pas avec cet aléa.": [
    "This model does not go with this hazard.",
    "هذا النموذج لا يناسب هذا الخطر.",
  ],
  "Chiffre du résultat : un nombre est attendu.": [
    "Result figure: a number is expected.",
    "رقم النتيجة: يُنتظر رقم.",
  ],
  "Chiffre du résultat : une clé en minuscules est attendue.": [
    "Result figure: a lower-case key is expected.",
    "رقم النتيجة: يُنتظر مفتاح بأحرف صغيرة.",
  ],
  "Chiffre du résultat : unité inconnue.": [
    "Result figure: unknown unit.",
    "رقم النتيجة: وحدة غير معروفة.",
  ],
  "Nature de point atteint inconnue.": [
    "Unknown kind of reached point.",
    "طبيعة النقطة المتأثرة غير معروفة.",
  ],
  "Un contour demande au moins trois points.": [
    "An outline needs at least three points.",
    "يتطلب المحيط ثلاث نقاط على الأقل.",
  ],
  "Un scénario s'exploite une fois calculé.": [
    "A scenario is put to use once it has been computed.",
    "يُستثمر السيناريو بعد حسابه.",
  ],
  "La leçon a besoin d'être écrite.": [
    "The lesson needs to be written.",
    "يجب تحرير الدرس المستخلص.",
  ],
  "Nature du lien inconnue.": [
    "Unknown link kind.",
    "طبيعة الرابط غير معروفة.",
  ],
  "Le lien a besoin d'une référence.": [
    "The link needs a reference.",
    "يحتاج الرابط إلى مرجع.",
  ],
  "Le scénario est déjà dans cet état.": [
    "The scenario is already in that state.",
    "السيناريو في هذه الحالة أصلا.",
  ],
  "Cet état se prend par le geste qui le produit.": [
    "That state is taken by the act that produces it.",
    "تُتخذ هذه الحالة بالفعل الذي ينتجها.",
  ],
  "Ce scénario revient en « {0} ».": [
    "This scenario comes back to “{0}”.",
    "يعود هذا السيناريو إلى «{0}».",
  ],
  "Combustible du feu inconnu.": [
    "Unknown fire fuel.",
    "وقود الحريق غير معروف.",
  ],
  "Feu : une durée de {0} à {1} heures est attendue.": [
    "Fire: a duration of {0} to {1} hours is expected.",
    "حريق: تُنتظر مدة من {0} إلى {1} ساعة.",
  ],
  "Faille du tsunami inconnue.": [
    "Unknown tsunami fault.",
    "فالق التسونامي غير معروف.",
  ],
  "Mécanisme de la faille inconnu.": [
    "Unknown fault mechanism.",
    "آلية الفالق غير معروفة.",
  ],
  "Séisme : une magnitude de {0} à {1} est attendue.": [
    "Earthquake: a magnitude of {0} to {1} is expected.",
    "زلزال: تُنتظر قوة من {0} إلى {1}.",
  ],
  "Séisme : une profondeur de {0} à {1} km est attendue.": [
    "Earthquake: a depth of {0} to {1} km is expected.",
    "زلزال: يُنتظر عمق من {0} إلى {1} كم.",
  ],
  "Tsunami : une durée de {0} à {1} heures est attendue.": [
    "Tsunami: a duration of {0} to {1} hours is expected.",
    "تسونامي: تُنتظر مدة من {0} إلى {1} ساعات.",
  ],
  "Tsunami : une magnitude de {0} à {1} est attendue.": [
    "Tsunami: a magnitude of {0} to {1} is expected.",
    "تسونامي: تُنتظر قوة من {0} إلى {1}.",
  ],
  "Paramètre « {0} » manquant pour cette source de crue.": [
    "Parameter “{0}” missing for this flood source.",
    "المعطى «{0}» ناقص بالنسبة لمصدر الفيضان هذا.",
  ],
  "Paramètre « {0} » manquant pour un séisme libre.": [
    "Parameter “{0}” missing for a free earthquake.",
    "المعطى «{0}» ناقص بالنسبة لزلزال حر.",
  ],
};
