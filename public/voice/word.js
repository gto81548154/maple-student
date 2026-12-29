// [200차수] 학생앱과 독립 실행 마플보카에서 함께 쓰는 낱말 발음.
// 기기 안의 영어 음성 우선. 외부 음성 서비스에는 단어·PDF 내용을 보내지 않는다.
(() => {
  let current = null, context;
  const retry = "발음을 시작하지 못했어요. 단어를 다시 누르고 무음 설정과 미디어 음량을 확인해 주세요.";
  const unavailable = "발음을 불러오지 못했어요. 인터넷 연결을 확인하고 Safari나 Chrome에서 다시 눌러 주세요.";

  function pickVoice() {
    try {
      const voices = window.speechSynthesis.getVoices().filter(v =>
        v.localService && /^en([-_]|$)/i.test(v.lang));
      return voices.find(v => /^en[-_]US$/i.test(v.lang)) || voices[0];
    } catch { return null; }
  }
  pickVoice(); // 목록 준비를 시작하고, 누를 때마다 다시 확인한다.

  function prepareAudio() {
    // 화면을 누른 자리에서 바로 열어 둔다. 음성 파일을 받은 뒤에는 재생이 막힐 수 있다.
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!context || context.state === "closed") context = new Audio();
      const ctx = context;
      return Promise.resolve(ctx.resume()).then(() => ctx.state === "running" ? ctx : null, () => null);
    } catch { return Promise.resolve(null); }
  }

  function cancelNative(job) {
    if (!job.utterance) return;
    job.utterance.onstart = job.utterance.onend = job.utterance.onerror = null;
    job.utterance = null;
    try { window.speechSynthesis.cancel(); } catch {}
  }

  function stop() {
    const job = current;
    if (!job) return;
    current = null;
    clearTimeout(job.timer);
    cancelNative(job);
    if (job.source) {
      job.source.onended = null;
      try { job.source.stop(); } catch {}
      job.source.disconnect();
    }
  }

  function speak(word, report, rate = 0.95) {
    stop();
    // 보카바이블 B권의 병명 자리표시만 실제 예로 읽는다. 화면과 채점용 원문은 유지한다.
    const phrase = word === "have[get] a + 병명" ? "have a cold. get a cold." : word;
    const text = String(phrase || "").replace(/[‘’]/g, "'").replace(/[~∼〜～]/g, " ").trim();
    if (!/[a-z]/i.test(text) || document.hidden) return;
    const job = current = {};
    const audio = prepareAudio();
    const fail = message => {
      if (current !== job) return;
      stop();
      report(message);
    };

    async function fallback() {
      if (current !== job || job.fallback) return;
      job.fallback = true;
      clearTimeout(job.timer);
      cancelNative(job);
      job.timer = setTimeout(() => fail(retry), 8000);
      try {
        const ctx = await audio;
        if (current !== job) return;
        if (!ctx) return fail(retry);
        const synth = await (await import("./pico.mjs")).loadVoice();
        if (current !== job) return; // 기다리던 사이 다른 단어·화면으로 넘어감
        if (ctx.state !== "running") return fail(retry);
        const samples = synth(text);
        const buffer = ctx.createBuffer(1, samples.length, 16000);
        buffer.getChannelData(0).set(samples);
        const source = job.source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.onended = () => {
          source.disconnect();
          if (current === job) current = null;
        };
        source.start();
        clearTimeout(job.timer);
      } catch { fail(unavailable); }
    }

    const voice = pickVoice();
    if (voice && window.SpeechSynthesisUtterance) {
      try {
        const engine = window.speechSynthesis;
        const u = job.utterance = new SpeechSynthesisUtterance(text);
        u.voice = voice;
        u.lang = voice.lang.replace("_", "-");
        u.rate = rate;
        u.onstart = () => {
          if (current !== job || job.fallback) return;
          job.started = Date.now();
          clearTimeout(job.timer);
          // 시작 신호만 남기고 멎은 기기에서도 요청을 끝없이 물고 있지 않는다.
          job.timer = setTimeout(() => fail(retry), Math.max(6000, text.length * 250));
        };
        u.onerror = fallback;
        u.onend = () => {
          if (current !== job || job.fallback) return;
          if (!job.started || Date.now() - job.started < 60) return fallback();
          clearTimeout(job.timer);
          current = null;
        };
        if (engine.paused) engine.resume();
        job.timer = setTimeout(fallback, 1500);
        engine.speak(u); // 직접 누른 경우, 첫 요청과 연타 모두 그 동작 안에서 바로 시작
      } catch { fallback(); }
    } else {
      fallback();
    }
    // 화면별 정리는 자기 요청만 중단한다.
    return () => { if (current === job) stop(); };
  }

  window.mapleVoice = { speak, stop };
  function leave() {
    stop();
    if (context?.state === "running") context.suspend().catch(() => {});
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) leave(); });
  window.addEventListener("pagehide", leave);
})();
