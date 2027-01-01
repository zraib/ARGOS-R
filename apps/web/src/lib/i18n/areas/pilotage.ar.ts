// IRIS — نصوص مجال « pilotage » (واجهة العمليات، المراحل، العملية المتابَعة)، العربية (ar).

import type { PilotageDict } from "@/lib/i18n/areas/pilotage.fr";

export const PILOTAGE_AR: PilotageDict = {
  tabs: { label: "عروض القسم", operations: "العمليات", command: "الترتيب العسكري", ahead: "ما هو قادم", national: "الحصيلة الوطنية" },
  band: {
    mine_none: "لا شيء ينتظر إجراءً منكم.",
    mine_one: "إجراء واحد ينتظركم.",
    mine_many: "{n} إجراءات تنتظركم.",
    open: "جارية",
    critical: "حرجة",
    engaged: "الوحدات المعبأة",
    engaged_seen: "الوحدات الظاهرة لك",
    on_site: "في الميدان",
    rail: "العمليات حسب المرحلة",
  },
  stages: { alert: "الإنذار", command: "الترتيب", engage: "التعبئة", conduct: "التسيير", close: "الإغلاق" },
  stage_at: "المرحلة {n} من {total}: {stage}",
  next: {
    calm: "العملية جارية ولا شيء ينتظر.",
    what: {
      closure: "المصادقة على الإغلاق المقترح",
      end: "إنهاء مركز القيادة كما اقتُرح",
      activate: "تفعيل مركز قيادة للقوات المسلحة الملكية",
      tactical: "نصب مركز قيادة تكتيكي",
      units: "تعيين وحدات",
      answer: "الحصول على رد الوحدات المستنفرة",
      point: "كتابة نقطة الوضعية",
    },
    who: {
      closure: "COIA أو هيئة الأركان العامة أو وزارة الداخلية",
      end: "COIA",
      activate: "COIA",
      tactical: "مركز قيادة القوات المسلحة الملكية",
      units: "COIA أو مركز قيادة القوات المسلحة الملكية أو مركز القيادة العملياتي",
      answer: "قادة الوحدات",
      point: "مركز قيادة القوات المسلحة الملكية",
    },
    do_units: "تعيين",
    do_answer: "عرض الأوامر",
    do_point: "كتابة",
    do_named: "{action}: {name}",
  },
  list: {
    label: "العمليات الجارية",
    map: "خريطة العمليات",
    open_map: "فتح الخريطة",
    show: "عرض على الخريطة",
    show_named: "عرض على الخريطة: {name}",
    units: "الوحدات: {n}، منها {site} في الميدان",
    units_unseen: "وحدات يقودها مركز قيادة القوات المسلحة الملكية",
  },
  follow: {
    label: "العملية المتابَعة",
    all: "كل العمليات",
    closed: "عمليات مغلقة",
    nothing: "لا شيء هنا بخصوص «{name}».",
    clear: "العودة إلى كل العمليات",
    follow: "متابعة",
    followed: "مُتابَعة",
    hint: "لا تعرض شاشات القسم بعدها إلا هذه العملية",
  },
};
