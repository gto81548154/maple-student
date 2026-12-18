import { cleanTablet, minute, pages, post, readState, requireValid, sameAnswers, secret, stamp } from "./protocol.js";
import { Listening } from "./listening.js";

const revoke = key => post("end", key).then(() => true, () => false);
const now = () => performance.now();

export class ExamSession {
  constructor(render, release) {
    this.render = render;
    this.release = release;
    this.life = new AbortController();
    this.action = (...args) => this.handle(...args);
    this.leave = () => this.close(this.pendingPicks.size ? "unsaved" :
      this.busy === "submit" ? "receipt" : "closed");
    this.pendingPicks = new Map();
    this.mode = "welcome";
    this.offset = 0;
    this.nextCheck = Infinity;
  }

  open() {
    if (!cleanTablet()) return this.close("login");
    if (document.hidden || navigator.onLine === false) return this.leave();
    const listen = (target, type, fn) => target.addEventListener(type, fn,
      {capture:true, signal:this.life.signal});
    for (const type of ["pagehide", "popstate", "hashchange", "beforeprint"])
      listen(window, type, this.leave);
    listen(window, "blur", e => { if (e.target === window) this.leave(); });
    listen(document, "freeze", this.leave);
    listen(document, "visibilitychange", () => { if (document.hidden) this.leave(); });
    listen(window, "pageshow", e => { if (e.persisted) this.leave(); });
    listen(window, "storage", this.leave);
    listen(window, "offline", () => this.close(this.failure()));
    for (const type of ["copy", "cut", "dragstart", "contextmenu"])
      listen(document, type, e => e.preventDefault());
    this.timer = setInterval(() => this.tick(), 200);
    this.draw();
  }

  failure() {
    if (this.pendingPicks.size) return "unsaved";
    return ({submit:"receipt", save:"unsaved", play:"startUnknown", audio:"audioError"})[this.busy] || "disconnected";
  }

  close(reason) {
    if (this.closed) return;
    this.closed = true;
    this.pendingPicks.clear();
    const root = document.getElementById("root");
    root.style.visibility = "hidden";
    clearInterval(this.timer);
    this.life.abort();
    this.dropAudio();
    const key = this.token ? {token:this.token} : this.pair ? {pair:this.pair} : null;
    // 승인 중 창을 닫은 경우, 늦게 발급된 권한의 종료까지 확인하고 잠금을 돌려준다.
    const pending = this.issuing;
    this.token = this.pair = this.code = this.state = this.prepared = this.queued = null;
    this.render({mode:reason, ending:!!key || !!pending});
    root.style.visibility = "";
    if (!key && !pending) return this.release();
    const late = pending?.then(d => {
      if (secret(d.token) && !key?.token) return revoke({token:d.token});
      if (secret(d.pair) && !key?.pair) return revoke({pair:d.pair});
      return true;
    }, () => false);
    Promise.all([key ? revoke(key) : true, late ?? true]).then(results => {
      const confirmed = results.every(Boolean);
      this.render({mode:reason, unconfirmed:!confirmed});
      // 종료 확인을 잃은 기기는 감독자가 회수한다. 열려 있는 창에서 새 연결을 허용하지 않는다.
      if (confirmed) this.release();
      if (confirmed && reason === "submitted") setTimeout(() => this.render({mode:"done"}), 4000);
    });
  }

  dropAudio() {
    this.player?.dispose();
    this.player = this.prepared = null;
  }

  get time() { return now() + this.offset; }
  get deadline() {
    const s = this.state;
    return s ? Math.min(s.expiresAt, s.idleAt, s.phase === "entry" ? s.entryEndsAt : Infinity)
      : this.pairUntil ?? Infinity;
  }
  get timeUp() { return this.state?.phase === "running" && this.time >= this.state.endsAt; }

  live() {
    if (this.closed) return false;
    if (document.hidden || navigator.onLine === false || !cleanTablet()) this.leave();
    else if (this.time >= this.deadline) this.close(this.busy === "submit" ? "receipt" :
      this.pair ? "expired" : this.state?.phase === "entry" && this.time >= this.state.entryEndsAt ? "hold" :
        this.pendingPicks.size ? "unsaved" : "closed");
    return !this.closed;
  }

  draw() {
    if (this.closed) return;
    const media = this.player?.audio;
    this.render({
      mode:this.cover || this.mode, state:this.cover ? null : this.state, time:this.time,
      pendingPicks:new Map(this.pendingPicks), moving:!!this.queued,
      until:this.deadline, code:this.code, busy:this.busy, action:this.action,
      ready:this.player?.ready, playing:media && !media.paused, elapsed:media?.currentTime,
      playError:this.playError, confirm:this.confirm, review:this.review, timeUp:this.timeUp
    });
  }

