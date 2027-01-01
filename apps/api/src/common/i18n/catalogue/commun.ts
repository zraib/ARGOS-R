// IRIS — réponses du serveur, en anglais et en arabe : ce que toutes les routes partagent, exercices et suivi aérien.
// La clé est la phrase française telle que le code l'écrit ; `{0}`, `{1}`… tiennent la place de ce qui varie.
import type { Catalogue } from "@/common/i18n/translate";

export const COMMUN: Catalogue = {
  "Jeton porteur manquant": [
    "Bearer token missing",
    "رمز الدخول غير موجود",
  ],
  "Aucun rôle IRIS dans le jeton": [
    "No IRIS role in the token",
    "لا يحمل رمز الدخول أي دور في IRIS",
  ],
  "Compte suspendu": [
    "Account suspended",
    "الحساب موقوف",
  ],
  "Jeton invalide ou expiré": [
    "Token invalid or expired",
    "رمز الدخول غير صالح أو منتهي الصلاحية",
  ],
  "Non authentifié": [
    "Not signed in",
    "لم يتم تسجيل الدخول",
  ],
  "Permission requise : {0}": [
    "Permission required: {0}",
    "الصلاحية المطلوبة: {0}",
  ],
  "Cette entité est à vous, mais ce n'est pas celle que vous tenez en ce moment : passez à elle dans votre espace.": [
    "This entity is yours, but it is not the one you are holding right now: switch to it in your space.",
    "هذا الكيان من مسؤوليتك، لكنه ليس الكيان الذي تتولاه الآن: انتقل إليه من فضائك.",
  ],
  "Hors périmètre : cette entité n'est pas de celles dont vous avez la responsabilité.": [
    "Out of scope: this entity is not one of those you are responsible for.",
    "خارج نطاقك: هذا الكيان ليس من الكيانات التي تتولى مسؤوليتها.",
  ],
  "Aucune entité de type « {0} » n'est affectée à ce compte : contactez l'administrateur.": [
    "No entity of type \"{0}\" is assigned to this account: contact the administrator.",
    "لا يوجد كيان من نوع «{0}» مسند إلى هذا الحساب: اتصل بالمدير.",
  ],
  "Entité cible absente de la requête": [
    "The request names no entity",
    "لا يحدد الطلب أي كيان",
  ],
  "Hors périmètre : cette entité n'est pas celle dont vous avez la responsabilité.": [
    "Out of scope: this entity is not the one you are responsible for.",
    "خارج نطاقك: هذا الكيان ليس الكيان الذي تتولى مسؤوليته.",
  ],
  "Code d'aéronef trop court (3 caractères minimum).": [
    "Aircraft code too short (3 characters at least).",
    "رمز الطائرة قصير جدا (3 أحرف على الأقل).",
  ],
  "Code d'aéronef trop long (12 caractères maximum).": [
    "Aircraft code too long (12 characters at most).",
    "رمز الطائرة طويل جدا (12 حرفا على الأكثر).",
  ],
  "L'aéronef {0} est déjà suivi.": [
    "Aircraft {0} is already followed.",
    "الطائرة {0} متابَعة من قبل.",
  ],
  "Le libellé est obligatoire.": [
    "The label is required.",
    "التسمية إلزامية.",
  ],
  "Aéronef inconnu : {0}": [
    "Unknown aircraft: {0}",
    "طائرة غير معروفة: {0}",
  ],
  "Adresse OACI invalide (6 caractères hexadécimaux attendus).": [
    "Invalid ICAO address (6 hexadecimal characters expected).",
    "عنوان ICAO غير صالح (يُنتظر 6 رموز ست عشرية).",
  ],
  "Aucun exercice n'est ouvert.": [
    "No exercise is open.",
    "لا يوجد تمرين مفتوح.",
  ],
  "Exercice inconnu : {0}": [
    "Unknown exercise: {0}",
    "تمرين غير معروف: {0}",
  ],
  "L'exercice « {0} » est déjà ouvert : fermez-le d'abord.": [
    "The exercise \"{0}\" is already open: close it first.",
    "التمرين «{0}» مفتوح بالفعل: أغلقه أولا.",
  ],
  "Scénario inconnu.": [
    "Unknown scenario.",
    "سيناريو غير معروف.",
  ],
  "Un scénario archivé ne se joue pas : rouvrez-le d'abord.": [
    "An archived scenario cannot be played: reopen it first.",
    "السيناريو المؤرشف لا يُلعب: أعد فتحه أولا.",
  ],
  "Un exercice a un nom.": [
    "An exercise has a name.",
    "للتمرين اسم.",
  ],
  "Cet exercice est déjà fermé.": [
    "This exercise is already closed.",
    "هذا التمرين مغلق من قبل.",
  ],
  "Cet exercice est déjà ouvert.": [
    "This exercise is already open.",
    "هذا التمرين مفتوح من قبل.",
  ],
  "Fermez l'exercice avant de l'effacer.": [
    "Close the exercise before erasing it.",
    "أغلق التمرين قبل محوه.",
  ],
  "Cet exercice est fermé.": [
    "This exercise is closed.",
    "هذا التمرين مغلق.",
  ],
  "Un autre exercice est ouvert, ou celui-ci n'en est plus là.": [
    "Another exercise is open, or this one has moved on.",
    "تمرين آخر مفتوح، أو أن هذا التمرين تجاوز تلك المرحلة.",
  ],
  "L'exercice n'a pas démarré.": [
    "The exercise did not start.",
    "لم يبدأ التمرين.",
  ],
  "L'exercice ne répond pas.": [
    "The exercise does not answer.",
    "التمرين لا يستجيب.",
  ],
  "Identifiant d'exercice invalide : {0}": [
    "Invalid exercise identifier: {0}",
    "معرّف التمرين غير صالح: {0}",
  ],
  "L'exercice n'a pas démarré à temps.": [
    "The exercise did not start in time.",
    "لم يبدأ التمرين في الوقت المحدد.",
  ],
  "L'exercice s'est arrêté au démarrage.": [
    "The exercise stopped while starting.",
    "توقف التمرين عند الانطلاق.",
  ],
  "L'exercice est fermé.": [
    "The exercise is closed.",
    "التمرين مغلق.",
  ],
  "Ce jeton n'ouvre pas l'exercice.": [
    "This token does not open the exercise.",
    "هذا الرمز لا يفتح التمرين.",
  ],
  "Cela se fait dans le réel : revenez-y d'abord.": [
    "This is done in the real world: go back to it first.",
    "يتم هذا في الواقع: عد إليه أولا.",
  ],
  "L'exercice ne répond plus.": [
    "The exercise no longer answers.",
    "لم يعد التمرين يستجيب.",
  ],
  "Flag inconnu : {0}": [
    "Unknown flag: {0}",
    "خيار غير معروف: {0}",
  ],
  "Cette station n'a pas d'autorité de certification propre.": [
    "This station has no certificate authority of its own.",
    "ليست لهذه المحطة سلطة شهادات خاصة بها.",
  ],
  "Cette fiche est celle d'un moyen militaire : son responsable, le PC FAR ou l'Administration la tiennent.": [
    "This record is that of a military means: the person in charge of it, the FAR CP or the Administration keep it.",
    "هذه بطاقة وسيلة عسكرية: يمسكها مسؤولها أو مركز القيادة أو الإدارة.",
  ],
  "Cette fiche est celle d'un moyen civil : son responsable, le PC opérationnel ou l'Administration la tiennent.": [
    "This record is that of a civil means: the person in charge of it, the operational CP or the Administration keep it.",
    "هذه بطاقة وسيلة مدنية: يمسكها مسؤولها أو مركز القيادة العملياتي أو الإدارة.",
  ],
  "L'affectation d'un moyen militaire revient au COIA et au PC FAR : demandez-leur ce moyen.": [
    "Assigning a military means is for the COIA and the FAR CP: ask them for this means.",
    "تعيين وسيلة عسكرية من اختصاص COIA ومركز القيادة: اطلب منهما هذه الوسيلة.",
  ],
  "Ce moyen est civil : c'est le PC opérationnel qui l'affecte. Demandez-le lui.": [
    "This is a civil means: the operational CP assigns it. Ask it for it.",
    "هذه وسيلة مدنية: مركز القيادة العملياتي هو من يعيّنها. اطلبها منه.",
  ],
};
