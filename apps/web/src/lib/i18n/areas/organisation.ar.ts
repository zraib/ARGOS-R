// ============================================================================
// IRIS — organisation du commandement selon le dispositif ORSEC (ADR 0040)
//
// Les groupes de rôles, le nom court de chaque cellule, et le titre de chaque
// sous-cellule. Le nom complet d'un rôle (« PC tactique · Équipe sécurité »)
// est dans `modules.*.roles`.
// ============================================================================

import type { OrganisationDict } from "@/lib/i18n/areas/organisation.fr";

export const ORGANISATION_AR: OrganisationDict = {
  /** Les groupes de l'organigramme. */
  groups: {
    station: "المحطة",
    autorites: "السلطات",
    pco: "مركز القيادة العملياتي",
    pct: "مركز القيادة التكتيكي",
    far: "مركز قيادة القوات المسلحة الملكية",
    responsables: "مسؤولو الكيانات",
  },
  /** Sigle d'un poste de commandement, pour une pastille. */
  sigles: {
    pco: "م.ق. العملياتي",
    pct: "م.ق. التكتيكي",
    far: "م.ق. ق.م.م",
  },
  /** Nom court d'une cellule, sans son poste de commandement. */
  cells: {
    pco_secretariat: "الكتابة والتوليف",
    pco_operations: "خلية العمليات",
    pco_logistique: "خلية اللوجستيك",
    pco_technique: "الخلية التقنية",
    pco_communication: "خلية التواصل والإعلام",
    pct_chef: "قائد المركز",
    pct_securite: "فريق الأمن",
    pct_operations: "فريق العمليات",
    pct_logistique: "فريق اللوجستيك",
    far_chef: "قائد المركز",
    far_planification: "خلية التخطيط والاستعلام",
    far_operations: "خلية العمليات والتوليف",
    far_logistique: "خلية اللوجستيك",
  },
  fonctions: {
    pco_secretariat_general: "الكتابة العامة",
    pco_coordination: "التنسيق",
    pco_secours: "الإغاثة والتدخلات",
    pco_actions_medicales: "الأعمال الطبية",
    pco_ordre_public: "النظام العام والدعم العملياتي",
    pco_ravitaillement: "التموين والبنيات التحتية",
    pco_soutien_logistique: "الدعم اللوجستيكي",
    pco_soutien_medical: "الدعم الطبي",
    pco_risques_naturels: "المخاطر الطبيعية",
    pco_risques_technologiques: "المخاطر التكنولوجية",
    pco_feux_forets: "مخاطر حرائق الغابات",
    pco_medias: "التواصل والعلاقات مع وسائل الإعلام",
    pct_securisation: "التأمين",
    pct_secours: "الإغاثة والإنقاذ",
    pct_medical: "الطبي",
    pct_actions_sociales: "الأعمال الاجتماعية",
    pct_maintien_condition: "الصيانة",
    pct_intendance: "دعم الإمداد",
    pct_soutien_medical: "الدعم الطبي",
    far_plans: "التخطيط",
    far_renseignement: "الأمن والاستعلام",
    far_secours: "الإغاثة والإنقاذ",
    far_3d: "3D",
    far_2d: "2D",
    far_medical: "الطبي",
    far_synthese: "التوليف",
    far_maintien_condition: "الصيانة",
    far_subsistance: "الإعاشة والإيواء والتموين",
    far_soutien_medical: "الدعم الطبي",
  },
  fonction: "المهمة داخل الخلية",
  fonction_hint: "الخلية الفرعية التي يشغلها هذا الحساب: تمنحه صفته ولا تغيّر صلاحياته.",
  fonction_none: "بدون مهمة محددة",
  deployed_hint: "يقود هذا الدور عملية واحدة في كل مرة. لا يرى أي عملية ما لم يُنشر عليها من بطاقة الحادث.",
};
