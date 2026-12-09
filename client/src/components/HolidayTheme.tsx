import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { getActiveHoliday, effectsEnabled, setEffectsEnabled, type Hat, type Particle } from "@/lib/season";

// ---------------------------------------------------------------------------
// Sky effects: snow, hearts, shamrocks, eggs, bats or fireworks. Drawn on one
// canvas over the app; never blocks clicks; pauses when the tab is hidden.
// ---------------------------------------------------------------------------

type Flake = { x: number; y: number; s: number; vy: number; vx: number; ph: number; rot: number; vr: number; col: string; o: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; col: string };

function drawHeart(c: CanvasRenderingContext2D, s: number) {
  c.beginPath();
  c.moveTo(0, s * 0.35);
  c.bezierCurveTo(-s * 1.1, -s * 0.35, -s * 0.45, -s * 1.05, 0, -s * 0.45);
  c.bezierCurveTo(s * 0.45, -s * 1.05, s * 1.1, -s * 0.35, 0, s * 0.35);
  c.fill();
}
function drawShamrock(c: CanvasRenderingContext2D, s: number) {
  const r = s * 0.42;
  for (const [dx, dy] of [[0, -r], [-r * 0.95, r * 0.35], [r * 0.95, r * 0.35]]) {
    c.beginPath();
    c.arc(dx, dy, r, 0, Math.PI * 2);
    c.fill();
  }
  c.fillRect(-s * 0.06, r * 0.4, s * 0.12, s * 0.75);
}
function drawEgg(c: CanvasRenderingContext2D, s: number, stripe: string) {
  c.beginPath();
  c.ellipse(0, 0, s * 0.62, s * 0.82, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = stripe;
  c.fillRect(-s * 0.6, -s * 0.1, s * 1.2, s * 0.2);
}
function drawBat(c: CanvasRenderingContext2D, s: number, flap: number) {
  const w = s * (0.55 + 0.45 * Math.abs(Math.sin(flap)));
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(-s * 0.5, -w, -s * 1.2, -w * 0.2);
  c.quadraticCurveTo(-s * 0.9, 0, -s * 0.8, s * 0.25);
  c.quadraticCurveTo(-s * 0.45, s * 0.05, 0, s * 0.35);
  c.quadraticCurveTo(s * 0.45, s * 0.05, s * 0.8, s * 0.25);
  c.quadraticCurveTo(s * 0.9, 0, s * 1.2, -w * 0.2);
  c.quadraticCurveTo(s * 0.5, -w, 0, 0);
  c.fill();
  c.beginPath();
  c.arc(0, s * 0.05, s * 0.22, 0, Math.PI * 2);
  c.fill();
}

function SkyEffects({ kind, colours }: { kind: Particle; colours: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const c = canvas?.getContext("2d");
    if (!canvas || !c) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = 0;
    let H = 0;
    const resize = () => {
      W = canvas.width = window.innerWidth * dpr;
      H = canvas.height = window.innerHeight * dpr;
    };
    resize();
    window.addEventListener("resize", resize);

    const pick = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];
    const palette: Record<Particle, string[]> = {
      snow: ["#ffffff"],
      hearts: ["#ec4899", "#f472b6", "#ef4444", "#fda4af"],
      shamrocks: ["#16a34a", "#22c55e", "#4ade80"],
      eggs: ["#f9a8d4", "#fde68a", "#a5f3fc", "#c4b5fd", "#bbf7d0"],
      bats: ["#1f1530", "#2e1065", "#0f0a1a"],
      fireworks: colours,
    };
    const flakes: Flake[] = [];
    const sparks: Spark[] = [];
    const n =
      kind === "snow" ? Math.min(140, Math.round(window.innerWidth / 9)) :
      kind === "bats" ? 10 :
      kind === "fireworks" ? 0 :
      Math.min(40, Math.round(window.innerWidth / 30));
    const count = reduce ? Math.ceil(n / 4) : n;
    const spawn = (anywhere: boolean): Flake => {
      if (kind === "bats") {
        const fromLeft = Math.random() < 0.5;
        return {
          x: anywhere ? Math.random() * W : fromLeft ? -40 * dpr : W + 40 * dpr,
          y: (0.05 + Math.random() * 0.45) * H,
          s: (9 + Math.random() * 9) * dpr,
          vy: 0,
          vx: (fromLeft ? 1 : -1) * (1 + Math.random() * 1.6) * dpr,
          ph: Math.random() * 6,
          rot: 0,
          vr: 0,
          col: pick(palette.bats),
          o: 0.85,
        };
      }
      const size = kind === "snow" ? (1 + Math.random() * 2.6) * dpr : (6 + Math.random() * 7) * dpr;
      return {
        x: Math.random() * W,
        y: anywhere ? Math.random() * H : -20 * dpr,
        s: size,
        vy: (kind === "snow" ? 0.35 + Math.random() * 0.9 : 0.5 + Math.random() * 0.8) * dpr,
        vx: 0,
        ph: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.03,
        col: pick(palette[kind]),
        o: kind === "snow" ? 0.45 + Math.random() * 0.5 : 0.75,
      };
    };
    for (let i = 0; i < count; i++) flakes.push(spawn(true));

    let nextBurst = 0;
    const burst = () => {
      const x = (0.12 + Math.random() * 0.76) * W;
      const y = (0.1 + Math.random() * 0.35) * H;
      const col = pick(colours);
      const col2 = pick(colours);
      const k = reduce ? 18 : 46;
      for (let i = 0; i < k; i++) {
        const a = (i / k) * Math.PI * 2 + Math.random() * 0.2;
        const sp = (1.5 + Math.random() * 2.8) * dpr;
        sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, col: i % 3 ? col : col2 });
      }
    };

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(3, (now - last) / 16.7);
      last = now;
      c.clearRect(0, 0, W, H);
      for (const f of flakes) {
        if (kind === "bats") {
          f.x += f.vx * dt;
          f.ph += 0.25 * dt;
          f.y += Math.sin(f.ph * 0.3) * 0.6 * dpr * dt;
          if (f.x < -60 * dpr || f.x > W + 60 * dpr) Object.assign(f, spawn(false));
        } else {
          f.y += f.vy * (reduce ? 0.4 : 1) * dt;
          f.ph += 0.012 * dt;
          f.x += Math.sin(f.ph) * 0.4 * dpr * dt;
          f.rot += f.vr * dt;
          if (f.y > H + 20 * dpr) Object.assign(f, spawn(false));
        }
        c.save();
        c.globalAlpha = f.o;
        c.fillStyle = f.col;
        c.translate(f.x, f.y);
        c.rotate(f.rot);
        if (kind === "snow") {
          c.beginPath();
          c.arc(0, 0, f.s, 0, Math.PI * 2);
          c.fill();
        } else if (kind === "hearts") drawHeart(c, f.s);
        else if (kind === "shamrocks") drawShamrock(c, f.s);
        else if (kind === "eggs") drawEgg(c, f.s, "rgba(255,255,255,0.7)");
        else if (kind === "bats") drawBat(c, f.s, f.ph);
        c.restore();
      }
      if (kind === "fireworks") {
        if (now > nextBurst) {
          burst();
          nextBurst = now + (reduce ? 3500 : 900 + Math.random() * 1500);
        }
        for (let i = sparks.length - 1; i >= 0; i--) {
          const p = sparks[i];
          p.vy += 0.035 * dpr * dt;
          p.vx *= 0.985;
          p.vy *= 0.985;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= 0.012 * dt;
          if (p.life <= 0) {
            sparks.splice(i, 1);
            continue;
          }
          c.globalAlpha = p.life;
          c.fillStyle = p.col;
          c.beginPath();
          c.arc(p.x, p.y, 1.8 * dpr, 0, Math.PI * 2);
          c.fill();
        }
        c.globalAlpha = 1;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const onVis = () => {
      cancelAnimationFrame(raf);
      if (document.visibilityState === "visible") {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [kind, colours]);
  return <canvas ref={ref} aria-hidden className="fixed inset-0 w-screen h-screen pointer-events-none z-[60]" data-testid={`holiday-${kind}`} />;
}

// ---------------------------------------------------------------------------
// Decorations along the top of the screen
// ---------------------------------------------------------------------------

function FairyLights({ colours }: { colours: string[] }) {
  const bulbs = Array.from({ length: 28 }, (_, i) => i);
  return (
    <div aria-hidden className="fixed top-0 inset-x-0 h-7 pointer-events-none z-[61] overflow-hidden" data-testid="holiday-lights">
      <style>{`
        @keyframes holiday-twinkle { 0%,100% { opacity: 1; filter: brightness(1.2) } 50% { opacity: .35; filter: brightness(.7) } }
        @media (prefers-reduced-motion: reduce) { .holiday-bulb { animation: none !important } }
      `}</style>
      <svg viewBox="0 0 1000 28" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
        <path d={"M0 4 " + Array.from({ length: 28 }, (_, i) => `Q ${i * 36 + 18} 14 ${(i + 1) * 36} 4`).join(" ")} stroke="#14532d" strokeWidth="2" fill="none" />
      </svg>
      <div className="absolute inset-0 flex justify-around">
        {bulbs.map((i) => (
          <span
            key={i}
            className="holiday-bulb block w-2.5 h-3.5 rounded-b-full mt-[9px]"
            style={{
              background: colours[i % colours.length],
              boxShadow: `0 0 8px 2px ${colours[i % colours.length]}`,
              animation: `holiday-twinkle ${1.4 + (i % 4) * 0.35}s ease-in-out ${(i % 5) * 0.25}s infinite`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

function Bunting({ colours }: { colours: string[] }) {
  const flags = 24;
  const w = 1000 / flags;
  return (
    <div aria-hidden className="fixed top-0 inset-x-0 h-7 pointer-events-none z-[61]" data-testid="holiday-bunting">
      <svg viewBox="0 0 1000 28" preserveAspectRatio="none" className="w-full h-full">
        <path d={"M0 2 " + Array.from({ length: flags }, (_, i) => `Q ${i * w + w / 2} 7 ${(i + 1) * w} 2`).join(" ")} stroke="#e5e7eb" strokeOpacity="0.6" strokeWidth="1.5" fill="none" />
        {Array.from({ length: flags }, (_, i) => {
          const x = i * w + w * 0.12;
          const y = 3.5;
          return (
            <path
              key={i}
              d={`M${x} ${y} L${x + w * 0.76} ${y} L${x + w * 0.38} ${y + 20} Z`}
              fill={colours[i % colours.length]}
              stroke="rgba(0,0,0,0.35)"
              strokeWidth="0.8"
            />
          );
        })}
      </svg>
    </div>
  );
}

export function HolidayTheme() {
  const [holiday] = useState(() => getActiveHoliday());
  const [on, setOn] = useState(() => effectsEnabled());
  if (!holiday) return null;
  return (
    <>
      {holiday.decoration === "lights" ? <FairyLights colours={holiday.bunting} /> : <Bunting colours={holiday.bunting} />}
      {on && <SkyEffects kind={holiday.particle} colours={holiday.bunting} />}
      <button
        onClick={() => {
          setEffectsEnabled(!on);
          setOn(!on);
        }}
        className="fixed bottom-3 right-3 z-[62] flex items-center gap-1.5 rounded-full bg-zinc-900/85 border border-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-800"
        title={`${holiday.particleLabel} ${on ? "off" : "on"}`}
        data-testid="button-toggle-holiday-effects"
      >
        <Sparkles className="w-4 h-4 text-yellow-300" />
        {holiday.particleLabel} {on ? "on" : "off"}
      </button>
    </>
  );
}

// ---------------------------------------------------------------------------
// Hats for the pieces and the home title
// ---------------------------------------------------------------------------

const OUT = "#1f1a2e";

export function HolidayHat({ hat, className }: { hat: Hat; className?: string }) {
  if (!hat) return null;
  let art: JSX.Element;
  switch (hat) {
    case "santa":
      art = (
        <>
          <path d="M8 38 C14 18 30 6 46 8 C54 9 58 16 56 24 C52 20 46 20 44 26 C40 34 30 38 8 38 Z" fill="#dc2626" stroke="#450a0a" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M20 22 C26 14 36 11 44 13" stroke="#fca5a5" strokeWidth="2.5" fill="none" strokeLinecap="round" opacity="0.7" />
          <rect x="4" y="34" width="44" height="11" rx="5.5" fill="#ffffff" stroke="#94a3b8" strokeWidth="2" />
          <circle cx="55" cy="27" r="7" fill="#ffffff" stroke="#94a3b8" strokeWidth="2" />
        </>
      );
      break;
    case "witch":
      art = (
        <>
          <ellipse cx="32" cy="40" rx="30" ry="6.5" fill="#2e1065" stroke={OUT} strokeWidth="2.5" />
          <path d="M16 39 L30 6 C33 1 40 2 44 8 L40 9 L48 39 Z" fill="#4c1d95" stroke={OUT} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M18 33 H46 L47 38 H17 Z" fill="#f97316" stroke={OUT} strokeWidth="2" />
          <rect x="28" y="31" width="8" height="8" rx="1" fill="none" stroke="#facc15" strokeWidth="2.2" />
          <path d="M27 12 L31 9" stroke="#a78bfa" strokeWidth="2" strokeLinecap="round" />
        </>
      );
      break;
    case "bunny":
      art = (
        <>
          <path d="M18 44 C10 30 10 8 18 4 C26 2 28 24 26 44 Z" fill="#ffffff" stroke="#94a3b8" strokeWidth="2.5" />
          <path d="M19 40 C15 30 15 14 19 9 C23 9 23 28 22 40 Z" fill="#f9a8d4" />
          <path d="M38 44 C38 26 42 4 50 5 C58 7 54 30 46 44 Z" fill="#ffffff" stroke="#94a3b8" strokeWidth="2.5" />
          <path d="M42 40 C42 28 45 12 49 10 C53 12 50 28 45 40 Z" fill="#f9a8d4" />
          <rect x="12" y="40" width="42" height="7" rx="3.5" fill="#f472b6" stroke="#9d174d" strokeWidth="1.8" />
        </>
      );
      break;
    case "leprechaun":
      art = (
        <>
          <ellipse cx="32" cy="41" rx="29" ry="6" fill="#15803d" stroke={OUT} strokeWidth="2.5" />
          <path d="M14 40 L18 8 H46 L50 40 Z" fill="#16a34a" stroke={OUT} strokeWidth="2.5" strokeLinejoin="round" />
          <rect x="16" y="29" width="32" height="7" fill="#111827" />
          <rect x="27" y="28" width="10" height="9" rx="1" fill="#facc15" stroke={OUT} strokeWidth="1.8" />
          <path d="M23 12 V24" stroke="#86efac" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
          <g transform="translate(50 18)">
            <circle cx="0" cy="-4" r="3.6" fill="#22c55e" stroke={OUT} strokeWidth="1.2" />
            <circle cx="-3.6" cy="1.5" r="3.6" fill="#22c55e" stroke={OUT} strokeWidth="1.2" />
            <circle cx="3.6" cy="1.5" r="3.6" fill="#22c55e" stroke={OUT} strokeWidth="1.2" />
          </g>
        </>
      );
      break;
    case "party":
      art = (
        <>
          <path d="M18 44 L32 4 L46 44 Z" fill="#a855f7" stroke={OUT} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M22.5 32 L41.5 32 L43.5 38 L20.5 38 Z" fill="#facc15" />
          <path d="M26.5 20 L37.5 20 L39.5 26 L24.5 26 Z" fill="#38bdf8" />
          <path d="M18 44 L32 4 L46 44 Z" fill="none" stroke={OUT} strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="32" cy="5" r="5" fill="#facc15" stroke={OUT} strokeWidth="2" />
          <path d="M14 44 Q32 50 50 44" stroke="#f472b6" strokeWidth="3" fill="none" strokeLinecap="round" />
        </>
      );
      break;
    case "heart":
      art = (
        <path
          d="M32 44 C10 30 6 18 14 10 C21 4 29 7 32 13 C35 7 43 4 50 10 C58 18 54 30 32 44 Z"
          fill="#ec4899"
          stroke="#831843"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      );
      break;
  }
  return (
    <svg viewBox="0 0 64 48" className={className} aria-hidden>
      {art}
    </svg>
  );
}
