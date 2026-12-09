// Win / lose effects: confetti + party horn, or a sad "womp womp womp".
// Everything is generated in the browser (Web Audio + canvas), no files needed.
import { getActiveHoliday } from "./season";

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

// One buzzy party-horn "brrrrp" that rises in pitch, starting at time t.
function hornToot(ac: AudioContext, t: number, dur: number, from: number, to: number) {
  const out = ac.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.22, t + 0.04);
  out.gain.setValueAtTime(0.22, t + dur - 0.08);
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  // Paper-horn rasp: a band-passed sawtooth with fast flutter.
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 1.4;
  filter.frequency.setValueAtTime(from * 2, t);
  filter.frequency.exponentialRampToValueAtTime(to * 3, t + dur);

  const flutter = ac.createOscillator();
  const flutterAmt = ac.createGain();
  flutter.frequency.value = 38;
  flutterAmt.gain.value = 18;
  flutter.connect(flutterAmt);

  for (const detune of [0, 9]) {
    const osc = ac.createOscillator();
    osc.type = "sawtooth";
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + dur * 0.7);
    flutterAmt.connect(osc.frequency);
    osc.connect(filter);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }
  flutter.start(t);
  flutter.stop(t + dur + 0.05);
  filter.connect(out);
  out.connect(ac.destination);
}

// A bright little sparkle on top of the horn.
function sparkle(ac: AudioContext, t: number) {
  [1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "triangle";
    o.frequency.value = f;
    const s = t + i * 0.07;
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(0.09, s + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 0.35);
    o.connect(g).connect(ac.destination);
    o.start(s);
    o.stop(s + 0.4);
  });
}

export function playPartyHorn() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.05;
  hornToot(ac, t, 0.35, 330, 520);
  hornToot(ac, t + 0.45, 0.7, 350, 620);
  sparkle(ac, t + 0.5);
  const extra = getActiveHoliday()?.winExtra;
  if (extra === "bells") jingleBells(ac, t + 1.1);
  else if (extra === "spooky") spookyOoo(ac, t + 1.1);
  else if (extra === "crackle") fireworkCrackle(ac, t + 1.0);
  else if (extra === "chime") sparkle(ac, t + 1.1);
}

// A little sleigh-bell jingle: bright metallic shakes.
function jingleBells(ac: AudioContext, t0: number) {
  const shakes = [0, 0.18, 0.36, 0.72, 0.9, 1.08];
  for (const off of shakes) {
    for (let k = 0; k < 3; k++) {
      const t = t0 + off + k * 0.025;
      for (const [f, a] of [[2637, 0.05], [3520, 0.035], [5274, 0.02]] as const) {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.type = "sine";
        o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.02);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(a, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        o.connect(g).connect(ac.destination);
        o.start(t);
        o.stop(t + 0.25);
      }
    }
  }
}

// Sad trombone: three falling "womp"s and a long wobbly last one.
export function playWompWomp() {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + 0.05;
  const notes: [number, number][] = [
    [293.7, 0.42], // D4
    [277.2, 0.42], // C#4
    [261.6, 0.42], // C4
    [246.9, 1.3], // B3, held
  ];
  let t = t0;
  notes.forEach(([freq, dur], i) => {
    const last = i === notes.length - 1;
    const osc = ac.createOscillator();
    osc.type = "sawtooth";
    // Each "womp" droops a little at the end, like a trombone slide.
    osc.frequency.setValueAtTime(freq * 1.02, t);
    osc.frequency.linearRampToValueAtTime(freq, t + 0.06);
    osc.frequency.linearRampToValueAtTime(freq * (last ? 0.94 : 0.97), t + dur);

    if (last) {
      const wob = ac.createOscillator();
      const wobAmt = ac.createGain();
      wob.frequency.setValueAtTime(5.5, t);
      wobAmt.gain.setValueAtTime(0, t);
      wobAmt.gain.linearRampToValueAtTime(9, t + 0.4);
      wob.connect(wobAmt).connect(osc.frequency);
      wob.start(t);
      wob.stop(t + dur + 0.05);
    }

    // Muted, brassy tone.
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 6;
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(1400, t + 0.12);
    lp.frequency.linearRampToValueAtTime(450, t + dur);

    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.05);
    g.gain.setValueAtTime(0.28, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(lp).connect(g).connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
    t += dur + 0.08;
  });
}

