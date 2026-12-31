// IRIS — réponses du serveur, en anglais et en arabe : tableau ORSEC, plans, formulaires ICS, points de situation.
// La clé est la phrase française telle que le code l'écrit ; `{0}`, `{1}`… tiennent la place de ce qui varie.
import type { Catalogue } from "@/common/i18n/translate";

export const DOCUMENTS: Catalogue = {
  "Formulaire {0} introuvable.": [
    "Form {0} not found.",
    "الاستمارة {0} غير موجودة.",
  ],
  "État attendu : draft, review ou approved.": [
    "State expected: draft, review or approved.",
    "الحالة المنتظرة: draft أو review أو approved.",
  ],
  "La période est un texte.": [
    "The period is a text.",
    "الفترة نص.",
  ],
  "Période : {0} caractères au plus.": [
    "Period: {0} characters at most.",
    "الفترة: {0} حرفا على الأكثر.",
  ],
  "Les rubriques forment un objet.": [
    "The sections form an object.",
    "تشكل البنود كائنا.",
  ],
  "Rubrique inconnue du formulaire ICS {0} : {1}.": [
    "Unknown section in ICS form {0}: {1}.",
    "بند غير معروف في استمارة ICS {0}: {1}.",
  ],
  "Rubrique {0} : un texte est attendu.": [
    "Section {0}: a text is expected.",
    "البند {0}: يُنتظر نص.",
  ],
  "Rubrique {0} : {1} caractères au plus.": [
    "Section {0}: {1} characters at most.",
    "البند {0}: {1} حرفا على الأكثر.",
  ],
  "La station tient {0} formulaires au plus.": [
    "The station holds {0} forms at most.",
    "تضم المحطة {0} استمارة على الأكثر.",
  ],
  "Un formulaire approuvé ne se modifie pas : rouvrez-le en révision.": [
    "An approved form cannot be changed: put it back under review.",
    "الاستمارة المصادق عليها لا تُعدَّل: أعدها إلى المراجعة.",
  ],
  "Le formulaire est déjà dans cet état.": [
    "The form is already in this state.",
    "الاستمارة في هذه الحالة بالفعل.",
  ],
  "Passage impossible : {0} → {1}.": [
    "Step not possible: {0} → {1}.",
    "انتقال غير ممكن: {0} ← {1}.",
  ],
  "{0} fonctions au plus.": [
    "{0} functions at most.",
    "{0} وظيفة على الأكثر.",
  ],
  "Ligne {0} : la fonction et le nom sont requis.": [
    "Line {0}: the function and the name are required.",
    "السطر {0}: الوظيفة والاسم إلزاميان.",
  ],
  "Ligne {0} : {1} caractères au plus par champ.": [
    "Line {0}: {1} characters at most per field.",
    "السطر {0}: {1} حرفا على الأكثر في كل خانة.",
  ],
  "La décision est trop courte.": [
    "The decision is too short.",
    "القرار قصير جدا.",
  ],
  "{0} caractères au plus.": [
    "{0} characters at most.",
    "{0} حرفا على الأكثر.",
  ],
  "Le plan ORSEC est déjà déclenché.": [
    "The ORSEC plan is already triggered.",
    "مخطط ORSEC مُفعَّل بالفعل.",
  ],
  "Le plan ORSEC n'est pas déclenché.": [
    "The ORSEC plan is not triggered.",
    "مخطط ORSEC غير مُفعَّل.",
  ],
  "Le plan doit être nommé.": [
    "The plan must have a name.",
    "يجب تسمية المخطط.",
  ],
  "Le nom du plan est requis.": [
    "The name of the plan is required.",
    "اسم المخطط إلزامي.",
  ],
  "Le type du plan est requis.": [
    "The type of the plan is required.",
    "نوع المخطط إلزامي.",
  ],
  "La zone couverte est requise.": [
    "The area covered is required.",
    "المنطقة المشمولة إلزامية.",
  ],
  "La version est requise.": [
    "The version is required.",
    "النسخة إلزامية.",
  ],
  "Nom : {0} caractères au plus.": [
    "Name: {0} characters at most.",
    "الاسم: {0} حرفا على الأكثر.",
  ],
  "Type : {0} caractères au plus.": [
    "Type: {0} characters at most.",
    "النوع: {0} حرفا على الأكثر.",
  ],
  "Zone : {0} caractères au plus.": [
    "Area: {0} characters at most.",
    "المنطقة: {0} حرفا على الأكثر.",
  ],
  "Version : {0} caractères au plus.": [
    "Version: {0} characters at most.",
    "النسخة: {0} حرفا على الأكثر.",
  ],
  "État attendu : draft, review, active ou expired.": [
    "State expected: draft, review, active or expired.",
    "الحالة المنتظرة: draft أو review أو active أو expired.",
  ],
  "Plan {0} introuvable.": [
    "Plan {0} not found.",
    "المخطط {0} غير موجود.",
  ],
  "Un plan s'inscrit en brouillon, en révision ou en vigueur.": [
    "A plan is entered as a draft, under review or in force.",
    "يُسجَّل المخطط مسودة أو قيد المراجعة أو ساري المفعول.",
  ],
  "Le registre tient {0} plans au plus.": [
    "The register holds {0} plans at most.",
    "يضم السجل {0} مخططا على الأكثر.",
  ],
  "Un plan en vigueur ne se modifie pas : ouvrez une révision.": [
    "A plan in force cannot be changed: open a revision.",
    "المخطط الساري المفعول لا يُعدَّل: افتح مراجعة.",
  ],
  "Un plan expiré ne se modifie pas : remettez-le en brouillon.": [
    "An expired plan cannot be changed: put it back to draft.",
    "المخطط المنتهي لا يُعدَّل: أعده إلى مسودة.",
  ],
  "Le plan est déjà dans cet état.": [
    "The plan is already in this state.",
    "المخطط في هذه الحالة بالفعل.",
  ],
  "Le plan est déclenché : levez-le d'abord.": [
    "The plan is triggered: lift it first.",
    "المخطط مُفعَّل: ارفعه أولا.",
  ],
  "Le plan est déjà déclenché.": [
    "The plan is already triggered.",
    "المخطط مُفعَّل بالفعل.",
  ],
  "Le plan n'est pas déclenché.": [
    "The plan is not triggered.",
    "المخطط غير مُفعَّل.",
  ],
  "Seul un plan en vigueur se déclenche.": [
    "Only a plan in force can be triggered.",
    "لا يُفعَّل إلا مخطط ساري المفعول.",
  ],
  "Le plan est déclenché : levez-le avant de le retirer.": [
    "The plan is triggered: lift it before removing it.",
    "المخطط مُفعَّل: ارفعه قبل حذفه.",
  ],
  "Mettre un plan en vigueur ou l'en retirer revient au commandement, aux chefs de PC, au Wali et au Secrétariat Général.": [
    "Putting a plan in force or taking it out is for the command, the CP commanders, the Wali and the General Secretariat.",
    "وضع مخطط قيد التنفيذ أو سحبه من اختصاص القيادة وقادة المراكز والوالي والكتابة العامة.",
  ],
  "{0} n'est pas une opération ouverte.": [
    "{0} is not an open operation.",
    "{0} ليست عملية مفتوحة.",
  ],
  "Les autorités civiles liront ce texte, et il nomme « {0} ». Dites « une unité militaire », ou partagez ce moyen avec elles sur l'incident.": [
    "The civil authorities will read this text, and it names \"{0}\". Say \"a military unit\", or share this means with them on the incident.",
    "ستقرأ السلطات المدنية هذا النص، وهو يذكر «{0}». اكتب «وحدة عسكرية» أو شارك هذه الوسيلة معها في الحادث.",
  ],
  "Dites à qui ce point s'adresse : au COIA ou aux autorités civiles.": [
    "Say who this situation point is for: the COIA or the civil authorities.",
    "اذكر لمن توجه نقطة الوضع هذه: COIA أو السلطات المدنية.",
  ],
  "Dites où en est l'opération.": [
    "Say where the operation stands.",
    "اذكر أين وصلت العملية.",
  ],
  "Décrivez la situation.": [
    "Describe the situation.",
    "صف الوضع.",
  ],
  "Le prochain point est dans le futur.": [
    "The next situation point is in the future.",
    "نقطة الوضع القادمة تكون في المستقبل.",
  ],
  "Le chef du PC FAR et sa Cellule opérations écrivent les points de l'opération qu'ils conduisent ; sans PC FAR, le Secrétariat et la Cellule opérations du PC opérationnel.": [
    "The FAR CP commander and their Operations cell write the situation points of the operation they lead; without a FAR CP, the Secretariat and the Operations cell of the operational CP.",
    "يحرر قائد مركز القيادة وخلية العمليات لديه نقاط وضع العملية التي يقودونها؛ وفي غياب مركز القيادة، الكتابة وخلية العمليات بمركز القيادة العملياتي.",
  ],
};
