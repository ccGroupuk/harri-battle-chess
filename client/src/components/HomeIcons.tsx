// Colourful comic-style icons for the home screen. All original artwork,
// drawn on a 64x64 grid with a dark outline so they read well on any card.
import type { ReactNode } from "react";

const O = "#0f0f1a"; // outline
const SW = 2.5; // outline width

type IconProps = { className?: string };

function Svg({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      {children}
    </svg>
  );
}

// A chess pawn in a 20x28 box, placed at (x, y) and scaled by s.
function Pawn({ x, y, s = 1, fill, shine = "#ffffff", sw = SW }: { x: number; y: number; s?: number; fill: string; shine?: string; sw?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        d="M3 27 H17 V24 H15.5 C15 19 12.5 16 12.5 13.5 H14 V11 H6 V13.5 H7.5 C7.5 16 5 19 4.5 24 H3 Z"
        fill={fill}
        stroke={O}
        strokeWidth={sw / s}
      />
      <circle cx="10" cy="6.5" r="5" fill={fill} stroke={O} strokeWidth={sw / s} />
      <circle cx="8.3" cy="5" r="1.4" fill={shine} opacity="0.7" />
    </g>
  );
}

// A chess knight head in a 24x30 box.
function Knight({ x, y, s = 1, fill }: { x: number; y: number; s?: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        d="M4 29 H21 V25 H19 C19 20 21 15 20 10 C19 5 15 2 10 2 L9 5 L6 6 C4 8 2 11 2 13 C2 15 4 16 6 15 L9 13 C9 16 6 19 5 25 H4 Z"
        fill={fill}
        stroke={O}
        strokeWidth={SW / s}
      />
      <circle cx="10" cy="7.5" r="1.3" fill={O} />
      <path d="M12 4 C15 5 17 8 17 11" stroke="#ffffff" strokeOpacity="0.6" strokeWidth={1.5 / s} />
    </g>
  );
}

export function ComputerIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <defs>
        <linearGradient id="hi-robot" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d1fae5" />
          <stop offset="1" stopColor="#34d399" />
        </linearGradient>
      </defs>
      {/* antenna */}
      <path d="M32 6 V13" stroke={O} strokeWidth={SW} />
      <circle cx="32" cy="6" r="3.5" fill="#f43f5e" stroke={O} strokeWidth={SW} />
      {/* ears */}
      <rect x="6" y="26" width="7" height="14" rx="2.5" fill="#10b981" stroke={O} strokeWidth={SW} />
      <rect x="51" y="26" width="7" height="14" rx="2.5" fill="#10b981" stroke={O} strokeWidth={SW} />
      {/* head */}
      <rect x="11" y="13" width="42" height="38" rx="10" fill="url(#hi-robot)" stroke={O} strokeWidth={SW} />
      {/* visor */}
      <rect x="16" y="21" width="32" height="14" rx="7" fill="#0b1220" stroke={O} strokeWidth={SW} />
      <circle cx="25" cy="28" r="3.6" fill="#22d3ee" />
      <circle cx="39" cy="28" r="3.6" fill="#22d3ee" />
      <circle cx="24" cy="27" r="1.2" fill="#ffffff" />
      <circle cx="38" cy="27" r="1.2" fill="#ffffff" />
      {/* mouth grill */}
      <rect x="22" y="40" width="20" height="6" rx="3" fill="#064e3b" stroke={O} strokeWidth={2} />
      <path d="M27 40 V46 M32 40 V46 M37 40 V46" stroke="#34d399" strokeWidth={1.5} />
      <path d="M15 16 C18 15 22 15 24 15" stroke="#ffffff" strokeOpacity="0.8" strokeWidth={2} />
    </Svg>
  );
}

