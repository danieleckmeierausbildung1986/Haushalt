// Persönliche Einstellungen. Bleiben NUR in diesem Browser (localStorage) und
// stehen deshalb nie im öffentlichen Code, auch nicht die Namen der Kinder.

const KEY = "haushalt.einstellungen";
const STANDARD = { theme: "", strompreis: null, namenKind1: "", namenKind2: "", prodriveKalenderId: "" };

export function getSettings() {
  try {
    return { ...STANDARD, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return { ...STANDARD };
  }
}

export function saveSettings(teil) {
  localStorage.setItem(KEY, JSON.stringify({ ...getSettings(), ...teil }));
}