// Halloween: a wobbly ghostly "ooOOoo".
function spookyOoo(ac: AudioContext, t: number) {
  const o = ac.createOscillator();
  const vib = ac.createOscillator();
  const vibAmt = ac.createGain();
  const g = ac.createGain();
  const lp = ac.createBiquadFilter();
  o.type = "triangle";
  o.frequency.setValueAtTime(330, t);
  o.frequency.linearRampToValueAtTime(520, t + 0.6);
  o.frequency.linearRampToValueAtTime(300, t + 1.6);
  vib.frequency.value = 6;
  vibAmt.gain.value = 14;
  vib.connect(vibAmt).connect(o.frequency);
  lp.type = "lowpass";
  lp.frequency.value = 1400;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.16, t + 0.25);
  g.gain.setValueAtTime(0.16, t + 1.2);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
  o.connect(lp).connect(g).connect(ac.destination);
  o.start(t);
  vib.start(t);
  o.stop(t + 1.9);
  vib.stop(t + 1.9);
}

// New Year / Bonfire Night: a firework whoosh, bang and crackle.
function fireworkCrackle(ac: AudioContext, t: number) {
  const noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 1.6), ac.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const tt = i / ac.sampleRate;
    // whoosh (0-0.35s), bang (0.35s), then random crackles
    const crackle = tt > 0.45 && Math.random() < 0.012 ? 1 : 0;
    data[i] = (Math.random() * 2 - 1) * (tt < 0.35 ? tt * 0.6 : tt < 0.42 ? 1 : crackle ? 0.9 : 0.02 * Math.exp(-(tt - 0.42) * 3));
  }
  const src = ac.createBufferSource();
  src.buffer = noise;
  const bp = ac.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(800, t);
  bp.frequency.linearRampToValueAtTime(3000, t + 0.35);
  bp.frequency.setValueAtTime(1500, t + 0.4);
  const g = ac.createGain();
  g.gain.value = 0.35;
  src.connect(bp).connect(g).connect(ac.destination);
  src.start(t);
}

const CONFETTI_COLOURS = ["#3b82f6", "#ef4444", "#facc15", "#22c55e", "#a855f7", "#ec4899", "#ffffff", "#f97316"];

export function launchConfetti(durationMs = 4000) {
  if (typeof document === "undefined") return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999";
  document.body.appendChild(canvas);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const resize = () => {
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
  };
  resize();
  const c = canvas.getContext("2d")!;
  const W = () => canvas.width;
  const H = () => canvas.height;

  const palette = getActiveHoliday()?.confetti ?? CONFETTI_COLOURS;
  type P = { x: number; y: number; vx: number; vy: number; rot: number; vr: number; w: number; h: number; col: string; shape: number };
  const parts: P[] = [];
  const burst = (fromLeft: boolean, n: number) => {
    for (let i = 0; i < n; i++) {
      const angle = ((fromLeft ? -60 : -120) + (Math.random() - 0.5) * 50) * (Math.PI / 180);
      const speed = (14 + Math.random() * 12) * dpr;
      parts.push({
        x: fromLeft ? 0 : W(),
        y: H() * 0.9,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.4,
        w: (6 + Math.random() * 6) * dpr,
        h: (8 + Math.random() * 10) * dpr,
        col: palette[Math.floor(Math.random() * palette.length)],
        shape: Math.random() < 0.25 ? 1 : 0,
      });
    }
  };
  const count = reduce ? 40 : 110;
  burst(true, count);
  burst(false, count);
  if (!reduce) setTimeout(() => { burst(true, 60); burst(false, 60); }, 450);

  const start = performance.now();
  let raf = 0;
  const tick = (now: number) => {
    const elapsed = now - start;
    c.clearRect(0, 0, W(), H());
    const fade = Math.max(0, Math.min(1, (durationMs - elapsed) / 800));
    for (const p of parts) {
      p.vy += 0.38 * dpr; // gravity
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.x += p.vx + Math.sin((elapsed + p.w * 50) / 300) * 0.6 * dpr; // flutter
      p.y += p.vy;
      p.rot += p.vr;
      c.save();
      c.globalAlpha = fade;
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.fillStyle = p.col;
      if (p.shape === 1) {
        c.beginPath();
        c.arc(0, 0, p.w / 2, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 2)) + 1);
      }
      c.restore();
    }
    if (elapsed < durationMs) raf = requestAnimationFrame(tick);
    else cleanup();
  };
  const cleanup = () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    canvas.remove();
  };
  window.addEventListener("resize", resize);
  raf = requestAnimationFrame(tick);
}

export function celebrateWin() {
  launchConfetti();
  playPartyHorn();
}

export function mournLoss() {
  playWompWomp();
}