export function SmashIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <defs>
        <radialGradient id="hi-burst" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="1" stopColor="#f97316" />
        </radialGradient>
        <linearGradient id="hi-crown" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fef08a" />
          <stop offset="1" stopColor="#eab308" />
        </linearGradient>
      </defs>
      {/* impact burst */}
      <path
        d="M32 3 L38 17 L52 9 L47 24 L61 27 L49 35 L58 48 L43 45 L40 60 L32 49 L24 60 L21 45 L6 48 L15 35 L3 27 L17 24 L12 9 L26 17 Z"
        fill="url(#hi-burst)"
        stroke={O}
        strokeWidth={SW}
      />
      {/* crown */}
      <path d="M17 42 L15 22 L24 30 L32 18 L40 30 L49 22 L47 42 Z" fill="url(#hi-crown)" stroke={O} strokeWidth={SW} />
      <rect x="16.5" y="41" width="31" height="7" rx="2" fill="#a855f7" stroke={O} strokeWidth={SW} />
      <circle cx="32" cy="33" r="3.2" fill="#ef4444" stroke={O} strokeWidth={1.8} />
      <circle cx="23" cy="37" r="2" fill="#3b82f6" stroke={O} strokeWidth={1.5} />
      <circle cx="41" cy="37" r="2" fill="#3b82f6" stroke={O} strokeWidth={1.5} />
      <circle cx="15" cy="22" r="2.2" fill="#fef08a" stroke={O} strokeWidth={1.5} />
      <circle cx="32" cy="18" r="2.2" fill="#fef08a" stroke={O} strokeWidth={1.5} />
      <circle cx="49" cy="22" r="2.2" fill="#fef08a" stroke={O} strokeWidth={1.5} />
      <path d="M20 26 L22 36" stroke="#ffffff" strokeOpacity="0.7" strokeWidth={1.8} />
    </Svg>
  );
}

export function OnlineIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <defs>
        <radialGradient id="hi-globe" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#a7f3d0" />
          <stop offset="1" stopColor="#0d9488" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="34" r="22" fill="url(#hi-globe)" stroke={O} strokeWidth={SW} />
      {/* land blobs */}
      <path d="M18 26 C22 20 28 22 27 27 C26 31 20 33 18 30 Z" fill="#16a34a" stroke={O} strokeWidth={1.6} />
      <path d="M36 40 C41 36 47 39 45 45 C43 50 36 49 35 45 Z" fill="#16a34a" stroke={O} strokeWidth={1.6} />
      <path d="M38 18 C42 17 46 20 45 23 C43 25 39 24 38 21 Z" fill="#16a34a" stroke={O} strokeWidth={1.6} />
      {/* grid */}
      <ellipse cx="32" cy="34" rx="9" ry="22" stroke={O} strokeOpacity="0.35" strokeWidth={1.5} />
      <path d="M10 34 H54 M13 23 H51 M13 45 H51" stroke={O} strokeOpacity="0.35" strokeWidth={1.5} />
      {/* link between players */}
      <path d="M11 13 C22 1 42 1 53 13" stroke="#facc15" strokeWidth={2.5} strokeDasharray="3 4" />
      <Pawn x={2} y={6} s={0.55} fill="#3b82f6" />
      <Pawn x={51} y={6} s={0.55} fill="#ef4444" />
    </Svg>
  );
}

export function TwoPlayersIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <defs>
        <linearGradient id="hi-blue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#93c5fd" />
          <stop offset="1" stopColor="#2563eb" />
        </linearGradient>
        <linearGradient id="hi-red" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fca5a5" />
          <stop offset="1" stopColor="#dc2626" />
        </linearGradient>
      </defs>
      <Pawn x={3} y={18} s={1.3} fill="url(#hi-blue)" />
      <Pawn x={35} y={18} s={1.3} fill="url(#hi-red)" />
      {/* VS spark */}
      <path d="M32 6 L36 15 L45 14 L38 21 L42 29 L33 25 L26 31 L27 22 L20 17 L29 15 Z" fill="#facc15" stroke={O} strokeWidth={2} />
      <text x="32.5" y="21.5" textAnchor="middle" fontSize="7.5" fontWeight="900" fill={O} fontFamily="Arial, sans-serif">
        VS
      </text>
    </Svg>
  );
}

