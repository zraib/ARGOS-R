"use client";

// ============================================================================
// IRIS — le centre de communication, sur toute l'interface (ADR 0052)
//
// Trois plans : à gauche les canaux, au centre le plan des transmissions ou le
// fil ouvert, à droite le dossier du canal. Le canal ouvert est dans l'adresse
// (`?canal=…`) : une alerte, un appel en cours, une fenêtre flottante y mènent.
// Au téléphone, un plan à la fois.
// ============================================================================

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ChannelDossier } from "@/components/comms/ChannelDossier";
import { ChannelList } from "@/components/comms/ChannelList";
import { FlashModal } from "@/components/comms/FlashModal";
import { NewChannelModal } from "@/components/comms/NewChannelModal";
import { ThreadPane } from "@/components/comms/ThreadPane";
import { TransmissionPlan } from "@/components/comms/TransmissionPlan";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import type { ChannelFilter } from "@/lib/comms/channels";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import { useCan } from "@/lib/usePermissions";

/** À partir de cette largeur, le dossier tient à côté du fil. */
const WIDE = "(min-width: 1280px)";

export function CommsConsole() {
  const m = useModules();
  const t = useDict();
  const l = m.comms.list;
  const path = usePathname();
  const asked = useSearchParams().get("canal");
  const status = useArgos((s) => s.comStatus);
  const link = useArgos((s) => s.rtStatus);
  const permissions = useArgos((s) => s.permissions);
  const channel = useArgos((s) => (asked ? s.comChannels.find((c) => c.id === asked) : undefined));
  const loadComms = useArgos((s) => s.loadComms);
  const loadContacts = useArgos((s) => s.loadContacts);
  const loadVoice = useArgos((s) => s.loadVoice);
  const openThread = useArgos((s) => s.openThread);
  const [filter, setFilter] = useState<ChannelFilter>("all");
  const [dossier, setDossier] = useState(false);
  const [creating, setCreating] = useState(false);
  const mayFlash = useCan("flash:create");
  const [flash, setFlash] = useState(false);
  const [planOnPhone, setPlanOnPhone] = useState(false);
  const [missing, setMissing] = useState<string | null>(null);

  useEffect(() => setDossier(window.matchMedia(WIDE).matches), []);
  useEffect(() => {
    if (permissions === null) return;
    void loadComms();
    void loadContacts();
    void loadVoice();
  }, [permissions, loadComms, loadContacts, loadVoice]);

  // Un canal demandé par l'adresse mais absent de la liste : vide pour un compte qui le lit, ou hors de sa portée.
  useEffect(() => {
    if (!asked || channel || status !== "ready") return;
    let live = true;
    void openThread(asked).then((r) => {
      if (live && r !== "ready") setMissing(asked);
    });
    return () => {
      live = false;
    };
  }, [asked, channel, status, openThread]);

  const pick = useCallback(
    (id: string | null) => {
      const q = new URLSearchParams(window.location.search);
      const from = q.get("canal");
      if (id) q.set("canal", id);
      else q.delete("canal");
      const tail = q.toString();
      const url = tail ? `${path}?${tail}` : path;
      // Entrer dans un canal laisse un pas à « Précédent » ; passer de l'un à l'autre, non.
      if (id && !from) window.history.pushState(null, "", url);
      else window.history.replaceState(null, "", url);
      setMissing(null);
      setPlanOnPhone(false);
      if (!window.matchMedia(WIDE).matches) setDossier(false);
    },
    [path],
  );

  if (status === "idle") return <div className="p-4"><EmptyState carte label={l.loading} /></div>;
  if (status === "denied") return <div className="p-4"><EmptyState carte label={l.denied} /></div>;

  const inside = asked !== null || planOnPhone;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {link !== "open" && (
        <p role="status" className="flex shrink-0 items-center gap-2 border-b border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-800 dark:text-amber-400">
          <Icon path={UI_ICONS.alert} size={13} className="shrink-0" />
          {link === "connecting" ? t.notif_connecting : t.cm_stream_down}
        </p>
      )}
      <div className="relative flex min-h-0 flex-1">
        <aside aria-label={l.title} className={`flex min-h-0 w-full flex-col bg-surface lg:w-[340px] lg:shrink-0 lg:border-e lg:border-line ${inside ? "max-lg:hidden" : ""}`}>
          <ChannelList
            current={asked}
            onPlan={!asked}
            filter={filter}
            onFilter={setFilter}
            onPick={pick}
            onOpenPlan={() => {
              pick(null);
              setPlanOnPhone(true);
            }}
            onNew={() => setCreating(true)}
          />
        </aside>

        <section className={`flex min-h-0 min-w-0 flex-1 flex-col ${inside ? "" : "max-lg:hidden"}`}>
          {channel ? (
            <ThreadPane key={channel.id} channel={channel} dossierOpen={dossier} onDossier={() => setDossier((x) => !x)} onBack={() => pick(null)} />
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <button type="button" onClick={() => pick(null)} className="btn-discret cible-tactile m-2 mb-0 text-sm lg:hidden">
                <Icon path={UI_ICONS.arrowLeft} size={14} className="rtl:-scale-x-100" />
                {l.back}
              </button>
              {asked ? (
                <div className="p-4">
                  <EmptyState carte label={missing === asked ? m.comms.thread.missing : l.loading}>
                    {missing === asked && (
                      <button type="button" className="btn-secondaire mx-auto mt-3 flex text-sm" onClick={() => pick(null)}>
                        {m.comms.thread.back_to_plan}
                      </button>
                    )}
                  </EmptyState>
                </div>
              ) : (
                <TransmissionPlan
                  filter={filter}
                  onFilter={setFilter}
                  onPick={pick}
                  actions={
                    mayFlash && (
                      <button type="button" className="btn-secondaire cible-tactile text-sm" onClick={() => setFlash(true)}>
                        <Icon path={UI_ICONS.flash} size={15} className="text-red-700 dark:text-danger-400" />
                        {m.comms.flash.title}
                      </button>
                    )
                  }
                />
              )}
            </div>
          )}
        </section>

        {channel && dossier && (
          <aside aria-label={m.comms.dossier.title} className="absolute inset-y-0 end-0 z-20 flex min-h-0 w-full flex-col border-line bg-surface shadow-overlay sm:w-[340px] sm:border-s xl:static xl:w-[320px] xl:shrink-0 xl:shadow-none">
            <ChannelDossier key={channel.id} channel={channel} onClose={() => setDossier(false)} onPick={pick} onGone={() => pick(null)} />
          </aside>
        )}
      </div>

      {flash && (
        <FlashModal
          onClose={() => setFlash(false)}
          onSent={(id) => {
            setFlash(false);
            pick(id);
          }}
        />
      )}
      {creating && (
        <NewChannelModal
          onClose={() => setCreating(false)}
          onOpened={(id) => {
            setCreating(false);
            pick(id);
          }}
        />
      )}
    </div>
  );
}
