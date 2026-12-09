import { useEffect, useRef, useState } from "react";
import { Snowflake } from "lucide-react";
import { isChristmasSeason, setSnowEnabled, snowEnabled } from "@/lib/season";

// Falling snow over the whole app (behind pop-ups, never blocks clicks).
function Snow() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const c = canvas.getContext("2d");
    if (!c) return;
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
    const count = reduce ? 25 : Math.min(140, Math.round(window.innerWidth / 9));
    const flakes = Array.from({ length: count }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: (1 + Math.random() * 2.6) * dpr,
      vy: (0.35 + Math.random() * 0.9) * dpr,
      drift: Math.random() * Math.PI * 2,
      o: 0.45 + Math.random() * 0.5,
    }));
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(3, (now - last) / 16.7);
      last = now;
      c.clearRect(0, 0, W, H);
      for (const f of flakes) {
        f.y += f.vy * (reduce ? 0.4 : 1) * dt;
        f.drift += 0.012 * dt;
        f.x += Math.sin(f.drift) * 0.4 * dpr * dt;
        if (f.y > H + 5) {
          f.y = -5;
          f.x = Math.random() * W;
        }
        c.globalAlpha = f.o;
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        c.fill();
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
  }, []);
  return (
    <canvas
      ref={ref}
      aria-hidden
      className="fixed inset-0 w-screen h-screen pointer-events-none z-[60]"
      data-testid="xmas-snow"
    />
  );
}

// A string of twinkling fairy lights along the top of the screen.
function Lights() {
  const colours = ["#ef4444", "#22c55e", "#facc15", "#3b82f6", "#ec4899"];
  const bulbs = Array.from({ length: 28 }, (_, i) => i);
  return (
    <div aria-hidden className="fixed top-0 inset-x-0 h-7 pointer-events-none z-[61] overflow-hidden" data-testid="xmas-lights">
      <style>{`
        @keyframes xmas-twinkle { 0%,100% { opacity: 1; filter: brightness(1.2) } 50% { opacity: .35; filter: brightness(.7) } }
        @media (prefers-reduced-motion: reduce) { .xmas-bulb { animation: none !important } }
      `}</style>
      <svg viewBox="0 0 1000 28" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
        <path d="M0 4 Q 18 14 36 4 T 72 4 T 108 4 T 144 4 T 180 4 T 216 4 T 252 4 T 288 4 T 324 4 T 360 4 T 396 4 T 432 4 T 468 4 T 504 4 T 540 4 T 576 4 T 612 4 T 648 4 T 684 4 T 720 4 T 756 4 T 792 4 T 828 4 T 864 4 T 900 4 T 936 4 T 972 4 T 1008 4" stroke="#14532d" strokeWidth="2" fill="none" />
      </svg>
      <div className="absolute inset-0 flex justify-around">
        {bulbs.map((i) => (
          <span
            key={i}
            className="xmas-bulb block w-2.5 h-3.5 rounded-b-full mt-[9px]"
            style={{
              background: colours[i % colours.length],
              boxShadow: `0 0 8px 2px ${colours[i % colours.length]}`,
              animation: `xmas-twinkle ${1.4 + (i % 4) * 0.35}s ease-in-out ${(i % 5) * 0.25}s infinite`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function ChristmasTheme() {
  const [season] = useState(() => isChristmasSeason());
  const [snow, setSnow] = useState(() => snowEnabled());
  if (!season) return null;
  return (
    <>
      <Lights />
      {snow && <Snow />}
      <button
        onClick={() => {
          setSnowEnabled(!snow);
          setSnow(!snow);
        }}
        className="fixed bottom-3 right-3 z-[62] flex items-center gap-1.5 rounded-full bg-zinc-900/85 border border-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-800"
        title={snow ? "Turn snow off" : "Turn snow on"}
        data-testid="button-toggle-snow"
      >
        <Snowflake className="w-4 h-4 text-sky-300" />
        Snow {snow ? "on" : "off"}
      </button>
    </>
  );
}

// A little Santa hat, sized by its parent.
export function SantaHat({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 48" className={className} aria-hidden>
      <path d="M8 38 C14 18 30 6 46 8 C54 9 58 16 56 24 C52 20 46 20 44 26 C40 34 30 38 8 38 Z" fill="#dc2626" stroke="#450a0a" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M20 22 C26 14 36 11 44 13" stroke="#fca5a5" strokeWidth="2.5" fill="none" strokeLinecap="round" opacity="0.7" />
      <rect x="4" y="34" width="44" height="11" rx="5.5" fill="#ffffff" stroke="#94a3b8" strokeWidth="2" />
      <circle cx="55" cy="27" r="7" fill="#ffffff" stroke="#94a3b8" strokeWidth="2" />
    </svg>
  );
}