  // 요청은 한 번에 하나만 보낸다. 응답을 기다리며 바뀐 답은 새 순번으로 다시 보낸다.
  async flushPicks() {
    while (this.pendingPicks.size) {
      if (!this.live() || this.state.phase !== "entry") return;
      const [index,value] = this.pendingPicks.entries().next().value;
      if (this.state.answers[index] !== value) await this.save(index,value,this.state.page);
      if (this.pendingPicks.get(index) === value) this.pendingPicks.delete(index);
    }
  }

  run(name, fn) {
    if (!this.live() || this.busy) return;
    this.busy = name;
    this.draw();
    fn().catch(() => this.close(this.failure())).finally(() => {
      this.busy = null;
      if (!this.live()) return;
      if (name === "state" && this.pendingPicks.size)
        return this.run("save", () => this.flushPicks());
      const next = this.queued;
      this.queued = null;
      if (next && next.phase === this.state?.phase) this.handle(...next.args);
      this.draw();
    });
  }

  async call(action, extra) {
    const sent = now();
    const body = this.token ? {token:this.token, ...extra} : this.pair ? {pair:this.pair} : {};
    // 창을 닫는 중에 발급까지 끝난 권한도 회수한다.
    const issue = action === "wait" || action === "claim";
    const task = post(action, body, issue ? undefined : this.life.signal);
    if (issue) this.issuing = task;
    let data;
    try {
      data = await task;
      requireValid(this.live());
    } finally {
      if (issue) this.issuing = null;
    }
    if (secret(data.pair) && action === "wait") this.pair = data.pair;
    if (secret(data.token) && action === "claim") this.token = data.token;
    if (stamp(data.now)) {
      // 왕복 지연만큼 시한을 늦추지 않는다. 기기의 날짜·시각 설정은 읽지 않는다.
      this.offset = data.now - sent;
      requireValid(this.live());
    }
    return data;
  }

  async wait() {
    const d = await this.call("wait");
    requireValid(this.pair && stamp(d.now) && stamp(d.expiresAt) && /^\d{6}$/.test(String(d.code)));
    this.pairUntil = Math.min(d.expiresAt, d.now + 90000);
    this.code = String(d.code);
    this.mode = "waiting";
    this.nextCheck = now() + 1500;
  }

  async claim() {
    const d = await this.call("claim");
    if (d.pending === true && !this.token && stamp(d.now)) {
      this.nextCheck = now() + 1500;
      return;
    }
    requireValid(this.token);
    this.pair = this.code = this.pairUntil = null;
    this.accept(d);
  }

  accept(d) {
    if (this.closed) return;
    if (d.phase === "submitted" || d.phase === "hold") return this.close(d.phase);
    const s = readState(d, this.state);
    if (this.state?.phase !== s.phase) {
      this.confirm = null;
      this.review = false;
    }
    this.state = s;
    this.mode = "active";
    this.nextCheck = now() + (this.timeUp ? 800 : 6000);
    if (!this.live()) return;
    if (s.phase === "entry" || s.audioDone || this.timeUp) this.dropAudio();
    else if (!this.player) {
      const p = this.player = new Listening(() => this.close("audioError"));
      p.load(this.token, s.position, () => this.draw()).catch(() => {
        if (p === this.player) this.close("audioError");
      });
    }
  }

  async result(action, args) {
    const d = await this.call(action, args);
    if (["submitted", "hold"].includes(d.phase) || (d.phase && d.roundId != null)) return d;
    return this.call("state");
  }

  async checkState() {
    const d = await this.call("state");
    if (this.state?.phase === "entry" && d.phase === "entry") {
      requireValid(d.rev === this.state.rev && d.page === this.state.page &&
        sameAnswers(this.state.answers, d.answers));
    }
    this.accept(d);
  }

  tick() {
    if (!this.live()) return;
    if (this.timeUp && !this.crossed) {
      this.crossed = true;
      this.dropAudio();
      this.nextCheck = 0;
      this.confirm = null;
    }
    if (!this.busy) {
      const progress = this.state?.phase === "running" && this.player?.progress();
      if (progress) this.run("position", () => this.position(progress));
      else if (now() >= this.nextCheck) {
        if (this.pair) this.run("claim", () => this.claim());
        else this.run("state", () => this.checkState());
      }
    }
    const second = Math.floor(this.time / 1000);
    if (second !== this.second || this.timeUp) {
      this.second = second;
      this.draw();
    }
  }

