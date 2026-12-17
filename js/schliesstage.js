// Schließtage aus dem Text eines PDFs erkennen. Reine Funktion, ohne Browser.
// Erkennt einzelne Tage und Zeiträume, z. B. "24.12.2026", "27.12. – 31.12.2026",
// "27.–31.12.", "27. bis 31. Dezember 2026", "24. Dezember Heiligabend".

import { isoTag } from "./dates.js";

const MONATE = { jan: 1, januar: 1, feb: 2, februar: 2, mär: 3, märz: 3, mrz: 3, apr: 4, april: 4, mai: 5, jun: 6, juni: 6, jul: 7, juli: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, nov: 11, november: 11, dez: 12, dezember: 12 };
const MONATS_MUSTER = Object.keys(MONATE).sort((a, b) => b.length - a.length).join("|");

const TAG = "(\\d{1,2})\\.";
const JAHR = "(\\d{4}|\\d{2})";
const TRENNER = "\\s*(?:-|–|—|bis)\\s*(?:(?:Mo|Di|Mi|Do|Fr|Sa|So)\\.?,?\\s*)?";
// Reihenfolge: Zeiträume vor Einzeldaten, damit "27.–31.12." nicht zerfällt
const MUSTER = [
  // 27.12.2026 – 31.12.2026 / 27.12. - 31.12.
  new RegExp(`(?<![\\d.])${TAG}(\\d{1,2})\\.(?:${JAHR})?${TRENNER}${TAG}(\\d{1,2})\\.(?:${JAHR})?(?!\\d)`, "giu"),
  // 27.–31.12.2026
  new RegExp(`(?<![\\d.])${TAG}${TRENNER}${TAG}(\\d{1,2})\\.(?:${JAHR})?(?!\\d)`, "giu"),
  // 27. bis 31. Dezember 2026 / 27. – 31. Dez.
  new RegExp(`(?<![\\d.])${TAG}${TRENNER}${TAG}\\s?(${MONATS_MUSTER})\\.?(?:\\s${JAHR})?(?![\\p{L}\\d])`, "giu"),
  // 24. Dezember 2026
  new RegExp(`(?<![\\d.])${TAG}\\s?(${MONATS_MUSTER})\\.?(?:\\s${JAHR})?(?![\\p{L}\\d])`, "giu"),
  // 24.12.2026 / 24.12.
  new RegExp(`(?<![\\d.])${TAG}(\\d{1,2})\\.(?:${JAHR})?(?![\\d])`, "giu"),
];

const vierstellig = (j) => (Number(j) < 100 ? 2000 + Number(j) : Number(j));

function datum(jahr, monat, tag) {
  const d = new Date(jahr, monat - 1, tag);
  return d.getFullYear() === jahr && d.getMonth() === monat - 1 && d.getDate() === tag ? d : null;
}

/** Häufigstes Jahr im Text (4-stellig, 2000–2099), sonst Ersatzjahr. */
export function erkenneJahr(text, ersatz) {
  const zaehler = {};
  for (const [, j] of text.matchAll(/(?<!\d)(20\d{2})(?!\d)/g)) zaehler[j] = (zaehler[j] ?? 0) + 1;
  const best = Object.entries(zaehler).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  return best ? Number(best[0]) : ersatz;
}

/**
 * @param {string} text Zeilen durch \n getrennt
 * @param {number} standardJahr gilt für Angaben ohne Jahr, wenn im Text kein Jahr vorkommt
 * @returns {{von: string, bis: string, bezeichnung: string}[]} sortiert, ohne Doppelte
 */
export function findeSchliesstage(text, standardJahr = new Date().getFullYear()) {
  const jahr = erkenneJahr(text, standardJahr);
  const treffer = new Map();

  for (const zeile of text.split(/\r?\n/)) {
    let rest = zeile;
    const funde = [];
    for (const [i, re] of MUSTER.entries()) {
      rest = rest.replace(re, (...a) => {
        const g = a.slice(1, -2).filter((x) => x !== undefined);
        const stelle = a.at(-2);
        funde.push({ i, g: a.slice(1, -2), stelle, laenge: a[0].length });
        return " ".repeat(a[0].length); // nicht noch einmal erkennen
      });
    }
    funde.sort((x, y) => x.stelle - y.stelle);
    for (const f of funde) {
      const [a1, a2, a3, a4, a5, a6] = f.g;
      let von, bis;
      if (f.i === 0) {
        const j2 = vierstellig(a6 ?? a3 ?? jahr);
        const j1 = a3 ? vierstellig(a3) : (Number(a2) > Number(a5) ? j2 - 1 : j2);
        von = datum(j1, +a2, +a1); bis = datum(j2, +a5, +a4);
      } else if (f.i === 1) {
        const j = vierstellig(a4 ?? jahr);
        von = datum(j, +a3, +a1); bis = datum(j, +a3, +a2);
      } else if (f.i === 2) {
        const j = vierstellig(a4 ?? jahr), m = MONATE[a3.toLowerCase()];
        von = datum(j, m, +a1); bis = datum(j, m, +a2);
      } else if (f.i === 3) {
        const j = vierstellig(a3 ?? jahr);
        von = datum(j, MONATE[a2.toLowerCase()], +a1); bis = von;
      } else {
        const j = vierstellig(a3 ?? jahr);
        von = datum(j, +a2, +a1); bis = von;
      }
      if (!von || !bis || bis < von || (bis - von) / 864e5 > 60) continue;
      // Bezeichnung: Rest der Zeile, ohne Datumsreste und Satzzeichen
      const bezeichnung = rest
        .replace(/(?<![\p{L}])(?:Mo|Di|Mi|Do|Fr|Sa|So)\.?(?![\p{L}])/gu, " ") // Wochentage
        .replace(/(?<![\p{L}\d])\d{1,2}\.(?![\p{L}\d])/gu, " ") // Aufzählungsnummern wie "1."
        .replace(/\s+/g, " ").replace(/^[\s:,;–—-]+|[\s:,;–—-]+$/g, "");
      const key = `${isoTag(von)}|${isoTag(bis)}`;
      if (!treffer.has(key)) treffer.set(key, { von: isoTag(von), bis: isoTag(bis), bezeichnung: funde.length === 1 && bezeichnung.length <= 60 ? bezeichnung : "" });
    }
  }
  return [...treffer.values()].sort((a, b) => a.von.localeCompare(b.von));
}
