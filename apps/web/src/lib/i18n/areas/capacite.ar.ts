// IRIS — نصوص قسم « capacite »، العربية (ar). النوع: انظر capacite.fr.ts.
import type { CapaciteDict } from "@/lib/i18n/areas/capacite.fr";

export const CAPACITE_AR: CapaciteDict = {
  title: "القدرات",

  etat: { ok: "عادي", tendu: "متوتر", critique: "حرج" },
  unit_state: { ready: "جاهزة", standby: "في حالة تأهب", deployed: "منتشرة" },
  loading: "جارٍ التحميل…",
  shown: "{n} معروضة من أصل {total}",
  open_sheet: "فتح بطاقة {nom}",

  overview: {
    heading: "ما يمكن إشراكه الآن",
    nothing: "لم تُصرّح المحطة بأي شيء بعد. كل بلاطة تقود إلى الشاشة التي يتم فيها ذلك.",
    units: "الوحدات الجاهزة",
    units_empty: "لم يُصرَّح بأي وحدة",
    strength: "القوة المتاحة",
    strength_empty: "لم يُصرَّح بأي قوة",
    beds: "الأسرّة الشاغرة",
    beds_empty: "لم يُصرَّح بأي مؤسسة",
    beds_unreported: "لم تُصرّح أي مؤسسة بنسبة إشغالها",
    icu: "أسرّة الإنعاش الشاغرة",
    icu_empty: "لم يُصرَّح بأي سرير إنعاش",
    unreported: "غير مُبلَّغ عنها",
    field: "أسرّة ميدانية شاغرة",
    field_sites: "المستشفيات الميدانية",
    field_empty: "لم يُنشر أي مستشفى ميداني",
    morgue: "مواقع حفظ الجثامين المفتوحة",
    morgue_places: "الأماكن",
    morgue_full: "ممتلئة",
    morgue_empty: "لم يُصرَّح بأي موقع لحفظ الجثامين",
    shelters: "أماكن الإيواء الشاغرة",
    shelters_critical: "نفدت مؤونتها",
    shelters_empty: "لا يوجد مأوى مفتوح",
    stock: "مخزونات كافية",
    stock_low: "دون العتبة",
    stock_empty: "لا يوجد أي صنف في الفهرس",
  },

  units: {
    kpi_total: "الوحدات",
    filter: "التصفية حسب الجاهزية",
    all: "الكل",
    search: "ابحث عن وحدة، عن مدينة…",
    empty: "لم يُصرَّح بأي وحدة حتى الآن.",
    tabs: "أقسام البطاقة",
  },

  personnel: {
    filter: "التصفية حسب الانتشار",
  },

  opsnet: {
    views: "عروض OPSnet",
    census_missing: "لم يُسجَّل الإحصاء بحسب الفئة العمرية",
    tents: "{n} خيمة × {p}",
    need: "الحاجة المطلوب تغطيتها",
    result: "الترتيب",
  },

  trackers: {
    kpi_declared: "المسجَّلة",
    kpi_located: "محدَّدة الموقع",
    kpi_no_fix: "بلا موقع",
    kpi_silent: "صامتة",
    scope: "نطاق القائمة",
    scope_active: "في الخدمة",
    scope_all: "مع المؤرشفة",
    search: "ابحث عن جهاز تتبع، عن IMEI…",
    registry: "سجل أجهزة التتبع",
    silent: "صامت",
  },

  equip: {
    views: "عروض الجرد",
    tab_alerts: "التنبيهات",
    alerts_empty: "لا يوجد أي صنف دون عتبته.",
    search: "ابحث عن صنف، عن وحدة…",
  },

  shelters: {
    filter: "التصفية حسب التموين",
    kpi_free: "الأماكن الشاغرة",
    kpi_critical: "نفدت مؤونتها",
    search: "ابحث عن مأوى، عن جماعة…",
    empty: "لا يوجد أي مأوى مفتوح حتى الآن.",
  },

  modals: {
    unit_name_ph: "الكتيبة الطبية السادسة",
    hospital_name_ph: "المستشفى العسكري بطنجة",
    creating: "جارٍ الإنشاء…",
    failed: "رفض الخادم عملية الإنشاء. تحقق من صلاحياتك ومن الاتصال ثم أعد المحاولة.",
    city_help: "مأخوذة من القائمة أعلاه؛ صحّحها إذا لم تكن البلدة واردة فيها.",
  },
};
