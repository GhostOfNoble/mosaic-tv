import { replaceSequenceHeader } from "./videoCrop";
import { NuvioEngine } from "nuvio-engine-vega";
import { fromByteArray, toByteArray } from "base64-js";
import { FilmDownload } from "./filmDownload";
import { decodeOnce, openStep } from "./openGuard";
import { audioSupported, missingHevcDecoder, UnsupportedVideoCodec } from "./videoCapabilities";
import {
  CustomSource,
  EncodedAudioPacketSource,
  EncodedPacket,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  Input,
  MATROSKA,
  MP4,
  Mp4OutputFormat,
  NullTarget,
  Output,
  QTFF,
  WEBM,
  WebMOutputFormat
} from "mediabunny";
import { readTimescale, shiftCompositionOffsets } from "./cenc";
import { MediaSource } from "@amazon-devices/react-native-w3cmedia";

// Reads MP4 and Matroska files by range and feeds their compressed samples to the
// native player through Media Source Extensions. Playing the URL directly cannot
// seek Matroska files or list audio tracks on Vega.
const AHEAD = 30;
const BEHIND = 15;
// High bitrates reach the player's memory limit long before AHEAD.
const AHEAD_BYTES = 48 * 1024 * 1024;
const AHEAD_LEAST = 5;
// The audio of a file sits between its video. Reading it far ahead would download
// that video first and then again.
const AUDIO_LEAD = 1;
// Vega misplaces frames with negative composition offsets, which streams with
// reordered frames have. They are raised by this many seconds and the buffer
// takes the same amount back.
const REORDER_MARGIN = 0.5;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// One dropped connection must not end the film: try again, a little later each time.
const RETRY_AFTER = [500, 1500, 4000];
const TIMEOUT = 20000;

async function request(
  url: string,
  headers: Record<string, string>,
  range: string,
  cancelled: () => boolean = () => false
) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await requestOnce(url, headers, range);
    } catch (error: any) {
      if (!error?.passing || attempt >= RETRY_AFTER.length || cancelled()) throw error;
      console.warn("Mosaic film read again", attempt + 1, String(error.message));
      await wait(RETRY_AFTER[attempt]);
      if (cancelled()) throw error;
    }
  }
}

const passing = (message: string) => Object.assign(new Error(message), { passing: true });

function requestOnce(url: string, headers: Record<string, string>, range: string) {
  return new Promise<XMLHttpRequest>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", url);
    xhr.responseType = "arraybuffer";
    for (const name of Object.keys(headers)) xhr.setRequestHeader(name, headers[name]);
    xhr.setRequestHeader("Range", range);
    xhr.onreadystatechange = () => {
      const { readyState, status } = xhr;
      // Vega also reports the headers of every redirect it follows.
      if (readyState !== 2 || status === 206 || (status >= 300 && status < 400)) return;
      // Without range support the server is sending the whole file.
      const busy = status === 429 || status >= 500;
      reject(busy ? passing(`HTTP ${status}`) : new Error(`HTTP ${status}`));
      xhr.abort();
    };
    xhr.onload = () =>
      xhr.status === 206 ? resolve(xhr) : reject(new Error(`HTTP ${xhr.status}`));
    xhr.onerror = () => reject(passing("Network request failed"));
    xhr.timeout = TIMEOUT;
    xhr.ontimeout = () => reject(passing("Network request timed out"));
    xhr.send();
  });
}

// XMLHttpRequest hands binary bodies over as base64 and decodes them in
// JavaScript, which holds the interface for seconds on large reads.
function body(xhr: XMLHttpRequest) {
  const text = (xhr as any)._response;
  if (typeof text === "string" && text) {
    const bytes = new Uint8Array(decodeOnce(() => NuvioEngine.decodeBase64(text)));
    if (bytes.length) return bytes;
  }
  return new Uint8Array(xhr.response);
}

const PART = 1024 * 1024;
const PARALLEL = 3;

