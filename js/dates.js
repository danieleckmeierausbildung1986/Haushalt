// Datums-Helfer in lokaler Zeit.

const pad = (n) => String(n).padStart(2, "0");

/** Date → "YYYY-MM-DD" */
export const isoTag = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Date → "YYYY-MM" */
export const isoMonat = (d) => isoTag(d).slice(0, 7);
/** "YYYY-MM-DD" → Date um 00:00 lokal */
export function ausIso(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export const plusTage = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const tagesBeginn = (d) => plusTage(d, 0);
/** Montag der Woche */
export const wochenBeginn = (d) => plusTage(d, -((d.getDay() + 6) % 7));
/** Ganze Kalendertage von a bis b (unempfindlich gegen Zeitumstellung) */
export const tageZwischen = (a, b) =>
  Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);

export const WOCHENTAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
export const monatsName = (d) => d.toLocaleDateString("de-DE", { month: "long", year: "numeric" });
export const tagKurz = (d) => d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
export const uhrzeit = (d) => d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

export function countdown(tage) {
  if (tage <= 0) return "heute";
  if (tage === 1) return "morgen";
  return `in ${tage} Tagen`;
}
