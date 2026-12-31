// IRIS — نصوص مسار طلب وسيلة، بالعربية (ar). المفاتيح نفسها كما في demandes.fr.ts.

import type { DemandesDict } from "@/lib/i18n/areas/demandes.fr";

export const DEMANDES_AR: DemandesDict = {
  level: { hospital: "مستشفى الإلحاق", pct: "مركز القيادة التكتيكي", far: "مركز قيادة القوات المسلحة الملكية", coia: "COIA", pco: "مركز القيادة العملياتي" },
  at: {
    hospital: "لدى مستشفى الإلحاق", pct: "لدى مركز القيادة التكتيكي", far: "لدى مركز قيادة القوات المسلحة الملكية", coia: "لدى COIA",
    pco: "لدى مركز القيادة العملياتي",
  },
  who: {
    hospital: "مستشفى الإلحاق", pct: "مركز القيادة التكتيكي", far: "مركز قيادة القوات المسلحة الملكية", coia: "COIA", pco: "مركز القيادة العملياتي",
    top: "هيئة الأركان العامة",
  },
  cell: { operations: "العمليات", logistics: "اللوجستيك", medical: "الدعم الطبي" },
  kind: { logistics: "مؤن وعتاد", evac: "إجلاء صحي", medical: "وسائل طبية", unit: "وحدات", shelter: "أماكن إيواء" },
  kind_sub: {
    logistics: "تعالجه خلية اللوجستيك", evac: "يعالجه الدعم الطبي", medical: "يعالجه الدعم الطبي", unit: "تعالجه خلية العمليات", shelter: "تعالجه خلية اللوجستيك",
  },
  urgency: { urgent: "عاجل", high: "ذو أولوية", medium: "عادي" },
  urgency_hint: {
    urgent: "أرواح تتوقف عليه. دون رد خلال 15 دقيقة، ينبه IRIS المستوى الأعلى.",
    high: "المهمة تتأثر. دون رد خلال ساعة، ينبه IRIS المستوى الأعلى.",
    medium: "يمكن أن ينتظر. دون رد خلال ساعة، ينبه IRIS المستوى الأعلى.",
  },
  path: "مسار الطلب",
  waits: "ينتظر {at} منذ {time}. الخلية المكلفة: {cell}.",
  alert_at: "دون رد عند {time}، ينبه IRIS المستوى الأعلى.",
  alerted: "بقي دون رد: نُبّه {who} منذ {time}.",
  forwarded_note: "أحاله {name}: {note}",
  status: { open: "في الانتظار", served: "عُيّنت وحدة", settled: "تمت تلبيته", refused: "مرفوض", withdrawn: "مسحوب" },

  forward: "إحالة: {at}",
  forwarded: "الطلب {id} الآن {at}",
  settle: "تلبية",
  settle_title: "تلبية الطلب {id}",
  settle_hint: "تجيبون بما لديكم دون تعبئة وحدة. يقرأ صاحب الطلب هذه الجملة.",
  settle_label: "ما تم فعله",
  settle_ph: "سيارتا إسعاف من الحظيرة، الانطلاق على الساعة 14:00",
  settled: "تمت تلبية الطلب {id}",
  refuse: "رفض",
  refuse_title: "رفض الطلب {id}",
  refuse_hint: "يخرج الطلب من القائمة، ويتلقى صاحبه سبب الرفض فورا.",
  refuse_label: "سبب الرفض",
  refuse_ph: "الوسيلة مشغولة في مكان آخر، المسافة طويلة…",
  refused: "رُفض الطلب {id}",
  withdraw: "سحب",
  withdraw_title: "سحب الطلب {id}",
  withdraw_hint: "لم يعد لازما. يقرأ هذا السبب المركز الذي كان عليه أن يرد.",
  withdraw_label: "لماذا لم يعد لازما",
  withdraw_ph: "مكرر، تمت تغطيته بطريقة أخرى، لم يعد ضروريا…",
  withdrawn: "سُحب الطلب {id}",
  eyebrow: "طلب وسيلة",
  asked_by: "صاحب الطلب",
  operation: "العملية",
  waits_fact: "ينتظر",
  keep: "إبقاؤه في القائمة",

  received: "واردة من مستشفياتكم الميدانية",
  received_hint: "لبّوها بوسائلكم، أو أحيلوها إلى مركز القيادة الذي يقود العملية.",

  notice: {
    settled: "تمت تلبية الطلب: {detail}",
    forwarded: "أُحيل الطلب: {at}",
    overdue: "دون رد {at} منذ {min} دقيقة",
  },
};
