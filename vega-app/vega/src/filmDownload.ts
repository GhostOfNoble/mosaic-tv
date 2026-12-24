import { NuvioEngine } from "nuvio-engine-vega";

// A film downloaded by vega/engine/local/film.go, away from the interface thread.
// Reading here only copies bytes that have already arrived.
const MOST = 4 * 1024 * 1024;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type State = { size: number; speed: number; loaded: number; retries: number; error?: string };

function call(operation: string, data: object) {
  const answer = JSON.parse(NuvioEngine.local(operation, JSON.stringify(data)) || "{}");
  if (answer.error) throw new Error(answer.error);
  return answer;
}

export class FilmDownload {
  private closed = false;
  private constructor(readonly id: string) {}

  // Null when this device cannot run the downloader; the caller then reads the film itself.
  static start(url: string, headers: Record<string, string>): FilmDownload | null {
    try {
      const { id } = call("film", { url, headers, caBundle: "/pkg/assets/trackers-ca.pem" });
      return id ? new FilmDownload(id) : null;
    } catch (error) {
      console.warn("Mosaic film downloader unavailable", String(error));
      return null;
    }
  }

  state(): State {
    if (this.closed) throw new Error("Source closed");
    return call("film-state", { id: this.id });
  }

  async size() {
    for (;;) {
      const { size } = this.state();
      if (size) return size;
      await wait(20);
    }
  }

  private async part(start: number, length: number) {
    for (let tries = 0; ; tries += 1) {
      if (this.closed) throw new Error("Source closed");
      const bytes = new Uint8Array(NuvioEngine.readFilm(this.id, start, length));
      if (bytes.length === length) return bytes;
      // Asking for the state also raises the error that ended the download.
      if (tries % 10 === 9) this.state();
      await wait(tries < 10 ? 10 : 25);
    }
  }

  async read(start: number, end: number) {
    if (end - start <= MOST) return this.part(start, end - start);
    const data = new Uint8Array(end - start);
    for (let at = start; at < end; at += MOST) {
      data.set(await this.part(at, Math.min(MOST, end - at)), at - start);
    }
    return data;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try {
      call("film-close", { id: this.id });
    } catch {}
  }
}
