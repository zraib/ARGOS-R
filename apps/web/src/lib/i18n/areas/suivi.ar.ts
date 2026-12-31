// IRIS — chaînes de l'aire « suivi », arabe (ar). Le type vient de suivi.fr.ts.

import type { SuiviDict } from "@/lib/i18n/areas/suivi.fr";

export const SUIVI_AR: SuiviDict = {
  layer: "الوسائل المتتبَّعة",
  mk: "{nom} — وسيلة متتبَّعة، {etat}",
  state: { moving: "في حركة", stopped: "متوقفة", old: "موقع قديم" },
  legend: {
    military: "وسيلة عسكرية متتبَّعة، موجَّهة حسب اتجاه سيرها",
    civil: "وسيلة مدنية متتبَّعة",
    old: "موقع يعود إلى أكثر من 15 دقيقة",
  },
  card: {
    operation: "العملية",
    elsewhere: "عملية أخرى",
    kind: "النوع",
    position: "وقت الموقع",
    speed: "السرعة",
    tracker: "جهاز التتبع",
    phone: "هاتف {compte}",
  },
  off_register: "«{id}» لم يعد في سجله",
  see: "عرض على الخريطة",

  pick: {
    holder: "الجهة المالكة للوسيلة",
    holder_choose: "اختاروا الجهة",
    choose: { vehicle: "اختاروا المركبة", personnel: "اختاروا الشخص", equipment: "اختاروا المادة" },
    loading: "جارٍ قراءة السجل…",
    failed: "تعذرت قراءة السجل: {why}.",
    failed_why: { denied: "لا يملك حسابكم حق الاطلاع عليه", error: "انقطع الاتصال" },
    none: "لا توجد وسيلة من هذا النوع في سجلاتكم.",
  },
  incident_auto: "العملية التي عُبِّئت فيها الوسيلة",

  share: {
    start: "مشاركة موقعي",
    stop: "إيقاف مشاركة موقعي",
    hint: "يظهر موقعكم على خريطة مراكز القيادة ما دام IRIS مفتوحا على هذا الجهاز.",
    hint_unit: "يظهر موقعكم على خريطة مراكز القيادة باسم وحدتكم ما دام IRIS مفتوحا على هذا الجهاز.",
    on: "الموقع مُشارَك",
    waiting: "جارٍ تحديد موقعكم…",
    sent: "أُرسل على الساعة {time}",
    stopped: "لم يعد موقعكم مُشارَكا: لقد غادر الخريطة.",
    stop_failed: "توقفت المشاركة على هذا الجهاز، لكن الخادم لم يجب: قد يبقى آخر موقع لكم على الخريطة.",
  },
};
