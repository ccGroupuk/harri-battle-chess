// Holiday themes. Each holiday switches itself on during its dates.
// For testing, add ?holiday=<id> to the address (e.g. ?holiday=halloween),
// ?holiday=none to turn themes off, or ?holiday=auto to go back to the calendar.
// The choice is remembered on that device. (?xmas=on/off still works too.)

export type HolidayId = "newyear" | "valentines" | "stpatricks" | "easter" | "halloween" | "bonfire" | "christmas";
export type Particle = "snow" | "hearts" | "shamrocks" | "eggs" | "bats" | "fireworks";
export type Hat = "santa" | "witch" | "bunny" | "leprechaun" | "party" | "heart" | null;
export type WinExtra = "bells" | "spooky" | "crackle" | "chime" | null;

export interface Holiday {
  id: HolidayId;
  name: string;
  greeting: [string, string]; // two coloured words
  greetingColours: [string, string];
  tagline: string;
  particle: Particle;
  particleLabel: string; // for the on/off button
  decoration: "lights" | "bunting";
  bunting: string[]; // bunting / light colours
  hat: Hat;
  confetti: string[];
  winExtra: WinExtra;
}

export const HOLIDAYS: Record<HolidayId, Holiday> = {
  newyear: {
    id: "newyear",
    name: "New Year",
    greeting: ["Happy", "New Year!"],
    greetingColours: ["#facc15", "#e5e7eb"],
    tagline: "Start the year with a win.",
    particle: "fireworks",
    particleLabel: "Fireworks",
    decoration: "bunting",
    bunting: ["#facc15", "#e5e7eb", "#a855f7", "#3b82f6"],
    hat: "party",
    confetti: ["#facc15", "#fde68a", "#e5e7eb", "#a855f7", "#3b82f6", "#ffffff"],
    winExtra: "crackle",
  },
  valentines: {
    id: "valentines",
    name: "Valentine's Day",
    greeting: ["Happy", "Valentine's!"],
    greetingColours: ["#f472b6", "#ef4444"],
    tagline: "Love the game.",
    particle: "hearts",
    particleLabel: "Hearts",
    decoration: "bunting",
    bunting: ["#ec4899", "#f9a8d4", "#ef4444", "#ffffff"],
    hat: "heart",
    confetti: ["#ec4899", "#f472b6", "#ef4444", "#ffffff", "#fda4af"],
    winExtra: "chime",
  },
  stpatricks: {
    id: "stpatricks",
    name: "St Patrick's Day",
    greeting: ["Happy", "St Patrick's Day!"],
    greetingColours: ["#22c55e", "#facc15"],
    tagline: "Feeling lucky?",
    particle: "shamrocks",
    particleLabel: "Shamrocks",
    decoration: "bunting",
    bunting: ["#16a34a", "#ffffff", "#f97316"],
    hat: "leprechaun",
    confetti: ["#16a34a", "#22c55e", "#86efac", "#facc15", "#ffffff"],
    winExtra: "chime",
  },
  easter: {
    id: "easter",
    name: "Easter",
    greeting: ["Happy", "Easter!"],
    greetingColours: ["#f9a8d4", "#a5f3fc"],
    tagline: "Hop to it!",
    particle: "eggs",
    particleLabel: "Eggs",
    decoration: "bunting",
    bunting: ["#f9a8d4", "#fde68a", "#a5f3fc", "#c4b5fd", "#bbf7d0"],
    hat: "bunny",
    confetti: ["#f9a8d4", "#fde68a", "#a5f3fc", "#c4b5fd", "#bbf7d0", "#ffffff"],
    winExtra: "chime",
  },
  halloween: {
    id: "halloween",
    name: "Halloween",
    greeting: ["Happy", "Halloween!"],
    greetingColours: ["#f97316", "#a855f7"],
    tagline: "Spooky battles await...",
    particle: "bats",
    particleLabel: "Bats",
    decoration: "bunting",
    bunting: ["#f97316", "#7c3aed", "#111827", "#84cc16"],
    hat: "witch",
    confetti: ["#f97316", "#a855f7", "#84cc16", "#111827", "#fdba74"],
    winExtra: "spooky",
  },
  bonfire: {
    id: "bonfire",
    name: "Bonfire Night",
    greeting: ["Happy", "Bonfire Night!"],
    greetingColours: ["#f97316", "#facc15"],
    tagline: "Remember, remember the fifth of November.",
    particle: "fireworks",
    particleLabel: "Fireworks",
    decoration: "bunting",
    bunting: ["#f97316", "#facc15", "#ef4444", "#3b82f6"],
    hat: null,
    confetti: ["#f97316", "#facc15", "#ef4444", "#3b82f6", "#ffffff"],
    winExtra: "crackle",
  },
  christmas: {
    id: "christmas",
    name: "Christmas",
    greeting: ["Merry", "Christmas!"],
    greetingColours: ["#f87171", "#4ade80"],
    tagline: "Heroes vs Villains, festive edition.",
    particle: "snow",
    particleLabel: "Snow",
    decoration: "lights",
    bunting: ["#ef4444", "#22c55e", "#facc15", "#3b82f6", "#ec4899"],
    hat: "santa",
    confetti: ["#dc2626", "#16a34a", "#ffffff", "#facc15", "#ef4444", "#22c55e"],
    winExtra: "bells",
  },
};

