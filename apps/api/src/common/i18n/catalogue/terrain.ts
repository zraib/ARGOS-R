// IRIS — réponses du serveur, en anglais et en arabe : signalements, tracés, traceurs, mouvements, tri, dommages, NRBC.
// La clé est la phrase française telle que le code l'écrit ; `{0}`, `{1}`… tiennent la place de ce qui varie.
import type { Catalogue } from "@/common/i18n/translate";

export const TERRAIN: Catalogue = {
  "Le grade va de 1 à 5 (EMS-98).": [
    "The grade goes from 1 to 5 (EMS-98).",
    "الدرجة من 1 إلى 5 (EMS-98).",
  ],
  "Habitabilité attendue : ok, restricted ou no.": [
    "Habitability expected: ok, restricted or no.",
    "قابلية السكن المنتظرة: ok أو restricted أو no.",
  ],
  "Note : {0} caractères au plus.": [
    "Note: {0} characters at most.",
    "الملاحظة: {0} حرفا على الأكثر.",
  ],
  "Un bâtiment au grade 5 (destruction) est inhabitable.": [
    "A grade 5 building (destroyed) cannot be lived in.",
    "البناية من الدرجة 5 (مدمرة) غير صالحة للسكن.",
  ],
  "Le type de bâtiment est requis.": [
    "The type of building is required.",
    "نوع البناية إلزامي.",
  ],
  "Choisissez l'opération de cette évaluation.": [
    "Choose the operation this assessment belongs to.",
    "اختر العملية التي يتبع لها هذا التقييم.",
  ],
  "Dites ce qui est touché.": [
    "Say what is damaged.",
    "حدد ما تضرر.",
  ],
  "Posez le point sur la carte.": [
    "Place the point on the map.",
    "حدد النقطة على الخريطة.",
  ],
  "Personnes à reloger : de 0 à {0}.": [
    "People to rehouse: from 0 to {0}.",
    "الأشخاص الواجب إيواؤهم: من 0 إلى {0}.",
  ],
  "L'opération est close : on n'y ouvre plus de travail.": [
    "The operation is closed: no new work can be opened on it.",
    "العملية مغلقة: لا يمكن فتح عمل جديد عليها.",
  ],
  "Cette fiche n'est rattachée à aucune opération : rattachez-la d'abord.": [
    "This record is not linked to any operation: link it first.",
    "هذه البطاقة غير مرتبطة بأي عملية: اربطوها أولاً.",
  ],
  "Un travail est déjà en cours pour ce lieu : {0}.": [
    "Work is already under way for this place: {0}.",
    "يوجد عمل جارٍ بالفعل في هذا الموقع: {0}.",
  ],
  "L'opération est close : on n'y ouvre plus de fiche.": [
    "The operation is closed: no new record can be opened on it.",
    "العملية مغلقة: لا يمكن فتح بطاقة جديدة فيها.",
  ],
  "Le lieu est requis.": [
    "The place is required.",
    "المكان إلزامي.",
  ],
  "{0} caractères au plus par champ.": [
    "{0} characters at most per field.",
    "{0} حرفا على الأكثر في كل خانة.",
  ],
  "Le registre tient {0} fiches au plus.": [
    "The register holds {0} records at most.",
    "يضم السجل {0} بطاقة على الأكثر.",
  ],
  "Fiche {0} introuvable.": [
    "Record {0} not found.",
    "البطاقة {0} غير موجودة.",
  ],
  "Substance inconnue : {0}": [
    "Unknown substance: {0}",
    "مادة غير معروفة: {0}",
  ],
  "Le rejet a besoin d'un point sur la carte.": [
    "The release needs a point on the map.",
    "يحتاج الانبعاث إلى نقطة على الخريطة.",
  ],
  "La vitesse du vent va de 0 à {0} km/h.": [
    "The wind speed goes from 0 to {0} km/h.",
    "سرعة الرياح من 0 إلى {0} كم/س.",
  ],
  "La direction du vent va de 0 à 359 degrés.": [
    "The wind direction goes from 0 to 359 degrees.",
    "اتجاه الرياح من 0 إلى 359 درجة.",
  ],
  "L'échéance doit être un entier entre 0 et {0}.": [
    "The time must be a whole number between 0 and {0}.",
    "يجب أن يكون الأجل عددا صحيحا بين 0 و{0}.",
  ],
  "Incident {0} introuvable.": [
    "Incident {0} not found.",
    "الحادث {0} غير موجود.",
  ],
  "Aucune substance du catalogue n'est identifiée sur {0}.": [
    "No substance from the catalogue is identified on {0}.",
    "لم تُحدَّد أي مادة من الفهرس في {0}.",
  ],
  "{0} n'est pas un incident NRBC : changez d'abord sa nature sur sa fiche.": [
    "{0} is not a CBRN incident: change its type on its record first.",
    "{0} ليس حادثا نوويا أو إشعاعيا أو بيولوجيا أو كيميائيا: غيّر نوعه في بطاقته أولا.",
  ],
  "{0} est clos.": [
    "{0} is closed.",
    "{0} مغلق.",
  ],
  "L'incident {0} n'a pas de volet NRBC.": [
    "Incident {0} has no CBRN part.",
    "لا يتضمن الحادث {0} جانبا نوويا أو إشعاعيا أو بيولوجيا أو كيميائيا.",
  ],
  "Le panache n'est disponible que pour la famille chimique (C) dans cette phase.": [
    "The plume is only available for the chemical family (C) in this phase.",
    "السحابة متاحة للفئة الكيميائية (C) فقط في هذه المرحلة.",
  ],
  "{0} n'est pas un incident ouvert.": [
    "{0} is not an open incident.",
    "{0} ليس حادثا مفتوحا.",
  ],
  "{0} : à remplir.": [
    "{0}: to be filled in.",
    "{0}: يجب ملؤها.",
  ],
  "{0} inconnue : {1}": [
    "Unknown {0}: {1}",
    "{0} غير معروفة: {1}",
  ],
  "Le point sur la carte est à placer.": [
    "The point on the map must be placed.",
    "يجب وضع النقطة على الخريطة.",
  ],
  "Signalement inconnu : {0}": [
    "Unknown report: {0}",
    "بلاغ غير معروف: {0}",
  ],
  "{0} a déjà reçu sa réponse.": [
    "{0} has already had its answer.",
    "سبق الرد على {0}.",
  ],
  "On ne confirme pas ce qu'on a signalé : un autre regard tranche.": [
    "You do not confirm what you reported: someone else decides.",
    "لا تؤكد ما أبلغت عنه: يحسم شخص آخر.",
  ],
  "Votre poste tient la région {0} : un événement en {1} relève du sien.": [
    "Your post holds the region {0}: an event in {1} belongs to its own.",
    "منصبك يتولى جهة {0}: حدث في {1} يعود إلى جهته.",
  ],
  "Ce tracé est mis en place par le PC qui l'a tracé, ou par le PC tactique s'il vient du PC FAR.": [
    "This drawing is put in place by the CP that drew it, or by the tactical CP if it comes from the FAR CP.",
    "يضع هذا الرسمَ حيز التنفيذ المركزُ الذي رسمه، أو المركز التكتيكي إن صدر عن مركز القيادة.",
  ],
  "Ce tracé est levé par le PC qui l'a tracé.": [
    "This drawing is lifted by the CP that drew it.",
    "يرفع هذا الرسمَ المركزُ الذي رسمه.",
  ],
  "Ce tracé est modifié par le PC qui l'a tracé.": [
    "This drawing is changed by the CP that drew it.",
    "يعدّل هذا الرسمَ المركزُ الذي رسمه.",
  ],
  "Ce tracé est effacé par le PC qui l'a tracé.": [
    "This drawing is erased by the CP that drew it.",
    "يمحو هذا الرسمَ المركزُ الذي رسمه.",
  ],
  "Tracer revient au PC FAR (chef, planification, opérations), au PC tactique (chef, sécurité, opérations) et à la cellule opérations du PC opérationnel.": [
    "Drawing is for the FAR CP (commander, planning, operations), the tactical CP (commander, security, operations) and the operations cell of the operational CP.",
    "الرسم من اختصاص مركز القيادة (القائد، التخطيط، العمليات) والمركز التكتيكي (القائد، الأمن، العمليات) وخلية العمليات بمركز القيادة العملياتي.",
  ],
  "Opération introuvable : {0}": [
    "Operation not found: {0}",
    "العملية غير موجودة: {0}",
  ],
  "{0} n'est plus en cours : on n'y trace plus.": [
    "{0} is over: nothing is drawn on it any more.",
    "لم يعد {0} جاريا: لا يُرسم عليه بعد الآن.",
  ],
  "{0} n'est pas engagée sur {1}.": [
    "{0} is not committed to {1}.",
    "{0} غير ملتزم بها في {1}.",
  ],
  "Les autorités civiles liront ce texte, et il nomme « {0} ». Choisissez plutôt l'unité dans la liste.": [
    "The civil authorities will read this text, and it names \"{0}\". Choose the unit from the list instead.",
    "ستقرأ السلطات المدنية هذا النص، وهو يذكر «{0}». اختر الوحدة من القائمة بدلا من ذلك.",
  ],
  "Vous avez déjà {0} croquis : effacez-en avant d'en dessiner d'autres.": [
    "You already have {0} sketches: delete some before drawing more.",
    "لديك بالفعل {0} رسمًا: احذف بعضها قبل رسم غيرها.",
  ],
  "Écrivez le texte à poser sur la carte.": [
    "Write the text to place on the map.",
    "اكتب النص الذي سيوضع على الخريطة.",
  ],
  "Ce croquis tient en un point.": [
    "This sketch is a single point.",
    "هذا الرسم نقطة واحدة.",
  ],
  "Une zone a au moins trois sommets.": [
    "An area has at least three corners.",
    "للمنطقة ثلاث زوايا على الأقل.",
  ],
  "Un trait a un début et une fin.": [
    "A line has a start and an end.",
    "للخط بداية ونهاية.",
  ],
  "Un croquis a {0} points au plus.": [
    "A sketch has at most {0} points.",
    "لا يتجاوز الرسم {0} نقطة.",
  ],
  "Un rayon ne va qu'avec un cercle.": [
    "A radius only goes with a circle.",
    "نصف القطر خاص بالدائرة فقط.",
  ],
  "Le rayon d'un cercle va de {0} m à {1} km.": [
    "A circle's radius ranges from {0} m to {1} km.",
    "يتراوح نصف قطر الدائرة بين {0} م و{1} كم.",
  ],
  "{0} n'est plus en cours : on n'y dessine plus.": [
    "{0} is no longer under way: nothing more is drawn on it.",
    "{0} لم تعد جارية: لا يُرسم عليها بعد الآن.",
  ],
  "Les autorités civiles liront ce texte, et il nomme « {0} ». Écrivez-le autrement, ou gardez ce croquis pour votre côté.": [
    "The civil authorities will read this text, and it names \"{0}\". Word it differently, or keep this sketch for your side.",
    "ستقرأ السلطات المدنية هذا النص، وهو يذكر «{0}». صغه بطريقة أخرى، أو احتفظ بهذا الرسم لجانبك.",
  ],
  "Ce croquis est repris par celui qui l'a dessiné.": [
    "This sketch is edited by the person who drew it.",
    "يعدّل هذا الرسم من رسمه.",
  ],
  "Ce croquis est effacé par celui qui l'a dessiné, ou par le chef de PC de l'opération.": [
    "This sketch is deleted by the person who drew it, or by the operation's command post.",
    "يحذف هذا الرسم من رسمه، أو مركز قيادة العملية.",
  ],
  "Ce croquis est celui d'un autre.": [
    "This sketch belongs to someone else.",
    "هذا الرسم لشخص آخر.",
  ],
  "Croquis introuvable : {0}": [
    "Sketch not found: {0}",
    "الرسم غير موجود: {0}",
  ],
  "Donnez l'heure de l'événement.": [
    "Give the time of the event.",
    "حدد وقت الحدث.",
  ],
  "Une main courante dit ce qui a eu lieu : cette heure est à venir.": [
    "A log records what has happened: this time is in the future.",
    "يسجل السجل ما حدث: هذا الوقت لم يحن بعد.",
  ],
  "Dites ce qui s'est passé, ou ce qui a été fait.": [
    "Say what happened, or what was done.",
    "اذكر ما حدث أو ما تم القيام به.",
  ],
  "Dites qui lit cette ligne : votre côté, ou tous.": [
    "Say who reads this line: your side, or everyone.",
    "حدد من يقرأ هذا السطر: جانبك أو الجميع.",
  ],
  "Ligne introuvable : {0}": [
    "Line not found: {0}",
    "السطر غير موجود: {0}",
  ],
  "Le registre des mains courantes est plein : prévenez l'administration.": [
    "The log register is full: tell the administration.",
    "سجل المتابعة ممتلئ: أبلغ الإدارة.",
  ],
  "Cette ligne est rayée : inscrivez-en une autre.": [
    "This line is struck out: write another one.",
    "هذا السطر مشطوب: سجل سطرا آخر.",
  ],
  "Cette ligne a déjà été corrigée vingt fois : rayez-la et inscrivez-en une autre.": [
    "This line has already been corrected twenty times: strike it out and write another one.",
    "صُحح هذا السطر عشرين مرة: اشطبه وسجل سطرا آخر.",
  ],
  "Cette ligne est déjà rayée.": [
    "This line is already struck out.",
    "هذا السطر مشطوب بالفعل.",
  ],
  "Dites pourquoi cette ligne est rayée.": [
    "Say why this line is struck out.",
    "اذكر سبب شطب هذا السطر.",
  ],
  "{0} n'est plus en cours : sa main courante est close.": [
    "{0} is no longer under way: its log is closed.",
    "{0} لم تعد جارية: سجلها مغلق.",
  ],
  "La main courante est tenue par le PC qui conduit l'opération.": [
    "The log is kept by the command post running the operation.",
    "يمسك السجلَّ مركز القيادة الذي يسير العملية.",
  ],
  "Cette ligne est tenue par l'autre côté.": [
    "This line is kept by the other side.",
    "هذا السطر يمسكه الجانب الآخر.",
  ],

  // --- briefing d'une opération (ADR 0091) ---
  "Un briefing dit au moins la situation.": [
    "A briefing states at least the situation.",
    "يذكر الإيجاز الموقف على الأقل.",
  ],
  "Briefing introuvable : {0}": [
    "Briefing not found: {0}",
    "الإيجاز غير موجود: {0}",
  ],
  "Le registre des briefings est plein : prévenez l'administration.": [
    "The briefing register is full: tell the administration.",
    "سجل الإيجازات ممتلئ: أبلغ الإدارة.",
  ],
  "Ce briefing est retiré : signez-en un autre.": [
    "This briefing has been withdrawn: sign another one.",
    "سُحب هذا الإيجاز: وقّع إيجازا آخر.",
  ],
  "Ce briefing est déjà retiré.": [
    "This briefing has already been withdrawn.",
    "سُحب هذا الإيجاز من قبل.",
  ],
  "Dites pourquoi ce briefing est retiré.": [
    "Say why this briefing is withdrawn.",
    "اذكر سبب سحب هذا الإيجاز.",
  ],
  "{0} n'est plus en cours : ses briefings se lisent, aucun ne s'y ajoute.": [
    "{0} is no longer under way: its briefings can be read, none can be added.",
    "{0} لم تعد جارية: تُقرأ إيجازاتها ولا يضاف إليها شيء.",
  ],
  "Le briefing est signé par le PC qui conduit l'opération.": [
    "The briefing is signed by the command post running the operation.",
    "يوقع الإيجازَ مركز القيادة الذي يسير العملية.",
  ],
  "Ce briefing est celui de l'autre côté.": [
    "This briefing belongs to the other side.",
    "هذا الإيجاز يخص الجانب الآخر.",
  ],
  "Les autorités civiles ne voient pas : {0}. Retirez ces noms avant de leur donner le briefing.": [
    "The civil authorities do not see: {0}. Remove these names before giving them the briefing.",
    "لا ترى السلطات المدنية: {0}. احذف هذه الأسماء قبل أن تعطيها الإيجاز.",
  ],
  "Les autorités civiles liront cette ligne, et elle nomme « {0} ». Écrivez-la autrement, ou gardez-la pour votre côté.": [
    "The civil authorities will read this line, and it names \"{0}\". Word it differently, or keep it for your side.",
    "ستقرأ السلطات المدنية هذا السطر، وهو يذكر «{0}». صغه بطريقة أخرى، أو احتفظ به لجانبك.",
  ],
  "Tracé introuvable : {0}": [
    "Drawing not found: {0}",
    "الرسم غير موجود: {0}",
  ],
  "Donnez un nom au tracé : c'est lui qu'on dira à la radio.": [
    "Give the drawing a name: it is what people will say on the radio.",
    "أعط الرسم اسما: هو ما سيُقال عبر اللاسلكي.",
  ],
  "Une position se donne en longitude et latitude.": [
    "A position is given as longitude and latitude.",
    "يُعطى الموقع بخط الطول وخط العرض.",
  ],
  "Un rayon ne va qu'avec un périmètre tracé en cercle.": [
    "A radius only goes with a perimeter drawn as a circle.",
    "لا يكون الشعاع إلا مع نطاق مرسوم على شكل دائرة.",
  ],
  "Seul un itinéraire suit une route.": [
    "Only a route follows a road.",
    "المسار وحده يتبع طريقا.",
  ],
  "Un barrage tient en un point.": [
    "A roadblock is a single point.",
    "الحاجز نقطة واحدة.",
  ],
  "Un itinéraire a un départ et une arrivée.": [
    "A route has a start and an end.",
    "للمسار نقطة انطلاق ونقطة وصول.",
  ],
  "Un itinéraire a {0} points de passage au plus.": [
    "A route has {0} waypoints at most.",
    "للمسار {0} نقطة عبور على الأكثر.",
  ],
  "La route suivie est trop détaillée.": [
    "The road followed is too detailed.",
    "الطريق المتبع مفصل أكثر من اللازم.",
  ],
  "Le rayon d'un périmètre va de {0} m à {1} km.": [
    "The radius of a perimeter goes from {0} m to {1} km.",
    "يتراوح شعاع النطاق بين {0} م و{1} كم.",
  ],
  "Un contour a trois sommets au moins.": [
    "An outline has at least three corners.",
    "للمحيط ثلاث زوايا على الأقل.",
  ],
  "Un contour a {0} sommets au plus.": [
    "An outline has {0} corners at most.",
    "للمحيط {0} زاوية على الأكثر.",
  ],
  "Le contour se croise : on ne saurait pas ce qui est dedans.": [
    "The outline crosses itself: nobody could tell what is inside.",
    "يتقاطع المحيط مع نفسه: لا يُعرف ما بداخله.",
  ],
  "Cette consigne ne va pas avec ce tracé.": [
    "This instruction does not go with this drawing.",
    "هذه التعليمة لا تناسب هذا الرسم.",
  ],
  "Une unité tient un barrage ou un périmètre, pas un itinéraire.": [
    "A unit holds a roadblock or a perimeter, not a route.",
    "تتولى الوحدة حاجزا أو نطاقا، لا مسارا.",
  ],
  "« {0} » est déjà sur la carte de cette opération. Donnez un autre nom.": [
    "\"{0}\" is already on the map of this operation. Give another name.",
    "«{0}» موجود من قبل على خريطة هذه العملية. اختر اسما آخر.",
  ],
  "{0} est levé : tracez-en un autre.": [
    "{0} is lifted: draw another one.",
    "رُفع {0}: ارسم غيره.",
  ],
  "{0} est déjà en place.": [
    "{0} is already in place.",
    "{0} قائم بالفعل.",
  ],
  "{0} est déjà levé.": [
    "{0} is already lifted.",
    "{0} مرفوع من قبل.",
  ],
  "{0} n'est pas encore en place : effacez-le.": [
    "{0} is not in place yet: erase it.",
    "{0} غير قائم بعد: امحه.",
  ],
  "{0} a été en place : il se lève, il ne s'efface pas.": [
    "{0} has been in place: it is lifted, not erased.",
    "سبق أن كان {0} قائما: يُرفع ولا يُمحى.",
  ],
  "Le tracé n'en est plus là, ou son nom est déjà pris.": [
    "The drawing has moved on, or its name is already taken.",
    "تجاوز الرسم تلك المرحلة، أو أن اسمه مستعمل.",
  ],
  "Ce tracé appartient à un autre PC.": [
    "This drawing belongs to another CP.",
    "هذا الرسم يعود إلى مركز آخر.",
  ],
  "Traceur inconnu : {0}": [
    "Unknown tracker: {0}",
    "جهاز تتبع غير معروف: {0}",
  ],
  "Le compte qui partage sa position est requis.": [
    "The account that shares its position is required.",
    "الحساب الذي يشارك موقعه إلزامي.",
  ],
  "Aucun compte ne porte ce matricule : {0}.": [
    "No account has this username: {0}.",
    "لا حساب يحمل اسم المستخدم هذا: {0}.",
  ],
  "Ce compte partage déjà sa position : {0}": [
    "This account already shares its position: {0}",
    "هذا الحساب يشارك موقعه بالفعل: {0}",
  ],
  "L'IMEI doit compter {0} chiffres.": [
    "The IMEI must have {0} digits.",
    "يجب أن يتكون IMEI من {0} رقما.",
  ],
  "IMEI déjà déclaré : {0}": [
    "IMEI already declared: {0}",
    "رقم IMEI مصرح به من قبل: {0}",
  ],
  "Ce moyen n'est dans aucun registre : {0}.": [
    "This means is in no register: {0}.",
    "هذه الوسيلة ليست في أي سجل: {0}.",
  ],
  "{0} est déjà suivi par « {1} » : retirez-le d'abord.": [
    "{0} is already followed by \"{1}\": remove that one first.",
    "{0} يتابعه بالفعل «{1}»: أزله أولا.",
  ],
  "Votre partage a été retiré du service : demandez sa réactivation.": [
    "Your sharing was taken out of service: ask for it to be turned back on.",
    "أُوقفت مشاركة موقعك: اطلب إعادة تفعيلها.",
  ],
  "Ce traceur est un boîtier : ses positions n'entrent que par le réseau.": [
    "This tracker is a device: its positions only come in through the network.",
    "جهاز التتبع هذا علبة: لا تصل مواقعه إلا عبر الشبكة.",
  ],
  "Seul le compte qui partage sa position peut la verser.": [
    "Only the account that shares its position can send it.",
    "وحده الحساب الذي يشارك موقعه يمكنه إرساله.",
  ],
  "Partage archivé : réactivez-le avant de partager.": [
    "Sharing archived: turn it back on before sharing.",
    "المشاركة مؤرشفة: أعد تفعيلها قبل المشاركة.",
  ],
  "Cet itinéraire n'est pas tracé pour cette opération.": [
    "This route is not drawn for this operation.",
    "هذا المسار غير مرسوم لهذه العملية.",
  ],
  "« {0} » est fermé : choisissez un autre itinéraire.": [
    "\"{0}\" is closed: choose another route.",
    "«{0}» مغلق: اختر مسارا آخر.",
  ],
  "Mouvement {0} introuvable.": [
    "Movement {0} not found.",
    "الحركة {0} غير موجودة.",
  ],
  "Véhicule {0} inconnu du parc des unités.": [
    "Vehicle {0} is not in the units' park.",
    "المركبة {0} غير موجودة في مستودعات الوحدات.",
  ],
  "{0} : nombre entier de minutes attendu.": [
    "{0}: a whole number of minutes is expected.",
    "{0}: يُنتظر عدد صحيح من الدقائق.",
  ],
  "{0} : entre {1} et {2} minutes.": [
    "{0}: between {1} and {2} minutes.",
    "{0}: بين {1} و{2} دقيقة.",
  ],
  "{0} : [longitude, latitude] attendue.": [
    "{0}: [longitude, latitude] expected.",
    "{0}: يُنتظر [خط الطول، خط العرض].",
  ],
  "{0} : position hors du globe.": [
    "{0}: position off the globe.",
    "{0}: الموقع خارج الكرة الأرضية.",
  ],
  "{0} : un lieu nommé et sa position attendus.": [
    "{0}: a named place and its position are expected.",
    "{0}: يُنتظر مكان مسمى وموقعه.",
  ],
  "Véhicules : liste d'identifiants attendue.": [
    "Vehicles: a list of identifiers is expected.",
    "المركبات: تُنتظر قائمة معرّفات.",
  ],
  "Véhicules : {0} au plus.": [
    "Vehicles: {0} at most.",
    "المركبات: {0} على الأكثر.",
  ],
  "Nature inconnue.": [
    "Unknown kind.",
    "نوع غير معروف.",
  ],
  "Un point de situation donne une position, un temps restant ou une observation.": [
    "A situation point gives a position, a remaining time or an observation.",
    "تعطي نقطة الوضع موقعا أو وقتا متبقيا أو ملاحظة.",
  ],
  "Incident : obligatoire.": [
    "Incident: required.",
    "الحادث: إلزامي.",
  ],
  "Libellé : obligatoire.": [
    "Label: required.",
    "التسمية: إلزامية.",
  ],
  "Départ : obligatoire.": [
    "Departure: required.",
    "الانطلاق: إلزامي.",
  ],
  "Destination : obligatoire.": [
    "Destination: required.",
    "الوجهة: إلزامية.",
  ],
  "Durée prévue : obligatoire.": [
    "Planned duration: required.",
    "المدة المتوقعة: إلزامية.",
  ],
  "La station tient déjà {0} mouvements.": [
    "The station already holds {0} movements.",
    "تضم المحطة بالفعل {0} حركة.",
  ],
  "Ce convoi est conduit par les militaires : le PC tactique et le PC FAR le suivent.": [
    "This convoy is run by the military: the Tactical CP and the FAR CP follow it.",
    "هذه القافلة يقودها العسكريون: يتابعها المركز التكتيكي ومركز القيادة.",
  ],
  "Ce convoi est conduit par les civils : le PC opérationnel le suit.": [
    "This convoy is run by the civil side: the Operational CP follows it.",
    "هذه القافلة يقودها المدنيون: يتابعها مركز القيادة العملياتي.",
  ],
  "Prendre du matériel dans un parc revient à ceux qui affectent les moyens : PC FAR, COIA, Place d'Armes, PC opérationnel.": [
    "Taking equipment from a depot is up to those who assign means: FAR CP, COIA, Place d'Armes, Operational CP.",
    "أخذ عتاد من مستودع من اختصاص من يعيّنون الوسائل: مركز القيادة أو COIA أو الحامية العسكرية أو مركز القيادة العملياتي.",
  ],
  "{0} est arrivé : la fiche ne se modifie plus.": [
    "{0} has arrived: the record no longer changes.",
    "وصل {0}: لا تُعدَّل البطاقة.",
  ],
  "{0} est annulé : la fiche ne se modifie plus.": [
    "{0} is cancelled: the record no longer changes.",
    "أُلغي {0}: لا تُعدَّل البطاقة.",
  ],
  "Un mouvement reste sur son incident : annulez-le et inscrivez-en un autre.": [
    "A movement stays on its incident: cancel it and enter another.",
    "تبقى الحركة مرتبطة بحادثها: ألغها وسجّل أخرى.",
  ],
  "{0} est en route : revoyez son arrivée par un point de situation.": [
    "{0} is on its way: revise its arrival with a situation point.",
    "{0} في الطريق: راجع وقت وصوله بنقطة وضع.",
  ],
  "{0} n'est pas en attente de départ.": [
    "{0} is not waiting to leave.",
    "{0} ليس في انتظار الانطلاق.",
  ],
  "{0} n'est pas en route : pas de point de situation.": [
    "{0} is not on its way: no situation point.",
    "{0} ليس في الطريق: لا نقطة وضع.",
  ],
  "{0} n'est pas en route.": [
    "{0} is not on its way.",
    "{0} ليس في الطريق.",
  ],
  "Vous n'ouvrez un point de tri que pour votre opération ou votre hôpital de campagne.": [
    "You open a triage point only for your operation or your field hospital.",
    "لا تفتح نقطة فرز إلا لعمليتك أو لمستشفاك الميداني.",
  ],
  "Établissement introuvable, ou qui n'a pas déclaré ses lits : {0}.": [
    "Facility not found, or it has not declared its beds: {0}.",
    "المؤسسة غير موجودة أو لم تصرح بأسرّتها: {0}.",
  ],
  "Point de tri {0} introuvable.": [
    "Triage point {0} not found.",
    "نقطة الفرز {0} غير موجودة.",
  ],
  "Le tri de cet hôpital de campagne est tenu par son responsable.": [
    "Triage at this field hospital is held by the person in charge of it.",
    "يتولى مسؤول هذا المستشفى الميداني الفرز فيه.",
  ],
  "Le PC FAR tient le tri de cette opération.": [
    "The FAR CP holds the triage of this operation.",
    "يتولى مركز القيادة الفرز في هذه العملية.",
  ],
  "Ce point de tri n'est pas celui de votre opération.": [
    "This triage point is not that of your operation.",
    "نقطة الفرز هذه ليست لعمليتك.",
  ],
  "La victime est admise : l'hôpital la prend en charge.": [
    "The casualty is admitted: the hospital takes over.",
    "دخل الجريح المستشفى: يتكفل به المستشفى.",
  ],
  "Cette victime est tenue par une autre équipe.": [
    "This casualty is held by another team.",
    "يتولى هذا الجريح فريق آخر.",
  ],
  "Un décès constaté ne s'évacue pas vers un hôpital.": [
    "A confirmed death is not evacuated to a hospital.",
    "لا يُنقل متوفى مؤكد إلى مستشفى.",
  ],
  "Cette victime a quitté le dispositif.": [
    "This casualty has left the chain of care.",
    "غادر هذا الجريح سلسلة التكفل.",
  ],
  "Cette demande n'attend plus de réponse.": [
    "This request is no longer waiting for an answer.",
    "لم يعد هذا الطلب في انتظار الرد.",
  ],
  "C'est à l'établissement sollicité de répondre.": [
    "The facility that was asked answers.",
    "الرد من اختصاص المؤسسة التي وُجه إليها الطلب.",
  ],
  "Catégorie attendue : red, yellow, green ou black.": [
    "Category expected: red, yellow, green or black.",
    "الفئة المنتظرة: red أو yellow أو green أو black.",
  ],
  "Le nom du point de tri est requis.": [
    "The name of the triage point is required.",
    "اسم نقطة الفرز إلزامي.",
  ],
  "Observation : {0} caractères au plus.": [
    "Observation: {0} characters at most.",
    "الملاحظة: {0} حرفا على الأكثر.",
  ],
  "Dites ce que sert le point : un incident, ou l'entrée d'un hôpital de campagne.": [
    "Say what the point serves: an incident, or the entrance of a field hospital.",
    "اذكر ما تخدمه النقطة: حادث أو مدخل مستشفى ميداني.",
  ],
  "{0} points de tri au plus.": [
    "{0} triage points at most.",
    "{0} نقطة فرز على الأكثر.",
  ],
  "Un point de tri ouvert porte déjà ce nom.": [
    "An open triage point already has this name.",
    "نقطة فرز مفتوحة تحمل هذا الاسم من قبل.",
  ],
  "Le point a {0} fiche{1} : fermez-le plutôt.": [
    "The point holds records ({0}): close it instead.",
    "تضم النقطة بطاقات ({0}): أغلقها بدلا من ذلك.",
  ],
  "Le numéro d'étiquette est requis.": [
    "The tag number is required.",
    "رقم البطاقة إلزامي.",
  ],
  "Étiquette : {0} caractères au plus.": [
    "Tag: {0} characters at most.",
    "رقم البطاقة: {0} حرفا على الأكثر.",
  ],
  "Le point {0} est fermé.": [
    "Point {0} is closed.",
    "النقطة {0} مغلقة.",
  ],
  "{0} fiches au plus.": [
    "{0} records at most.",
    "{0} بطاقة على الأكثر.",
  ],
  "L'étiquette {0} est déjà enregistrée ({1}).": [
    "Tag {0} is already recorded ({1}).",
    "رقم البطاقة {0} مسجل من قبل ({1}).",
  ],
  "Le corps est confié à une morgue.": [
    "The body is entrusted to a morgue.",
    "عُهد بالجثمان إلى مشرحة.",
  ],
  "La victime a été laissée libre.": [
    "The casualty was left free to go.",
    "تُرك الجريح ليغادر.",
  ],
  "Un décès en cours d'évacuation : ramenez d'abord la victime.": [
    "A death during evacuation: bring the casualty back first.",
    "وفاة أثناء الإخلاء: أعد الضحية أولا.",
  ],
  "La victime y est déjà.": [
    "The casualty is already there.",
    "الجريح هناك بالفعل.",
  ],
  "Un lit y est déjà réservé ({0}).": [
    "A bed is already held there ({0}).",
    "سرير محجوز هناك بالفعل ({0}).",
  ],
  "Le lit est déjà demandé à {0}.": [
    "The bed has already been asked of {0}.",
    "طُلب السرير من {0} من قبل.",
  ],
  "Plus de lit libre à {0}.": [
    "No free bed left at {0}.",
    "لم يعد هناك سرير شاغر في {0}.",
  ],
  "Plus de lit libre à {0} : refusez, IRIS propose le suivant.": [
    "No free bed left at {0}: refuse, IRIS suggests the next one.",
    "لم يعد هناك سرير شاغر في {0}: ارفض وسيقترح IRIS التالي.",
  ],
  "Dites pourquoi vous ne pouvez pas la recevoir.": [
    "Say why you cannot take the casualty.",
    "اذكر لماذا لا يمكنك استقبال الجريح.",
  ],
  "Motif : {0} caractères au plus.": [
    "Reason: {0} characters at most.",
    "السبب: {0} حرفا على الأكثر.",
  ],
  "Aucun lit n'est demandé pour cette victime.": [
    "No bed is requested for this casualty.",
    "لا سرير مطلوبا لهذا الجريح.",
  ],
  "La victime est en route : ramenez-la, ou demandez un lit ailleurs.": [
    "The casualty is on the way: bring them back, or ask for a bed elsewhere.",
    "الجريح في الطريق: أعده أو اطلب سريرا في مكان آخر.",
  ],
  "Geste attendu : {0}.": [
    "Action expected: {0}.",
    "الإجراء المنتظر: {0}.",
  ],
  "Un mort ne s'évacue pas : confiez le corps à une morgue.": [
    "The dead are not evacuated: entrust the body to a morgue.",
    "لا يُخلى المتوفى: اعهد بالجثمان إلى مشرحة.",
  ],
  "{0} n'a pas encore réservé le lit.": [
    "{0} has not held the bed yet.",
    "لم يحجز {0} السرير بعد.",
  ],
  "Personne ne part sans lit : demandez-en un d'abord.": [
    "Nobody leaves without a bed: ask for one first.",
    "لا يغادر أحد دون سرير: اطلب سريرا أولا.",
  ],
  "La victime n'en est pas là de son parcours.": [
    "The casualty is not at that stage.",
    "الجريح ليس في تلك المرحلة.",
  ],
  "Constatez d'abord le décès : passez la fiche en catégorie noire.": [
    "Record the death first: put the record in the black category.",
    "سجّل الوفاة أولا: انقل البطاقة إلى الفئة السوداء.",
  ],
  "La victime est en route : confirmez son arrivée, ou ramenez-la d'abord.": [
    "The casualty is on the way: confirm their arrival, or bring them back first.",
    "الجريح في الطريق: أكد وصوله أو أعده أولا.",
  ],
  "Le corps est déjà confié à une morgue.": [
    "The body is already entrusted to a morgue.",
    "عُهد بالجثمان إلى مشرحة من قبل.",
  ],
};
