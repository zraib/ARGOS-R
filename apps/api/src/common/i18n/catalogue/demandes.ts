// IRIS — réponses du serveur, en anglais et en arabe : demandes de moyens, ordres, bons de travail, parcs, engagements, personnel et véhicules.
// La clé est la phrase française telle que le code l'écrit ; `{0}`, `{1}`… tiennent la place de ce qui varie.
import type { Catalogue } from "@/common/i18n/translate";

export const DEMANDES: Catalogue = {
  "Le besoin {0} attend {1} : c'est là qu'on y répond.": [
    "Need {0} is waiting for {1}: that is where it gets its answer.",
    "الاحتياج {0} في انتظار {1}: هناك يُجاب عنه.",
  ],
  "Demande {0} introuvable.": [
    "Request {0} not found.",
    "الطلب {0} غير موجود.",
  ],
  "Incident {0} inconnu.": [
    "Unknown incident {0}.",
    "الحادث {0} غير معروف.",
  ],
  "Une unité est déjà en cours d'engagement pour le besoin {0}.": [
    "A unit is already being committed for need {0}.",
    "يجري بالفعل التزام وحدة بالاحتياج {0}.",
  ],
  "L'unité est requise.": [
    "The unit is required.",
    "الوحدة إلزامية.",
  ],
  "Unité {0} inconnue.": [
    "Unknown unit {0}.",
    "الوحدة {0} غير معروفة.",
  ],
  "Personne n'est au-dessus du COIA : il règle cette demande ou la refuse.": [
    "Nobody is above the COIA: it settles this request or refuses it.",
    "لا أحد فوق COIA: يسوّي هذا الطلب أو يرفضه.",
  ],
  "Besoin {0} introuvable.": [
    "Need {0} not found.",
    "الاحتياج {0} غير موجود.",
  ],
  "Délai d'arrivée : un nombre entier de minutes, entre 0 et {0}.": [
    "Arrival time: a whole number of minutes, between 0 and {0}.",
    "مدة الوصول: عدد صحيح من الدقائق، بين 0 و{0}.",
  ],
  "Nature attendue : {0}.": [
    "Kind expected: {0}.",
    "النوع المنتظر: {0}.",
  ],
  "Urgence attendue : {0}.": [
    "Urgency expected: {0}.",
    "درجة الاستعجال المنتظرة: {0}.",
  ],
  "Destinataire attendu : {0}.": [
    "Addressee expected: {0}.",
    "الجهة المنتظرة: {0}.",
  ],
  "L'objet du besoin est un texte.": [
    "The subject of the need is a text.",
    "موضوع الاحتياج نص.",
  ],
  "L'objet du besoin est requis.": [
    "The subject of the need is required.",
    "موضوع الاحتياج إلزامي.",
  ],
  "Objet : {0} caractères au plus.": [
    "Subject: {0} characters at most.",
    "الموضوع: {0} حرفا على الأكثر.",
  ],
  "{0} : un texte est attendu.": [
    "{0}: a text is expected.",
    "{0}: يُنتظر نص.",
  ],
  "{0} : requis.": [
    "{0}: required.",
    "{0}: إلزامي.",
  ],
  "{0} : {1} caractères au plus.": [
    "{0}: {1} characters at most.",
    "{0}: {1} حرفا على الأكثر.",
  ],
  "Le point est [longitude, latitude], en degrés.": [
    "The point is [longitude, latitude], in degrees.",
    "النقطة هي [خط الطول، خط العرض] بالدرجات.",
  ],
  "L'incident est requis.": [
    "The incident is required.",
    "الحادث إلزامي.",
  ],
  "La station tient {0} besoins au plus.": [
    "The station holds {0} needs at most.",
    "تضم المحطة {0} احتياجا على الأكثر.",
  ],
  "Le besoin {0} est déjà servi par {1}.": [
    "Need {0} is already served by {1}.",
    "الاحتياج {0} تلبيه بالفعل {1}.",
  ],
  "Le besoin {0} est déjà réglé.": [
    "Need {0} is already settled.",
    "سُوّي الاحتياج {0} من قبل.",
  ],
  "Le besoin {0} est annulé.": [
    "Need {0} is cancelled.",
    "الاحتياج {0} ملغى.",
  ],
  "Le besoin {0} est satisfait : {1} est sur place.": [
    "Need {0} is met: {1} is on site.",
    "الاحتياج {0} مُلبّى: {1} في المكان.",
  ],
  "Le besoin {0} est servi par le convoi « {1} » : annulez-le d'abord.": [
    "Need {0} is being served by the convoy “{1}”: cancel it first.",
    "الاحتياج {0} تلبّيه القافلة «{1}»: ألغوها أولاً.",
  ],
  "Aucun convoi n'est en route pour la demande {0}.": [
    "No convoy is on its way for request {0}.",
    "لا توجد قافلة في الطريق للطلب {0}.",
  ],
  "Le convoi de la demande {0} est déjà arrivé.": [
    "The convoy for request {0} has already arrived.",
    "وصلت قافلة الطلب {0} من قبل.",
  ],
  "Ce convoi emmène des blessés : ceux qui le conduisent disent son arrivée à l'hôpital.": [
    "This convoy is taking casualties away: those who run it report its arrival at the hospital.",
    "هذه القافلة تنقل جرحى: من يقودها يعلن وصولها إلى المستشفى.",
  ],
  "Inscrire un convoi revient aux cellules qui conduisent les moyens.": [
    "Recording a convoy is up to the cells that run the means.",
    "تسجيل قافلة من اختصاص الخلايا التي تدير الوسائل.",
  ],
  "Le besoin {0} est servi par {1} : relevez-la d'abord.": [
    "Need {0} is served by {1}: relieve it first.",
    "الاحتياج {0} تلبيه {1}: أعفها أولا.",
  ],
  "Le besoin {0} est déjà annulé.": [
    "Need {0} is already cancelled.",
    "أُلغي الاحتياج {0} من قبل.",
  ],
  "Réservé au responsable d'une entité ; la conduite inscrit ses besoins dans la file.": [
    "For the person in charge of an entity; those who lead enter their needs in the queue.",
    "مخصص لمسؤول الكيان؛ أما القيادة فتسجل احتياجاتها في القائمة.",
  ],
  "Article {0} introuvable dans votre stock.": [
    "Item {0} not found in your stock.",
    "المادة {0} غير موجودة في مخزونك.",
  ],
  "Personne {0} introuvable.": [
    "Person {0} not found.",
    "الشخص {0} غير موجود.",
  ],
  "Véhicule {0} introuvable.": [
    "Vehicle {0} not found.",
    "المركبة {0} غير موجودة.",
  ],
  "{0} est clos : on n'y engage plus rien.": [
    "{0} is closed: nothing more is committed to it.",
    "{0} مغلق: لا يُلتزم فيه بشيء بعد الآن.",
  ],
  "Article {0} introuvable.": [
    "Item {0} not found.",
    "المادة {0} غير موجودة.",
  ],
  "{0} ({1}) : {2}, il ne part pas.": [
    "{0} ({1}): {2}, it does not leave.",
    "{0} ({1}): {2}، لا يخرج.",
  ],
  "Engagement {0} introuvable.": [
    "Commitment {0} not found.",
    "الالتزام {0} غير موجود.",
  ],
  "{0} : texte attendu.": [
    "{0}: a text is expected.",
    "{0}: يُنتظر نص.",
  ],
  "{0} : nombre entier de {1} à {2}.": [
    "{0}: a whole number from {1} to {2}.",
    "{0}: عدد صحيح من {1} إلى {2}.",
  ],
  "Choisissez au moins une personne, un véhicule ou du matériel.": [
    "Choose at least one person, one vehicle or some equipment.",
    "اختر شخصا أو مركبة أو عتادا على الأقل.",
  ],
  "{0} ressources au plus par engagement.": [
    "{0} resources at most per commitment.",
    "{0} موردا على الأكثر في كل التزام.",
  ],
  "Nature : {0}.": [
    "Kind: {0}.",
    "النوع: {0}.",
  ],
  "Ressource : identifiant requis.": [
    "Resource: identifier required.",
    "المورد: المعرّف إلزامي.",
  ],
  "{0} figure deux fois.": [
    "{0} appears twice.",
    "يظهر {0} مرتين.",
  ],
  "Choisissez au moins un engagement à libérer.": [
    "Choose at least one commitment to release.",
    "اختر التزاما واحدا على الأقل لتحريره.",
  ],
  "{0} engagements au plus par libération.": [
    "{0} commitments at most per release.",
    "{0} التزاما على الأكثر في كل تحرير.",
  ],
  "Engagement : identifiant requis.": [
    "Commitment: identifier required.",
    "الالتزام: المعرّف إلزامي.",
  ],
  "{0} est déjà libéré.": [
    "{0} is already released.",
    "{0} محرَّر من قبل.",
  ],
  "{0} : le matériel ne prend pas de retour, seulement une quantité rentrée.": [
    "{0}: equipment takes no return state, only a quantity brought back.",
    "{0}: العتاد لا يأخذ حالة عودة، بل كمية مُعادة فقط.",
  ],
  "{0} : {1} rentrés pour {2} partis.": [
    "{0}: {1} brought back for {2} sent out.",
    "{0}: أُعيد {1} من أصل {2}.",
  ],
  "{0} : une quantité rentrée ne vaut que pour du matériel.": [
    "{0}: a quantity brought back only applies to equipment.",
    "{0}: الكمية المُعادة تخص العتاد فقط.",
  ],
  "{0} : retour {1}.": [
    "{0}: return state {1}.",
    "{0}: حالة العودة {1}.",
  ],
  "Aucun parc d'équipement n'est affecté à ce compte : contactez l'administrateur.": [
    "No equipment park is assigned to this account: contact the administrator.",
    "لا مستودع معدات مسندا إلى هذا الحساب: اتصل بالمدير.",
  ],
  "Hors périmètre : cet article n'est pas dans votre parc.": [
    "Out of scope: this item is not in your park.",
    "خارج نطاقك: هذه المادة ليست في مستودعك.",
  ],
  "Ce parc est tenu par l'autre côté : adressez une demande à sa cellule logistique.": [
    "This park is held by the other side: send a request to its logistics cell.",
    "هذا المستودع يتولاه الجانب الآخر: وجّه طلبا إلى خليته اللوجستيكية.",
  ],
  "Parc {0} inconnu.": [
    "Unknown park {0}.",
    "المستودع {0} غير معروف.",
  ],
  "Nature du mouvement : {0}.": [
    "Kind of movement: {0}.",
    "نوع الحركة: {0}.",
  ],
  "L'article est requis.": [
    "The item is required.",
    "المادة إلزامية.",
  ],
  "Une entrée dit d'où vient le matériel.": [
    "An entry says where the equipment comes from.",
    "يذكر الإدخال مصدر العتاد.",
  ],
  "Une sortie dit où va le matériel, ou pour quel incident.": [
    "An exit says where the equipment goes, or for which incident.",
    "يذكر الإخراج وجهة العتاد أو الحادث المعني.",
  ],
  "Un transfert dit quel parc reçoit.": [
    "A transfer says which park receives.",
    "يذكر النقل المستودع المستقبل.",
  ],
  "Une correction dit pourquoi le stock compté diffère.": [
    "A correction says why the counted stock differs.",
    "يذكر التصحيح سبب اختلاف المخزون المحصى.",
  ],
  "Un transfert va vers un autre parc.": [
    "A transfer goes to another park.",
    "يتجه النقل إلى مستودع آخر.",
  ],
  "Stock insuffisant : {0} en stock pour {1}.": [
    "Not enough stock: {0} in stock for {1}.",
    "مخزون غير كاف: {0} في المخزون لـ{1}.",
  ],
  "Le stock tenu est déjà {0} : rien à corriger.": [
    "The stock is already {0}: nothing to correct.",
    "المخزون المسجل هو بالفعل {0}: لا شيء للتصحيح.",
  ],
  "{0} est déjà affectée à {1}.": [
    "{0} is already assigned to {1}.",
    "{0} معيّنة بالفعل على {1}.",
  ],
  "{0} sert déjà {1}, sur ordre d'un niveau au-dessus du vôtre : c'est à lui de la relever.": [
    "{0} already serves {1}, on the order of a level above yours: that level relieves it.",
    "{0} تخدم بالفعل {1} بأمر من مستوى أعلى منك: هو من يعفيها.",
  ],
  "{0} sert déjà un incident hors de votre portée : le COIA peut la faire changer d'incident.": [
    "{0} already serves an incident out of your reach: the COIA can move it to another one.",
    "{0} تخدم بالفعل حادثا خارج نطاقك: يمكن لـCOIA نقلها إلى حادث آخر.",
  ],
  "{0} sert {1} sur ordre d'un niveau au-dessus du vôtre : c'est à lui de la relever.": [
    "{0} serves {1} on the order of a level above yours: that level relieves it.",
    "{0} تخدم {1} بأمر من مستوى أعلى منك: هو من يعفيها.",
  ],
  "Mission introuvable : {0}.": [
    "Mission not found: {0}.",
    "المهمة غير موجودة: {0}.",
  ],
  "Le champ « {0} » est obligatoire.": [
    "The field \"{0}\" is required.",
    "الخانة «{0}» إلزامية.",
  ],
  "Le champ « {0} » dépasse {1} caractères.": [
    "The field \"{0}\" is longer than {1} characters.",
    "الخانة «{0}» تتجاوز {1} حرفا.",
  ],
  "Le champ « {0} » doit valoir {1}.": [
    "The field \"{0}\" must be {1}.",
    "يجب أن تكون الخانة «{0}»: {1}.",
  ],
  "Nature de mission inconnue : {0}.": [
    "Unknown kind of mission: {0}.",
    "نوع مهمة غير معروف: {0}.",
  ],
  "Le champ « etaMin » doit être un nombre entier de minutes.": [
    "The field \"etaMin\" must be a whole number of minutes.",
    "يجب أن تكون الخانة «etaMin» عددا صحيحا من الدقائق.",
  ],
  "Un ordre militaire ne se refuse pas : signalez un empêchement sur {0}, celui qui a affecté l'unité tranchera.": [
    "A military order is not refused: report an obstacle on {0}, whoever assigned the unit will decide.",
    "لا يُرفض أمر عسكري: أبلغ عن مانع في {0}، وسيحسم من عيّن الوحدة.",
  ],
  "Jalon inconnu : {0}.": [
    "Unknown milestone: {0}.",
    "مرحلة غير معروفة: {0}.",
  ],
  "Jalon impossible : la mission {0} doit d'abord être acceptée.": [
    "Milestone not possible: mission {0} must be accepted first.",
    "المرحلة غير ممكنة: يجب قبول المهمة {0} أولا.",
  ],
  "Jalon « {0} » déjà franchi sur la mission {1}.": [
    "Milestone \"{0}\" is already passed on mission {1}.",
    "المرحلة «{0}» منجزة من قبل في المهمة {1}.",
  ],
  "Un empêchement se signale sur un ordre donné à une unité.": [
    "An obstacle is reported on an order given to a unit.",
    "يُبلَّغ عن المانع في أمر موجه إلى وحدة.",
  ],
  "Un empêchement attend déjà une décision sur {0}.": [
    "An obstacle is already waiting for a decision on {0}.",
    "يوجد مانع في انتظار القرار في {0}.",
  ],
  "Aucun empêchement n'attend de décision sur {0}.": [
    "No obstacle is waiting for a decision on {0}.",
    "لا مانع في انتظار القرار في {0}.",
  ],
  "Décision inconnue : {0}.": [
    "Unknown decision: {0}.",
    "قرار غير معروف: {0}.",
  ],
  "Seule l'arrivée d'une unité affectée se confirme.": [
    "Only the arrival of an assigned unit is confirmed.",
    "لا يُؤكَّد إلا وصول وحدة معيّنة.",
  ],
  "Arrivée impossible à confirmer : l'unité n'a pas encore accusé réception de {0}.": [
    "Cannot confirm the arrival: the unit has not yet acknowledged {0}.",
    "لا يمكن تأكيد الوصول: لم تُشعر الوحدة بعد باستلام {0}.",
  ],
  "L'arrivée est déjà confirmée sur {0}.": [
    "The arrival is already confirmed on {0}.",
    "الوصول مؤكد من قبل في {0}.",
  ],
  "La mission {0} est close ; elle n'est plus modifiable.": [
    "Mission {0} is closed; it can no longer be changed.",
    "المهمة {0} مغلقة؛ لا يمكن تعديلها.",
  ],
  "Seul le destinataire peut {0} la mission {1}.": [
    "Only the addressee can do this on mission {1}: {0}.",
    "وحده المعني بالمهمة {1} يمكنه: {0}.",
  ],
  "Seul celui qui a émis la mission {0}, ou un niveau au-dessus, peut {1}.": [
    "Only the person who issued mission {0}, or a level above, can do this: {1}.",
    "وحده من أصدر المهمة {0} أو مستوى أعلى يمكنه: {1}.",
  ],
  "Seul celui qui a émis la mission {0}, ou un niveau au-dessus, peut noter cette réponse.": [
    "Only the person who issued mission {0}, or a level above, can record this answer.",
    "وحده من أصدر المهمة {0} أو مستوى أعلى يمكنه تسجيل هذا الرد.",
  ],
  "{0} a son responsable dans IRIS : c'est à lui de répondre.": [
    "{0} has its own person in charge in IRIS: the answer is theirs to give.",
    "لـ{0} مسؤول في IRIS: الرد يعود إليه.",
  ],
  "Cette réponse n'est plus attendue sur {0}.": [
    "This answer is no longer expected on {0}.",
    "لم يعد هذا الرد منتظرا على {0}.",
  ],
  "Réponse inconnue : {0}.": [
    "Unknown answer: {0}.",
    "رد غير معروف: {0}.",
  ],
  "Mission introuvable : {0}": [
    "Mission not found: {0}",
    "المهمة غير موجودة: {0}",
  ],
  "{0} est clos : on n'y envoie plus personne. S'il reprend, il se rouvre d'abord.": [
    "{0} is closed: nobody is sent there any more. If it starts again, it is reopened first.",
    "{0} مغلق: لا يُرسل إليه أحد بعد الآن. إن استؤنف، يُعاد فتحه أولا.",
  ],
  "Une demande de moyen passe par la file de répartition : POST /dispatch/requests.": [
    "A request for means goes through the dispatch queue: POST /dispatch/requests.",
    "يمر طلب الوسائل عبر قائمة التوزيع: POST /dispatch/requests.",
  ],
  "Mettre une unité en œuvre revient au PC tactique : son chef et ses équipes.": [
    "Employing a unit is for the tactical CP: its commander and teams.",
    "تشغيل وحدة من اختصاص المركز التكتيكي: قائده وفرقه.",
  ],
  "{0} n'est pas affectée à {1} : le COIA, le PC FAR ou, pour une unité civile, le PC opérationnel l'y affecte d'abord.": [
    "{0} is not assigned to {1}: the COIA, the FAR CP or, for a civil unit, the operational CP assigns it first.",
    "{0} غير معيّنة على {1}: يعيّنها أولا COIA أو مركز القيادة أو، للوحدة المدنية، مركز القيادة العملياتي.",
  ],
  "Confirmer l'arrivée d'une unité revient au PC tactique : son chef et ses équipes.": [
    "Confirming the arrival of a unit is for the tactical CP: its commander and teams.",
    "تأكيد وصول وحدة من اختصاص المركز التكتيكي: قائده وفرقه.",
  ],
  "Unité inconnue : {0}.": [
    "Unknown unit: {0}.",
    "وحدة غير معروفة: {0}.",
  ],
  "Vous ouvrez un bon pour votre unité seulement.": [
    "You open a work order for your own unit only.",
    "تفتح أمر عمل لوحدتك فقط.",
  ],
  "Cette unité est militaire : sa logistique est au PC FAR et au PC tactique.": [
    "This unit is military: its logistics are at the FAR CP and the tactical CP.",
    "هذه وحدة عسكرية: لوجستيكها لدى مركز القيادة والمركز التكتيكي.",
  ],
  "Cette unité est civile : sa logistique est au PC opérationnel.": [
    "This unit is civil: its logistics are at the operational CP.",
    "هذه وحدة مدنية: لوجستيكها لدى مركز القيادة العملياتي.",
  ],
  "La Gendarmerie Royale garde sa hiérarchie : son unité demande un travail, on ne le lui donne pas.": [
    "The Royal Gendarmerie keeps its own chain of command: its unit asks for work, nobody orders it to.",
    "يحتفظ الدرك الملكي بتسلسله القيادي: وحدته تطلب العمل ولا يُؤمر به.",
  ],
  "Bon de travail introuvable : {0}.": [
    "Work order not found: {0}.",
    "أمر العمل غير موجود: {0}.",
  ],
  "L'échéance est une date et une heure.": [
    "The deadline is a date and a time.",
    "الأجل تاريخ وساعة.",
  ],
  "Cette échéance est déjà passée.": [
    "This deadline has already passed.",
    "انقضى هذا الأجل من قبل.",
  ],
  "Priorité inconnue : {0}.": [
    "Unknown priority: {0}.",
    "أولوية غير معروفة: {0}.",
  ],
  "Le travail est rendu : l'exécutant ne change plus.": [
    "The work is handed in: whoever did it no longer changes.",
    "سُلّم العمل: لا يتغير المنفذ.",
  ],
  "Approuver, vérifier ou renvoyer un bon revient à la cellule logistique.": [
    "Approving, checking or sending back a work order is for the logistics cell.",
    "المصادقة على أمر العمل أو مراجعته أو إعادته من اختصاص الخلية اللوجستيكية.",
  ],
  "Passage à « {0} » impossible : aucun exécutant n'est désigné sur le bon {1}.": [
    "Cannot move to \"{0}\": nobody is named to do work order {1}.",
    "لا يمكن الانتقال إلى «{0}»: لم يُعيَّن منفذ لأمر العمل {1}.",
  ],
  "Le travail est commencé : annulez ce bon et donnez-en un autre à la nouvelle unité.": [
    "The work has started: cancel this work order and give another to the new unit.",
    "بدأ العمل: ألغ هذا الأمر وأعط أمرا آخر للوحدة الجديدة.",
  ],
  "Le bon {0} est clos ; il n'est plus modifiable.": [
    "Work order {0} is closed; it can no longer be changed.",
    "أمر العمل {0} مغلق؛ لا يمكن تعديله.",
  ],
  "Ce bon est donné : seule la cellule logistique le corrige ou l'annule.": [
    "This work order is given: only the logistics cell corrects or cancels it.",
    "أُعطي أمر العمل: الخلية اللوجستيكية وحدها تصححه أو تلغيه.",
  ],
  "Ce pas revient à la logistique, ou cette unité n'est pas de votre côté.": [
    "This step is for logistics, or this unit is not on your side.",
    "هذه الخطوة من اختصاص اللوجستيك، أو أن الوحدة ليست من جانبك.",
  ],
  "Le bon n'en est plus là.": [
    "The work order has moved on.",
    "تجاوز أمر العمل تلك المرحلة.",
  ],
  "Statut inconnu : {0}": [
    "Unknown status: {0}",
    "حالة غير معروفة: {0}",
  ],
  "Priorité inconnue : {0}": [
    "Unknown priority: {0}",
    "أولوية غير معروفة: {0}",
  ],
  "Incident introuvable : {0}": [
    "Incident not found: {0}",
    "الحادث غير موجود: {0}",
  ],
  "Cette opération est close : elle n'a plus de travail à commander.": [
    "This operation is closed: it has no more work to order.",
    "هذه العملية مغلقة: لم يعد لديها عمل تأمر به.",
  ],
  "{0} {1} introuvable.": [
    "{0} {1} not found.",
    "{0} {1} غير موجود.",
  ],
  "Personne {0} introuvable dans {1}.": [
    "Person {0} not found in {1}.",
    "الشخص {0} غير موجود في {1}.",
  ],
  "Véhicule {0} introuvable dans {1}.": [
    "Vehicle {0} not found in {1}.",
    "المركبة {0} غير موجودة في {1}.",
  ],
  "Compétences : liste attendue.": [
    "Skills: a list is expected.",
    "الكفاءات: تُنتظر قائمة.",
  ],
  "Compétences : {0} au plus.": [
    "Skills: {0} at most.",
    "الكفاءات: {0} على الأكثر.",
  ],
  "Téléphone : chiffres, espaces, « + », « . », « - » et parenthèses seulement.": [
    "Telephone: digits, spaces, \"+\", \".\", \"-\" and brackets only.",
    "الهاتف: أرقام ومسافات و«+» و«.» و«-» وأقواس فقط.",
  ],
  "{0} est engagé{1} sur {2} : libérez l'engagement avant de {3}.": [
    "{0} is committed to {2}: release the commitment before you {3}.",
    "{0} ملتزم به في {2}: حرّر الالتزام قبل {3}.",
  ],
  "Entité {0} inconnue.": [
    "Unknown entity {0}.",
    "الكيان {0} غير معروف.",
  ],
  "L'entité tient déjà {0} {1}.": [
    "The entity already holds {0} {1}.",
    "يضم الكيان بالفعل {0} {1}.",
  ],
  "Le matricule est requis.": [
    "The service number is required.",
    "رقم التسجيل إلزامي.",
  ],
  "Le nom est requis.": [
    "The name is required.",
    "الاسم إلزامي.",
  ],
  "Le matricule {0} figure déjà dans la liste nominative.": [
    "The service number {0} is already on the staff list.",
    "رقم التسجيل {0} موجود بالفعل في القائمة الاسمية.",
  ],
  "L'immatriculation est requise.": [
    "The registration number is required.",
    "رقم التسجيل إلزامي.",
  ],
  "La catégorie est requise.": [
    "The category is required.",
    "الفئة إلزامية.",
  ],
  "L'immatriculation {0} figure déjà dans un parc.": [
    "The registration number {0} is already in a park.",
    "رقم التسجيل {0} موجود من قبل في مستودع.",
  ],
  "{0} est déjà engagé(e) sur {1}.": [
    "{0} is already committed to {1}.",
    "{0} ملتزم به بالفعل في {1}.",
  ],
  "{0} n'est pas disponible ({1}).": [
    "{0} is not available ({1}).",
    "{0} غير متاح ({1}).",
  ],
  "Le véhicule {0} est déjà engagé sur {1}.": [
    "Vehicle {0} is already committed to {1}.",
    "المركبة {0} ملتزم بها بالفعل في {1}.",
  ],
  "Le véhicule {0} n'est pas disponible ({1}).": [
    "Vehicle {0} is not available ({1}).",
    "المركبة {0} غير متاحة ({1}).",
  ],
  "Retour : {0}.": [
    "Return: {0}.",
    "العودة: {0}.",
  ],
  "Retirer une fiche revient à l'administration, ou au responsable de l'entité.": [
    "Removing a record is for the Administration, or the person in charge of the entity.",
    "حذف بطاقة من اختصاص الإدارة أو مسؤول الكيان.",
  ],
};
