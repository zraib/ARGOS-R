// IRIS — réponses du serveur, en anglais et en arabe : messagerie, message Flash, salles vocales, communiqués, pièces jointes.
// La clé est la phrase française telle que le code l'écrit ; `{0}`, `{1}`… tiennent la place de ce qui varie.
import type { Catalogue } from "@/common/i18n/translate";

export const COMMUNICATION: Catalogue = {
  "Ce message n'est pas un Flash.": [
    "This message is not a Flash.",
    "هذه الرسالة ليست رسالة Flash.",
  ],
  "Le PC FAR et le COIA partagent un message avec les collaborateurs civils ; l'auteur aussi, pour le sien.": [
    "The FAR CP and the COIA share a message with the civil collaborators; so does its author, for their own.",
    "يشارك مركز القيادة وCOIA الرسالة مع المتعاونين المدنيين، وكذلك كاتبها بالنسبة لرسالته.",
  ],
  "Ce message ne se partage pas.": [
    "This message cannot be shared.",
    "لا يمكن مشاركة هذه الرسالة.",
  ],
  "On ne partage que ses propres messages.": [
    "You can only share your own messages.",
    "لا يمكنك مشاركة إلا رسائلك.",
  ],
  "Compte introuvable : {0}": [
    "Account not found: {0}",
    "الحساب غير موجود: {0}",
  ],
  "Canal introuvable.": [
    "Channel not found.",
    "القناة غير موجودة.",
  ],
  "Seul un canal privé se compose : on entre dans les autres par sa fonction.": [
    "Only a private channel has a member list: the others open by function.",
    "القناة الخاصة وحدها لها قائمة أعضاء: القنوات الأخرى تُفتح حسب الوظيفة.",
  ],
  "{0} est un collaborateur civil : ouvrez le canal aux civils pour l'inviter.": [
    "{0} is a civil collaborator: open the channel to civilians to invite them.",
    "{0} متعاون مدني: افتح القناة للمدنيين لدعوته.",
  ],
  "{0} est militaire : ouvrez le canal aux militaires pour l'inviter.": [
    "{0} is military: open the channel to the military to invite them.",
    "{0} عسكري: افتح القناة للعسكريين لدعوته.",
  ],
  "Vous lisez cet échange sans y participer.": [
    "You read this exchange without taking part in it.",
    "تقرأ هذا التبادل دون المشاركة فيه.",
  ],
  "Ce canal est fermé : il se lit, on n'y écrit plus.": [
    "This channel is closed: it can be read, no longer written to.",
    "هذه القناة مغلقة: تُقرأ ولا يُكتب فيها.",
  ],
  "Fichier introuvable : versez-le d'abord.": [
    "File not found: upload it first.",
    "الملف غير موجود: ارفعه أولا.",
  ],
  "Écrivez un message, ou joignez un fichier.": [
    "Write a message, or attach a file.",
    "اكتب رسالة أو أرفق ملفا.",
  ],
  "Un message compte {0} caractères au plus.": [
    "A message holds {0} characters at most.",
    "لا تتجاوز الرسالة {0} حرفا.",
  ],
  "Message introuvable.": [
    "Message not found.",
    "الرسالة غير موجودة.",
  ],
  "On ne supprime que ses propres messages.": [
    "You can only delete your own messages.",
    "لا يمكنك حذف إلا رسائلك.",
  ],
  "Ce message est déjà supprimé.": [
    "This message is already deleted.",
    "هذه الرسالة محذوفة من قبل.",
  ],
  "Une conversation directe se tient à deux.": [
    "A direct conversation is between two people.",
    "المحادثة المباشرة تكون بين شخصين.",
  ],
  "Donnez un nom au canal.": [
    "Give the channel a name.",
    "أعط القناة اسما.",
  ],
  "Le nom d'un canal compte {0} caractères au plus.": [
    "A channel name holds {0} characters at most.",
    "لا يتجاوز اسم القناة {0} حرفا.",
  ],
  "Seul celui qui tient le canal peut faire ce geste.": [
    "Only the person who runs the channel can do this.",
    "وحده من يدير القناة يمكنه القيام بذلك.",
  ],
  "Ce canal est fermé.": [
    "This channel is closed.",
    "هذه القناة مغلقة.",
  ],
  "Un canal privé réunit {0} comptes au plus.": [
    "A private channel holds {0} accounts at most.",
    "تضم القناة الخاصة {0} حسابا على الأكثر.",
  ],
  "Invitez au moins une personne.": [
    "Invite at least one person.",
    "ادع شخصا واحدا على الأقل.",
  ],
  "Cette invitation n'est plus ouverte.": [
    "This invitation is no longer open.",
    "لم تعد هذه الدعوة مفتوحة.",
  ],
  "Pour partir, quittez le canal.": [
    "To leave, quit the channel.",
    "للمغادرة، اخرج من القناة.",
  ],
  "Ce compte n'est pas dans le canal.": [
    "This account is not in the channel.",
    "هذا الحساب ليس في القناة.",
  ],
  "Écrivez le message Flash.": [
    "Write the Flash message.",
    "اكتب رسالة Flash.",
  ],
  "Un message Flash compte {0} caractères au plus.": [
    "A Flash message holds {0} characters at most.",
    "لا تتجاوز رسالة Flash {0} حرفا.",
  ],
  "Personne d'autre n'est dans ce canal : le message Flash n'aurait pas de destinataire.": [
    "Nobody else is in this channel: the Flash message would reach no one.",
    "لا أحد غيرك في هذه القناة: لن تصل رسالة Flash إلى أحد.",
  ],
  "Ce message n'attend pas votre accusé.": [
    "This message is not waiting for your receipt.",
    "هذه الرسالة لا تنتظر إشعارك بالاستلام.",
  ],
  "Ce message a été supprimé par son auteur.": [
    "This message was deleted by its author.",
    "حذف الكاتب هذه الرسالة.",
  ],
  "Fichier introuvable.": [
    "File not found.",
    "الملف غير موجود.",
  ],
  "Fichier vide.": [
    "Empty file.",
    "ملف فارغ.",
  ],
  "Fichier trop volumineux : {0} Mo, maximum 40 Mo.": [
    "File too large: {0} MB, maximum 40 MB.",
    "الملف كبير جدا: {0} ميغابايت، الحد الأقصى 40 ميغابايت.",
  ],
  "Type de fichier non autorisé : {0}": [
    "File type not allowed: {0}",
    "نوع ملف غير مسموح: {0}",
  ],
  "Le contenu du fichier ne correspond pas au type déclaré.": [
    "The content of the file does not match its declared type.",
    "محتوى الملف لا يطابق النوع المعلن.",
  ],
  "Pièce jointe inconnue : {0}": [
    "Unknown attachment: {0}",
    "مرفق غير معروف: {0}",
  ],
  "Le fichier n'est plus disponible sur ce poste.": [
    "The file is no longer available on this station.",
    "لم يعد الملف متاحا على هذه المحطة.",
  ],
  "La Cellule communication de la région rédige les communiqués.": [
    "The Communication cell of the region writes the press releases.",
    "تحرر خلية التواصل بالجهة البيانات.",
  ],
  "La Cellule communication de la région envoie les communiqués.": [
    "The Communication cell of the region sends the press releases.",
    "ترسل خلية التواصل بالجهة البيانات.",
  ],
  "La Cellule communication de la région reprend ses communiqués.": [
    "The Communication cell of the region takes back its press releases.",
    "تستعيد خلية التواصل بالجهة بياناتها.",
  ],
  "La Cellule communication de la région diffuse les communiqués.": [
    "The Communication cell of the region issues the press releases.",
    "تنشر خلية التواصل بالجهة البيانات.",
  ],
  "La Cellule communication de la région abandonne ses brouillons.": [
    "The Communication cell of the region drops its drafts.",
    "تتخلى خلية التواصل بالجهة عن مسوداتها.",
  ],
  "La Cellule communication de la région rédige les rectificatifs.": [
    "The Communication cell of the region writes the corrections.",
    "تحرر خلية التواصل بالجهة التصحيحات.",
  ],
  "Le PC FAR de l'opération vérifie les communiqués qui touchent aux militaires ; le COIA, tant qu'aucun PC FAR n'est en place.": [
    "The FAR CP of the operation checks the press releases that touch on the military; the COIA does so as long as no FAR CP is in place.",
    "يراجع مركز قيادة العملية البيانات التي تمس العسكريين؛ ويراجعها COIA ما لم يُنصب مركز قيادة.",
  ],
  "Le Wali de la région approuve les communiqués.": [
    "The Wali of the region approves the press releases.",
    "يصادق والي الجهة على البيانات.",
  ],
  "Ceux qui vérifient et le Wali renvoient un communiqué.": [
    "Those who check and the Wali send a press release back.",
    "يعيد البيانَ من يراجعه والوالي.",
  ],
  "{0} est archivé : on n'y rédige plus de communiqué.": [
    "{0} is archived: no press release is written for it any more.",
    "{0} مؤرشف: لا يُحرَّر له بيان بعد الآن.",
  ],
  "Les autorités civiles liront ce motif, et il nomme « {0} ». Dites « une unité militaire ».": [
    "The civil authorities will read this reason, and it names \"{0}\". Say \"a military unit\".",
    "ستقرأ السلطات المدنية هذا السبب، وهو يذكر «{0}». اكتب «وحدة عسكرية».",
  ],
  "Communiqué {0} introuvable.": [
    "Press release {0} not found.",
    "البيان {0} غير موجود.",
  ],
  "Donnez un titre au communiqué.": [
    "Give the press release a title.",
    "أعط البيان عنوانا.",
  ],
  "Écrivez le texte du communiqué.": [
    "Write the text of the press release.",
    "اكتب نص البيان.",
  ],
  "Un rectificatif corrige un communiqué diffusé, sur la même opération.": [
    "A correction corrects an issued press release, on the same operation.",
    "يصحح التصحيح بيانا منشورا حول العملية نفسها.",
  ],
  "Ce communiqué est parti : reprenez-le avant de le modifier.": [
    "This press release has been sent: take it back before changing it.",
    "أُرسل هذا البيان: استعده قبل تعديله.",
  ],
  "Ce communiqué est déjà parti.": [
    "This press release has already been sent.",
    "أُرسل هذا البيان من قبل.",
  ],
  "Le texte a changé depuis que vous l'avez ouvert : relisez-le.": [
    "The text has changed since you opened it: read it again.",
    "تغير النص منذ فتحته: أعد قراءته.",
  ],
  "Ce communiqué n'est plus à vérifier.": [
    "This press release no longer needs checking.",
    "لم يعد هذا البيان في انتظار المراجعة.",
  ],
  "Ce communiqué n'attend plus d'approbation.": [
    "This press release is no longer waiting for approval.",
    "لم يعد هذا البيان في انتظار المصادقة.",
  ],
  "Ce communiqué ne peut plus être renvoyé.": [
    "This press release can no longer be sent back.",
    "لم يعد بالإمكان إعادة هذا البيان.",
  ],
  "Dites ce qu'il faut changer.": [
    "Say what needs changing.",
    "اذكر ما يجب تغييره.",
  ],
  "Ce communiqué ne peut plus être repris.": [
    "This press release can no longer be taken back.",
    "لم يعد بالإمكان استعادة هذا البيان.",
  ],
  "Seul un communiqué approuvé par le Wali se diffuse.": [
    "Only a press release approved by the Wali is issued.",
    "لا يُنشر إلا بيان صادق عليه الوالي.",
  ],
  "Dites par où le communiqué est sorti.": [
    "Say through which channel the press release went out.",
    "اذكر عبر أي قناة صدر البيان.",
  ],
  "Reprenez ce communiqué avant de l'abandonner.": [
    "Take this press release back before dropping it.",
    "استعد هذا البيان قبل التخلي عنه.",
  ],
  "Le communiqué n'en est plus là, ou son texte a changé.": [
    "The press release has moved on, or its text has changed.",
    "تجاوز البيان تلك المرحلة، أو تغير نصه.",
  ],
  "Ce geste revient à un autre poste du circuit.": [
    "This step is for another post of the circuit.",
    "هذه الخطوة من اختصاص منصب آخر في المسار.",
  ],
  "Identifiant de session illisible.": [
    "Unreadable session identifier.",
    "معرّف الجلسة غير مقروء.",
  ],
  "Vous lisez ce canal sans y participer : on n'y parle pas non plus.": [
    "You read this channel without taking part: you do not speak in it either.",
    "تقرأ هذه القناة دون مشاركة: ولا تتحدث فيها أيضا.",
  ],
  "La salle est pleine : {0} participants au plus.": [
    "The room is full: {0} participants at most.",
    "القاعة ممتلئة: {0} مشاركا على الأكثر.",
  ],
  "Vous n'êtes pas dans cette salle vocale.": [
    "You are not in this voice room.",
    "لست في هذه القاعة الصوتية.",
  ],
  "Un participant ne se met pas en relation avec lui-même.": [
    "A participant does not connect to themselves.",
    "لا يتصل المشارك بنفسه.",
  ],
  "Ce participant n'est plus dans la salle.": [
    "This participant is no longer in the room.",
    "لم يعد هذا المشارك في القاعة.",
  ],
  "Un message porte une description ou un candidat, l'un des deux.": [
    "A message carries a description or a candidate, one of the two.",
    "تحمل الرسالة وصفا أو مرشحا، أحدهما فقط.",
  ],
  "Description : offre ou réponse.": [
    "Description: offer or answer.",
    "الوصف: عرض أو جواب.",
  ],
  "Description de session illisible.": [
    "Unreadable session description.",
    "وصف الجلسة غير مقروء.",
  ],
  "Candidat réseau illisible.": [
    "Unreadable network candidate.",
    "مرشح الشبكة غير مقروء.",
  ],
};
