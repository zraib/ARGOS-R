// IRIS — réponses du serveur, en anglais et en arabe : incidents, PC, clôture, unités, hôpitaux, abris, morgues.
// La clé est la phrase française telle que le code l'écrit ; `{0}`, `{1}`… tiennent la place de ce qui varie.
import type { Catalogue } from "@/common/i18n/translate";

export const DOMAINE: Catalogue = {
  "Région inconnue du suivi.": [
    "Region not covered by the watch.",
    "جهة غير مشمولة باليقظة.",
  ],
  "Séisme inconnu du suivi.": [
    "Earthquake not covered by the watch.",
    "زلزال غير مشمول باليقظة.",
  ],
  "L'opération {0} est close ou archivée.": [
    "Operation {0} is closed or archived.",
    "العملية {0} مغلقة أو مؤرشفة.",
  ],
  "Un PC FAR conduit déjà {0}.": [
    "A FAR CP already leads {0}.",
    "يقود مركز قيادة بالفعل {0}.",
  ],
  "Le dispositif est déjà demandé pour {0} : le COIA compose le PC FAR.": [
    "The military command is already requested for {0}: the COIA forms the FAR CP.",
    "طُلب الجهاز العسكري بالفعل من أجل {0}: COIA يشكّل مركز القيادة.",
  ],
  "Un PC FAR s'active avec son chef.": [
    "A FAR CP is activated with its commander.",
    "يُفعَّل مركز القيادة مع قائده.",
  ],
  "{0} n'a pas de PC FAR à qui confier {1}.": [
    "{0} has no FAR CP to entrust {1} to.",
    "ليس لـ{0} مركز قيادة يُعهد إليه بـ{1}.",
  ],
  "Aucun PC FAR ne conduit {0} : le COIA l'active d'abord.": [
    "No FAR CP leads {0}: the COIA activates one first.",
    "لا يقود {0} أي مركز قيادة: يفعّله COIA أولا.",
  ],
  "Un PC tactique s'installe avec son chef.": [
    "A tactical CP is set up with its commander.",
    "يُنصب مركز القيادة التكتيكي مع قائده.",
  ],
  "Un second PC tactique tient une zone : nommez-la.": [
    "A second tactical CP holds a zone: name it.",
    "المركز التكتيكي الثاني يتولى منطقة: سمّها.",
  ],
  "Un PC tactique tient déjà la zone « {0} ».": [
    "A tactical CP already holds the zone \"{0}\".",
    "يتولى مركز تكتيكي بالفعل المنطقة «{0}».",
  ],
  "Aucun PC tactique n'est installé sur {0} : désignez d'abord son chef.": [
    "No tactical CP is set up on {0}: appoint its chief first.",
    "لا يوجد مركز قيادة تكتيكي في {0}: عيّن رئيسه أولا.",
  ],
  "Un PC tactique tient déjà {0}.": [
    "A tactical CP already holds {0}.",
    "يتولى مركز تكتيكي بالفعل {0}.",
  ],
  "Aucun PC FAR ne conduit {0}.": [
    "No FAR CP leads {0}.",
    "لا يقود {0} أي مركز قيادة.",
  ],
  "La fin de ce PC FAR est déjà proposée : le COIA décide.": [
    "The end of this FAR CP is already proposed: the COIA decides.",
    "اقتُرح إنهاء مركز القيادة هذا بالفعل: القرار لـCOIA.",
  ],
  "Le chef du PC FAR n'a rien proposé : dites pourquoi vous y mettez fin.": [
    "The FAR CP commander has proposed nothing: say why you are ending it.",
    "لم يقترح قائد مركز القيادة شيئا: اذكر سبب إنهائه.",
  ],
  "Ce compte ne tient pas ce poste.": [
    "This account does not hold this post.",
    "هذا الحساب لا يشغل هذا المنصب.",
  ],
  "PC tactique inconnu : {0}": [
    "Unknown tactical CP: {0}",
    "مركز تكتيكي غير معروف: {0}",
  ],
  "Un PC tactique est déjà installé : nommez la zone du second en l'installant.": [
    "A tactical CP is already in place: name the zone of the second when you set it up.",
    "يوجد مركز تكتيكي بالفعل: سمّ منطقة الثاني عند نصبه.",
  ],
  "Ce compte ne tient aucune fonction d'un PC : retirez-le, puis désignez l'autre.": [
    "This account holds no function in a CP: withdraw it, then designate the other.",
    "لا يشغل هذا الحساب أي وظيفة في مركز قيادة: اسحبه ثم عيّن الآخر.",
  ],
  "{0} tient déjà une fonction sur {1}.": [
    "{0} already holds a function on {1}.",
    "يشغل {0} بالفعل وظيفة في {1}.",
  ],
  "La clôture de {0} est déjà proposée.": [
    "The closure of {0} is already proposed.",
    "اقتُرح إغلاق {0} بالفعل.",
  ],
  "Dites où en est le terrain : c'est ce que lira celui qui valide.": [
    "Say where things stand on the ground: the person who validates will read it.",
    "اذكر الوضع في الميدان: سيقرؤه من يصادق على الإغلاق.",
  ],
  "Aucune clôture n'est proposée pour {0}.": [
    "No closure is proposed for {0}.",
    "لم يُقترح أي إغلاق لـ{0}.",
  ],
  "Dites ce qui reste à faire : c'est ce que lira celui qui l'a proposée.": [
    "Say what is left to do: the person who proposed it will read it.",
    "اذكر ما تبقى إنجازه: سيقرؤه من اقترح الإغلاق.",
  ],
  "La clôture de {0} se propose d'abord : PC tactique, PC FAR, PC opérationnel ou Ministère de l'Intérieur.": [
    "The closure of {0} is proposed first: tactical CP, FAR CP, operational CP or Ministry of the Interior.",
    "يُقترح إغلاق {0} أولا: المركز التكتيكي أو مركز القيادة أو مركز القيادة العملياتي أو وزارة الداخلية.",
  ],
  "Celui qui propose la clôture ne la valide pas.": [
    "The person who proposes the closure does not validate it.",
    "من يقترح الإغلاق لا يصادق عليه.",
  ],
  "{0} n'est pas clos.": [
    "{0} is not closed.",
    "{0} غير مغلق.",
  ],
  "{0} est archivé : sortez-le des archives d'abord.": [
    "{0} is archived: take it out of the archives first.",
    "{0} مؤرشف: أخرجه من الأرشيف أولا.",
  ],
  "Dites pourquoi l'incident est rouvert.": [
    "Say why the incident is reopened.",
    "اذكر سبب إعادة فتح الحادث.",
  ],
  "Désignez le chef du PC FAR, ou le PC FAR déjà activé à qui confier l'incident.": [
    "Designate the FAR CP commander, or the active FAR CP that takes the incident.",
    "عيّن قائد مركز القيادة، أو مركز القيادة المفعّل الذي يُعهد إليه بالحادث.",
  ],
  "{0} ne tient aucune fonction d'un PC sur {1} : retirez-le, puis désignez l'autre.": [
    "{0} holds no function in a CP on {1}: withdraw them, then designate the other.",
    "لا يشغل {0} أي وظيفة في مركز قيادة على {1}: اسحبه ثم عيّن الآخر.",
  ],
  "{0} ne relève pas de votre désignation.": [
    "{0} is not yours to designate.",
    "تعيين {0} ليس من اختصاصك.",
  ],
  "{0} : avant de se retirer, le PC FAR ou le PC tactique lève {1}. Personne ne pourrait le faire après eux.": [
    "{0}: before withdrawing, the FAR CP or the tactical CP lifts {1}. Nobody could do it after them.",
    "{0}: قبل الانسحاب، يرفع مركز القيادة أو المركز التكتيكي {1}. لا أحد يمكنه ذلك بعدهما.",
  ],
  "{0} ne se clôt pas encore : {1}. Renvoyez la proposition, ou attendez qu'ils soient pris en charge.": [
    "{0} cannot be closed yet: {1}. Send the proposal back, or wait until they are taken care of.",
    "لا يمكن إغلاق {0} بعد: {1}. أعد الاقتراح أو انتظر التكفل بهم.",
  ],
  "Compte inconnu : {0}": [
    "Unknown account: {0}",
    "حساب غير معروف: {0}",
  ],
  "{0} ne tient pas ce poste.": [
    "{0} does not hold this post.",
    "{0} لا يشغل هذا المنصب.",
  ],
  "{0} est désigné à deux postes.": [
    "{0} is designated for two posts.",
    "عُيّن {0} في منصبين.",
  ],
  "Incident inconnu : {0}": [
    "Unknown incident: {0}",
    "حادث غير معروف: {0}",
  ],
  "Les pertes militaires se comptent du côté militaire.": [
    "Military losses are counted on the military side.",
    "تُحصى الخسائر العسكرية من الجانب العسكري.",
  ],
  "Victime introuvable : {0}": [
    "Casualty not found: {0}",
    "الضحية غير موجودة: {0}",
  ],
  "Site mortuaire introuvable : {0}": [
    "Mortuary site not found: {0}",
    "الموقع الجنائزي غير موجود: {0}",
  ],
  "L'opération {0} est close ou archivée : on n'y déploie plus de poste.": [
    "Operation {0} is closed or archived: no post can be deployed on it any more.",
    "العملية {0} مغلقة أو مؤرشفة: لم يعد يُنشر فيها أي منصب.",
  ],
  "{0} n'occupe pas un poste déployable. Le PC opérationnel suit toute sa région, et les responsables d'hôpital, d'unité et de morgue servent plusieurs opérations à la fois : les cantonner à une seule les priverait des autres.": [
    "{0} does not hold a post that can be deployed. The operational CP follows its whole region, and the people in charge of hospitals, units and morgues serve several operations at once: tying them to one would take them away from the others.",
    "لا يشغل {0} منصبا قابلا للنشر. يتابع مركز القيادة العملياتي جهته كلها، ويخدم مسؤولو المستشفيات والوحدات والمشارح عدة عمليات في آن واحد: حصرهم في واحدة يحرم الأخريات منهم.",
  ],
  "{0} n'est pas déployé sur {1}.": [
    "{0} is not deployed on {1}.",
    "{0} غير منشور في {1}.",
  ],
  "{0} ne relève pas de votre désignation : le COIA compose le PC FAR et installe le PC tactique, le chef du PC FAR en installe un par zone, le chef du PC tactique complète ses équipes.": [
    "{0} is not yours to designate: the COIA forms the FAR CP and sets up the tactical CP, the FAR CP commander sets up one per zone, the tactical CP commander completes their teams.",
    "تعيين {0} ليس من اختصاصك: يشكّل COIA مركز القيادة وينصب المركز التكتيكي، وينصب قائد مركز القيادة مركزا لكل منطقة، ويكمّل قائد المركز التكتيكي فرقه.",
  ],
  "{0} est une morgue fixe : elle revient à un Responsable Morgue.": [
    "{0} is a fixed morgue: it goes to a Morgue Manager.",
    "{0} مشرحة ثابتة: تعود إلى مسؤول مشرحة.",
  ],
  "{0} est une morgue mobile : elle revient à un Responsable Morgue mobile.": [
    "{0} is a mobile morgue: it goes to a Mobile Morgue Manager.",
    "{0} مشرحة متنقلة: تعود إلى مسؤول مشرحة متنقلة.",
  ],
  "Le type et la capacité de cet abri suivent son plan composé : modifiez le plan, ou retirez-le d'abord.": [
    "The type and capacity of this shelter follow its site plan: change the plan, or remove it first.",
    "نوع هذا الملجأ وسعته يتبعان مخططه: عدّل المخطط أو احذفه أولا.",
  ],
  "Ce plan a été changé entre-temps par {0}. Rouvrez-le pour repartir de sa version.": [
    "This plan was changed in the meantime by {0}. Open it again to start from their version.",
    "غيّر {0} هذا المخطط في هذه الأثناء. أعد فتحه للانطلاق من نسخته.",
  ],
  "Ce plan a été retiré entre-temps par un autre compte.": [
    "This plan was removed in the meantime by another account.",
    "حذف حساب آخر هذا المخطط في هذه الأثناء.",
  ],
  "{0} personnes sont hébergées ici : ce plan n'offre que {1} places.": [
    "{0} people are housed here: this plan offers only {1} places.",
    "يأوي هنا {0} شخصا: لا يوفر هذا المخطط سوى {1} مكانا.",
  ],
  "{0} personnes sont inscrites par famille dans cet abri. Enregistrez d'abord le départ de celles qui sont parties.": [
    "{0} people are registered by family in this shelter. Record first the departure of those who have left.",
    "{0} شخصا مسجلون حسب الأسر في هذا الملجأ. سجّل أولا مغادرة من رحلوا.",
  ],
  "{0} personnes sont inscrites par famille dans cet abri : sa capacité ne peut pas être plus basse.": [
    "{0} people are registered by family in this shelter: its capacity cannot be lower.",
    "{0} شخصا مسجلون حسب الأسر في هذا الملجأ: لا يمكن أن تقل سعته عن ذلك.",
  ],
  "{0} est déjà affecté à une morgue ({1}).": [
    "{0} is already assigned to a morgue ({1}).",
    "{0} مسند بالفعل إلى مشرحة ({1}).",
  ],
  "Référence {0} déjà attribuée.": [
    "Reference {0} is already in use.",
    "المرجع {0} مستعمل من قبل.",
  ],
  "Site de destination introuvable.": [
    "Destination site not found.",
    "موقع الوجهة غير موجود.",
  ],
  "{0} est affecté à une morgue : sa nature ne change plus.": [
    "{0} is assigned to a morgue: its category no longer changes.",
    "{0} مسند إلى مشرحة: لا تتغير فئته بعد الآن.",
  ],
  "{0} est affecté à une morgue : le dossier existe là-bas, la victime ne s'efface plus.": [
    "{0} is assigned to a morgue: the file exists there, the casualty can no longer be erased.",
    "{0} مسند إلى مشرحة: الملف موجود هناك ولا يمكن محو الضحية.",
  ],
  "{0} n'est pas un décédé.": [
    "{0} is not deceased.",
    "{0} ليس متوفى.",
  ],
  "Site mortuaire introuvable : {0}.": [
    "Mortuary site not found: {0}.",
    "الموقع الجنائزي غير موجود: {0}.",
  ],
  "Établissement introuvable : {0}.": [
    "Facility not found: {0}.",
    "المؤسسة غير موجودة: {0}.",
  ],
  "Seule une morgue mobile se replie.": [
    "Only a mobile morgue can be stood down.",
    "لا تُطوى إلا المشرحة المتنقلة.",
  ],
  "{0} corps encore présents : transférez-les avant de replier l'unité.": [
    "Bodies still present: {0}. Transfer them before standing the unit down.",
    "جثامين ما زالت موجودة: {0}. انقلها قبل طي الوحدة.",
  ],
  "Dossier {0} clos (corps restitué) : il n'est plus modifiable.": [
    "File {0} closed (body returned): it can no longer be changed.",
    "الملف {0} مغلق (سُلّم الجثمان): لا يمكن تعديله.",
  ],
  "Transition interdite : « {0} » → « {1} ».": [
    "Step not allowed: \"{0}\" → \"{1}\".",
    "انتقال غير مسموح: «{0}» ← «{1}».",
  ],
  "Une morgue mobile reçoit, prélève et transfère : l'identité s'établit et le corps se remet dans une morgue fixe.": [
    "A mobile morgue receives, takes samples and transfers: identity is established and the body returned in a fixed morgue.",
    "تستقبل المشرحة المتنقلة وتأخذ العينات وتنقل: تُثبت الهوية ويُسلّم الجثمان في مشرحة ثابتة.",
  ],
  "Passage à « identifié » impossible : l'identité confirmée est obligatoire.": [
    "Cannot move to \"identified\": the confirmed identity is required.",
    "لا يمكن الانتقال إلى «محدد الهوية»: الهوية المؤكدة إلزامية.",
  ],
  "Identité non signée : indiquez l'autorité qui l'a signée, le procureur ou la police technique.": [
    "Identity not signed: name the authority that signed it, the prosecutor or the forensic police.",
    "الهوية غير موقعة: اذكر السلطة التي وقعتها، وكيل الملك أو الشرطة التقنية.",
  ],
  "Restitution impossible : indiquez à qui le corps est remis.": [
    "Cannot return the body: say to whom it is handed over.",
    "لا يمكن تسليم الجثمان: اذكر من يتسلمه.",
  ],
  "Aucune prévision pour le point {0}.": [
    "No forecast for point {0}.",
    "لا توقعات للنقطة {0}.",
  ],
  "Aucune prévision pour la jauge {0}.": [
    "No forecast for gauge {0}.",
    "لا توقعات للمقياس {0}.",
  ],
  "Aucune carte d'inondation sans Google Flood Hub.": [
    "No flood map without Google Flood Hub.",
    "لا خريطة للفيضان دون Google Flood Hub.",
  ],
  "Polygone inconnu : {0}": [
    "Unknown polygon: {0}",
    "مضلع غير معروف: {0}",
  ],
  "Le COIA compose le PC FAR : demandez-lui le dispositif.": [
    "The COIA forms the FAR CP: ask it for the military command.",
    "COIA يشكّل مركز القيادة: اطلب منه الجهاز العسكري.",
  ],
  "Le COIA met fin à un PC FAR.": [
    "The COIA ends a FAR CP.",
    "COIA ينهي مركز القيادة.",
  ],
  "lat/lon requis": [
    "lat/lon required",
    "lat/lon إلزاميان",
  ],
  "Établissement introuvable : {0}": [
    "Facility not found: {0}",
    "المؤسسة غير موجودة: {0}",
  ],
  "Service introuvable dans {0} : {1}": [
    "Ward not found in {0}: {1}",
    "المصلحة غير موجودة في {0}: {1}",
  ],
  "La relance revient à ceux qui conduisent.": [
    "Reminders are for those who lead.",
    "التذكير من اختصاص من يقود.",
  ],
  "Entité inconnue : {0}": [
    "Unknown entity: {0}",
    "كيان غير معروف: {0}",
  ],
  "{0} n'est pas en retard de compte rendu.": [
    "{0} is not late on its report.",
    "{0} غير متأخر في تقريره.",
  ],
  "Un responsable rend compte de l'entité qui lui est affectée, et d'elle seule.": [
    "A person in charge reports on the entity assigned to them, and on that one only.",
    "يقدم المسؤول تقريرا عن الكيان المسند إليه وحده.",
  ],
  "Type d'incident inconnu : {0}": [
    "Unknown incident type: {0}",
    "نوع حادث غير معروف: {0}",
  ],
  "Un incident se déclare ouvert : sa clôture se propose et se valide.": [
    "An incident is declared open: its closure is proposed, then validated.",
    "يُصرَّح بالحادث مفتوحا: إغلاقه يُقترح ثم يُصادق عليه.",
  ],
  "Ouvrir une mission revient au COIA.": [
    "Opening a mission is for the COIA.",
    "فتح مهمة من اختصاص COIA.",
  ],
  "Permission requise : incidents:archive": [
    "Permission required: incidents:archive",
    "الصلاحية المطلوبة: incidents:archive",
  ],
  "Sous-type inconnu : {0}": [
    "Unknown subtype: {0}",
    "نوع فرعي غير معروف: {0}",
  ],
  "Sous-incident inconnu : {0}": [
    "Unknown sub-incident: {0}",
    "حادث فرعي غير معروف: {0}",
  ],
  "Moyen inconnu : {0}": [
    "Unknown means: {0}",
    "وسيلة غير معروفة: {0}",
  ],
  "Ce moyen est civil : les comptes civils le voient déjà.": [
    "This is a civil means: civil accounts already see it.",
    "هذه وسيلة مدنية: الحسابات المدنية تراها بالفعل.",
  ],
  "Nature de moyen inconnue : {0}": [
    "Unknown kind of means: {0}",
    "نوع وسيلة غير معروف: {0}",
  ],
  "Votre poste tient la région {0} : un incident en {1} relève du sien.": [
    "Your post holds the region {0}: an incident in {1} belongs to its own.",
    "منصبك يتولى جهة {0}: حادث في {1} يعود إلى جهته.",
  ],
  "Aucune région n'est affectée à ce compte : contactez l'administrateur.": [
    "No region is assigned to this account: contact the administrator.",
    "لا جهة مسندة إلى هذا الحساب: اتصل بالمدير.",
  ],
  "Un incident s'archive une fois clos.": [
    "An incident is archived once closed.",
    "يُؤرشف الحادث بعد إغلاقه.",
  ],
  "Un incident ne se clôt pas en modifiant sa fiche : la clôture se propose, puis une autre personne la valide.": [
    "An incident is not closed by editing its record: the closure is proposed, then someone else validates it.",
    "لا يُغلق الحادث بتعديل بطاقته: يُقترح الإغلاق ثم يصادق عليه شخص آخر.",
  ],
  "Un incident clos se rouvre avec un motif, par ceux qui valident la clôture.": [
    "A closed incident is reopened with a reason, by those who validate closure.",
    "يُعاد فتح الحادث المغلق مع ذكر السبب، من طرف من يصادقون على الإغلاق.",
  ],
  "{0} est clos : rouvrez l'incident pour y détailler une suite.": [
    "{0} is closed: reopen the incident to detail what follows.",
    "{0} مغلق: أعد فتح الحادث لتفصيل تتمته.",
  ],
  "{0} s'archive quand plus rien ne sert pour lui. Il reste : {1}{2}.": [
    "{0} is archived when nothing serves it any more. Still there: {1}{2}.",
    "يُؤرشف {0} حين لا يبقى ما يخدمه. ما زال: {1}{2}.",
  ],
  "Cette fiche porte un nom que votre fonction ne lit pas : demandez la correction à ceux qui le lisent.": [
    "This record carries a name your function does not read: ask those who read it for the correction.",
    "تحمل هذه البطاقة اسما لا تقرؤه وظيفتك: اطلب التصحيح ممن يقرؤه.",
  ],
  "Le partage d'un moyen militaire revient au COIA et au PC FAR.": [
    "Sharing a military means is for the COIA and the FAR CP.",
    "مشاركة وسيلة عسكرية من اختصاص COIA ومركز القيادة.",
  ],
  "Poste inconnu : {0}": [
    "Unknown post: {0}",
    "منصب غير معروف: {0}",
  ],
  "{0} introuvable : {1}": [
    "{0} not found: {1}",
    "{0} غير موجود: {1}",
  ],
  "Retrait impossible : {0}.": [
    "Cannot remove: {0}.",
    "تعذرت الإزالة: {0}.",
  ],
  "Retirer revient au responsable de l'entité ou à l'Administration.": [
    "Removing is for the person in charge of the entity or the Administration.",
    "الإزالة من اختصاص مسؤول الكيان أو الإدارة.",
  ],
  "Unité introuvable : {0}": [
    "Unit not found: {0}",
    "الوحدة غير موجودة: {0}",
  ],
  "Abri introuvable : {0}": [
    "Shelter not found: {0}",
    "الملجأ غير موجود: {0}",
  ],
  "Article introuvable dans le parc {0} : {1}": [
    "Item not found in park {0}: {1}",
    "المادة غير موجودة في المستودع {0}: {1}",
  ],
  "Ce dossier porte un nom que votre fonction ne lit pas : le responsable du site le tient.": [
    "This file carries a name your function does not read: the person in charge of the site keeps it.",
    "يحمل هذا الملف اسما لا تقرؤه وظيفتك: مسؤول الموقع هو من يمسكه.",
  ],
  "Le responsable de la morgue valide l'identité et remet le corps : complétez le dossier, il le signera.": [
    "The Morgue Manager validates the identity and hands over the body: complete the file, they will sign it.",
    "مسؤول المشرحة يصادق على الهوية ويسلم الجثمان: أكمل الملف وسيوقعه.",
  ],
  "Mot de passe incorrect : la modification du dossier n'est pas signée.": [
    "Wrong password: the change to the file is not signed.",
    "كلمة السر خاطئة: تعديل الملف غير موقع.",
  ],
  "Dossier introuvable dans {0} : {1}": [
    "File not found in {0}: {1}",
    "الملف غير موجود في {0}: {1}",
  ],
  "Aucun établissement n'est affecté à ce compte : contactez l'administrateur.": [
    "No facility is assigned to this account: contact the administrator.",
    "لا مؤسسة مسندة إلى هذا الحساب: اتصل بالمدير.",
  ],
  "Replier une morgue mobile revient à ceux qui la déploient et à son responsable.": [
    "Standing down a mobile morgue is for those who deploy it and the person in charge of it.",
    "طي المشرحة المتنقلة من اختصاص من ينشرها ومسؤولها.",
  ],
  "Type déjà enregistré : {0}": [
    "Type already registered: {0}",
    "النوع مسجل من قبل: {0}",
  ],
  "Responsable : aucun compte actif ne porte le matricule {0}.": [
    "Person in charge: no active account has the username {0}.",
    "المسؤول: لا حساب نشطا يحمل اسم المستخدم {0}.",
  ],
  "Introuvable : {0}": [
    "Not found: {0}",
    "غير موجود: {0}",
  ],
  "Cet hôpital de campagne est tenu par son responsable : il déclare lui-même ses lits, son personnel et ses véhicules.": [
    "This field hospital is held by the person in charge of it: they declare its beds, staff and vehicles themselves.",
    "هذا المستشفى الميداني يتولاه مسؤوله: هو من يصرح بأسرته وموظفيه ومركباته.",
  ],
  "Un responsable tient l'entité qu'on lui a confiée. En ouvrir une autre revient aux cellules logistiques ou à l'Administration.": [
    "A person in charge holds the entity entrusted to them. Opening another is for the logistics cells or the Administration.",
    "يتولى المسؤول الكيان المعهود إليه به. فتح كيان آخر من اختصاص خلايا اللوجستيك أو الإدارة.",
  ],
  "Passer un moyen du côté militaire au côté civil, ou l'inverse, revient à l'Administration.": [
    "Moving a means from the military side to the civil side, or back, is for the Administration.",
    "نقل وسيلة من الجانب العسكري إلى المدني أو العكس من اختصاص الإدارة.",
  ],
  "Dossier {0} : aucun transfert en attente de réception.": [
    "File {0}: no transfer is waiting to be received.",
    "الملف {0}: لا نقل في انتظار الاستلام.",
  ],
  "Le site de destination est celui d'origine.": [
    "The destination site is the same as the origin.",
    "موقع الوجهة هو نفسه موقع الانطلاق.",
  ],
  "Site {0} fermé : il ne reçoit pas.": [
    "Site {0} is closed: it does not receive.",
    "الموقع {0} مغلق: لا يستقبل.",
  ],
  "Dossier {0} clos (corps restitué) : il ne se transfère plus.": [
    "File {0} closed (body returned): it can no longer be transferred.",
    "الملف {0} مغلق (سُلّم الجثمان): لا يُنقل بعد الآن.",
  ],
  "Dossier {0} : confirmez d'abord la réception avant un nouveau transfert.": [
    "File {0}: confirm reception first, before a new transfer.",
    "الملف {0}: أكد الاستلام أولا قبل نقل جديد.",
  ],
  "Site {0} plein ({1} emplacements) : déployez une morgue mobile ou transférez.": [
    "Site {0} is full ({1} places): deploy a mobile morgue or transfer.",
    "الموقع {0} ممتلئ ({1} مكانا): انشر مشرحة متنقلة أو انقل.",
  ],
  "Un poste d'abri désigne un abri existant.": [
    "A shelter post points to an existing shelter.",
    "منصب الملجأ يشير إلى ملجأ موجود.",
  ],
  "Un poste de parc désigne l'unité détentrice du parc.": [
    "A park post points to the unit that holds the park.",
    "منصب المستودع يشير إلى الوحدة التي تتولاه.",
  ],
  "Abri inconnu : {0}": [
    "Unknown shelter: {0}",
    "ملجأ غير معروف: {0}",
  ],
  "Unité inconnue : {0}": [
    "Unknown unit: {0}",
    "وحدة غير معروفة: {0}",
  ],
  "Cet {0} est déjà posé sur {1} : retirez ce poste d'abord.": [
    "This {0} is already placed on {1}: remove that post first.",
    "هذا الموقع ({0}) موضوع بالفعل على {1}: أزل ذلك المنصب أولا.",
  ],
  "Un poste {0} désigne le compte qui le tient : choisissez-le dans la liste.": [
    "A post \"{0}\" names the account that holds it: choose it from the list.",
    "منصب «{0}» يحدد الحساب الذي يشغله: اختره من القائمة.",
  ],
  "{0} n'est pas un compte {1}.": [
    "{0} is not an account of type \"{1}\".",
    "{0} ليس حسابا من نوع «{1}».",
  ],
  "{0} est déjà posé sur {1} : retirez ce poste d'abord.": [
    "{0} is already placed on {1}: remove that post first.",
    "{0} موضوع بالفعل على {1}: أزل ذلك المنصب أولا.",
  ],
  "{0} vient d'être relancé par {1}. Laissez-lui le temps de répondre.": [
    "{0} has just been reminded by {1}. Give them time to answer.",
    "ذكّر {1} للتو {0}. امنحه وقتا للجواب.",
  ],
  "Le terrain doit mesurer entre {0} et {1} m de côté.": [
    "The site must measure between {0} and {1} m per side.",
    "يجب أن يتراوح طول ضلع الأرض بين {0} و{1} م.",
  ],
  "Le portail doit se trouver sur le côté sud du terrain.": [
    "The gate must be on the south side of the site.",
    "يجب أن تكون البوابة في الجانب الجنوبي من الأرض.",
  ],
  "Un plan compte {0} composants au plus.": [
    "A plan holds {0} components at most.",
    "يضم المخطط {0} مكونا على الأكثر.",
  ],
  "Le composant {0} figure deux fois dans le plan.": [
    "Component {0} appears twice in the plan.",
    "يظهر المكون {0} مرتين في المخطط.",
  ],
  "Composant inconnu : {0}.": [
    "Unknown component: {0}.",
    "مكون غير معروف: {0}.",
  ],
  "Le composant {0} est hors du terrain.": [
    "Component {0} is outside the site.",
    "المكون {0} خارج الأرض.",
  ],
  "Le composant {0} se tourne par pas de 15 degrés.": [
    "Component {0} turns in steps of 15 degrees.",
    "يدور المكون {0} بخطوات من 15 درجة.",
  ],
  "Le composant {0} a un réglage hors limites : {1} à {2}.": [
    "Component {0} has a setting out of bounds: {1} to {2}.",
    "للمكون {0} إعداد خارج الحدود: من {1} إلى {2}.",
  ],
  "Un réservoir contient {0} m³.": [
    "A tank holds {0} m³.",
    "يسع الخزان {0} م³.",
  ],
  "Un point d'eau a au moins un réservoir ou un robinet.": [
    "A water point has at least one tank or one tap.",
    "لنقطة الماء خزان أو صنبور على الأقل.",
  ],
  "Le plan n'offre aucune place : posez au moins une tente ou un bâtiment.": [
    "The plan offers no place: put at least one tent or building.",
    "لا يوفر المخطط أي مكان: ضع خيمة أو بناية على الأقل.",
  ],
  "Un plan compte {0} tentes au plus.": [
    "A plan holds {0} tents at most.",
    "يضم المخطط {0} خيمة على الأكثر.",
  ],
  "Un plan offre {0} places au plus.": [
    "A plan offers {0} places at most.",
    "يوفر المخطط {0} مكانا على الأكثر.",
  ],
  "Un camp de tentes exige un nombre de tentes (au moins une).": [
    "A tent camp needs a number of tents (at least one).",
    "يتطلب مخيم الخيام عدد الخيام (واحدة على الأقل).",
  ],
  "La capacité par tente doit être d'au moins une personne.": [
    "The capacity per tent must be at least one person.",
    "يجب أن تسع كل خيمة شخصا واحدا على الأقل.",
  ],
  "Un abri en dur exige la nature du bâtiment (dédié, école, collège, lycée, autre).": [
    "A shelter in a building needs the kind of building (dedicated, primary school, middle school, high school, other).",
    "يتطلب الملجأ المبني نوع البناية (مخصصة، مدرسة، إعدادية، ثانوية، أخرى).",
  ],
  "Un abri en dur exige une capacité d'accueil (au moins une personne).": [
    "A shelter in a building needs a capacity (at least one person).",
    "يتطلب الملجأ المبني سعة استقبال (شخص واحد على الأقل).",
  ],
  "Un abri hybride exige la nature du bâtiment (dédié, école, collège, lycée, autre).": [
    "A hybrid shelter needs the kind of building (dedicated, primary school, middle school, high school, other).",
    "يتطلب الملجأ المختلط نوع البناية (مخصصة، مدرسة، إعدادية، ثانوية، أخرى).",
  ],
  "Un abri hybride exige les places du bâtiment (au moins une personne).": [
    "A hybrid shelter needs the places of the building (at least one person).",
    "يتطلب الملجأ المختلط عدد أماكن البناية (شخص واحد على الأقل).",
  ],
  "Type d'abri inconnu : tentes, en dur ou hybride.": [
    "Unknown shelter type: tents, building or hybrid.",
    "نوع ملجأ غير معروف: خيام أو مبني أو مختلط.",
  ],
  "La Place d'Armes affecte les unités de sa région : pour celle-ci, adressez-vous au COIA ou au PC FAR.": [
    "The Place d'Armes assigns the units of its region: for this one, ask the COIA or the FAR CP.",
    "تعيّن الحامية العسكرية وحدات جهتها: لهذه الوحدة، اتصل بـCOIA أو مركز القيادة.",
  ],
};
