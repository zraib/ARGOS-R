// IRIS — strings for the « communiques » area, English (en). See communiques.fr.ts.

import type { CommuniquesDict } from "@/lib/i18n/areas/communiques.fr";

export const COMMUNIQUES_EN: CommuniquesDict = {
  eyebrow: "What the public is told",
  waits: { none: "Nothing is waiting for you here.", one: "One press release is waiting for you.", many: "{n} press releases are waiting for you." },
  write: "Write a press release",
  rail: "Press releases by step",
  stages: { draft: "Draft", check: "Being checked", approval: "With the Wali", approved: "To issue", out: "Issued", dropped: "Dropped" },
  back_to_write: "To rework",
  metric: { check: "Being checked", approval: "With the Wali", approved: "To issue", out: "Issued" },
  none: "No press release on your operations.",
  none_write: "No press release yet. Write the first one: it goes to the Wali, and to the FAR CP if it mentions the military.",
  none_here: "No press release at this step.",
  back: "All press releases",
  denied: "This register is not open to your function.",
  load_error: "The press releases could not be read.",
  yours: "Yours",

  corrects: "Corrects {id}",
  written_by: "Written by {name}, {when}",
  open_incident: "Open {id}",
  text: "Text of the press release",
  returned: "{name} asks for changes",
  hidden: "This text names “{name}”, which the civil authorities cannot see in IRIS. Passing it on makes it public.",

  track: "Path",
  desk: { far: "FAR CP", coia: "COIA" },
  circuit: { written: "Communication cell", check: "Military check", approval: "Wali", out: "Issue" },
  now: { written: "Being written", check: "Checks what concerns the military", approval: "Approval is awaited", out: "Approved, still to issue" },
  done: { written: "Sent by {name}", check: "Checked by {name}", approval: "Approved by {name}", out: "Issued by {name}" },
  todo: { written: "Writes the text", check: "If the text mentions the military", approval: "Approves the text", out: "Once the Wali has approved" },
  skip: "The text does not mention the military",
  history: "History",
  steps: { sent: "Sent", checked: "Checked", approved: "Approved", returned: "Returned", recalled: "Taken back", out: "Issued", dropped: "Dropped" },
  outlets: { agency: "News agency", broadcast: "Radio and television", online: "Website and social media", local: "Posters and local announcements" },

  acts: {
    send: "Send", edit: "Edit", drop: "Drop", check: "Pass on to the Wali", approve: "Approve", return: "Return",
    recall: "Take back", issue: "Record the issue", correct: "Write a correction", copy: "Copy the text",
  },
  done_toast: {
    draft: "Draft saved", check_far: "Sent to the FAR CP for checking", check_coia: "Sent to the COIA for checking", approval: "Sent to the Wali", checked: "Passed on to the Wali",
    approved: "Approved. The communication cell can issue it", returned: "Returned to the communication cell", recalled: "Taken back. It starts the path again", out: "Issue recorded", dropped: "Draft dropped", copied: "Text copied",
  },
  copy_failed: "This browser does not allow copying. Select the text instead.",
  failed: "Nothing was saved. Try again.",

  compose: {
    title_new: "Write a press release", title_edit: "Edit the press release", title_correct: "Write a correction",
    eyebrow: "Communication cell · {id}",
    incident: "Operation",
    step_text: "What the public is told",
    step_text_hint: "Short sentences: what is happening, what everyone should do.",
    title: "Title", title_ph: "Example: Where to find shelter in Amizmiz",
    text: "Text", text_ph: "What happened, what the rescuers are doing, what residents should do",
    correct_title: "Correction: {title}",
    from_point: "Use the situation point", from_point_hint: "{id}, from the FAR CP, {when}",
    from_toll: "Use the toll", toll: "Toll: {figures}.",
    step_circuit: "Who reads it before the Wali",
    auto: "Depending on the text", auto_sub: "The FAR CP checks it if it mentions the military",
    ask: "Always the FAR CP", ask_sub: "It checks the text in every case",
    step_then: "And now",
    then_send: "Send", then_send_sub: "It starts its path",
    then_keep: "Keep as a draft", then_keep_sub: "Only your cell reads it",
    save_send: "Send", save_keep: "Save",
    circuit: "Path", length: "Length", signs: "{n} characters",
    hint: "Once sent, the text cannot be edited without being taken back.",
  },
  give_back: {
    title: "Return the press release", eyebrow: "Back to the communication cell", step: "What must change",
    note: "Your request", ph: "Example: remove the name of the village, the road is not safe yet", submit: "Return",
    hint: "The communication cell reads this reason, then the text starts its path again.",
  },
  issue: {
    title: "Record the issue", eyebrow: "Approved by the Wali", step_copy: "Take the text", step_copy_hint: "IRIS does not write to the press: copy the approved text and send it.",
    step_out: "How it went out", submit: "Record the issue", hint: "Once issued, it cannot be edited. A mistake is fixed by a correction.",
  },
  drop: { title: "Drop the draft", eyebrow: "It stays in the register", step: "Why", note: "Reason", ph: "Example: merged into the next press release", submit: "Drop" },

  panel: "Press releases",
  panel_all: "All press releases",
  panel_empty: "No press release on this operation.",

  decision: { check: "Press release to check, from {name}", approve: "Press release to approve, from {name}", issue: "Approved by {name}, to issue", edit: "Returned by {name}, to rework" },
  read: "Read",
  notice: {
    check: "Press release to check, from {name}", approval: "Press release to approve, from {name}", approved: "Press release approved by {name}, to issue",
    returned: "Press release returned by {name}", out: "Press release issued by {name}",
  },
};