// Easter Sunday (Gregorian), using the anonymous Gregorian algorithm.
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = March, 4 = April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const DAY = 86_400_000;

// Which holiday is on for a given date (checked in priority order).
export function holidayForDate(date: Date): HolidayId | null {
  const m = date.getMonth() + 1; // 1-12
  const d = date.getDate();
  if ((m === 12 && d === 31) || (m === 1 && d <= 2)) return "newyear";
  if (m === 12 || (m === 1 && d <= 6)) return "christmas";
  if (m === 2 && d >= 7 && d <= 14) return "valentines";
  if (m === 3 && d >= 14 && d <= 17) return "stpatricks";
  const easter = dayStart(easterSunday(date.getFullYear()));
  const today = dayStart(date);
  if (today >= easter - 9 * DAY && today <= easter + 1 * DAY) return "easter"; // a week before Good Friday to Easter Monday
  if (m === 10 && d >= 24) return "halloween";
  if (m === 11 && d <= 5) return "bonfire";
  return null;
}

function forcedHoliday(): HolidayId | null | undefined {
  try {
    const params = new URLSearchParams(window.location.search);
    const x = params.get("xmas");
    if (x === "on") localStorage.setItem("holiday_force", "christmas");
    if (x === "off") localStorage.setItem("holiday_force", "none");
    const q = params.get("holiday");
    if (q === "auto") localStorage.removeItem("holiday_force");
    else if (q && (q === "none" || q in HOLIDAYS)) localStorage.setItem("holiday_force", q);
    const saved = localStorage.getItem("holiday_force");
    if (saved === "none") return null;
    if (saved && saved in HOLIDAYS) return saved as HolidayId;
  } catch {}
  return undefined; // not forced
}

let cached: Holiday | null | undefined;
export function getActiveHoliday(date: Date = new Date()): Holiday | null {
  if (cached !== undefined) return cached;
  const f = typeof window !== "undefined" ? forcedHoliday() : undefined;
  const id = f !== undefined ? f : holidayForDate(date);
  cached = id ? HOLIDAYS[id] : null;
  return cached;
}

export function isChristmasSeason(): boolean {
  return getActiveHoliday()?.id === "christmas";
}

const FX_KEY = "holiday_effects";
export function effectsEnabled(): boolean {
  try {
    return localStorage.getItem(FX_KEY) !== "off" && localStorage.getItem("xmas_snow") !== "off";
  } catch {
    return true;
  }
}
export function setEffectsEnabled(on: boolean) {
  try {
    localStorage.setItem(FX_KEY, on ? "on" : "off");
    localStorage.removeItem("xmas_snow");
  } catch {}
}
