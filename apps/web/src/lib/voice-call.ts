// ============================================================================
// lib/voice-call.ts — la liaison vocale d'un onglet (ADR 0029)
//
// UNE liaison par onglet, tenue HORS du magasin : des connexions WebRTC, un
// micro, des éléments audio, rien de sérialisable. Elle survit à la
// navigation entre écrans (on reste dans la salle en ouvrant la carte) et se
// lit par `subscribe` / `getSnapshot` (voir `useVoiceCall`).
//
// MAILLAGE. Chaque participant a une liaison directe avec chacun des autres.
// Celui qui ENTRE ouvre une liaison vers chaque présent (il envoie l'offre) ;
// les présents ne font que répondre. Personne d'autre n'initie : deux postes
// ne s'envoient jamais d'offre en même temps.
//
// Le serveur relaie les offres, réponses et candidats réseau, et ne voit
// jamais la voix.
// ============================================================================

import { api } from "@/lib/api";
import { tabId } from "@/lib/realtime/tab";
import {
  goneKeys,
  levelOf,
  micProblem,
  micSupport,
  myStanding,
  newSession,
  peerKey,
  serverProblem,
  speakingNow,
  type VoiceJoined,
  type VoiceParticipant,
  type VoiceProblem,
  type VoiceRooms,
  type VoiceSignalEvent,
} from "@/lib/voice";

export type PeerLink = "connecting" | "connected" | "failed";

export interface CallSnapshot {
  status: "idle" | "joining" | "in_call";
  /** La salle où l'on est (ou où l'on entre). */
  channelId: string | null;
  muted: boolean;
  /** Le dernier empêchement, et la salle qu'il concerne. */
  problem: VoiceProblem | null;
  problemChannel: string | null;
  /** Qui parle : clé de participant (`peerKey`), et `me` pour soi. */
  speaking: Record<string, boolean>;
  /** État de la liaison avec chaque autre participant. */
  links: Record<string, PeerLink>;
  /** Soi, tel que le serveur l'a inscrit. */
  me: { matricule: string; session: string } | null;
}

const IDLE: CallSnapshot = {
  status: "idle",
  channelId: null,
  muted: false,
  problem: null,
  problemChannel: null,
  speaking: {},
  links: {},
  me: null,
};

interface Peer {
  key: string;
  matricule: string;
  session: string;
  pc: RTCPeerConnection;
  audio: HTMLAudioElement | null;
  analyser: AnalyserNode | null;
  lastLoudAt: number;
  /** Candidats arrivés avant la description distante. */
  pending: RTCIceCandidateInit[];
  /** Les opérations sur une liaison s'enchaînent, jamais en parallèle. */
  chain: Promise<void>;
}

const METER_MS = 120;

