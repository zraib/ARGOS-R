// IRIS — سلاسل مجال « ordres »، العربية (ar). نفس مفاتيح ordres.fr.ts.

import type { OrdresDict } from "@/lib/i18n/areas/ordres.fr";

export const ORDRES_AR: OrdresDict = {
  inbox: "الأوامر الواردة",
  kind: { order: "أمر تعيين", task: "مهمة من مركز القيادة التكتيكي", request: "طلب" },
  from: "أصدره {name}",
  accept: "تأكيد الاستلام",
  accept_request: "قبول",

  impede: "الإبلاغ عن مانع",
  impede_title: "مانع بشأن {id}",
  impede_label: "ما الذي يمنعكم",
  impede_hint: "الأمر العسكري لا يُرفض. يقرأ من عيّنكم هذه الجملة، ثم يُبقي الأمر أو يعفيكم منه.",
  impede_ph: "مثال: ناقلتان معطلتان، الانطلاق ممكن على الساعة 14",
  impede_done: "أُبلغ عن المانع بشأن {id}",

  decline: "رفض",
  decline_title: "رفض {id}",
  decline_label: "سبب الرفض",
  decline_hint: "يقرأ من يطلب منكم هذه الجملة ويبحث في مكان آخر.",
  decline_ph: "مثال: الوحدة ملتزمة حتى المساء",
  decline_done: "{id}: أُرسل الرفض",

  relieve: "إعفاء",
  relieve_title: "إعفاء {unit}",
  relieve_label: "سبب الإعفاء",
  relieve_hint: "يُلغى الأمر. يقرأ المسؤول عن الوحدة هذه الجملة.",
  relieve_ph: "مثال: أُنجزت المهمة، الوحدة منتظرة في مراكش",
  relieve_done: "أُعفيت {unit}",
  relieve_named: "إعفاء {unit}",

  waiting: "أُبلغ عن مانع على الساعة {time}",
  waiting_mine: "في انتظار قرار مركز القيادة الذي عيّنكم. استئناف الأمر يرفع المانع.",
  maintained: "أُبقي الأمر على الساعة {time}",
  arrived: "تأكد الوصول على الساعة {time}",

  decide: "البت",
  decide_named: "البت في مانع {unit}",
  decide_title: "مانع {unit}",
  decide_said: "ما تقوله الوحدة",
  decide_choice: "قراركم",
  verdict: { maintained: "إبقاء الأمر", released: "إعفاء الوحدة" },
  verdict_hint: { maintained: "تنطلق رغم ذلك، مع تعليماتكم", released: "يُلغى أمرها ويعود الطلب إلى القائمة" },
  decide_note: { maintained: "تعليماتكم", released: "كلمة للوحدة" },
  decide_ph: { maintained: "مثال: انطلقوا بالمركبات المتوفرة", released: "اختياري" },
  decide_done: { maintained: "أُبقي الأمر الموجه إلى {unit}", released: "أُعفيت {unit}" },

  arrival: "تأكيد الوصول",
  arrival_named: "تأكيد وصول {unit}",
  arrival_done: "{unit}: تأكد الوصول",

  radio: { accepted: "تم استلام الأمر", en_route: "في الطريق", on_site: "في الموقع", completed: "انتهت المهمة" },
  radio_button: "تدوين: {answer}",
  radio_why: "لا أحد يمسك هذه الوحدة في IRIS. اتصلوا بها ثم دوّنوا ردها هنا.",
  radio_named: "تدوين رد {unit}: {answer}",
  radio_done: "{unit}: {answer}",

  take: "إعادة التعيين هنا",
  take_named: "إعادة تعيين {unit} لهذا الحادث",
  take_note: "تخدم هذه الوحدة الحادث {from}. تغادره نحو {to}، ويُبلَّغ من عيّنها هناك.",

  eyebrow: "قيادة الوحدات",
  unit: "الوحدة",
  incident: "الحادث",
  given_by: "عيّنها",
  keep: "إلغاء",
  failed: "لم تنجح العملية. أعيدوا المحاولة.",

  notice: {
    received: "أمر وارد",
    impeded: "بلاغ عن مانع",
    maintained: "أُبقي الأمر",
    released: "أُعفيت الوحدة",
    taken: "تغيير الحادث",
    on_site: "في الموقع، الوصول ينتظر التأكيد",
    assigned: "وحدة معيّنة، تنتظر التشغيل",
    declined: "رُفض الأمر",
    done: "نُفّذ الأمر",
    withdrawn: "سُحبت الوحدة من العملية",
    taken_by: "{name} يعيّنها لـ {incident}",
    open: "فتح",
  },
};
