// IRIS — réponses du serveur, en anglais et en arabe : comptes, connexion, rôles et affectations.
// La clé est la phrase française telle que le code l'écrit ; `{0}`, `{1}`… tiennent la place de ce qui varie.
import type { Catalogue } from "@/common/i18n/translate";

export const COMPTES: Catalogue = {
  "Émission de jeton dev désactivée hors mode développement": [
    "Development tokens are off outside development mode",
    "إصدار رموز التطوير معطل خارج وضع التطوير",
  ],
  "Émission de jeton de développement désactivée en production.": [
    "Development tokens are off in production.",
    "إصدار رموز التطوير معطل في الإنتاج.",
  ],
  "Trop de tentatives — réessayez dans quelques minutes.": [
    "Too many attempts. Try again in a few minutes.",
    "محاولات كثيرة. أعد المحاولة بعد بضع دقائق.",
  ],
  "Matricule ou mot de passe incorrect.": [
    "Wrong service number or password.",
    "الرقم أو كلمة المرور خاطئة.",
  ],
  "Rôle non attribué à ce compte.": [
    "Role not given to this account.",
    "الدور غير ممنوح لهذا الحساب.",
  ],
  "Cette entité n'est pas de celles que ce compte tient.": [
    "This entity is not one of those this account holds.",
    "هذا الكيان ليس من الكيانات التي يتولاها هذا الحساب.",
  ],
  "Rôle inconnu : {0}": [
    "Unknown role: {0}",
    "دور غير معروف: {0}",
  ],
  "{0} : un compte civil ne porte pas d'arme militaire.": [
    "{0}: a civil account carries no military arm.",
    "{0}: الحساب المدني لا يحمل سلاحا عسكريا.",
  ],
  "Utilisateur inconnu : {0}": [
    "Unknown user: {0}",
    "مستعمل غير معروف: {0}",
  ],
  "Au moins un rôle est requis.": [
    "At least one role is required.",
    "يلزم دور واحد على الأقل.",
  ],
  "Rôle(s) non attribuable(s) par {0} : {1}": [
    "{0} cannot give these roles: {1}",
    "لا يمكن لـ{0} منح هذه الأدوار: {1}",
  ],
  "Un Administrateur attribue un seul rôle, ou deux rôles de responsable d'entité.": [
    "An Administrator gives a single role, or two roles in charge of an entity.",
    "يمنح المدير دورا واحدا أو دورين لمسؤول عن كيان.",
  ],
  "Compte système protégé.": [
    "Protected system account.",
    "حساب نظام محمي.",
  ],
  "Un Administrateur ne peut pas gérer un compte privilégié.": [
    "An Administrator cannot manage a privileged account.",
    "لا يمكن للمدير تدبير حساب ذي امتيازات.",
  ],
  "Rattachement « {0} » impossible : aucun rôle du compte n'en relève.": [
    "Cannot attach \"{0}\": no role of the account depends on it.",
    "تعذر الإلحاق «{0}»: لا دور في الحساب يتعلق به.",
  ],
  "Nature de responsabilité inconnue : {0}": [
    "Unknown kind of responsibility: {0}",
    "نوع مسؤولية غير معروف: {0}",
  ],
  "Affectation « {0} » impossible : aucun rôle du compte n'en est responsable.": [
    "Cannot assign \"{0}\": no role of the account is in charge of it.",
    "تعذر الإسناد «{0}»: لا دور في الحساب مسؤول عنه.",
  ],
  "Le rôle « responsable {0} » exige d'affecter une entité.": [
    "The role in charge of \"{0}\" requires an entity to be assigned.",
    "دور المسؤول عن «{0}» يستوجب إسناد كيان.",
  ],
  "Le rattachement « {0} » est exigé par les rôles de ce compte.": [
    "The attachment \"{0}\" is required by the roles of this account.",
    "الإلحاق «{0}» تستوجبه أدوار هذا الحساب.",
  ],
  "Deux rôles tiennent une entité « {0} » : affectez-en une à chacun.": [
    "Two roles hold an entity \"{0}\": assign one to each.",
    "دوران يتوليان كيانا من نوع «{0}»: أسند واحدا لكل منهما.",
  ],
  "Deuxième entité impossible : aucun rôle du compte n'en est responsable.": [
    "No second entity possible: no role of the account is in charge of it.",
    "لا يمكن إسناد كيان ثان: لا دور في الحساب مسؤول عنه.",
  ],
  "La deuxième entité doit être différente de la première.": [
    "The second entity must be different from the first.",
    "يجب أن يختلف الكيان الثاني عن الأول.",
  ],
  "Un responsable tient deux entités au plus.": [
    "A person in charge holds two entities at most.",
    "يتولى المسؤول كيانين على الأكثر.",
  ],
  "La région « {0} » a déjà un {1} : {2} ({3}).": [
    "The region \"{0}\" already has a {1}: {2} ({3}).",
    "لجهة «{0}» بالفعل {1}: {2} ({3}).",
  ],
  "Un {0} est une autorité civile : il ne porte pas de grade militaire.": [
    "{0}: a civil authority carries no military rank.",
    "{0}: السلطة المدنية لا تحمل رتبة عسكرية.",
  ],
  "Ce matricule existe déjà.": [
    "This service number already exists.",
    "هذا الرقم موجود من قبل.",
  ],
  "Seul le Super Administrateur peut modifier le nom d'utilisateur.": [
    "Only the Super Administrator can change the user name.",
    "وحده المدير الأعلى يمكنه تغيير اسم المستعمل.",
  ],
  "Nom d'utilisateur requis.": [
    "User name required.",
    "اسم المستعمل إلزامي.",
  ],
  "Ce nom d'utilisateur existe déjà.": [
    "This user name already exists.",
    "اسم المستعمل هذا موجود من قبل.",
  ],
  "Impossible de supprimer son propre compte.": [
    "You cannot delete your own account.",
    "لا يمكنك حذف حسابك.",
  ],
  "Code du compte système non consultable.": [
    "The code of the system account cannot be read.",
    "لا يمكن الاطلاع على رمز حساب النظام.",
  ],
  "Code d'un compte privilégié réservé au Super Admin.": [
    "The code of a privileged account is for the Super Administrator.",
    "رمز الحساب ذي الامتيازات مخصص للمدير الأعلى.",
  ],
  "Fonctionnalité inconnue : {0}": [
    "Unknown feature: {0}",
    "وظيفة غير معروفة: {0}",
  ],
  "Les rôles superadmin/admin ont un accès total verrouillé.": [
    "The superadmin and admin roles have full access, locked.",
    "لدوري المدير الأعلى والمدير وصول كامل لا يتغير.",
  ],
  "Compte introuvable.": [
    "Account not found.",
    "الحساب غير موجود.",
  ],
  "Mot de passe actuel incorrect.": [
    "Current password is wrong.",
    "كلمة المرور الحالية خاطئة.",
  ],
  "Le nouveau mot de passe doit être différent du mot de passe actuel.": [
    "The new password must be different from the current one.",
    "يجب أن تختلف كلمة المرور الجديدة عن الحالية.",
  ],
  "Le nouveau mot de passe doit être différent du code provisoire.": [
    "The new password must be different from the temporary code.",
    "يجب أن تختلف كلمة المرور الجديدة عن الرمز المؤقت.",
  ],
};
