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
  "Écrivez au moins une rubrique avant de soumettre le formulaire.": [
    "Write at least one section before submitting the form.",
    "اكتب بندا واحدا على الأقل قبل تقديم الاستمارة.",
  ],
  "Vous avez soumis ce formulaire : un autre officier l'approuve.": [
    "You submitted this form: another officer approves it.",
    "أنت من قدّم هذه الاستمارة: يصادق عليها ضابط آخر.",
  ],
  "Dites pourquoi vous renvoyez ce formulaire.": [
    "Say why you are returning this form.",
    "اذكر سبب إعادة هذه الاستمارة.",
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
  "Ligne {0} : échelon inconnu.": [
    "Line {0}: unknown echelon.",
    "السطر {0}: مستوى غير معروف.",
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
    "The ORSEC plan is already activated.",
    "مخطط ORSEC مُفعَّل بالفعل.",
  ],
  "Le plan ORSEC n'est pas déclenché.": [
    "The ORSEC plan is not activated.",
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
  "La version est requise.": [
    "The version is required.",
    "النسخة إلزامية.",
  ],
  "Nom : {0} caractères au plus.": [
    "Name: {0} characters at most.",
    "الاسم: {0} حرفا على الأكثر.",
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
  "Actions : {0} au plus.": [
    "Actions: {0} at most.",
    "الإجراءات: {0} على الأكثر.",
  ],
  "Action {0} : dites ce qu'il faut faire.": [
    "Action {0}: say what has to be done.",
    "الإجراء {0}: اذكر ما يجب فعله.",
  ],
  "Action {0} : {1} caractères au plus.": [
    "Action {0}: {1} characters at most.",
    "الإجراء {0}: {1} حرفا على الأكثر.",
  ],
  "Action {0} : la fonction qui s'en charge est inconnue.": [
    "Action {0}: the function in charge is unknown.",
    "الإجراء {0}: الوظيفة المكلفة به غير معروفة.",
  ],
  "Action {0} : le délai va de 0 minute à 30 jours.": [
    "Action {0}: the time limit runs from 0 minutes to 30 days.",
    "الإجراء {0}: تتراوح المهلة بين 0 دقيقة و30 يوما.",
  ],
  "Action {0} introuvable.": [
    "Action {0} not found.",
    "الإجراء {0} غير موجود.",
  ],
  "Cette action est déjà faite.": [
    "This action is already done.",
    "هذا الإجراء منجز من قبل.",
  ],
  "Cette action n'est pas cochée.": [
    "This action is not ticked.",
    "هذا الإجراء غير مؤشر عليه.",
  ],
  "Cette action revient à une autre fonction, ou à une autre région.": [
    "This action belongs to another function, or to another region.",
    "هذا الإجراء يعود إلى وظيفة أخرى أو إلى جهة أخرى.",
  ],
  "Lieu : {0} caractères au plus.": [
    "Place: {0} characters at most.",
    "المكان: {0} حرفا على الأكثر.",
  ],
  "Aléa inconnu.": [
    "Unknown hazard.",
    "خطر غير معروف.",
  ],
  "Région inconnue.": [
    "Unknown region.",
    "جهة غير معروفة.",
  ],
  "Dites où le plan vaut : tout le pays, ou une région au moins.": [
    "Say where the plan applies: the whole country, or one region at least.",
    "حدد أين يسري المخطط: البلاد كلها، أو جهة واحدة على الأقل.",
  ],
  "Date de révision attendue : AAAA-MM-JJ.": [
    "Review date expected: YYYY-MM-DD.",
    "تاريخ المراجعة المنتظر: YYYY-MM-DD.",
  ],
  "Le territoire du plan reste à préciser avant de le mettre en vigueur.": [
    "The area the plan covers must be stated before it is put in force.",
    "يجب تحديد نطاق المخطط قبل إدخاله حيز التنفيذ.",
  ],
  "Un plan sans action ne fait rien faire : inscrivez-en une avant de le mettre en vigueur.": [
    "A plan without an action sets nothing in motion: enter one before putting it in force.",
    "المخطط بلا إجراءات لا يحرك شيئا: سجل إجراء واحدا قبل إدخاله حيز التنفيذ.",
  ],
  "Cette opération n'est pas ouverte, ou n'est pas la vôtre.": [
    "This operation is not open, or is not yours.",
    "هذه العملية غير مفتوحة أو ليست من عملياتك.",
  ],
  "Ce plan ne couvre pas la région de cette opération.": [
    "This plan does not cover the region of this operation.",
    "هذا المخطط لا يشمل جهة هذه العملية.",
  ],
  "Ce plan vaut pour une autre région que la vôtre, ou pour tout le pays.": [
    "This plan applies to a region other than yours, or to the whole country.",
    "هذا المخطط يسري على جهة غير جهتك، أو على البلاد كلها.",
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
    "The plan is activated: stand it down first.",
    "المخطط مُفعَّل: ارفعه أولا.",
  ],
  "Le plan est déjà déclenché.": [
    "The plan is already activated.",
    "المخطط مُفعَّل بالفعل.",
  ],
  "Le plan n'est pas déclenché.": [
    "The plan is not activated.",
    "المخطط غير مُفعَّل.",
  ],
  "Seul un plan en vigueur se déclenche.": [
    "Only a plan in force can be activated.",
    "لا يُفعَّل إلا مخطط ساري المفعول.",
  ],
  "Le plan est déclenché : levez-le avant de le retirer.": [
    "The plan is activated: stand it down before removing it.",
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
