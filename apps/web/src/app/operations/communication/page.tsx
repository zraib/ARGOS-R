"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { api } from "@/lib/api";
import { isSuperAdmin } from "@/lib/roles";
import { useArgos, useDict, useModules } from "@/lib/store";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Attachment } from "@/components/comms/Attachment";
import { Receipt } from "@/components/comms/Receipt";
import { TypingIndicator } from "@/components/comms/TypingIndicator";
import { DeployedShortcut } from "@/components/comms/DeployedShortcut";
import { apiOutcome, failureMessage } from "@/components/incidents/apiResult";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { ATTACHMENT_ACCEPT, uploadAttachment } from "@/lib/comms/attachments";
import { receiptState } from "@/lib/comms/receipts";
import { correspondentOf, isOnline } from "@/lib/chat";
import type { Channel } from "@/lib/types";
import type { Role } from "@/lib/roles";
import { initials, nomAvecGrade } from "@/lib/data/users";
import { VoiceRoomPanel } from "@/components/voice/VoiceRoomPanel";
import { Segmented } from "@/components/ui/Segmented";
import { EventTime } from "@/components/ui/EventTime";

/**
 * Vue visible sous `lg`.
 *
 * Choix de mise en page : le centre de communication tient sur trois colonnes
 * (canaux · fil · membres). À 375 px elles ne tiennent pas côte à côte, et un
 * simple empilement obligerait à faire défiler toute la liste des canaux avant
 * d'atteindre le premier message — inutilisable en situation. On garde donc UNE
 * vue à la fois, avec la navigation par exploration des messageries mobiles :
 * liste des canaux → fil (bouton retour) → membres (bouton dédié dans l'en-tête
 * du fil). Rien ne disparaît : les trois vues restent atteignables.
 *
 * À partir de `lg`, canaux et fil sont côte à côte ; la colonne des membres ne
 * devient permanente qu'à `xl` — entre les deux elle prendrait la place du fil,
 * et reste donc derrière son bouton.
 */
type MobileView = "chans" | "chat" | "members";

/**
 * Portrait à initiales. L'API joint à chaque auteur des noms de classes de
 * couleur (`av`) ; elles ne sont pas appliquées : une classe qui n'existe que
 * dans les données n'est pas générée par Tailwind, et le portrait finissait en
 * initiales blanches sur fond clair. Les tokens, eux, tiennent dans les deux
 * thèmes ; c'est le nom écrit à côté qui identifie l'auteur.
 */
const PORTRAIT = "border border-line bg-surface-3 text-fg-2";

