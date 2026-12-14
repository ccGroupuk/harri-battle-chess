// Movie-villain style voices for the chat opponents, using the voices built
// into the device (which voices exist depends on the device and browser).
// Each villain also gets its own sound effect, played just before they speak.

import type { PersonaId } from "./villain-brain";

interface VoiceStyle {
  prefer: RegExp[]; // best first
  lang: string;
  pitch: number; // 0 (deepest) - 2
  rate: number; // 0.1 - 10, 1 = normal
}

const BRITISH_MALE = [
  /Google UK English Male/i,
  /Microsoft (Ryan|George|Thomas|Alfie|Elliot|Oliver)/i,
  /\b(Daniel|Arthur|Oliver|Malcolm|Reed)\b/i,
  /en[-_]GB.*male/i,
];
const DEEP_MALE = [
  ...BRITISH_MALE,
  /Microsoft (Guy|Davis|Christopher|Eric|Andrew|Brian|Roger|Steffan|Tony)/i,
  /\b(Fred|Alex|Aaron|Ralph|Bruce|Lee|Rocko|Grandpa)\b/i,
  /\bmale\b/i,
];

const STYLES: Record<PersonaId, VoiceStyle> = {
  // Smooth, posh, sly trickster
  loki: { prefer: BRITISH_MALE, lang: "en-GB", pitch: 0.95, rate: 0.98 },
  // As deep and growly as the voice can go
  venom: { prefer: DEEP_MALE, lang: "en-GB", pitch: 0.1, rate: 0.8 },
  // Slow, cold, commanding
  redskull: { prefer: BRITISH_MALE, lang: "en-GB", pitch: 0.45, rate: 0.82 },
  // Loud, quick, excited champion
  harri: { prefer: [/Google UK English Male/i, /Microsoft (Ryan|Thomas)/i, /\bDaniel\b/i, /en[-_]GB/i], lang: "en-GB", pitch: 1.2, rate: 1.15 },
};

let voices: SpeechSynthesisVoice[] = [];
function loadVoices() {
  try {
    voices = window.speechSynthesis?.getVoices() ?? [];
  } catch {
    voices = [];
  }
}
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  loadVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
}

function pickVoice(style: VoiceStyle): SpeechSynthesisVoice | null {
  if (!voices.length) loadVoices();
  const english = voices.filter((v) => /^en/i.test(v.lang));
  for (const re of style.prefer) {
    const v = english.find((x) => re.test(x.name) || re.test(`${x.lang} ${x.name}`));
    if (v) return v;
  }
  return english.find((v) => v.lang.replace("_", "-") === style.lang) ?? english[0] ?? null;
}

// ---- signature sound effects ----

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

function env(ac: AudioContext, t: number, peak: number, attack: number, hold: number, release: number) {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  g.connect(ac.destination);
  return g;
}

// Loki: a sparkly magic shimmer
function lokiMagic(ac: AudioContext, t: number) {
  [784, 988, 1175, 1568, 1976, 2349].forEach((f, i) => {
    const o = ac.createOscillator();
    o.type = "sine";
    o.frequency.value = f;
    const s = t + i * 0.05;
    o.connect(env(ac, s, 0.07, 0.01, 0.05, 0.35));
    o.start(s);
    o.stop(s + 0.45);
  });
}

// Venom: a low rumbling growl
function venomGrowl(ac: AudioContext, t: number) {
  const len = 0.8;
  const noise = ac.createBuffer(1, Math.floor(ac.sampleRate * len), ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = noise;
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 380;
  const o = ac.createOscillator();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(70, t);
  o.frequency.linearRampToValueAtTime(48, t + len);
  const trem = ac.createOscillator();
  const tremAmt = ac.createGain();
  trem.frequency.value = 22;
  tremAmt.gain.value = 0.12;
  const out = env(ac, t, 0.22, 0.08, 0.4, 0.3);
  trem.connect(tremAmt).connect(out.gain);
  src.connect(lp);
  o.connect(lp);
  lp.connect(out);
  src.start(t);
  o.start(t);
  trem.start(t);
  src.stop(t + len);
  o.stop(t + len);
  trem.stop(t + len);
}

// Red Skull: a dark, ominous brass chord and drum hit
function redSkullDoom(ac: AudioContext, t: number) {
  [73.4, 87.3, 103.8, 146.8].forEach((f) => {
    const o = ac.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f;
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(300, t);
    lp.frequency.linearRampToValueAtTime(900, t + 0.5);
    o.connect(lp).connect(env(ac, t, 0.06, 0.12, 0.45, 0.5));
    o.start(t);
    o.stop(t + 1.1);
  });
  const drum = ac.createOscillator();
  drum.type = "sine";
  drum.frequency.setValueAtTime(120, t);
  drum.frequency.exponentialRampToValueAtTime(40, t + 0.4);
  drum.connect(env(ac, t, 0.4, 0.005, 0.02, 0.45));
  drum.start(t);
  drum.stop(t + 0.5);
}

// Harri: a quick champion's fanfare
function harriFanfare(ac: AudioContext, t: number) {
  [523.3, 659.3, 784, 1046.5].forEach((f, i) => {
    const o = ac.createOscillator();
    o.type = "square";
    o.frequency.value = f;
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2400;
    const s = t + i * 0.09;
    const last = i === 3;
    o.connect(lp).connect(env(ac, s, 0.06, 0.01, last ? 0.18 : 0.05, last ? 0.25 : 0.05));
    o.start(s);
    o.stop(s + (last ? 0.5 : 0.15));
  });
}

const SFX: Record<PersonaId, { play: (ac: AudioContext, t: number) => void; ms: number }> = {
  loki: { play: lokiMagic, ms: 350 },
  venom: { play: venomGrowl, ms: 550 },
  redskull: { play: redSkullDoom, ms: 650 },
  harri: { play: harriFanfare, ms: 380 },
};

// Play the villain's sound effect, then say the line in their voice.
export function speakAs(id: PersonaId, line: string, withEffect = true) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const say = () => {
    try {
      const style = STYLES[id];
      const u = new SpeechSynthesisUtterance(line);
      const v = pickVoice(style);
      if (v) u.voice = v;
      u.lang = v?.lang ?? style.lang;
      u.pitch = style.pitch;
      u.rate = style.rate;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch {}
  };
  const ac = withEffect ? audio() : null;
  if (ac) {
    SFX[id].play(ac, ac.currentTime + 0.02);
    setTimeout(say, SFX[id].ms);
  } else {
    say();
  }
}

export function stopSpeaking() {
  try {
    window.speechSynthesis?.cancel();
  } catch {}
}