// Reads a range in parts so that no single response blocks the interface.
async function readRange(
  start: number,
  end: number,
  load: (range: string) => Promise<XMLHttpRequest>,
  cancelled: () => boolean
) {
  if (end - start <= PART) return body(await load(`bytes=${start}-${end - 1}`));
  const data = new Uint8Array(end - start);
  let next = start;
  const worker = async () => {
    while (next < end) {
      if (cancelled()) throw new Error("Source closed");
      const from = next;
      const to = Math.min(end, from + PART);
      next = to;
      const part = body(await load(`bytes=${from}-${to - 1}`));
      if (part.length !== to - from) throw new Error("Incomplete range response");
      data.set(part, from - start);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return data;
}

class Pump {
  buffer: any = null;
  generation = 0;
  ended = false;
  filled = false;
  // What the player holds: end time and size of each part.
  held: { end: number; size: number }[] = [];
  position = 0;
  limit = AHEAD_BYTES;
  constructor(
    readonly owner: FileSource,
    public track: any,
    readonly kind: "video" | "audio"
  ) {}

  get convert() {
    return this.kind === "audio" && this.owner.converted.has(this.track);
  }

  // The simulator advertises VP9 in MP4 but stalls on its first sample.
  // Feed VP9 as WebM when available, without transcoding or shifting MP4 timestamps.
  webm = false;

  async mime() {
    if (this.convert) return 'audio/mp4; codecs="mp4a.40.2"';
    const codec = await this.track.getCodecParameterString();
    const webmType = `video/webm; codecs="${codec}"`;
    this.webm =
      this.kind === "video" && this.track.codec === "vp9" && MediaSource.isTypeSupported(webmType);
    return this.webm ? webmType : `${this.kind}/mp4; codecs="${codec}"`;
  }

  async idle() {
    while (this.buffer.updating) await wait(5);
  }

  async append(parts: Uint8Array[], generation: number) {
    const size = parts.reduce((total, part) => total + part.length, 0);
    const data = new Uint8Array(size);
    let offset = 0;
    for (const part of parts) {
      data.set(part, offset);
      offset += part.length;
    }
    await this.idle();
    for (;;) {
      if (generation !== this.generation) return;
      try {
        this.buffer.appendBuffer(data.buffer);
        break;
      } catch (error: any) {
        if (!/quota/i.test(`${error?.name} ${error?.message}`)) throw error;
        // The player is full: drop what has been played and wait for it to play on.
        this.limit = Math.max(4 * 1024 * 1024, Math.min(this.limit, this.ahead() * 0.8));
        console.warn("Mosaic player memory full", this.kind, Math.round(this.ahead() / 1e6), "MB");
        await this.trim(this.owner.video.currentTime - 2);
        await wait(500);
      }
    }
    this.held.push({ end: this.position, size });
    this.filled = true;
    await this.idle();
  }

  ahead() {
    const now = this.owner.video.currentTime;
    return this.held.reduce((total, part) => total + (part.end > now ? part.size : 0), 0);
  }

  trimmed = 0;
  async trim(time: number) {
    if (time <= this.trimmed) return;
    this.trimmed = time;
    await this.idle();
    this.buffer.remove(0, time);
    this.held = this.held.filter((part) => part.end > time);
    await this.idle();
  }

  // Whether this track is far enough ahead for now.
  full(timestamp: number, start: number) {
    const ahead = timestamp - Math.max(this.owner.video.currentTime, start);
    if (ahead > AHEAD) return true;
    if (this.kind === "audio") {
      const video = this.owner.pumps.find((pump) => pump.kind === "video");
      return Boolean(
        video && !video.ended && timestamp > Math.max(video.position, start) + AUDIO_LEAD
      );
    }
    return ahead > AHEAD_LEAST && this.ahead() > this.limit;
  }

  async start(time: number) {
    const generation = ++this.generation;
    this.ended = false;
    this.held = [];
    this.trimmed = 0;
    this.position = time;
    if (this.filled) {
      await this.idle();
      this.buffer.remove(0, Infinity);
      await this.idle();
    }
    void this.run(time, generation).catch((error) => {
      if (generation === this.generation) this.owner.onError(error);
    });
  }

  async run(time: number, generation: number) {
    let pending: Uint8Array[] = [];
    let timescale = 0;
    const keep = (data: Uint8Array) => {
      pending.push(data.slice());
    };
    const output = new Output({
      format: this.webm
        ? new WebMOutputFormat({
            appendOnly: true,
            onEbmlHeader: keep,
            onSegmentHeader: keep,
            onCluster: keep
          })
        : new Mp4OutputFormat({
            fastStart: "fragmented",
            minimumFragmentDuration: 1,
            onFtyp: keep,
            onMoov: (data) => {
              keep(data);
              timescale = readTimescale(data);
            },
            onMoof: (data) => {
              keep(data);
              if (this.kind === "video") {
                shiftCompositionOffsets(pending[pending.length - 1], REORDER_MARGIN * timescale);
              }
            },
            onMdat: keep
          }),
      target: new NullTarget()
    });
    const codec = this.convert ? "aac" : this.track.codec;
    const source: any =
      this.kind === "video"
        ? new EncodedVideoPacketSource(codec)
        : new EncodedAudioPacketSource(codec);
    if (this.kind === "video") output.addVideoTrack(source);
    else output.addAudioTrack(source);
    await output.start();
    const config =
      this.kind === "video" && this.owner.cropped
        ? this.owner.cropped
        : await this.track.getDecoderConfig();
    const surround =
      this.convert && config?.numberOfChannels >= 6 && audioSupported("aac", 6) === true;
    const meta = {
      decoderConfig: this.convert
        ? {
            codec: "mp4a.40.2",
            sampleRate: 48000,
            numberOfChannels: surround ? 6 : 2,
            description: new Uint8Array([0x11, surround ? 0xb0 : 0x90])
          }
        : config
    };
    const sink = new EncodedPacketSink(this.track);
    const first = (await sink.getKeyPacket(time)) || (await sink.getFirstKeyPacket());
    if (!first || generation !== this.generation) return;
    let nextTime = first.timestamp;
    const convert = async (data: Uint8Array) => {
      const encoded = NuvioEngine.convertAudio("push", fromByteArray(data));
      if (encoded === "!") throw new Error("Audio conversion failed");
      if (!encoded) return;
      for (const bytes of encoded.split(",")) {
        if (generation !== this.generation) return;
        const duration = 1024 / 48000;
        await source.add(new EncodedPacket(toByteArray(bytes), "key", nextTime, duration), meta);
        nextTime += duration;
      }
    };
    if (this.convert) {
      const extra = new Uint8Array(config?.description || 0);
      if (
        NuvioEngine.convertAudio(
          (surround ? "5.1:" : "") + this.track.codec,
          fromByteArray(extra)
        ) === "!"
      ) {
        throw new Error("Cannot initialize audio converter");
      }
    }
    for await (const packet of sink.packets(first)) {
      if (generation !== this.generation) return void output.cancel();
      if (this.convert) await convert(packet.data);
      else await source.add(packet, meta);
      this.position = packet.timestamp;
      if (pending.length) {
        const parts = pending;
        pending = [];
        await this.append(parts, generation);
      }
      while (generation === this.generation && this.full(packet.timestamp, time))
        await wait(this.kind === "audio" ? 50 : 250);
      const old = this.owner.video.currentTime - BEHIND;
      if (generation === this.generation && old > this.trimmed + 10) await this.trim(old);
    }
    if (generation !== this.generation) return;
    if (this.convert) await convert(new Uint8Array());
    if (generation !== this.generation) return void output.cancel();
    await output.finalize();
    if (pending.length) await this.append(pending, generation);
    this.ended = true;
    this.owner.finish();
  }
}

export class FileSource {
  input!: Input;
  width = 0;
  height = 0;
  cropped: any = null;
  canZoom = false;

  private async prepareVideo(track: any, zoom: number) {
    this.width = await track.getDisplayWidth();
    this.height = await track.getDisplayHeight();
    this.canZoom = track.codec === "avc" || track.codec === "hevc";
    if (!this.canZoom || zoom === 100) return;
    const config = await track.getDecoderConfig();
    if (!config?.description) return;
    const bytes = new Uint8Array(config.description);
    const result = NuvioEngine.cropVideo(
      track.codec,
      fromByteArray(bytes),
      config.codedWidth,
      config.codedHeight,
      zoom
    );
    if (!result) return;
    const [w, h, data] = result.split(",");
    const description = replaceSequenceHeader(bytes, toByteArray(data), track.codec === "hevc");
    if (!description) return;
    this.cropped = {
      ...config,
      description,
      codedWidth: Number(w),
      codedHeight: Number(h),
      displayAspectWidth: this.width,
      displayAspectHeight: this.height
    };
  }

  media: any;
  pumps: Pump[] = [];
  converted = new Set<any>();
  audioTracks: { track: any; codec: string; playable: boolean }[] = [];
  onError: (error: unknown) => void = () => {};
  private closed = false;
  // The player has been given this source.
  attached = false;
  private download: FilmDownload | null = null;
  constructor(
    readonly video: any,
    private url: string,
    readonly headers: Record<string, string> = {}
  ) {}

  // A source closed half-way must not leave a step behind.
  async step(name: string) {
    if (!this.closed) await openStep(name);
    if (this.closed) throw new Error("Source closed");
  }

  async open(wantedAudio: number, startAt: number, zoom = 100) {
    const { headers } = this;
    const download = (this.download = FilmDownload.start(this.url, headers));
    this.input = new Input({
      formats: [MATROSKA, WEBM, MP4, QTFF],
      source: new CustomSource({
        getSize: async () => {
          if (download) return download.size();
          const xhr = await request(this.url, headers, "bytes=0-0");
          // Skip the add-on redirect on every later read.
          this.url = xhr.responseURL || this.url;
          const size = Number(xhr.getResponseHeader("content-range")?.split("/")[1]);
          if (!size) throw new Error("Source size unavailable");
          return size;
        },
        read: (start, end) =>
          download
            ? download.read(start, end)
            : readRange(
                start,
                end,
                (range) => request(this.url, headers, range, () => this.closed),
                () => this.closed
              ),
        // The downloader keeps and fetches ahead by itself.
        maxCacheSize: (download ? 12 : 32) * 1024 * 1024,
        prefetchProfile: download ? "fileSystem" : "network"
      })
    });
    await this.step("tracks");
    const videoTrack = await this.input.getPrimaryVideoTrack();
    if (videoTrack?.codec === "hevc" && missingHevcDecoder()) {
      throw new UnsupportedVideoCodec(
        "HEVC is unavailable on this device. Choose an H.264 source."
      );
    }
    await this.step("video");
    if (videoTrack) await this.prepareVideo(videoTrack, zoom);
    await this.step("audio");
    for (const track of await this.input.getAudioTracks()) {
      const codec = (await track.getCodecParameterString()) || track.codec || "";
      const playable =
        (!(track.codec === "ac3" || track.codec === "eac3") ||
          audioSupported(track.codec) !== false) &&
        Boolean(codec) &&
        MediaSource.isTypeSupported(`audio/mp4; codecs="${codec}"`);
      if (
        (["dts", "truehd"].includes(track.codec || "") ||
          (!playable && ["flac", "ac3", "eac3"].includes(track.codec || ""))) &&
        MediaSource.isTypeSupported('audio/mp4; codecs="mp4a.40.2"')
      ) {
        this.converted.add(track);
      }
      this.audioTracks.push({ track, codec, playable: playable || this.converted.has(track) });
    }
    const audioIndex = this.canPlayAudio(wantedAudio)
      ? wantedAudio
      : this.audioTracks.findIndex((entry) => entry.playable);
    if (audioIndex < 0 && this.audioTracks.length) throw new Error("No supported audio track");
    await this.step("duration");
    // The header is enough; computing it reads the end of the file for every track.
    const duration =
      (await this.input.getDurationFromMetadata()) || (await this.input.computeDuration());
    this.duration = Number(duration) || 0;
    if (videoTrack) this.pumps.push(new Pump(this, videoTrack, "video"));
    if (audioIndex >= 0)
      this.pumps.push(new Pump(this, this.audioTracks[audioIndex].track, "audio"));
    await this.step("player");
    this.media = new MediaSource();
    const opened = new Promise<void>((resolve) =>
      this.media.addEventListener("sourceopen", () => resolve())
    );
    this.video.srcObject = this.media;
    this.attached = true;
    if (this.media.readyState !== "open") await opened;
    for (const pump of this.pumps) {
      pump.buffer = this.media.addSourceBuffer(await pump.mime());
      if (pump.kind === "video" && !pump.webm) pump.buffer.timestampOffset = -REORDER_MARGIN;
    }
    this.media.duration = duration;
    await this.step("samples");
    await Promise.all(this.pumps.map((pump) => pump.start(startAt)));
    if (startAt > 0) this.video.currentTime = startAt;
    return audioIndex;
  }

  // What the film needs and what the connection gives, in bits a second.
  private seen: { need: number; speed: number; loaded: number } | null = null;
  private seenAt = 0;
  duration = 0;
  network() {
    if (!this.download || !this.duration || this.closed) return null;
    if (Date.now() - this.seenAt < 1000) return this.seen;
    this.seenAt = Date.now();
    try {
      const { size, speed, loaded } = this.download.state();
      this.seen = { need: Math.round((size * 8) / this.duration), speed, loaded };
    } catch {}
    return this.seen;
  }

  canPlayAudio(index: number) {
    return Boolean(this.audioTracks[index]?.playable);
  }

  describeAudio(selected: number) {
    return this.audioTracks.map(({ track, codec }, index) => ({
      label: track.name || "",
      language: track.languageCode === "und" ? "" : track.languageCode,
      codec,
      enabled: index === selected
    }));
  }

  private sampling = false;
  private meterGeneration = 0;
  private levels: { timeMs: number; rms: number }[] = [];
  private meterFailed = false;

  get canMeasure() {
    const track = this.pumps.find((p) => p.kind === "audio")?.track;
    return (
      !this.meterFailed &&
      ["aac", "dts", "truehd", "flac", "ac3", "eac3", "mp3", "opus", "vorbis"].includes(
        track?.codec
      )
    );
  }

  takeLevels() {
    if (!this.levels.length) return undefined;
    return this.levels.splice(0, 32);
  }

  measure(enable: boolean, start = this.video.currentTime || 0) {
    const generation = ++this.meterGeneration;
    this.levels.length = 0;
    if (this.sampling) NuvioEngine.convertAudio("meter:close", "");
    this.sampling = enable && this.canMeasure;
    if (!this.sampling) return;
    this.readLevels(start, generation).catch(() => {
      if (generation !== this.meterGeneration) return;
      this.meterFailed = true;
      this.measure(false);
    });
  }

  // Read only the selected audio track from the shared input cache. Stay near
  // the playback clock instead of running 30 seconds ahead with the MSE pump.
  private async readLevels(start: number, generation: number) {
    const track = this.pumps.find((p) => p.kind === "audio")!.track;
    const sink = new EncodedPacketSink(track);
    const first = (await sink.getKeyPacket(start)) || (await sink.getFirstKeyPacket());
    const config = await track.getDecoderConfig();
    if (!first || generation !== this.meterGeneration) return;
    const extra = fromByteArray(new Uint8Array(config?.description || 0));
    if (NuvioEngine.convertAudio("meter:" + track.codec, extra) === "!")
      throw Error("Unsupported audio meter");
    for await (const packet of sink.packets(first)) {
      while (
        generation === this.meterGeneration &&
        (this.video.paused || packet.timestamp > this.video.currentTime + 0.1)
      )
        await wait(60);
      if (generation !== this.meterGeneration) return;
      const result = NuvioEngine.convertAudio("meter:push", fromByteArray(packet.data));
      if (result === "!") throw Error("Cannot decode audio levels");
      if (result && packet.timestamp >= start && Number.isFinite(Number(result))) {
        this.levels.push({ timeMs: Math.round(packet.timestamp * 1000), rms: Number(result) });
      }
    }
  }

  // Swaps the audio track in place. Only a track of the same format fits the
  // open buffer; the caller reopens the file for any other.
  async switchAudio(index: number, time: number) {
    const pump = this.pumps.find((entry) => entry.kind === "audio");
    const next = this.audioTracks[index];
    if (!pump || !next?.playable || pump.convert || this.converted.has(next.track)) return false;
    const current = this.audioTracks.find((entry) => entry.track === pump.track);
    if (this.media.readyState !== "open" || current?.codec !== next.codec) return false;
    pump.track = next.track;
    await this.seek(time);
    return true;
  }

  async seek(time: number) {
    if (this.sampling) this.measure(true, time);
    await Promise.all(this.pumps.map((pump) => pump.start(time)));
    this.video.currentTime = time;
  }

  finish() {
    if (this.pumps.every((pump) => pump.ended) && this.media.readyState === "open")
      this.media.endOfStream();
  }

  close() {
    this.closed = true;
    this.measure(false);
    for (const pump of this.pumps) pump.generation++;
    if (this.pumps.some((pump) => pump.convert)) NuvioEngine.convertAudio("close", "");
    this.input?.dispose();
    this.download?.close();
  }
}