class VoiceCall {
  private snap: CallSnapshot = IDLE;
  private readonly listeners = new Set<() => void>();
  private stream: MediaStream | null = null;
  private session: string | null = null;
  private iceServers: RTCIceServer[] = [];
  private readonly peers = new Map<string, Peer>();
  /** Candidats reçus d'un participant dont l'offre n'est pas encore arrivée. */
  private readonly early = new Map<string, RTCIceCandidateInit[]>();
  /** Messages reçus pendant l'entrée, rejoués une fois dans la salle. */
  private buffered: VoiceSignalEvent[] = [];
  private ctx: AudioContext | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localLoudAt = 0;
  private meter: ReturnType<typeof setInterval> | null = null;
  /** Chaque entrée a son numéro : une entrée abandonnée en cours de route ne s'achève pas. */
  private attempt = 0;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): CallSnapshot => this.snap;

  private update(patch: Partial<CallSnapshot>): void {
    this.snap = { ...this.snap, ...patch };
    for (const l of this.listeners) l();
  }

  /** Efface l'empêchement affiché. */
  clearProblem(): void {
    if (this.snap.problem) this.update({ problem: null, problemChannel: null });
  }

  /**
   * Entrer dans une salle : le micro d'abord (le navigateur demande la
   * permission), puis le serveur, puis une liaison vers chaque présent. Rend
   * la réponse du serveur, ou `null` si l'on n'est pas entré (le motif est
   * dans `problem`).
   */
  async join(channelId: string): Promise<VoiceJoined | null> {
    if (this.snap.channelId === channelId && this.snap.status !== "idle") return null;
    if (this.snap.status !== "idle") this.teardown();
    const support = micSupport({
      isSecureContext: typeof window !== "undefined" ? window.isSecureContext : undefined,
      hasGetUserMedia: typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia,
      hasPeerConnection: typeof RTCPeerConnection !== "undefined",
    });
    if (support !== "ok") {
      this.update({ problem: support, problemChannel: channelId });
      return null;
    }
    const attempt = ++this.attempt;
    const session = newSession();
    this.session = session;
    this.buffered = [];
    this.update({ ...IDLE, status: "joining", channelId });

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
    } catch (e) {
      if (attempt === this.attempt) this.fail(micProblem(e), channelId);
      return null;
    }
    if (attempt !== this.attempt) {
      stream.getTracks().forEach((t) => t.stop());
      return null;
    }
    this.stream = stream;

    let joined: VoiceJoined | undefined;
    try {
      const res = await api.joinVoice(channelId, session, tabId());
      if (!res.data) {
        if (attempt === this.attempt) this.fail(serverProblem(res.response.status), channelId);
        return null;
      }
      joined = res.data;
    } catch {
      if (attempt === this.attempt) this.fail("network", channelId);
      return null;
    }
    if (attempt !== this.attempt) {
      // Quitté pendant l'entrée : on ressort aussitôt.
      void api.leaveVoice(channelId, session).catch(() => undefined);
      return null;
    }

    this.iceServers = joined.iceServers as RTCIceServer[];
    const me = joined.participants.find((p) => p.session === session);
    this.startMeter(stream);
    this.update({ status: "in_call", channelId, me: me ? { matricule: me.matricule, session } : null });
    for (const p of joined.participants) if (p.session !== session) this.connect(p, true);
    const replay = this.buffered;
    this.buffered = [];
    for (const ev of replay) this.onSignal(ev);
    return joined;
  }

  /** Sortir de la salle. */
  async leave(): Promise<void> {
    const { channelId } = this.snap;
    const session = this.session;
    this.attempt++;
    this.teardown();
    this.update({ problem: null, problemChannel: null });
    if (channelId && session) await api.leaveVoice(channelId, session).catch(() => undefined);
  }

  /** La page se ferme : la sortie part quand même (`keepalive`). */
  leaveOnUnload(): void {
    const { channelId, status } = this.snap;
    if (status === "idle" || !channelId || !this.session) return;
    void api.leaveVoice(channelId, this.session, true).catch(() => undefined);
  }

  /** Couper ou rouvrir son micro ; les autres le voient dans la liste. */
  setMuted(muted: boolean): void {
    if (this.snap.status !== "in_call" || !this.snap.channelId || !this.session) return;
    for (const t of this.stream?.getAudioTracks() ?? []) t.enabled = !muted;
    this.update({ muted, speaking: { ...this.snap.speaking, me: false } });
    void api.muteVoice(this.snap.channelId, this.session, muted).catch(() => undefined);
  }

  /** La liste d'une salle a changé (événement `voice`). */
  onRoom(channelId: string, participants: VoiceParticipant[]): void {
    if (this.snap.status !== "in_call" || channelId !== this.snap.channelId || !this.snap.me) return;
    const standing = myStanding(participants, this.snap.me);
    if (standing !== "present") {
      this.attempt++;
      this.teardown();
      this.update({ problem: standing, problemChannel: channelId });
      return;
    }
    for (const key of goneKeys([...this.peers.keys()], participants)) this.closePeer(key);
    // Les nouveaux venus ouvrent eux-mêmes la liaison : on attend leur offre.
  }

  /** Relecture des salles (reconnexion du flux) : même traitement qu'un événement. */
  resync(rooms: VoiceRooms): void {
    if (this.snap.status === "in_call" && this.snap.channelId) this.onRoom(this.snap.channelId, rooms[this.snap.channelId] ?? []);
  }

  /** Un message de mise en relation est arrivé pour cet onglet. */
  onSignal(ev: VoiceSignalEvent): void {
    if (!this.session || ev.toSession !== this.session || ev.channelId !== this.snap.channelId) return;
    if (this.snap.status === "joining") {
      this.buffered.push(ev);
      return;
    }
    if (this.snap.status !== "in_call") return;
    const key = peerKey(ev.from);
    if (ev.candidate) {
      const init: RTCIceCandidateInit = {
        candidate: ev.candidate.candidate,
        sdpMid: ev.candidate.sdpMid ?? null,
        sdpMLineIndex: ev.candidate.sdpMLineIndex ?? null,
      };
      const peer = this.peers.get(key);
      if (!peer) {
        this.early.set(key, [...(this.early.get(key) ?? []), init]);
        return;
      }
      this.enqueue(peer, async () => {
        if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(init);
        else peer.pending.push(init);
      });
      return;
    }
    const desc = ev.description;
    if (!desc) return;
    if (desc.type === "offer") {
      // Un participant (re)vient : une offre neuve remplace toute liaison précédente avec lui.
      if (this.peers.has(key)) this.closePeer(key, false);
      const peer = this.connect({ matricule: ev.from.matricule, session: ev.from.session }, false);
      if (!peer) return;
      this.enqueue(peer, async () => {
        await peer.pc.setRemoteDescription({ type: "offer", sdp: desc.sdp });
        await this.flush(peer);
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        this.send(peer, { description: { type: "answer", sdp: answer.sdp ?? "" } });
      });
      return;
    }
    const peer = this.peers.get(key);
    if (!peer) return;
    this.enqueue(peer, async () => {
      if (peer.pc.signalingState !== "have-local-offer") return;
      await peer.pc.setRemoteDescription({ type: "answer", sdp: desc.sdp });
      await this.flush(peer);
    });
  }

  // ---------------------------------------------------------------------------

  private fail(problem: VoiceProblem, channelId: string): void {
    this.teardown();
    this.update({ problem, problemChannel: channelId });
  }

  private enqueue(peer: Peer, op: () => Promise<void>): void {
    peer.chain = peer.chain.then(op).catch(() => this.setLink(peer.key, "failed"));
  }

  private async flush(peer: Peer): Promise<void> {
    const list = [...(this.early.get(peer.key) ?? []), ...peer.pending];
    this.early.delete(peer.key);
    peer.pending = [];
    for (const c of list) await peer.pc.addIceCandidate(c).catch(() => undefined);
  }

  /** Ouvre la liaison avec un participant ; `offer` : c'est nous qui l'appelons. */
  private connect(p: { matricule: string; session: string }, offer: boolean): Peer | null {
    if (!this.stream) return null;
    const key = peerKey(p);
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const peer: Peer = { key, matricule: p.matricule, session: p.session, pc, audio: null, analyser: null, lastLoudAt: 0, pending: [], chain: Promise.resolve() };
    this.peers.set(key, peer);
    for (const track of this.stream.getTracks()) pc.addTrack(track, this.stream);
    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      this.send(peer, { candidate: { candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex } });
    };
    pc.ontrack = (e) => this.hear(peer, e.streams[0] ?? new MediaStream([e.track]));
    pc.onconnectionstatechange = () => {
      if (this.peers.get(key) !== peer) return;
      const s = pc.connectionState;
      if (s === "connected") this.setLink(key, "connected");
      else if (s === "failed") this.setLink(key, "failed");
      else if (s === "new" || s === "connecting" || s === "disconnected") this.setLink(key, "connecting");
    };
    this.setLink(key, "connecting");
    if (offer) {
      this.enqueue(peer, async () => {
        const o = await pc.createOffer();
        await pc.setLocalDescription(o);
        this.send(peer, { description: { type: "offer", sdp: o.sdp ?? "" } });
      });
    }
    return peer;
  }

  /** Joue la voix d'un participant et la mesure (pour l'anneau « parle »). */
  private hear(peer: Peer, stream: MediaStream): void {
    if (this.peers.get(peer.key) !== peer) return;
    if (!peer.audio) {
      const el = new Audio();
      el.autoplay = true;
      peer.audio = el;
    }
    peer.audio.srcObject = stream;
    void peer.audio.play().catch(() => undefined);
    if (this.ctx && !peer.analyser) {
      try {
        const analyser = this.ctx.createAnalyser();
        analyser.fftSize = 512;
        this.ctx.createMediaStreamSource(stream).connect(analyser);
        peer.analyser = analyser;
      } catch {
        // Sans mesure, la voix passe quand même ; seul l'anneau manque.
      }
    }
  }

  private send(peer: Peer, body: { description?: { type: "offer" | "answer"; sdp: string }; candidate?: { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null } }): void {
    const { channelId } = this.snap;
    if (!channelId || !this.session) return;
    void api
      .sendVoiceSignal(channelId, { session: this.session, to: { matricule: peer.matricule, session: peer.session }, ...body })
      .catch(() => undefined);
  }

  private setLink(key: string, link: PeerLink): void {
    if (this.snap.links[key] === link) return;
    this.update({ links: { ...this.snap.links, [key]: link } });
  }

  private closePeer(key: string, notify = true): void {
    const peer = this.peers.get(key);
    if (!peer) return;
    this.peers.delete(key);
    this.early.delete(key);
    peer.pc.onicecandidate = null;
    peer.pc.ontrack = null;
    peer.pc.onconnectionstatechange = null;
    peer.pc.close();
    if (peer.audio) {
      peer.audio.pause();
      peer.audio.srcObject = null;
    }
    peer.analyser?.disconnect();
    if (notify) {
      const { [key]: _l, ...links } = this.snap.links;
      const { [key]: _s, ...speaking } = this.snap.speaking;
      this.update({ links, speaking });
    }
  }

  private startMeter(stream: MediaStream): void {
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      this.ctx = Ctx ? new Ctx() : null;
      if (this.ctx) {
        const analyser = this.ctx.createAnalyser();
        analyser.fftSize = 512;
        this.ctx.createMediaStreamSource(stream).connect(analyser);
        this.localAnalyser = analyser;
        void this.ctx.resume().catch(() => undefined);
      }
    } catch {
      this.ctx = null;
    }
    const buf = new Uint8Array(512);
    const measure = (analyser: AnalyserNode | null, lastLoudAt: number, now: number) => {
      if (!analyser) return { speaking: false, lastLoudAt };
      analyser.getByteTimeDomainData(buf);
      return speakingNow(levelOf(buf), lastLoudAt, now);
    };
    this.meter = setInterval(() => {
      const now = Date.now();
      const next: Record<string, boolean> = {};
      const mine = measure(this.snap.muted ? null : this.localAnalyser, this.localLoudAt, now);
      this.localLoudAt = mine.lastLoudAt;
      next.me = mine.speaking;
      for (const peer of this.peers.values()) {
        const r = measure(peer.analyser, peer.lastLoudAt, now);
        peer.lastLoudAt = r.lastLoudAt;
        next[peer.key] = r.speaking;
      }
      const before = this.snap.speaking;
      const changed = Object.keys(next).length !== Object.keys(before).length || Object.keys(next).some((k) => next[k] !== before[k]);
      if (changed) this.update({ speaking: next });
    }, METER_MS);
  }

  /** Tout fermer, côté poste seulement (le serveur est prévenu par l'appelant, s'il y a lieu). */
  private teardown(): void {
    for (const key of [...this.peers.keys()]) this.closePeer(key, false);
    this.early.clear();
    this.buffered = [];
    if (this.meter) clearInterval(this.meter);
    this.meter = null;
    this.localAnalyser = null;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.session = null;
    this.update({ ...IDLE, problem: this.snap.problem, problemChannel: this.snap.problemChannel });
  }
}

/** La liaison vocale de cet onglet. */
export const voiceCall = new VoiceCall();
