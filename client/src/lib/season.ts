// Seasonal themes. Christmas runs from 1 December to 6 January (Twelfth Night).
// For testing you can force it with ?xmas=on or ?xmas=off in the address bar
// (remembered on that device until you use the other one).

function forced(): boolean | null {
  try {
    const q = new URLSearchParams(window.location.search).get("xmas");
    if (q === "on" || q === "off") localStorage.setItem("xmas_force", q);
    const saved = localStorage.getItem("xmas_force");
    if (saved === "on") return true;
    if (saved === "off") return false;
  } catch {}
  return null;
}

export function isChristmasSeason(date: Date = new Date()): boolean {
  const f = typeof window !== "undefined" ? forced() : null;
  if (f !== null) return f;
  const m = date.getMonth(); // 0 = Jan, 11 = Dec
  const d = date.getDate();
  return m === 11 || (m === 0 && d <= 6);
}

const SNOW_KEY = "xmas_snow";
export function snowEnabled(): boolean {
  try {
    return localStorage.getItem(SNOW_KEY) !== "off";
  } catch {
    return true;
  }
}
export function setSnowEnabled(on: boolean) {
  try {
    localStorage.setItem(SNOW_KEY, on ? "on" : "off");
  } catch {}
}
