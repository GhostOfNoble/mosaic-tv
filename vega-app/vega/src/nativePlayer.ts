import { NuvioEngine } from "nuvio-engine-vega";
import { missingHevcDecoder, UnsupportedVideoCodec } from "./videoCapabilities";
import { VideoPlayer } from "@amazon-devices/react-native-w3cmedia";
import { cbc } from "@noble/ciphers/aes.js";
import {
  CencDecryptor,
  hasFragments,
  InitRegistry,
  removeDrmSignaling,
  type BlockCipher
} from "./cenc";
import {
  AdaptiveAudioMeter,
  clearAdaptiveAudioSink,
  installAdaptiveAudioTap,
  setAdaptiveAudioSink
} from "./adaptiveAudioMeter";
import { FileSource } from "./fileSource";
import { frozenStep, openEnded, openStarted } from "./openGuard";
import { getShaka } from "./shaka";

export type Scaling = string;
// Parts of the screen, 0 to 1.
export type VideoWindow = { left: number; top: number; width: number; height: number };
type Headers = Record<string, string>;
type Track = { label: string; language: string; codec: string; enabled: boolean };
type AudioDelay = { delayMs: number; language: string | null } | null;
type Send = (session: number, message: object) => void;

const EVENTS = ["loadedmetadata", "canplay", "playing", "waiting", "pause", "ended"];
// Raw live channels show their picture about three seconds after opening.
const SILENT_START = 4000;
const MIME = { hls: "application/x-mpegurl", dash: "application/dash+xml" };
const nativeCtr: BlockCipher = async (key, iv, data) => {
  const { subtle } = (globalThis as any).crypto;
  const name = { name: "AES-CTR", counter: iv, length: 64 };
  const secret = await subtle.importKey("raw", key.slice().buffer, name, true, ["decrypt"]);
  return new Uint8Array(await subtle.decrypt(name, secret, data.buffer));
};

// A stuck request must not keep the next video from opening.
const settled = (task: unknown) =>
  Promise.race([task, new Promise((resolve) => setTimeout(resolve, 3000))]);

