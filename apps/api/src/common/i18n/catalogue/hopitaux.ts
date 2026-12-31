// IRIS — réponses du serveur, en anglais et en arabe : hôpitaux de campagne et leur stock.
// La clé est la phrase française telle que le code l'écrit ; `{0}`, `{1}`… tiennent la place de ce qui varie.
import type { Catalogue } from "@/common/i18n/translate";

export const HOPITAUX: Catalogue = {
  "Rien à modifier.": [
    "Nothing to change.",
    "لا شيء للتعديل.",
  ],
  "Hôpital de campagne {0} introuvable.": [
    "Field hospital {0} not found.",
    "المستشفى الميداني {0} غير موجود.",
  ],
  "{0} lit{1} y {2} pour des blessés : rendez-les d'abord.": [
    "Beds held there for casualties: {0}. Release them first.",
    "أسرّة محجوزة هناك للجرحى: {0}. حرّرها أولا.",
  ],
  "Établissement {0} introuvable.": [
    "Facility {0} not found.",
    "المؤسسة {0} غير موجودة.",
  ],
  "Hôpital de campagne autonome {0} introuvable.": [
    "Standalone field hospital {0} not found.",
    "المستشفى الميداني المستقل {0} غير موجود.",
  ],
  "Hôpital de campagne {0} introuvable pour l'établissement {1}.": [
    "Field hospital {0} not found for facility {1}.",
    "المستشفى الميداني {0} غير موجود لدى المؤسسة {1}.",
  ],
  "{0} : obligatoire.": [
    "{0}: required.",
    "{0}: إلزامي.",
  ],
  "{0} : nombre entier attendu.": [
    "{0}: a whole number is expected.",
    "{0}: يُنتظر عدد صحيح.",
  ],
  "{0} : entre {1} et {2}.": [
    "{0}: between {1} and {2}.",
    "{0}: بين {1} و{2}.",
  ],
  "Position : [longitude, latitude] attendue.": [
    "Position: [longitude, latitude] expected.",
    "الموقع: يُنتظر [خط الطول، خط العرض].",
  ],
  "Position hors du globe.": [
    "Position off the globe.",
    "الموقع خارج الكرة الأرضية.",
  ],
  "Réseau inconnu.": [
    "Unknown network.",
    "شبكة غير معروفة.",
  ],
  "État inconnu.": [
    "Unknown state.",
    "حالة غير معروفة.",
  ],
  "Spécialités : valeurs du référentiel des services attendues.": [
    "Specialties: values from the reference list of wards expected.",
    "التخصصات: تُنتظر قيم من القائمة المرجعية للمصالح.",
  ],
  "Nom : obligatoire.": [
    "Name: required.",
    "الاسم: إلزامي.",
  ],
  "Capacité : obligatoire.": [
    "Capacity: required.",
    "السعة: إلزامية.",
  ],
  "Position : obligatoire.": [
    "Position: required.",
    "الموقع: إلزامي.",
  ],
  "Un hôpital de campagne se déploie ouvert : opérationnel ou en montée en puissance.": [
    "A field hospital is deployed open: operational or ramping up.",
    "يُنشر المستشفى الميداني مفتوحا: جاهزا للعمل أو في طور التوسع.",
  ],
  "Occupation : {0} patients pour {1} lits.": [
    "Occupancy: {0} patients for {1} beds.",
    "الإشغال: {0} مريضا لـ{1} سريرا.",
  ],
  "Le nom {0} est déjà porté par un hôpital de campagne.": [
    "The name {0} is already used by a field hospital.",
    "الاسم {0} يحمله مستشفى ميداني آخر.",
  ],
  "La station tient déjà {0} hôpitaux de campagne.": [
    "The station already holds {0} field hospitals.",
    "تضم المحطة بالفعل {0} مستشفى ميدانيا.",
  ],
  "{0} est replié : rouvrez-le d'abord.": [
    "{0} is stood down: reopen it first.",
    "{0} مطوي: أعد فتحه أولا.",
  ],
  "Il reste {0} patient{1} : évacuez-les avant de replier {2}.": [
    "Patients still there: {0}. Evacuate them before standing down {2}.",
    "مرضى ما زالوا هناك: {0}. أخلهم قبل طي {2}.",
  ],
  "{0} est clos : un hôpital de campagne sert une opération en cours.": [
    "{0} is closed: a field hospital serves an operation in progress.",
    "{0} مغلق: يخدم المستشفى الميداني عملية جارية.",
  ],
  "Un hôpital de campagne autonome n'est rattaché à aucun établissement : il revient aux cellules logistiques, à l'Administration et à son propre responsable.": [
    "A standalone field hospital is attached to no facility: it belongs to the logistics cells, the Administration and the person in charge of it.",
    "المستشفى الميداني المستقل غير ملحق بأي مؤسسة: يعود إلى خلايا اللوجستيك والإدارة ومسؤوله.",
  ],
  "Hôpital de campagne introuvable : {0}": [
    "Field hospital not found: {0}",
    "المستشفى الميداني غير موجود: {0}",
  ],
  "Un responsable suit ses hôpitaux de campagne depuis sa fiche ou celle de son établissement.": [
    "A person in charge follows their field hospitals from their own page or that of their facility.",
    "يتابع المسؤول مستشفياته الميدانية من بطاقته أو من بطاقة مؤسسته.",
  ],
  "{0} est replié : il n'a plus de patients.": [
    "{0} is stood down: it has no patients left.",
    "{0} مطوي: لم يعد فيه مرضى.",
  ],
  "{0} : un nombre entier entre {1} et {2}.": [
    "{0}: a whole number between {1} and {2}.",
    "{0}: عدد صحيح بين {1} و{2}.",
  ],
  "{0} : {1}.": [
    "{0}: {1}.",
    "{0}: {1}.",
  ],
  "Article {0} introuvable dans ce stock.": [
    "Item {0} not found in this stock.",
    "المادة {0} غير موجودة في هذا المخزون.",
  ],
  "{0} est déjà au stock : ajoutez-y ce qui arrive.": [
    "{0} is already in stock: add what is coming in to it.",
    "{0} موجود في المخزون: أضف إليه ما يصل.",
  ],
  "Cet hôpital de campagne est replié : il n'ouvre plus d'article.": [
    "This field hospital is stood down: it opens no new item.",
    "هذا المستشفى الميداني مطوي: لا يفتح مادة جديدة.",
  ],
  "Un hôpital de campagne tient {0} articles au plus.": [
    "A field hospital holds {0} items at most.",
    "يضم المستشفى الميداني {0} مادة على الأكثر.",
  ],
  "Il reste {0} {1} : notez d'abord où ils sont partis.": [
    "{0} {1} left: note first where they went.",
    "تبقى {0} {1}: سجّل أولا إلى أين ذهبت.",
  ],
  "Cet hôpital de campagne est replié : il ne peut plus que céder ou compter ce qui reste.": [
    "This field hospital is stood down: it can only give away or count what is left.",
    "هذا المستشفى الميداني مطوي: لا يمكنه إلا التنازل عما تبقى أو عدّه.",
  ],
  "L'arrivée de {0} est déjà notée.": [
    "The arrival of {0} is already noted.",
    "وصول {0} مسجل من قبل.",
  ],
  "Un bon porte au moins un article.": [
    "A slip holds at least one item.",
    "يضم السند مادة واحدة على الأقل.",
  ],
  "Un bon porte {0} articles au plus.": [
    "A slip holds {0} items at most.",
    "يضم السند {0} مادة على الأكثر.",
  ],
  "{0} figure deux fois sur ce bon.": [
    "{0} appears twice on this slip.",
    "يظهر {0} مرتين في هذا السند.",
  ],
  "{0} : il n'en reste que {1}.": [
    "{0}: only {1} left.",
    "{0}: لم يبق سوى {1}.",
  ],
  "{0} : {1} au plus.": [
    "{0}: {1} at most.",
    "{0}: {1} على الأكثر.",
  ],
  "Ce stock est tenu par le responsable de l'hôpital de campagne.": [
    "This stock is held by the person in charge of the field hospital.",
    "هذا المخزون يتولاه مسؤول المستشفى الميداني.",
  ],
};