  async play() {
    const p = this.player;
    const first = this.state.phase === "ready";
    if (first && (!this.prepared || this.prepared.until <= now())) {
      const requestId = crypto.randomUUID();
      const d = await this.call("prepare", {requestId});
      requireValid(stamp(d.now));
      if (d.phase && d.phase !== "ready") return this.accept(d);
      this.prepared = {requestId, until:now() + 4000};
    }
    if (!this.live() || this.timeUp || this.player !== p) return;
    try {
      await p.play();
    } catch {
      if (this.player === p) {
        p.audio.pause();
        // 일부 태블릿은 준비 통신 뒤의 첫 재생을 막는다. 학생이 다시 누를 때만 시도한다.
        this.playError = true;
      }
      return;
    }
    this.playError = false;
    if (!first || !this.live() || this.player !== p) return;
    const {requestId} = this.prepared;
    this.prepared = null;
    let d;
    try {
      d = await this.result("start", {requestId});
    } catch (err) {
      p.audio.pause();
      if (this.closed || err.message === "denied") throw err;
      this.cover = "checkingStart";
      this.draw();
      d = await this.call("state");
      this.cover = null;
    }
    requireValid(d.phase !== "ready");
    this.accept(d);
  }

  async position(progress) {
    const p = this.player;
    const d = await this.result("position", progress);
    if (d.phase === "running") {
      requireValid(Math.abs(d.position - progress.position) <= 1 && (!progress.audioDone || d.audioDone));
      p.last = progress.position;
    }
    this.accept(d);
  }

  async finish() {
    this.player?.audio.pause();
    const progress = this.player?.progress(true);
    if (progress) await this.position(progress);
    if (!this.live() || this.timeUp || this.state.phase !== "running") return;
    const d = await this.result("finish");
    requireValid(["entry", "submitted", "hold"].includes(d.phase));
    this.accept(d);
  }

  async save(index, value, page) {
    const {rev, answers} = this.state;
    const expected = answers.slice();
    if (index !== -1) expected[index] = value;
    const request = {rev, requestId:crypto.randomUUID(), index, value, page};
    const d = await this.result("save", request);
    if (d.phase === "entry") requireValid(d.rev === rev + 1 && d.page === page && sameAnswers(expected,d.answers));
    this.accept(d);
    this.review = false;
  }

  async submit() {
    const s = this.state;
    const request = {rev:s.rev, requestId:crypto.randomUUID()};
    this.cover = "checkingReceipt";
    this.draw();
    let d;
    try {
      d = await this.call("submit", request);
    } catch (err) {
      if (this.closed || err.message === "denied") throw err;
      d = await this.call("state");
      // 서버가 미접수와 같은 확인본을 보여준 경우에만 같은 요청을 한 번 더 보낸다.
      if (d.phase === "entry") {
        const check = readState(d, s);
        requireValid(check.rev === s.rev && check.page === s.page && sameAnswers(s.answers,check.answers));
        this.accept(d);
        if (!this.live()) return;
        try {
          d = await this.call("submit", request);
        } catch (retryError) {
          if (this.closed || retryError.message === "denied") throw retryError;
          d = await this.call("state");
        }
      }
    }
    if (!d.phase) d = await this.call("state");
    requireValid(d.phase === "submitted" || d.phase === "hold");
    this.close(d.phase);
  }

  handle(name, ...args) {
    if (!this.live()) return;
    if (name === "end") return this.leave();
    const s = this.state;
    if (name === "answer") {
      // 쪽 이동도 save를 쓰므로 문항 저장이 진행 중일 때만 추가 선택을 받는다.
      if (s?.phase !== "entry" || this.review || this.confirm || this.cover || this.queued) return;
      if (this.busy && this.busy !== "state" && !(this.busy === "save" && this.pendingPicks.size)) return;
      const [index,value] = args;
      const [first,last] = pages[s.page];
      if (!Number.isInteger(index) || index < first-1 || index >= last ||
          !Number.isInteger(value) || value < 0 || value > 5) return;
      this.pendingPicks.delete(index);
      this.pendingPicks.set(index,value);
      if (!this.busy) return this.run("save", () => this.flushPicks());
      return this.draw();
    }
    if (this.busy) {
      if (["state","position"].includes(this.busy) && !this.queued && !this.pendingPicks.size) {
        this.queued = {phase:s.phase, args:[name,...args]};
        this.draw();
      }
      return;
    }
    if (name === "wait" && this.mode === "welcome") return this.run("wait", () => this.wait());
    if (!s || this.cover || this.timeUp) return;
    if (name === "cancel") this.confirm = null;
    else if (name === "play" && this.player?.ready) {
      if (this.player.audio.ended) return;
      if (!this.player.audio.paused) {
        this.player.audio.pause();
        const progress = this.player.progress(true);
        if (progress) this.run("position", () => this.position(progress));
      } else this.run("play", () => this.play());
    } else if (name === "finish" && s.phase === "running") {
      if (this.confirm === name) return this.run(name, () => this.finish());
      this.confirm = name;
    } else if (s.phase === "entry") {
      if (name === "review") this.review = !this.review;
      if (name === "submit" && this.review && !s.answers.includes(0)) {
        if (this.confirm === name) return this.run(name, () => this.submit());
        this.confirm = name;
      }
      if (name === "page" && pages[args[0]]) {
        if (args[0] !== s.page) return this.run("save", () => this.save(-1, 0, args[0]));
        this.review = false;
      }
    }
    this.draw();
  }
}