function adaptiveKind(url: string, mimeType: string) {
  if (/mpegurl/i.test(mimeType) || /\.m3u8(?:[?#]|$)/i.test(url)) return "hls";
  if (/dash\+xml/i.test(mimeType) || /\.mpd(?:[?#]|$)/i.test(url)) return "dash";
  return null;
}

class Session {
  video: any = null;
  file: FileSource | null = null;
  adaptiveMeter: AdaptiveAudioMeter | null = null;
  adaptive: any = null;
  closed = false;
  // The source has been handed to the player, which may not have announced it.
  loaded = false;
  // Reads of a film that failed while it played, since it last played on for a while.
  repairs = 0;
  repairing = false;
  repairedAt = 0;
  // The player has a film's address itself, where a jump can lock up the app.
  direct = false;
  wantsPlay = false;
  started = false;
  seekTo: number | null = null;
  resumeAt: number | null = null;
  resumeId = "";
  lastPosition = 0;
  finiteDuration = false;
  // Set while the clock is seen to move, whatever the player says about itself.
  moving = false;
  clock = NaN;
  // Raw live streams can play with no clock and no events at all.
  playingSince = 0;
  silent = false;
  rate = 1;
  volume = 1;
  audio = -1;
  aspect: Scaling = "ORIGINAL";
  viewportZoom = 100;
  // Only for the decoder-header fallback, never combined with a viewport crop.
  zoom = 100;
  sampling = false;
  timer: any = null;

  constructor(
    readonly id: number,
    readonly url: string,
    readonly mimeType: string,
    readonly headers: Headers,
    readonly clearKeys: Record<string, string>,
    readonly send: Send,
    readonly audioDelay: AudioDelay = null
  ) {}

  // The player can play without ever announcing it, or keep reporting a low
  // readyState. The page would then wait for a start that already happened.
  watchClock() {
    const { video } = this;
    const time = Number(video.currentTime);
    const idle = video.paused || video.seeking || video.ended;
    this.moving = !idle && time > this.clock && time - this.clock < 2;
    this.clock = idle ? NaN : time;
    if (idle || !this.wantsPlay) this.playingSince = 0;
    else this.playingSince ||= Date.now();
    if (this.started) return this.tellSystem();
    if (!this.moving) {
      if (!this.playingSince || this.file) return;
      const opened = video.readyState > 0 || video.videoWidth > 0;
      if (Date.now() - this.playingSince < (opened ? 3000 : SILENT_START)) return;
      this.silent = true;
    }
    this.started = true;
    console.warn(
      "Mosaic start inferred",
      JSON.stringify({ silent: this.silent, time, readyState: video.readyState })
    );
    this.tellSystem();
    this.report("playing");
  }

  // Vega's screensaver stays away only while the player says it is playing, and
  // Amazon's player says so only on its "playing" event. Raw live channels never
  // send one, so say it for them, and again now and then.
  toldAt = 0;
  tellSystem() {
    const { video } = this;
    if (!this.started || video.paused || Date.now() - this.toldAt < 60000) return;
    this.toldAt = Date.now();
    try {
      video.constructor.playerSessionClient?.eventListeners?.playing?.();
    } catch (error) {
      console.warn("Mosaic could not report playback", String(error));
    }
  }

  readyState() {
    const { video } = this;
    const { readyState, buffered } = video;
    if (readyState >= 3 || video.seeking) return readyState;
    if (this.moving || (this.silent && !video.paused)) return 3;
    // Paused with data ahead is ready to continue.
    const end = buffered?.length ? buffered.end(buffered.length - 1) : 0;
    return video.paused && end > video.currentTime + 1 ? 3 : readyState;
  }

  report(event: string, extra: object = {}) {
    const { video } = this;
    if (this.closed || !video) return;
    if (Number.isFinite(video.duration) && video.duration > 0) this.finiteDuration = true;
    if (video.readyState >= 2 && !video.seeking && video.currentTime > 0) {
      this.lastPosition = video.currentTime;
    }
    const buffered = video.buffered;
    const readyState = this.readyState();
    this.adaptiveMeter?.tick();
    this.send(this.id, {
      event,
      audioLevels: this.file?.takeLevels?.() || this.adaptiveMeter?.takeLevels?.(),
      state: {
        canMeasureAudio: Boolean(this.file?.canMeasure || this.adaptiveMeter?.canMeasure),
        // A silent stream has no clock, so count the time it has been playing.
        time:
          this.silent && this.playingSince && !(video.currentTime > 0)
            ? (Date.now() - this.playingSince) / 1000
            : video.currentTime,
        duration: Number.isFinite(video.duration) ? video.duration : null,
        readyState,
        paused: video.paused,
        ended: video.ended,
        buffered: buffered?.length ? buffered.end(buffered.length - 1) : 0,
        width: this.file?.width || video.videoWidth,
        height: this.file?.height || video.videoHeight,
        advancing: this.started && !video.paused && !video.seeking && readyState >= 3,
        network: this.file?.network() || null
      },
      ...extra
    });
  }

  fail(error: any) {
    console.warn("Native playback failed", String(error?.message || error?.code || error));
    this.report("error", { code: 4, message: String(error?.message || error?.code || "") });
  }

  async open(onVideo: (video: any) => void) {
    this.video = new VideoPlayer();
    (globalThis as any).gmedia = this.video;
    await this.video.initialize();
    if (this.closed) return;
    this.video.autoplay = false;
    onVideo(this.video);
    for (const name of EVENTS) {
      this.video.addEventListener(name, () => {
        if (this.closed) return;
        if (name === "playing") this.started = true;
        if (name === "canplay" && this.resumeAt !== null) {
          const time = this.resumeAt;
          this.resumeAt = null;
          if (time > 0 && !this.direct && Math.abs(this.video.currentTime - time) > 0.75) {
            this.video.currentTime = time;
          }
        }
        // Switching codecs makes Shaka reopen the media, which comes back paused.
        if (name === "canplay" && this.wantsPlay && this.started && this.video.paused) this.start();
        // Shaka lists the HLS audio tracks only once it can play.
        if (name === "loadedmetadata" || name === "canplay") this.reportTracks(name);
        else this.report(name);
      });
    }
    this.video.addEventListener("seeked", () => this.report("seeked", { time: this.seekTo }));
    this.video.addEventListener("error", () => {
      // Opening a file falls back to the URL before the error is final.
      if (this.started || !this.file) this.fail(this.video.error);
    });
    this.timer = setInterval(() => {
      // Until the source is attached there is nothing to ask the player, and each
      // question holds up the interface until the player answers.
      if (this.closed || !(this.loaded || this.file?.attached || this.adaptive)) return;
      this.watchClock();
      this.report("timeupdate");
    }, 250);
    const kind = adaptiveKind(this.url, this.mimeType);
    if (kind) await this.openAdaptive(MIME[kind]).then(() => (this.loaded = true));
    else await this.openFile(this.resumeAt ?? 0);
    if (this.closed) return;
    this.video.playbackRate = this.rate;
    this.video.volume = this.volume;
    if (this.adaptive && this.audio >= 0) await this.selectAudio(this.audio);
    if (!this.file && this.resumeAt !== null && this.video.readyState > 0) {
      const time = this.resumeAt;
      this.resumeAt = null;
      await this.seek(time);
    }
    if (this.wantsPlay) this.start();
  }

  async openAdaptive(mimeType: string) {
    const api = getShaka();
    const meter = new AdaptiveAudioMeter(() => Number(this.video?.currentTime) || 0);
    this.adaptiveMeter = meter;
    setAdaptiveAudioSink(meter);
    installAdaptiveAudioTap();
    if (this.sampling) meter.measure(true, this.resumeAt ?? 0);
    const player = (this.adaptive = new api.Player());
    player.addEventListener("error", (event: any) => {
      if (event.detail.severity === api.util.Error.Severity.CRITICAL) this.fail(event.detail);
    });
    if (Object.keys(this.headers).length) {
      player.getNetworkingEngine().registerRequestFilter((_type: number, request: any) => {
        Object.assign(request.headers, this.headers);
      });
    }
    const protectedMedia = Object.keys(this.clearKeys).length > 0;
    player.configure({
      // The native MPEG-TS parser drops streams whose key frames are not IDR.
      mediaSource: { forceTransmux: true },
      // ClearKey media is decrypted below; only MP4 fragments can be.
      ...(protectedMedia && {
        preferredVideoCodecs: ["avc1", "hvc1", "hev1"],
        preferredAudioCodecs: ["mp4a", "ec-3", "ac-3"]
      })
    });
    if (missingHevcDecoder()) {
      player.configure({ preferredVideoCodecs: ["avc1", "avc3"] });
    }
    if (protectedMedia) this.decryptSegments(api, player);
    if (this.audioDelay) this.delayAudio(player, this.audioDelay);
    await player.attach(this.video);
    if (!this.closed) await player.load(this.url, null, mimeType);
  }

  // The offset an add-on declares for its separate audio. Audio muxed with the
  // video has no segments of its own and stays where it is.
  delayAudio(player: any, { delayMs, language }: NonNullable<AudioDelay>) {
    const applies = (track: string) =>
      language === null ||
      track === language ||
      (!["pt", "es"].includes(language) && track.startsWith(`${language}-`));
    player.addEventListener("manifestparsed", () => {
      const streams = new Set<any>();
      for (const { audio } of player.getManifest()?.variants || []) {
        if (audio && applies(String(audio.language || "").toLowerCase())) streams.add(audio);
      }
      for (const stream of streams) {
        const create = stream.createSegmentIndex;
        const shifted = new WeakSet();
        const shift = () => {
          const index = stream.segmentIndex;
          if (!index || shifted.has(index)) return;
          shifted.add(index);
          index.offset(delayMs / 1000);
        };
        // Shaka may have read the first playlists while parsing the master.
        shift();
        stream.createSegmentIndex = async () => {
          await create();
          shift();
        };
      }
    });
  }

  decryptSegments(api: any, player: any) {
    const decryptor = new CencDecryptor(this.clearKeys, nativeCtr, (key, iv, data) =>
      cbc(key, iv, { disablePadding: true }).decrypt(data)
    );
    const { RequestType, AdvancedRequestType } = api.net.NetworkingEngine;
    const inits = new InitRegistry<any>();
    const engine = player.getNetworkingEngine();
    engine.registerRequestFilter((type: number, request: any, context: any) => {
      if (type !== RequestType.SEGMENT || context?.type !== AdvancedRequestType.INIT_SEGMENT)
        return;
      inits.expect(request.uris[0], context.stream?.id);
    });
    engine.registerResponseFilter(async (type: number, response: any, context: any) => {
      if (type === RequestType.MANIFEST) {
        const { fromUTF8, toUTF8 } = api.util.StringUtils;
        response.data = toUTF8(removeDrmSignaling(fromUTF8(response.data)));
        return;
      }
      if (type !== RequestType.SEGMENT || !response.data) return;
      const data = new Uint8Array(response.data);
      const uri = response.originalUri;
      if (context?.type === AdvancedRequestType.INIT_SEGMENT) {
        inits.resolve(uri, decryptor.readInit(data));
      } else if (hasFragments(data)) {
        const protection = await inits.find(uri, context?.stream?.id);
        if (protection) await decryptor.decrypt(data, protection);
      }
    });
  }

  openUrl(film = false) {
    this.file = null;
    this.direct = film;
    // The native player rejects the source when the header list is empty.
    const headers = Object.keys(this.headers).length ? this.headers : null;
    this.video.setSrcWithCustomHeaders(this.url, headers);
    this.video.load();
  }

  async openFile(startAt: number) {
    this.loaded = false;
    await this.readFile(startAt);
    this.loaded = true;
  }

  async readFile(startAt: number) {
    // This film froze the app last time: let the player open it by itself.
    if (frozenStep(this.url)) return this.openUrl(true);
    const file = (this.file = new FileSource(this.video, this.url, this.headers));
    file.onError = (error) => this.repair(file, error);
    try {
      openStarted(this.url);
      this.audio = await file.open(this.audio, startAt, this.zoom);
      openEnded("ready");
      if (this.sampling && !this.closed) file.measure(true, startAt);
    } catch (error) {
      openEnded("failed");
      file.close();
      if (this.closed) return;
      if (this.started || error instanceof UnsupportedVideoCodec) throw error;
      // Containers or servers the reader cannot handle: let the player try the URL.
      const reason = String((error as any)?.message || error);
      console.warn("File reader unavailable", reason);
      // Raw streams are no format of the reader, and servers without ranges answer 200.
      this.openUrl(!/unrecogni|unsupported|HTTP 200/i.test(reason));
    }
  }

  // Reading failed for good while the film was open. Open it again where it was,
  // a few times, before the page is told: an error there ends the film.
  async repair(file: FileSource, error: any) {
    if (this.closed || this.file !== file || this.repairing) return;
    const time = this.video.currentTime > 0 ? this.video.currentTime : this.lastPosition;
    if (time > this.repairedAt + 60) this.repairs = 0;
    if (this.repairs >= 3) return this.fail(error);
    this.repairs += 1;
    this.repairing = true;
    this.repairedAt = time;
    console.warn(
      "Mosaic film reopened",
      this.repairs,
      Math.round(time),
      String(error?.message || error)
    );
    this.enqueue(async () => {
      try {
        if (this.closed || this.file !== file) return;
        file.close();
        await new Promise((resolve) => setTimeout(resolve, 1000 * this.repairs));
        if (this.closed) return;
        await this.openFile(this.seekTo !== null && this.video.seeking ? this.seekTo : time);
        this.video.playbackRate = this.rate;
        if (this.wantsPlay) this.start();
      } finally {
        this.repairing = false;
      }
    });
  }
  enqueue: (task: () => Promise<unknown>) => void = (task) => void task();

  tracks(): Track[] {
    if (this.file) return this.file.describeAudio(this.audio);
    const active = this.adaptive?.getAudioTracks?.() || [];
    return active.map((track: any) => ({
      label: track.label || "",
      language: track.language || "",
      codec: track.codecs || "",
      enabled: track.active
    }));
  }

  reportTracks(event = "loadedmetadata") {
    this.report(event, { tracks: this.tracks() });
  }

  // The play promise can stay pending while a live stream buffers: never wait for it.
  start() {
    Promise.resolve(this.video.play()).catch(() => {});
  }

  play() {
    this.wantsPlay = true;
    if (this.loaded || this.video?.readyState > 0) this.start();
  }

  pause() {
    this.wantsPlay = false;
    this.video?.pause();
  }

  async seek(time: number) {
    this.resumeAt = null;
    this.seekTo = time;
    this.lastPosition = time;
    // A file can move before the player has announced it; the rest has to wait.
    if (!this.file && !(this.video?.readyState > 0)) {
      this.resumeAt = time;
      return;
    }
    if (this.file) await this.file.seek(time);
    else if (this.direct) {
      // The player searches a Matroska file from its start on this thread, and
      // the system closes the app after five seconds of that.
      console.warn("Mosaic jump skipped", Math.round(time));
      this.report("seeked", { time });
    } else {
      this.video.currentTime = time;
      this.adaptiveMeter?.seek(time);
    }
  }

  async selectAudio(index: number) {
    if (this.adaptive) {
      const track = this.adaptive.getAudioTracks()[index];
      if (track) {
        if (index !== this.audio) this.adaptiveMeter?.resetTrack();
        this.audio = index;
        this.adaptive.selectAudioTrack(track);
      }
      return;
    }
    if (index === this.audio || !this.file?.canPlayAudio(index)) return this.reportTracks();
    const time = this.video.currentTime;
    if (await this.file.switchAudio(index, time)) {
      this.audio = index;
      return this.reportTracks();
    }
    this.file.close();
    this.audio = index;
    await this.openFile(time);
    this.video.playbackRate = this.rate;
    if (this.wantsPlay) this.start();
  }

  async close() {
    this.closed = true;
    clearInterval(this.timer);
    this.file?.close();
    if (this.adaptiveMeter) {
      clearAdaptiveAudioSink(this.adaptiveMeter);
      this.adaptiveMeter.close();
      this.adaptiveMeter = null;
    }
    const { video } = this;
    if (!video) return;
    try {
      await settled(this.adaptive?.destroy());
    } finally {
      await video.deinitialize();
    }
  }
}

// Vega shares one hardware decoder, so a session opens after the last one closed.
export class NativePlayer {
  session: Session | null = null;
  queue: Promise<unknown> = Promise.resolve();

  constructor(
    readonly send: Send,
    readonly onVideo: (video: any) => void,
    readonly onScaling: (scaling: Scaling) => void,
    readonly setViewport?: (zoom: number) => boolean | undefined,
    readonly onWindow?: (place: VideoWindow | null) => void
  ) {}

  run(session: Session, task: () => Promise<unknown>) {
    session.enqueue = (next) => this.run(session, next);
    this.queue = this.queue
      .then(() => (session.closed ? undefined : task()))
      .catch((error) => {
        if (!session.closed) session.fail(error);
      });
  }

  close() {
    const session = this.session;
    if (!session) return;
    this.session = null;
    session.closed = true;
    openEnded("closed");
    if (session.viewportZoom !== 100) this.setViewport?.(100);
    this.onVideo(null);
    // Ends a load that is still waiting for the network.
    void session.adaptive?.destroy();
    this.queue = settled(this.queue)
      .then(() => session.close())
      .catch((error) => console.warn("Native player release failed", String(error)));
  }

  private background = false;

  // Release the decoder on background. Only a source that is still selected
  // when the app returns may reacquire the single hardware decoder.
  suspend() {
    if (this.background) return;
    this.background = true;
    const current = this.session;
    if (!current) return;
    const next = new Session(
      current.id,
      current.url,
      current.mimeType,
      current.headers,
      current.clearKeys,
      this.send,
      current.audioDelay
    );
    const video = current.video;
    if (current.file || current.finiteDuration || current.resumeAt !== null) {
      const time =
        video?.seeking || !(video?.currentTime > 0) ? current.lastPosition : video.currentTime;
      next.resumeAt = current.resumeAt ?? time;
      next.lastPosition = next.resumeAt;
    }
    next.resumeId = current.resumeId;
    if (
      next.resumeAt &&
      !video?.ended &&
      current.wantsPlay &&
      (!Number.isFinite(video?.duration) || next.resumeAt < video.duration - 3)
    ) {
      NuvioEngine.resumePoint(next.resumeId, next.resumeAt);
    }
    next.sampling = current.sampling;
    next.zoom = current.zoom;
    next.aspect = current.aspect;
    next.audio = current.audio;
    next.volume = current.volume;
    next.rate = current.rate;
    next.wantsPlay = current.wantsPlay && !video?.ended;
    this.close();
    this.session = next;
  }

  resume() {
    if (!this.background) return;
    this.background = false;
    NuvioEngine.resumePoint("", 0);
    const session = this.session;
    if (session) this.run(session, () => session.open(this.onVideo));
  }

  surfaceReady(video: VideoPlayer) {
    const session = this.session;
    if (!session || session.video !== video || this.background) return;
    session.viewportZoom = 100;
    if (session.aspect !== "ORIGINAL" || session.zoom !== 100) this.applyAspect(session);
  }

  private applyAspect(session: Session) {
    this.run(session, async () => {
      const mode = session.aspect;
      const zoom = mode === "SLIGHT_ZOOM" ? 115 : mode === "CINEMA_ZOOM" ? 133 : 100;
      if (session.zoom === 100 && zoom !== 100 && this.setViewport) {
        const applied = this.setViewport(zoom);
        // Wait for surfaceReady if the preference arrived before the view.
        if (applied === undefined) return;
        if (applied) {
          session.viewportZoom = zoom;
          this.onScaling("ORIGINAL");
          return;
        }
      }
      if (session.viewportZoom !== 100) {
        // Never stack two zoom methods if the surface disappears mid-switch.
        if (!this.setViewport?.(100)) return;
        session.viewportZoom = 100;
      }
      if (session.file?.canZoom && zoom !== session.zoom) {
        session.zoom = zoom;
        const time = session.video.currentTime;
        session.file.close();
        await session.openFile(time);
        if (session.closed) return;
        session.video.playbackRate = session.rate;
        if (session.wantsPlay) session.start();
      }
      this.onScaling(session.file?.cropped ? "ORIGINAL" : mode);
    });
  }

  handle(message: any) {
    if (message.op === "open") {
      this.close();
      // Addons can embed the HLS playlist itself in the URL; Shaka reads it.
      if (!/^(https?:\/\/|data:[^,]*(mpegurl|\.m3u8)[^,]*,)/i.test(message.url)) return;
      const session = new Session(
        message.session,
        message.url,
        message.mimeType,
        message.headers || {},
        message.clearKeys || {},
        this.send,
        message.audioDelay || null
      );
      session.rate = message.rate;
      session.sampling = message.sampling === true;
      session.resumeId = message.resumeId || "";
      const saved = NuvioEngine.resumePoint(session.resumeId, 0);
      if (saved > 0) session.resumeAt = saved;
      this.session = session;
      this.onScaling("ORIGINAL");
      if (!this.background) this.run(session, () => session.open(this.onVideo));
      return;
    }
    if (message.op === "window") return this.onWindow?.(message.rect || null);
    const session = this.session;
    if (!session || session.id !== message.session) return;
    switch (message.op) {
      case "play":
        return session.play();
      case "pause":
        return session.pause();
      case "seek":
        if (this.background) {
          session.resumeAt = message.time;
          return;
        }
        return this.run(session, () => session.seek(message.time));
      case "audio":
        return this.run(session, () => session.selectAudio(message.index));
      case "meter":
        session.sampling = message.enable === true;
        session.file?.measure(session.sampling);
        session.adaptiveMeter?.measure(session.sampling);
        return;
      case "aspect":
        session.aspect = message.mode;
        if (!this.background) this.applyAspect(session);
        return;
      case "rate":
        session.rate = message.rate;
        if (session.video) session.video.playbackRate = message.rate;
        return;
      case "volume":
        session.volume = message.volume;
        if (session.video) session.video.volume = message.volume;
        return;
      case "close":
        return this.close();
    }
  }
}
