// [200차수] 기기 영어 음성을 쓸 수 없을 때만 요청하는 미국 영어 발음.
// 한 문서 안에서 엔진 하나와 작업 메모리를 재사용한다. 입력은 기기 밖으로 보내지 않는다.
import createPico from "./svoxpico.js";

const ok = status => {
  if (status !== 0) throw new Error("Pico " + status);
};

async function resource(name) {
  const response = await fetch(new URL(name, import.meta.url), { referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error("voice data");
  return new Uint8Array(await response.arrayBuffer());
}

async function init() {
  const [m, analysis, voice] = await Promise.all([
    createPico(), resource("en-US_ta.bin"), resource("en-US_lh0_sg.bin")
  ]);
  const encoder = new TextEncoder();
  const input = m._malloc(512), output = m._malloc(512), size = m._malloc(4), type = m._malloc(4);
  const ptr = m._malloc(4), name = m._malloc(128), speaker = m._malloc(8);
  const space = 4 * 1024 * 1024;
  ok(m._pico_initialize(m._malloc(space), space, ptr));
  const system = m.HEAPU32[ptr / 4];
  m.HEAPU8.set(encoder.encode("en-US\0"), speaker);
  ok(m._pico_createVoiceDefinition(system, speaker));
  for (const [file, bytes] of [["en-US_ta.bin", analysis], ["en-US_lh0_sg.bin", voice]]) {
    m.FS.writeFile(file, bytes);
    m.HEAPU8.set(encoder.encode(file + "\0"), input);
    ok(m._pico_loadResource(system, input, ptr));
    ok(m._pico_getResourceName(system, m.HEAPU32[ptr / 4], name));
    ok(m._pico_addResourceToVoiceDefinition(system, speaker, name));
    m.FS.unlink(file);
  }
  ok(m._pico_newEngine(system, speaker, ptr));
  const engine = m.HEAPU32[ptr / 4];

  const samples = new Float32Array(16000 * 20);
  return text => {
    // 낱말·숙어만 읽는다. Pico 명령이나 마크업은 받지 않는다.
    const bytes = encoder.encode(text.replace(/[^a-zA-Z0-9' -]/g, " ").slice(0, 160).trim() + ".\0");
    m.HEAPU8.set(bytes, input);
    ok(m._pico_resetEngine(engine, 0));
    ok(m._pico_putTextUtf8(engine, input, bytes.length, size));
    if (m.HEAPU16[size / 2] !== bytes.length) throw new Error("voice input");
    // pico_getData는 16 kHz mono PCM을 바이트 단위로 준다. 200 = 종료, 201 = 계속.
    let length = 0;
    for (let i = 0; i < 100000; i++) {
      const state = m._pico_getData(engine, output, 512, size, type);
      const n = m.HEAPU16[size / 2] / 2;
      if (n > 256 || length + n > samples.length) throw new Error("voice size");
      for (let j = 0; j < n; j++) samples[length++] = m.HEAP16[output / 2 + j] / 32768;
      if (state === 200 && length && samples.subarray(0, length).some(x => Math.abs(x) > 0.001)) {
        return samples.slice(0, length);
      }
      if (state !== 201) throw new Error("voice output");
    }
    throw new Error("voice timeout");
  };
}

let ready;
export function loadVoice() {
  if (!ready) ready = init().catch(error => { ready = null; throw error; });
  return ready;
}