export function ThreePlayerIcon({ className }: IconProps) {
  // The real 3-player board: a hexagon cut into three five-sided segments that
  // meet in the middle. Heroes (blue) at the bottom, X-Men (gold) top-right,
  // Villains (red) top-left, as in the game.
  const c = { x: 32, y: 32 };
  const R = 29;
  const V = Array.from({ length: 6 }, (_, k) => {
    const a = ((120 - 60 * k) * Math.PI) / 180;
    return { x: c.x + R * Math.cos(a), y: c.y + R * Math.sin(a) };
  });
  const M = V.map((v, k) => ({ x: (v.x + V[(k + 1) % 6].x) / 2, y: (v.y + V[(k + 1) % 6].y) / 2 }));
  const p = (q: { x: number; y: number }) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`;
  const teams = [
    { fill: "#3b82f6", light: "#93c5fd" },
    { fill: "#eab308", light: "#fde047" },
    { fill: "#dc2626", light: "#fca5a5" },
  ];
  return (
    <Svg className={className}>
      {teams.map((t, s) => {
        const pts = [c, M[(2 * s + 5) % 6], V[2 * s], V[2 * s + 1], M[2 * s + 1]];
        const mid = { x: (c.x + M[2 * s].x * 2) / 3, y: (c.y + M[2 * s].y * 2) / 3 };
        return (
          <g key={s}>
            <polygon points={pts.map(p).join(" ")} fill={t.fill} stroke={O} strokeWidth={SW} />
            {/* centre line of the segment, like the d/e file line */}
            <path d={`M${p(c)} L${p(M[2 * s])}`} stroke={O} strokeOpacity="0.35" strokeWidth={1.5} />
            <Pawn x={mid.x - 7.5} y={mid.y - 11} s={0.75} fill="#ffffff" sw={1.6} />
          </g>
        );
      })}
      <circle cx={c.x} cy={c.y} r="3" fill="#ffffff" stroke={O} strokeWidth={1.8} />
    </Svg>
  );
}

export function CustomArmyIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <defs>
        <linearGradient id="hi-shield" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fdba74" />
          <stop offset="1" stopColor="#ea580c" />
        </linearGradient>
      </defs>
      <path d="M32 4 L54 12 V30 C54 45 44 55 32 60 C20 55 10 45 10 30 V12 Z" fill="url(#hi-shield)" stroke={O} strokeWidth={SW} />
      <path d="M32 10 L48 16 V30 C48 41 41 49 32 53 C23 49 16 41 16 30 V16 Z" fill="#7c2d12" opacity="0.35" />
      <Pawn x={13} y={22} s={0.8} fill="#e5e7eb" />
      <Knight x={22} y={14} s={0.95} fill="#ffffff" />
      <Pawn x={35} y={22} s={0.8} fill="#e5e7eb" />
      {/* plus badge */}
      <circle cx="50" cy="50" r="9" fill="#22c55e" stroke={O} strokeWidth={SW} />
      <path d="M50 45.5 V54.5 M45.5 50 H54.5" stroke="#ffffff" strokeWidth={3} />
    </Svg>
  );
}

export function StudioIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      {/* palette */}
      <path
        d="M30 6 C14 6 4 17 4 30 C4 44 15 52 25 52 C30 52 31 48 29 45 C27 42 29 38 34 38 H41 C51 38 58 32 58 24 C58 13 46 6 30 6 Z"
        fill="#fde7c4"
        stroke={O}
        strokeWidth={SW}
      />
      <circle cx="17" cy="23" r="4.5" fill="#ef4444" stroke={O} strokeWidth={1.8} />
      <circle cx="28" cy="15" r="4.5" fill="#facc15" stroke={O} strokeWidth={1.8} />
      <circle cx="41" cy="16" r="4.5" fill="#3b82f6" stroke={O} strokeWidth={1.8} />
      <circle cx="15" cy="36" r="4.5" fill="#22c55e" stroke={O} strokeWidth={1.8} />
      <circle cx="48" cy="27" r="4.5" fill="#a855f7" stroke={O} strokeWidth={1.8} />
      {/* brush */}
      <path d="M60 34 L44 54" stroke="#92400e" strokeWidth={5} />
      <path d="M60 34 L44 54" stroke={O} strokeWidth={1} strokeOpacity="0.4" />
      <path d="M44 54 L40 59 C38 61 35 61 36 58 L39 51 Z" fill="#ec4899" stroke={O} strokeWidth={2} />
      {/* painted pawn */}
      <Pawn x={27} y={36} s={0.7} fill="#ec4899" />
    </Svg>
  );
}

export function MarketIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      {/* stall */}
      <rect x="9" y="28" width="46" height="30" rx="3" fill="#fef3c7" stroke={O} strokeWidth={SW} />
      {/* awning */}
      <path d="M6 16 H58 L60 28 H4 Z" fill="#ffffff" stroke={O} strokeWidth={SW} />
      <path d="M14.7 16 L13.2 28 H21.9 L23.3 16 Z M32 16 V28 H40.7 L40.7 16 Z M49.3 16 L50.8 28 H59.5 L58 16 Z" fill="#10b981" />
      <path d="M6 16 H58 L60 28 H4 Z" stroke={O} strokeWidth={SW} />
      <path d="M4 28 C4 32 13 32 13 28 C13 32 22 32 22 28 C22 32 31 32 31 28 C31 32 40 32 40 28 C40 32 49 32 49 28 C49 32 60 32 60 28" fill="#10b981" stroke={O} strokeWidth={2} />
      <rect x="10" y="8" width="44" height="9" rx="2" fill="#facc15" stroke={O} strokeWidth={SW} />
      {/* goods on the counter */}
      <Pawn x={15} y={31} s={0.55} fill="#3b82f6" />
      <Pawn x={39} y={31} s={0.55} fill="#ef4444" />
      <Pawn x={27} y={31} s={0.55} fill="#ec4899" />
      {/* counter */}
      <rect x="9" y="46" width="46" height="12" rx="2" fill="#92400e" stroke={O} strokeWidth={SW} />
      <circle cx="32" cy="52" r="4.5" fill="#facc15" stroke={O} strokeWidth={1.8} />
      <text x="32" y="54.4" textAnchor="middle" fontSize="6" fontWeight="900" fill={O} fontFamily="Arial, sans-serif">
        XP
      </text>
    </Svg>
  );
}

export function ShopIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <defs>
        <linearGradient id="hi-bag" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d8b4fe" />
          <stop offset="1" stopColor="#7e22ce" />
        </linearGradient>
      </defs>
      <path d="M22 22 V16 C22 10 26 6 32 6 C38 6 42 10 42 16 V22" stroke={O} strokeWidth={4} />
      <path d="M22 22 V16 C22 10 26 6 32 6 C38 6 42 10 42 16 V22" stroke="#e9d5ff" strokeWidth={1.5} />
      <path d="M10 20 H54 L50 58 H14 Z" fill="url(#hi-bag)" stroke={O} strokeWidth={SW} />
      <path d="M14 24 H22" stroke="#ffffff" strokeOpacity="0.6" strokeWidth={2} />
      {/* star */}
      <path
        d="M32 27 L35.5 35 L44 35.6 L37.5 41 L39.6 49.4 L32 44.8 L24.4 49.4 L26.5 41 L20 35.6 L28.5 35 Z"
        fill="#facc15"
        stroke={O}
        strokeWidth={2}
      />
    </Svg>
  );
}

export function TrophyIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <defs>
        <linearGradient id="hi-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fef08a" />
          <stop offset="0.6" stopColor="#eab308" />
          <stop offset="1" stopColor="#a16207" />
        </linearGradient>
      </defs>
      {/* handles */}
      <path d="M17 14 H8 C8 26 13 31 20 31" stroke={O} strokeWidth={5} />
      <path d="M47 14 H56 C56 26 51 31 44 31" stroke={O} strokeWidth={5} />
      <path d="M17 14 H8 C8 26 13 31 20 31" stroke="#eab308" strokeWidth={2.2} />
      <path d="M47 14 H56 C56 26 51 31 44 31" stroke="#eab308" strokeWidth={2.2} />
      {/* cup */}
      <path d="M16 6 H48 V20 C48 31 41 38 32 38 C23 38 16 31 16 20 Z" fill="url(#hi-gold)" stroke={O} strokeWidth={SW} />
      <rect x="28" y="37" width="8" height="9" fill="#ca8a04" stroke={O} strokeWidth={SW} />
      <rect x="18" y="46" width="28" height="7" rx="2" fill="#eab308" stroke={O} strokeWidth={SW} />
      <rect x="14" y="53" width="36" height="7" rx="2" fill="#7c2d12" stroke={O} strokeWidth={SW} />
      <path
        d="M32 12 L34.3 17.3 L40 17.7 L35.7 21.4 L37 27 L32 24 L27 27 L28.3 21.4 L24 17.7 L29.7 17.3 Z"
        fill="#ffffff"
        stroke={O}
        strokeWidth={1.5}
      />
      <path d="M20 10 V20" stroke="#ffffff" strokeOpacity="0.7" strokeWidth={2} />
    </Svg>
  );
}

export function HowToPlayIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      {/* book */}
      <path d="M32 14 C24 9 14 9 6 12 V54 C14 51 24 51 32 56 Z" fill="#e0f2fe" stroke={O} strokeWidth={SW} />
      <path d="M32 14 C40 9 50 9 58 12 V54 C50 51 40 51 32 56 Z" fill="#bae6fd" stroke={O} strokeWidth={SW} />
      <path d="M11 22 C17 20 22 20 27 22 M11 29 C17 27 22 27 27 29 M11 36 C17 34 22 34 27 36" stroke="#0369a1" strokeOpacity="0.5" strokeWidth={1.8} />
      {/* knight on the right page */}
      <Knight x={37} y={17} s={0.75} fill="#0ea5e9" />
      {/* question bubble */}
      <circle cx="51" cy="10" r="8" fill="#facc15" stroke={O} strokeWidth={SW} />
      <text x="51" y="14" textAnchor="middle" fontSize="11" fontWeight="900" fill={O} fontFamily="Arial, sans-serif">
        ?
      </text>
    </Svg>
  );
}

export function FriendsIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <defs>
        <linearGradient id="hi-friend-a" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#0284c7" />
        </linearGradient>
        <linearGradient id="hi-friend-b" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fdba74" />
          <stop offset="1" stopColor="#ea580c" />
        </linearGradient>
      </defs>
      {/* two friends side by side */}
      <circle cx="22" cy="20" r="9" fill="url(#hi-friend-a)" stroke={O} strokeWidth={SW} />
      <path d="M6 52 C6 38 13 32 22 32 C31 32 38 38 38 52 Z" fill="url(#hi-friend-a)" stroke={O} strokeWidth={SW} />
      <circle cx="42" cy="22" r="8.5" fill="url(#hi-friend-b)" stroke={O} strokeWidth={SW} />
      <path d="M28 54 C28 41 34 34 42 34 C50 34 57 41 57 54 Z" fill="url(#hi-friend-b)" stroke={O} strokeWidth={SW} />
      <circle cx="19" cy="18" r="2" fill="#ffffff" opacity="0.7" />
      <circle cx="39.5" cy="20" r="2" fill="#ffffff" opacity="0.7" />
      {/* plus badge */}
      <circle cx="52" cy="11" r="8" fill="#22c55e" stroke={O} strokeWidth={SW} />
      <path d="M52 7 V15 M48 11 H56" stroke="#ffffff" strokeWidth={2.8} />
    </Svg>
  );
}

export function ChallengeIcon({ className }: IconProps) {
  return (
    <Svg className={className}>
      <defs>
        <radialGradient id="hi-target" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fef08a" />
          <stop offset="1" stopColor="#f59e0b" />
        </radialGradient>
      </defs>
      {/* target */}
      <circle cx="30" cy="34" r="25" fill="#ef4444" stroke={O} strokeWidth={SW} />
      <circle cx="30" cy="34" r="17" fill="#ffffff" stroke={O} strokeWidth={2} />
      <circle cx="30" cy="34" r="9.5" fill="#ef4444" stroke={O} strokeWidth={2} />
      <circle cx="30" cy="34" r="3.5" fill="url(#hi-target)" stroke={O} strokeWidth={1.5} />
      {/* a pawn-headed dart hitting the bullseye */}
      <path d="M31 33 L53 11" stroke={O} strokeWidth={5} />
      <path d="M31 33 L53 11" stroke="#a16207" strokeWidth={2.5} />
      <path d="M50 6 L58 14 L55 17 L52 14 L49 17 L46 14 L49 11 L46 8 Z" fill="#3b82f6" stroke={O} strokeWidth={1.8} />
      {/* stars */}
      <path d="M8 6 L9.6 10 L14 10.4 L10.6 13.2 L11.6 17.5 L8 15.2 L4.4 17.5 L5.4 13.2 L2 10.4 L6.4 10 Z" fill="#facc15" stroke={O} strokeWidth={1.4} />
      <path d="M56 44 L57.2 47 L60.5 47.3 L58 49.4 L58.8 52.6 L56 50.9 L53.2 52.6 L54 49.4 L51.5 47.3 L54.8 47 Z" fill="#facc15" stroke={O} strokeWidth={1.3} />
    </Svg>
  );
}