/** Présence d'un compte : pastille pleine en ligne, anneau vide hors ligne — la forme le dit autant que la couleur. */
function Presence({ online, label, className = "" }: { online: boolean; label: string; className?: string }) {
  return (
    <span className={`inline-flex shrink-0 ${className}`}>
      <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${online ? "bg-emerald-500" : "border-2 border-fg-3"}`} />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export default function CommunicationPage() {
  const t = useDict();
  const mods = useModules();
  const c = mods.conduite.comms;
  const v = mods.conduite.voice;
  const failure = mods.operations.failure;
  const comCats = useArgos((s) => s.comCats);
  const voiceRooms = useArgos((s) => s.voiceRooms);
  const loadVoice = useArgos((s) => s.loadVoice);
  const voiceMax = useArgos((s) => s.voiceMaxPerRoom);
  const permissions = useArgos((s) => s.permissions);
  // --- temps réel (lot COMMS) ---
  const rtOnline = useArgos((s) => s.rtOnline);
  const rtUnread = useArgos((s) => s.rtUnread);
  const openDirect = useArgos((s) => s.openDirect);
  const sessionUser = useArgos((s) => s.sessionUser);
  const isSelf = (m: string) => !!sessionUser && m.toLowerCase() === sessionUser.matricule.toLowerCase();
  const rtStatus = useArgos((s) => s.rtStatus);
  const rtSetActiveChannel = useArgos((s) => s.rtSetActiveChannel);
  const role = useArgos((s) => s.role);
  const loadDomain = useArgos((s) => s.loadDomain);
  const comMsgs = useArgos((s) => s.comMsgs);
  const comSel = useArgos((s) => s.comSel);
  const comCollapsed = useArgos((s) => s.comCollapsed);
  const selectChannel = useArgos((s) => s.selectChannel);
  const sendMessage = useArgos((s) => s.sendMessage);
  const addCategory = useArgos((s) => s.addCategory);
  const addChannel = useArgos((s) => s.addChannel);
  const comDirectory = useArgos((s) => s.comDirectory);
  const loadCommsDirectory = useArgos((s) => s.loadCommsDirectory);
  const addChannelMembers = useArgos((s) => s.addChannelMembers);
  const removeChannelMember = useArgos((s) => s.removeChannelMember);
  const toggleCategory = useArgos((s) => s.toggleCategory);
  const showToast = useArgos((s) => s.showToast);
  const rtTyping = useArgos((s) => s.rtTyping);
  const rtSendTyping = useArgos((s) => s.rtSendTyping);
  // Le bouton flottant de l'assistant occupe le coin bas de fin : sous `xl`,
  // c'est là que tombe le bouton d'envoi, qu'il faut donc lui dérober.
  const assistantVisible = useArgos((s) => s.flags["assistant"] !== false);

  const [msg, setMsg] = useState("");
  const [filtre, setFiltre] = useState("");
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCat, setNewCat] = useState("");
  // Création d'un canal : le groupe visé, son nom, et LES MEMBRES convoqués.
  // Le tout dans une boîte, pas dans un champ en ligne : composer une
  // conversation, c'est choisir qui la reçoit, et ce choix ne tient pas sur une
  // ligne au milieu de l'arborescence.
  const [newChanCat, setNewChanCat] = useState<string | null>(null);
  const [newChan, setNewChan] = useState("");
  const [newChanMembres, setNewChanMembres] = useState<string[]>([]);
  // Canal texte ou salle vocale (ADR 0029).
  const [newChanKind, setNewChanKind] = useState<"text" | "voice">("text");
  const [rechercheMembre, setRechercheMembre] = useState("");
  // Gestion des participants d'un canal EXISTANT : la composition d'une
  // conversation se révise (une unité relevée, un renfort arrivé), elle n'est
  // pas figée à la création.
  const [participantsOuvert, setParticipantsOuvert] = useState(false);
  const [rechercheParticipant, setRechercheParticipant] = useState("");
  const [majParticipants, setMajParticipants] = useState(false);
  const [mobileView, setMobileView] = useState<MobileView>("chans");
  // --- administration et pièces jointes (lot COMMS) ---
  const [renomme, setRenomme] = useState<string | null>(null);
  const [nouveauNom, setNouveauNom] = useState("");
  const [envoiPJ, setEnvoiPJ] = useState(false);
  const [erreurPJ, setErreurPJ] = useState<string | null>(null);
  const fichierRef = useRef<HTMLInputElement>(null);
  const canAdmin = isSuperAdmin(role) || role === "admin";

  const selChan: Channel | undefined = useMemo(() => {
    for (const cat of comCats) for (const ch of cat.chans) if (ch.id === comSel) return ch;
    return undefined;
  }, [comCats, comSel]);
  const isVoice = selChan?.kind === "voice";
  const msgs = comMsgs[comSel] || [];
  // Dans une conversation directe : les coches de mes messages, et la frappe de l'autre.
  const correspondant = selChan?.direct ? correspondentOf(selChan, sessionUser?.matricule) : undefined;
  const frappe = selChan?.direct ? rtTyping[selChan.id] : undefined;
  const titreCanal = selChan ? (isVoice || selChan.direct ? selChan.name : `# ${selChan.name}`) : "";

  // Le canal ouvert à l'écran ne compte jamais comme non lu : une pastille qui
  // s'allume pour ce qu'on est en train de lire finit par être ignorée, et une
  // pastille ignorée ne sert plus quand elle compte.
  useEffect(() => {
    rtSetActiveChannel(comSel || null);
    return () => rtSetActiveChannel(null);
  }, [comSel, rtSetActiveChannel]);

  // Qui est dans quelle salle vocale : relu à l'ouverture de l'écran (puis tenu
  // à jour par le flux), et de nouveau quand les droits du compte arrivent.
  useEffect(() => {
    void loadVoice();
  }, [loadVoice, permissions]);

  const send = () => {
    sendMessage(msg);
    setMsg("");
  };

  /**
   * Verse un fichier puis l'envoie comme message — en deux temps (voir
   * `lib/comms/attachments`) : un fichier refusé ne laisse jamais un message
   * orphelin dans le canal. Le texte tapé sert de légende.
   */
  const joindre = async (f: File) => {
    setErreurPJ(null);
    setEnvoiPJ(true);
    try {
      const res = await uploadAttachment(f);
      if (!res.ok) {
        setErreurPJ(res.reason === "too_big" ? t.cm_attach_too_big : res.reason === "refused" ? t.cm_attach_refused : t.cm_attach_failed);
        return;
      }
      sendMessage(msg, undefined, res.attachment);
      setMsg("");
    } finally {
      setEnvoiPJ(false);
      if (fichierRef.current) fichierRef.current.value = "";
    }
  };

  // Un refus du serveur est dit, et la boîte reste ouverte avec le nom saisi.
  const renommer = async () => {
    if (!renomme || !nouveauNom.trim()) return;
    const outcome = await apiOutcome(api.renameCommsChannel(renomme, nouveauNom.trim()));
    if (outcome !== "ok") {
      showToast(failureMessage(failure, outcome, t.cm_rename));
      return;
    }
    setRenomme(null);
    await loadDomain();
  };

  const supprimer = async (id: string) => {
    // Confirmation NATIVE plutôt qu'une modale de plus : la suppression d'un
    // canal emporte sa conversation, et le geste doit s'interrompre net.
    if (!window.confirm(t.cm_delete_confirm)) return;
    const outcome = await apiOutcome(api.deleteCommsChannel(id));
    if (outcome !== "ok") {
      showToast(failureMessage(failure, outcome, t.cm_delete));
      return;
    }
    await loadDomain();
  };
  // Sur téléphone, choisir un canal bascule aussitôt sur son fil ; au-dessus de
  // `lg` les colonnes restent affichées et l'état n'a aucun effet visible.
  const openChannel = (id: string) => {
    selectChannel(id);
    setMobileView("chat");
  };
  const onMsgKey = (e: KeyboardEvent<HTMLInputElement>) => e.key === "Enter" && send();
  const onNewCatKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") setNewCatOpen(false);
    if (e.key === "Enter" && newCat.trim()) { addCategory(newCat); setNewCat(""); setNewCatOpen(false); }
  };
  /** Ouvre la boîte de création. */
  const ouvrirNouveauCanal = (catId: string) => {
    setNewChanCat(catId);
    setNewChan("");
    setNewChanMembres([]);
    setNewChanKind("text");
    setRechercheMembre("");
  };
  // L'annuaire donne les noms : sans lui, la liste des présents n'affiche que des
  // matricules. Il se lit donc à l'ouverture de l'écran.
  useEffect(() => {
    void loadCommsDirectory();
  }, [loadCommsDirectory]);
  const fermerNouveauCanal = () => setNewChanCat(null);
  const creerCanal = () => {
    if (!newChanCat || !newChan.trim()) return;
    addChannel(newChanCat, newChan, newChanMembres, newChanKind);
    fermerNouveauCanal();
  };
  /** Ouvre la gestion des participants du canal affiché. */
  const ouvrirParticipants = () => {
    setParticipantsOuvert(true);
    setRechercheParticipant("");
  };
  /** Nom lisible d'un matricule ; à défaut, le matricule lui-même. */
  const nomDe = (matricule: string) => {
    const u = comDirectory.find((x) => x.matricule.toLowerCase() === matricule.toLowerCase());
    if (!u) return matricule;
    return nomAvecGrade(u);
  };
  const convoquer = async (matricule: string) => {
    if (!selChan || majParticipants) return;
    setMajParticipants(true);
    const ok = await addChannelMembers(selChan.id, [matricule]);
    setMajParticipants(false);
    showToast(ok ? t.cm_participants_saved : t.toast_fail);
  };
  const retirer = async (matricule: string) => {
    if (!selChan || majParticipants) return;
    setMajParticipants(true);
    const ok = await removeChannelMember(selChan.id, matricule);
    setMajParticipants(false);
    showToast(ok ? t.cm_participants_saved : t.toast_fail);
  };
  /** La conversation directe avec ce compte — jamais avec soi-même. */
  const ouvrirDirect = (matricule: string) => {
    if (isSelf(matricule)) return;
    void openDirect(matricule)
      .then(() => setMobileView("chat"))
      .catch((err: unknown) => showToast(tpl(t.toast_fail_why, { v: err instanceof Error ? err.message : String(err) })));
  };
  const basculerMembre = (matricule: string) =>
    setNewChanMembres((l) => (l.includes(matricule) ? l.filter((m) => m !== matricule) : [...l, matricule]));
  // Filtre de l'annuaire : matricule, nom ou grade — ce que l'opérateur a en tête.
  const annuaireFiltre = useMemo(() => {
    const q = rechercheMembre.trim().toLowerCase();
    if (!q) return comDirectory;
    return comDirectory.filter((u) =>
      `${u.matricule} ${u.nom} ${u.grade ?? ""}`.toLowerCase().includes(q),
    );
  }, [comDirectory, rechercheMembre]);
  const participants = useMemo(() => selChan?.members ?? [], [selChan]);
  const aConvoquer = useMemo(() => {
    const q = rechercheParticipant.trim().toLowerCase();
    return comDirectory
      .filter((u) => !participants.includes(u.matricule))
      .filter((u) => !q || `${u.matricule} ${u.nom} ${u.grade ?? ""}`.toLowerCase().includes(q));
  }, [comDirectory, participants, rechercheParticipant]);
  // Filtre de la liste des canaux. Un groupe sans canal correspondant
  // disparaît, et un groupe replié se déplie le temps de la recherche.
  const groupes = useMemo(() => {
    const q = filtre.trim().toLowerCase();
    if (!q) return comCats;
    return comCats.map((cat) => ({ ...cat, chans: cat.chans.filter((ch) => ch.name.toLowerCase().includes(q)) })).filter((cat) => cat.chans.length > 0);
  }, [comCats, filtre]);

  // Boutons d'icône seule : 44 px de cible tactile sous `lg` (classe `cible-tactile`).
  const iconBtnCls =
    "cible-tactile flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg disabled:opacity-40";
  const dangerBtnCls = `${iconBtnCls} hover:!bg-danger-500/10 hover:!text-red-700 dark:hover:!text-danger-400`;
  const paneHead = "flex min-h-[56px] shrink-0 items-center gap-2 border-b border-line px-3";
  const fieldLabel = "mb-1 block text-xs font-medium text-fg-2";
  const listBox = "overflow-y-auto rounded-lg border border-line";
  const listRow = "flex min-h-11 items-center gap-2.5 border-b border-line/60 px-3 py-2 last:border-0";

  return (
    // Un seul panneau qui prend la hauteur disponible (la coquille borne déjà la
    // page en `dvh`) : chaque colonne défile pour elle-même et la barre de
    // saisie reste ancrée en bas, clavier ouvert compris.
    <div className="carte flex min-h-0 flex-1 flex-col overflow-hidden lg:min-h-[480px]">
      {/* Liaison temps réel rompue : DIT, jamais tu. Un écran de commandement
          qui a cessé de recevoir est pire qu'un écran vide — il continue
          d'avoir l'air à jour. */}
      {rtStatus !== "open" && (
        <p role="status" className="flex shrink-0 items-center justify-center gap-2 border-b border-danger-500/30 bg-danger-500/10 px-3 py-1.5 text-center text-xs font-medium text-red-700 dark:text-danger-400">
          <Icon path={UI_ICONS.alert} size={14} className="shrink-0" />
          {rtStatus === "connecting" ? t.notif_connecting : t.cm_stream_down}
        </p>
      )}

      <div className="flex min-h-0 flex-1">
        {/* Colonne 1 — canaux */}
        <nav
          aria-label={c.channels}
          className={`min-h-0 w-full shrink-0 flex-col border-line bg-surface-2 lg:flex lg:w-64 lg:border-e ${mobileView === "chans" ? "flex" : "hidden"}`}
        >
          <div className={paneHead}>
            <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">{c.channels}</h2>
            <button className={iconBtnCls} title={t.cm_new_cat} aria-label={t.cm_new_cat} onClick={() => { setNewCatOpen(true); setNewCat(""); }}>
              <Icon path={UI_ICONS.plus} size={15} strokeWidth={2} />
            </button>
          </div>
          <div className="shrink-0 px-3 pt-3">
            <div className="relative">
              <Icon path={UI_ICONS.search} size={14} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-fg-3" />
              {/* 16 px sur mobile : sous ce seuil, iOS zoome au focus et décale la page. */}
              <input
                type="search"
                className="input-champ !py-1.5 ps-8 text-base md:text-[13px]"
                placeholder={c.filter_ph}
                aria-label={c.filter_ph}
                value={filtre}
                onChange={(e) => setFiltre(e.target.value)}
              />
            </div>
            {newCatOpen && (
              <input
                className="input-champ mt-2 !py-1.5 text-base md:text-[13px]"
                placeholder={t.cm_new_cat_ph}
                aria-label={t.cm_new_cat}
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                onKeyDown={onNewCatKey}
                autoFocus
              />
            )}
          </div>

          {/* La liste défile seule ; sa marge basse laisse le dernier canal sortir de sous le bouton de l'assistant. */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-20 pt-1 lg:pb-3">
            {comCats.length === 0 && <p className="px-2 py-6 text-center text-xs text-fg-3">{tpl(c.no_channel, { action: t.cm_new_cat })}</p>}
            {comCats.length > 0 && groupes.length === 0 && <p className="px-2 py-6 text-center text-xs text-fg-3">{c.no_match}</p>}
            {groupes.map((cat) => {
              const open = !!filtre.trim() || !comCollapsed[cat.id];
              return (
                <section key={cat.id} aria-label={cat.name} className="mt-3">
                  <div className="flex items-center gap-0.5">
                    <button
                      className="surtitre flex min-h-[28px] min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 text-start transition-colors hover:text-fg max-lg:min-h-[44px]"
                      aria-expanded={open}
                      onClick={() => toggleCategory(cat.id)}
                    >
                      <Icon path={UI_ICONS.chevronRight} size={11} strokeWidth={2.5} className={`shrink-0 transition-transform ${open ? "rotate-90" : "rtl:rotate-180"}`} />
                      <span className="truncate">{cat.name}</span>
                    </button>
                    <button className={iconBtnCls} title={t.cm_new_channel} aria-label={tpl(c.new_channel_in, { nom: cat.name })} onClick={() => ouvrirNouveauCanal(cat.id)}>
                      <Icon path={UI_ICONS.plus} size={13} strokeWidth={2} />
                    </button>
                  </div>
                  {open && cat.chans.length === 0 && <p className="px-2 py-1.5 text-xs text-fg-3">{tpl(c.group_empty, { action: t.cm_new_channel })}</p>}
                  {open && cat.chans.length > 0 && (
                    <ul className="mt-0.5 flex flex-col gap-0.5">
                      {cat.chans.map((ch) => {
                        const active = comSel === ch.id;
                        const autre = ch.direct ? correspondentOf(ch, sessionUser?.matricule) : undefined;
                        const nonLus = active ? 0 : (rtUnread[ch.id] ?? 0);
                        const enLigne = isOnline(autre, rtOnline);
                        return (
                          // Le raccourci carte d'un correspondant déployé vit À CÔTÉ du
                          // bouton du canal, pas dedans : un bouton ne s'imbrique pas.
                          <li key={ch.id} className="flex items-center gap-0.5">
                            <button
                              onClick={() => openChannel(ch.id)}
                              aria-current={active ? "true" : undefined}
                              className={`relative flex min-h-[34px] min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 text-start text-[13px] transition-colors max-lg:min-h-[44px] max-lg:text-sm ${
                                active
                                  ? "bg-surface font-semibold text-fg shadow-card before:absolute before:inset-y-2 before:start-0 before:w-[3px] before:rounded-full before:bg-accent-fill"
                                  : nonLus > 0
                                    ? "font-semibold text-fg hover:bg-surface-3"
                                    : "text-fg-2 hover:bg-surface-3 hover:text-fg"
                              }`}
                            >
                              {ch.direct ? (
                                <Presence online={enLigne} label={enLigne ? t.ch_online : t.ch_offline} className="w-3.5 justify-center" />
                              ) : (
                                <Icon path={ch.kind === "voice" ? UI_ICONS.voice : UI_ICONS.hash} size={14} className="shrink-0 text-fg-3" />
                              )}
                              <span className="min-w-0 flex-1 truncate">{ch.name}</span>
                              {ch.kind === "voice" && (voiceRooms[ch.id]?.length ?? 0) > 0 && (
                                <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[11px] tabular-nums text-emerald-700 dark:text-emerald-400">
                                  <Icon path={UI_ICONS.users} size={11} />
                                  <span aria-hidden="true">{voiceRooms[ch.id].length}</span>
                                  <span className="sr-only">{tpl(v.count, { n: voiceRooms[ch.id].length })}</span>
                                </span>
                              )}
                              {ch.members && !ch.direct && (
                                <span className="inline-flex shrink-0 text-fg-3" title={c.restricted}>
                                  <Icon path={UI_ICONS.key} size={12} />
                                  <span className="sr-only">{c.restricted}</span>
                                </span>
                              )}
                              {nonLus > 0 && (
                                <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-danger-600 px-1.5 font-mono text-[11px] font-bold tabular-nums text-white">
                                  <span aria-hidden="true">{nonLus > 99 ? "99+" : nonLus}</span>
                                  <span className="sr-only">{tpl(c.unread, { n: nonLus })}</span>
                                </span>
                              )}
                            </button>
                            {autre && <DeployedShortcut matricule={autre} />}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </nav>

        {/* Colonne 2 — fil / vocal */}
        <section
          aria-label={titreCanal || c.pick_channel}
          className={`min-h-0 min-w-0 flex-1 flex-col xl:flex ${mobileView === "chat" ? "flex" : "hidden"} ${mobileView === "members" ? "" : "lg:flex"}`}
        >
          <header className={paneHead}>
            {/* Retour à la liste des canaux — sous `lg` uniquement. */}
            <button onClick={() => setMobileView("chans")} title={t.back} aria-label={t.back} className={`${iconBtnCls} -ms-1.5 lg:hidden`}>
              <Icon path={UI_ICONS.arrowLeft} size={18} strokeWidth={2} className="rtl:rotate-180" />
            </button>
            {selChan && (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-3 text-fg-2 max-sm:hidden">
                <Icon path={selChan.direct ? UI_ICONS.users : isVoice ? UI_ICONS.voice : UI_ICONS.hash} size={16} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h2 className="flex min-w-0 items-center gap-1 text-sm font-semibold text-fg">
                {correspondant && <DeployedShortcut matricule={correspondant} />}
                {/* Sous `sm` la vignette du canal n'est pas affichée : le « # » la remplace dans le titre. */}
                <span className="min-w-0 truncate">
                  {selChan && !isVoice && !selChan.direct && <span aria-hidden="true" className="text-fg-3 sm:hidden"># </span>}
                  {selChan?.name}
                </span>
              </h2>
              {selChan?.direct ? (
                <p className="flex items-center gap-1.5 text-xs text-fg-2">
                  <Presence online={isOnline(correspondant, rtOnline)} label="" />
                  {isOnline(correspondant, rtOnline) ? t.ch_online : t.ch_offline}
                </p>
              ) : (
                (selChan?.topic || isVoice) && <p className="truncate text-xs text-fg-2">{selChan?.topic || t.cm_voice}</p>
              )}
            </div>
            {/* PARTICIPANTS du canal — révisable par la conduite, pas seulement par
                l'administration : convoquer un renfort ou relever une unité fait
                partie de la conduite, renommer et supprimer n'en font pas partie. */}
            {selChan && !isVoice && (
              <button
                onClick={ouvrirParticipants}
                title={t.cm_participants}
                aria-label={`${t.cm_participants} — ${selChan.name}`}
                className="cible-tactile flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line px-2 text-xs font-medium text-fg-2 transition-colors hover:border-line-strong hover:text-fg"
              >
                <Icon path={UI_ICONS.users} size={14} />
                <span className="tabular-nums">{selChan.members ? selChan.members.length : "∞"}</span>
              </button>
            )}
            {/* ADMINISTRATION DU CANAL — renommer et supprimer.
                Réservée à l'administration côté SERVEUR (`comms_admin:*`, ligne
                séparée de `comms`) : ce masquage n'est qu'un confort, l'API
                refuserait de toute façon. Un canal renommé sous les pieds d'une
                conduite en cours, ou supprimé avec sa conversation, ne se
                rattrape pas — d'où la séparation. */}
            {canAdmin && selChan && !isVoice && (
              <div className="flex shrink-0 items-center">
                <button
                  onClick={() => {
                    setRenomme(selChan.id);
                    setNouveauNom(selChan.name);
                  }}
                  title={t.cm_rename}
                  aria-label={`${t.cm_rename} — ${selChan.name}`}
                  className={iconBtnCls}
                >
                  <Icon path={UI_ICONS.edit} size={15} />
                </button>
                <button onClick={() => void supprimer(selChan.id)} title={t.cm_delete} aria-label={`${t.cm_delete} — ${selChan.name}`} className={dangerBtnCls}>
                  <Icon path={UI_ICONS.trash} size={15} />
                </button>
              </div>
            )}
            {/* Accès aux membres — sous `xl` leur colonne n'est pas affichée. */}
            <button onClick={() => setMobileView("members")} title={t.cm_members} aria-label={t.cm_members} className={`${iconBtnCls} -me-1.5 xl:hidden`}>
              <Icon path={UI_ICONS.sidebar} size={17} className="-scale-x-100 rtl:scale-x-100" />
            </button>
          </header>

          {!selChan && (
            <div className="flex min-h-0 flex-1 items-center justify-center p-6">
              <EmptyState label={comCats.length === 0 ? tpl(c.no_channel, { action: t.cm_new_cat }) : c.pick_channel} />
            </div>
          )}

          {selChan && !isVoice && (
            <>
              {/* Le défilant est en colonne inversée autour d'UN seul enfant : il
                  s'ouvre et reste calé sur le dernier message, images tardives
                  comprises, alors que les messages gardent leur ordre de lecture
                  dans le document. */}
              <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain">
                <div role="log" aria-label={tpl(c.thread_label, { canal: selChan.name })} className="flex flex-col gap-4 p-3 sm:p-4">
                  {msgs.length === 0 && !frappe && (
                    <p className="px-4 py-10 text-center text-[13px] text-fg-3">
                      {selChan.direct ? tpl(t.ch_start, { nom: selChan.name }) : c.thread_empty}
                    </p>
                  )}
                  <ol className="flex flex-col gap-4">
                    {msgs.map((m) => (
                      // Mes messages : en fin de ligne, sans portrait, signés « Vous ».
                      // Ceux des autres : en début de ligne, portrait et nom. La
                      // place et le libellé les distinguent ; la teinte ne fait qu'appuyer.
                      <li key={m.id} className={`flex items-start gap-2.5 ${m.mine ? "flex-row-reverse" : ""}`}>
                        {!m.mine && (
                          <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${PORTRAIT}`}>
                            {m.initials}
                          </span>
                        )}
                        <div className={`flex min-w-0 max-w-[85%] flex-col lg:max-w-[72%] ${m.mine ? "items-end" : "items-start"}`}>
                          <div className="flex flex-wrap items-center gap-x-2 text-xs">
                            {!m.mine && m.author && <DeployedShortcut matricule={m.author} />}
                            <span className="font-semibold text-fg">{m.mine ? c.you : m.who}</span>
                            <EventTime at={m.at} time={m.time} className="font-mono text-[11px] text-fg-3" />
                            {/* Les coches : sur MES messages d'une conversation directe. */}
                            {m.mine && correspondant && <Receipt state={receiptState(m, correspondant)} tone="list" />}
                          </div>
                          <div
                            className={`mt-1 min-w-0 max-w-full rounded-2xl border px-3 py-2 text-sm leading-relaxed text-fg ${
                              m.mine ? "rounded-se-md border-accent/35 bg-accent/10" : "rounded-ss-md border-line bg-surface-2"
                            }`}
                          >
                            {/* `dir="auto"` : un message en français reste lisible dans l'interface arabe, et l'inverse. */}
                            {m.txt && <p dir="auto" className="whitespace-pre-wrap break-words">{m.txt}</p>}
                            {m.attachment && <Attachment att={m.attachment} />}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                  {frappe && <TypingIndicator nom={frappe.nom} />}
                </div>
              </div>

              {/* Barre de saisie ancrée : seule la liste défile, la barre reste au
                  bas du panneau — dont la hauteur est bornée par le `h-dvh` de la
                  coquille (et non `100vh`), donc elle reste atteignable clavier
                  ouvert. */}
              <div className={`shrink-0 border-t border-line py-2 ps-2 sm:py-3 sm:ps-3 ${assistantVisible ? "pe-[4.75rem] xl:pe-3" : "pe-2 sm:pe-3"}`}>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  {/* Le fichier part dès qu'il est choisi, avec le texte tapé pour
                      légende : demander un second clic sur « envoyer » ferait perdre
                      la pièce à qui presse Entrée par réflexe. */}
                  <input
                    ref={fichierRef}
                    type="file"
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                    accept={ATTACHMENT_ACCEPT}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void joindre(f);
                    }}
                  />
                  <button onClick={() => fichierRef.current?.click()} disabled={envoiPJ} title={t.cm_attach} aria-label={t.cm_attach} className={`${iconBtnCls} !h-10 !w-10`}>
                    <Icon path={UI_ICONS.paperclip} size={17} />
                  </button>
                  <input
                    className="input-champ min-w-0 flex-1 text-base md:text-sm"
                    dir="auto"
                    placeholder={t.cm_msg_ph}
                    aria-label={tpl(c.message_label, { canal: selChan.name })}
                    value={msg}
                    onChange={(e) => {
                      setMsg(e.target.value);
                      // Le correspondant d'une conversation directe voit qu'on écrit.
                      if (selChan?.direct && e.target.value) rtSendTyping(selChan.id);
                    }}
                    onKeyDown={onMsgKey}
                  />
                  <button className="btn-primaire h-10 shrink-0 px-3.5 max-lg:h-11" onClick={send} title={t.send} aria-label={t.send} disabled={envoiPJ || !msg.trim()}>
                    <Icon path={UI_ICONS.send} size={16} strokeWidth={2} />
                  </button>
                </div>
                {(envoiPJ || erreurPJ) && (
                  <p role={erreurPJ ? "alert" : "status"} className={`px-1 pt-1.5 text-xs font-medium ${erreurPJ ? "text-red-700 dark:text-danger-400" : "text-fg-2"}`}>
                    {erreurPJ ?? t.cm_attach_sending}
                  </p>
                )}
              </div>
            </>
          )}

          {/* Salle vocale : la liste vient du serveur, la voix passe d'un poste à l'autre (ADR 0029). */}
          {isVoice && selChan && <VoiceRoomPanel channel={selChan} />}
        </section>

        {/* Colonne 3 — membres */}
        <aside
          aria-label={t.cm_members}
          className={`min-h-0 w-full min-w-0 flex-col border-line lg:flex-1 xl:flex xl:w-60 xl:flex-none xl:border-s ${mobileView === "members" ? "flex" : "hidden"}`}
        >
          <div className={paneHead}>
            {/* Retour au fil — sous `xl` seulement : au-dessus, la colonne est permanente. */}
            <button onClick={() => setMobileView("chat")} title={t.back} aria-label={t.back} className={`${iconBtnCls} -ms-1.5 xl:hidden`}>
              <Icon path={UI_ICONS.arrowLeft} size={18} strokeWidth={2} className="rtl:rotate-180" />
            </button>
            <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">{t.cm_members}</h2>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pb-20">
            {/* Présence réelle : elle vient des flux temps réel ouverts — un compte
                est en ligne tant que sa connexion l'est, et fermer l'onglet suffit
                à l'en retirer. */}
            <section aria-labelledby="membres-en-ligne">
              <h3 id="membres-en-ligne" className="surtitre flex items-center gap-1.5 px-1">
                {t.cm_online_real}
                <span className="rounded-full bg-surface-3 px-1.5 font-mono tabular-nums text-fg-2">{rtOnline.length}</span>
              </h3>
              {rtOnline.length === 0 ? (
                <p className="mt-2 px-1 text-xs leading-snug text-fg-2">{t.cm_offline_real}</p>
              ) : (
                <ul className="mt-1.5 flex flex-col gap-0.5">
                  {rtOnline.map((u) => (
                    // Double-clic sur la ligne ou bouton en bout de ligne : la
                    // conversation directe avec ce compte — jamais avec soi-même.
                    <li
                      key={u.matricule}
                      className={`flex items-center gap-2 rounded-lg px-1.5 py-1.5 ${isSelf(u.matricule) ? "" : "select-none transition-colors hover:bg-surface-2"}`}
                      title={isSelf(u.matricule) ? undefined : t.cm_dm_hint}
                      onDoubleClick={() => ouvrirDirect(u.matricule)}
                    >
                      <span className="relative shrink-0">
                        <span aria-hidden="true" className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-semibold ${isSelf(u.matricule) ? "bg-accent-fill text-accent-on" : PORTRAIT}`}>
                          {initials(nomDe(u.matricule))}
                        </span>
                        {/* Propriété logique : la pastille reste du bon côté en RTL. */}
                        <span aria-hidden="true" className="absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-surface bg-emerald-500" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1">
                          {/* Déployé sur une opération : le raccourci mène à sa position sur la carte. */}
                          <DeployedShortcut matricule={u.matricule} />
                          <span className="min-w-0 truncate text-[13px] font-medium text-fg">{nomDe(u.matricule)}</span>
                          {isSelf(u.matricule) && <span className="shrink-0 text-xs text-fg-3">· {c.you}</span>}
                        </span>
                        <span className="block truncate text-xs text-fg-3">
                          {mods.roles[u.role as Role] ?? u.role}
                          {/* Deux onglets d'un même officier font UN présent : on le dit
                              plutôt que de le compter deux fois. */}
                          {u.sessions > 1 && ` · ${tpl(c.sessions, { n: u.sessions })}`}
                        </span>
                      </span>
                      {!isSelf(u.matricule) && (
                        <button onClick={() => ouvrirDirect(u.matricule)} title={tpl(c.dm, { nom: nomDe(u.matricule) })} aria-label={tpl(c.dm, { nom: nomDe(u.matricule) })} className={iconBtnCls}>
                          <Icon path={UI_ICONS.send} size={14} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Qui reçoit ce canal : ses participants s'il est restreint, sinon tout le monde. */}
            {selChan && !isVoice && !selChan.direct && (
              <section aria-labelledby="membres-canal" className="mt-5">
                <div className="flex items-center gap-1.5 px-1">
                  <h3 id="membres-canal" className="surtitre flex min-w-0 flex-1 items-center gap-1.5">
                    <span className="truncate">{c.channel_members}</span>
                    {selChan.members && <span className="rounded-full bg-surface-3 px-1.5 font-mono tabular-nums text-fg-2">{selChan.members.length}</span>}
                  </h3>
                  <button onClick={ouvrirParticipants} className="shrink-0 rounded-md px-1.5 py-0.5 text-xs font-medium text-accent transition-colors hover:bg-accent/10 max-lg:min-h-[44px]">
                    {c.manage}
                  </button>
                </div>
                {!selChan.members ? (
                  <p className="mt-2 px-1 text-xs leading-snug text-fg-2">{t.cm_chan_open}</p>
                ) : (
                  <ul className="mt-1.5 flex flex-col">
                    {selChan.members.map((mat) => {
                      const enLigne = isOnline(mat, rtOnline);
                      return (
                        <li key={mat} className="flex min-w-0 items-center gap-2 px-1.5 py-1">
                          <Presence online={enLigne} label={enLigne ? t.ch_online : t.ch_offline} />
                          <span className={`min-w-0 flex-1 truncate text-[13px] ${enLigne ? "text-fg" : "text-fg-2"}`}>{nomDe(mat)}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}
          </div>
        </aside>
      </div>

      {participantsOuvert && selChan && (
        <Modal open title={`${t.cm_participants} — ${selChan.name}`} onClose={() => setParticipantsOuvert(false)} size="md">
          <div className="space-y-4">
            {!selChan.members && (
              <p className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs leading-relaxed text-fg-2">{t.cm_participants_open}</p>
            )}

            {participants.length > 0 && (
              <div>
                <div className="mb-1 flex items-baseline justify-between gap-2">
                  <span className={`${fieldLabel} mb-0`}>{t.cm_participants}</span>
                  <span className="text-xs tabular-nums text-fg-3">{tpl(t.cm_participants_count, { n: participants.length })}</span>
                </div>
                <ul className={`${listBox} max-h-44`}>
                  {participants.map((m) => (
                    <li key={m} className={listRow}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-fg">{nomDe(m)}</span>
                        <span className="block truncate font-mono text-[11px] text-fg-3">{m}</span>
                      </span>
                      <button
                        onClick={() => void retirer(m)}
                        disabled={majParticipants}
                        title={t.cm_participants_remove}
                        aria-label={`${t.cm_participants_remove} — ${nomDe(m)}`}
                        className={dangerBtnCls}
                      >
                        <Icon path={UI_ICONS.close} size={14} strokeWidth={2.5} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <label htmlFor="cm-convoquer" className={fieldLabel}>{t.cm_participants_add}</label>
              <input
                id="cm-convoquer"
                className="input-champ mb-2 w-full text-base md:text-sm"
                placeholder={t.cm_chan_members_search}
                value={rechercheParticipant}
                onChange={(e) => setRechercheParticipant(e.target.value)}
              />
              <div className={`${listBox} max-h-44`}>
                {aConvoquer.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-fg-3">{t.cm_chan_members_none}</p>
                ) : (
                  aConvoquer.map((u) => (
                    <button
                      key={u.matricule}
                      onClick={() => void convoquer(u.matricule)}
                      disabled={majParticipants}
                      className={`${listRow} w-full text-start transition-colors hover:bg-surface-2 disabled:opacity-40`}
                    >
                      <Icon path={UI_ICONS.plus} size={14} strokeWidth={2.2} className="shrink-0 text-accent" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-fg">{nomAvecGrade(u)}</span>
                        <span className="block truncate font-mono text-[11px] text-fg-3">{u.matricule}</span>
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="flex justify-end">
              <button className="btn-secondaire text-sm" onClick={() => setParticipantsOuvert(false)}>
                {t.cp_close}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {newChanCat && (
        <Modal open title={t.cm_new_channel} onClose={fermerNouveauCanal} size="md">
          <div className="space-y-4">
            <div>
              <span className={fieldLabel}>{v.kind}</span>
              <Segmented
                label={v.kind}
                value={newChanKind}
                onChange={setNewChanKind}
                options={[
                  { value: "text", label: v.kind_text },
                  { value: "voice", label: v.kind_voice },
                ]}
              />
              {newChanKind === "voice" && <p className="mt-1.5 text-xs leading-relaxed text-fg-3">{tpl(v.kind_voice_hint, { max: voiceMax })}</p>}
            </div>
            <div>
              <label className={fieldLabel} htmlFor="cm-nouveau-canal">
                {t.cm_channel_name}
              </label>
              <input
                id="cm-nouveau-canal"
                className="input-champ w-full text-base md:text-sm"
                placeholder={newChanKind === "voice" ? v.room_name_ph : t.cm_new_chan}
                value={newChan}
                onChange={(e) => setNewChan(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && newChan.trim()) creerCanal(); }}
                maxLength={60}
                autoFocus
              />
            </div>

            <div>
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <label htmlFor="cm-membres" className={`${fieldLabel} mb-0`}>{t.cm_chan_members}</label>
                <span className="text-xs tabular-nums text-fg-3">
                  {newChanMembres.length > 0 ? tpl(t.cm_chan_members_count, { n: newChanMembres.length }) : t.cm_chan_open}
                </span>
              </div>
              <input
                id="cm-membres"
                className="input-champ mb-2 w-full text-base md:text-sm"
                placeholder={t.cm_chan_members_search}
                value={rechercheMembre}
                onChange={(e) => setRechercheMembre(e.target.value)}
              />
              <div className={`${listBox} max-h-56`}>
                {annuaireFiltre.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-fg-3">{t.cm_chan_members_none}</p>
                ) : (
                  annuaireFiltre.map((u) => {
                    const choisi = newChanMembres.includes(u.matricule);
                    return (
                      <label key={u.matricule} className={`${listRow} cursor-pointer transition-colors ${choisi ? "bg-accent/10" : "hover:bg-surface-2"}`}>
                        <input type="checkbox" className="size-4 shrink-0 accent-accent-fill" checked={choisi} onChange={() => basculerMembre(u.matricule)} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-fg">{nomAvecGrade(u)}</span>
                          <span className="block truncate font-mono text-[11px] text-fg-3">{u.matricule}</span>
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-fg-3">{t.cm_chan_members_hint}</p>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermerNouveauCanal}>
                {t.cancel}
              </button>
              <button className="btn-primaire text-sm" onClick={creerCanal} disabled={!newChan.trim()}>
                {t.lbl_create}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {renomme && (
        <Modal open title={t.cm_rename} onClose={() => setRenomme(null)} size="sm">
          <div className="space-y-3">
            <div>
              <label className={fieldLabel} htmlFor="cm-nom">
                {t.cm_channel_name}
              </label>
              <input id="cm-nom" className="input-champ w-full text-base md:text-sm" value={nouveauNom} onChange={(e) => setNouveauNom(e.target.value)} maxLength={60} autoFocus />
            </div>
            <p className="text-xs leading-relaxed text-fg-3">{t.cm_admin_only}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button className="btn-discret text-sm max-lg:min-h-[44px]" onClick={() => setRenomme(null)}>
                {t.cancel}
              </button>
              <button className="btn-primaire text-sm" onClick={() => void renommer()} disabled={!nouveauNom.trim()}>
                {t.save}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
