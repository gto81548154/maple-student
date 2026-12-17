import { post, requireValid } from "./protocol.js";

// 음원은 지정 회차의 한 Blob만 사용한다. 자동 재생·탐색·외부 플레이어는 제공하지 않는다.
export class Listening {
  constructor(onError) {
    this.abort = new AbortController();
    this.audio = new Audio();
    this.audio.preload = "auto";
    this.audio.disableRemotePlayback = true;
    this.audio.setAttribute("x-webkit-airplay", "deny");
    this.audio.onerror = onError;
  }

  async load(token, position, onReady) {
    const { audio, abort } = this;
    const blob = await post("audio", {token}, abort.signal);
    if (abort.signal.aborted) return;
    this.url = URL.createObjectURL(blob);
    this.loadLimit = setTimeout(() => audio.onerror?.(), 10000);
    this.last = position;
    audio.onloadedmetadata = () => {
      if (position > 0) {
        if (!Number.isFinite(audio.duration) || position >= audio.duration) return audio.onerror();
        audio.currentTime = position;
      }
    };
    audio.oncanplay = audio.onseeked = () => {
      if (!this.ready && !audio.seeking && Math.abs(audio.currentTime - position) < 1) {
        clearTimeout(this.loadLimit);
        this.ready = true;
        onReady();
      }
    };
    audio.src = this.url;
    audio.load();
  }

  async play() {
    requireValid(this.ready);
    let timer;
    try {
      await Promise.race([this.audio.play(), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("play-timeout")), 6000);
      })]);
    } finally {
      clearTimeout(timer);
    }
  }

  progress(force) {
    if (!this.ready || this.audio.seeking || !Number.isFinite(this.last)) return;
    const { currentTime, paused, ended, duration } = this.audio;
    if (currentTime <= this.last || (!force && !paused && !ended && currentTime - this.last < 5)) return;
    return {position:currentTime, audioDone:ended || (paused && currentTime >= duration)};
  }

  dispose() {
    clearTimeout(this.loadLimit);
    this.abort.abort();
    const a = this.audio;
    a.onerror = a.onloadedmetadata = a.oncanplay = a.onseeked = null;
    a.pause();
    a.removeAttribute("src");
    a.load();
    if (this.url) URL.revokeObjectURL(this.url);
  }
}
