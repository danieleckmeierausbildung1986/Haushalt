// Deutsche Spracheingabe → Termin. Reine Funktion ohne Browser-Abhängigkeiten.

import { isoTag, plusTage } from "./dates.js";

const MONATE = ["januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"];
const TAGE = ["sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag"];
const ORDNUNG = ["ersten", "zweiten", "dritten", "vierten", "fünften", "sechsten", "siebten", "achten", "neunten", "zehnten",
  "elften", "zwölften", "dreizehnten", "vierzehnten", "fünfzehnten", "sechzehnten", "siebzehnten", "achtzehnten", "neunzehnten",
  "zwanzigsten", "einundzwanzigsten", "zweiundzwanzigsten", "dreiundzwanzigsten", "vierundzwanzigsten", "fünfundzwanzigsten",
  "sechsundzwanzigsten", "siebenundzwanzigsten", "achtundzwanzigsten", "neunundzwanzigsten", "dreißigsten", "einunddreißigsten"];

// \b kennt keine Umlaute, deshalb eigene Wortgrenzen
const wort = (muster) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${muster})(?![\\p{L}\\p{N}])`, "iu");
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Datum aus Tag/Monat/(Jahr); ohne Jahr das nächste Vorkommen ab heute. */
function baueDatum(tag, monat, jahr, heute) {
  const gueltig = (j) => {
    const d = new Date(j, monat - 1, tag);
    return d.getMonth() === monat - 1 && d.getDate() === tag ? d : null;
  };
  if (jahr) return gueltig(jahr < 100 ? 2000 + jahr : jahr);
  for (let j = heute.getFullYear(); j < heute.getFullYear() + 5; j++) {
    const d = gueltig(j);
    if (d && d >= plusTage(heute, 0)) return d;
  }
  return null;
}

/**
 * @param {string} eingabe gesprochener oder getippter Satz
 * @param {{heute?: Date, namenKind1?: string, namenKind2?: string}} opt Namen kommagetrennt
 * @returns {{titel: string, datum: string, zeit: string, kalender: string, jaehrlich: boolean}}
 */
export function parseTermin(eingabe, { heute = new Date(), namenKind1 = "", namenKind2 = "" } = {}) {
  let text = ` ${String(eingabe).trim()} `;
  const nimm = (re) => {
    const m = text.match(re);
    if (m) text = text.slice(0, m.index) + " " + text.slice(m.index + m[0].length);
    return m;
  };

  const jaehrlich = Boolean(nimm(wort("jedes jahr|jährlich|alle jahre(?: wieder)?|einmal im jahr")));

  // Uhrzeit
  let zeit = "";
  const z = nimm(wort("(?:um )?(\\d{1,2})[:.](\\d{2}) ?uhr")) ?? nimm(wort("um (\\d{1,2}):(\\d{2})")) ??
    nimm(wort("(?:um )?(\\d{1,2}) ?uhr(?: (\\d{1,2}))?")) ?? nimm(wort("um (\\d{1,2})(?![.\\d])"));
  if (z && Number(z[1]) < 24 && Number(z[2] ?? 0) < 60) {
    zeit = `${z[1].padStart(2, "0")}:${(z[2] ?? "0").padStart(2, "0")}`;
  }

  // Datum
  let datum = null;
  const vorsatz = "(?:(?:am|den|ab|zum) )?";
  let m;
  if ((m = nimm(new RegExp(`(?<![\\p{L}\\p{N}])${vorsatz}(\\d{1,2})\\.\\s?(\\d{1,2})(?:\\.(\\d{4}|\\d{2})?)?(?!\\d)`, "iu")))) {
    datum = baueDatum(+m[1], +m[2], m[3] && +m[3], heute);
  } else if ((m = nimm(wort(`${vorsatz}(\\d{1,2}|${ORDNUNG.join("|")})\\.? (${MONATE.join("|")})(?: (\\d{4}))?`)))) {
    const tag = /^\d/.test(m[1]) ? +m[1] : ORDNUNG.indexOf(m[1].toLowerCase()) + 1;
    datum = baueDatum(tag, MONATE.indexOf(m[2].toLowerCase()) + 1, m[3] && +m[3], heute);
  } else if ((m = nimm(wort("übermorgen|morgen|heute")))) {
    datum = plusTage(heute, { heute: 0, morgen: 1, übermorgen: 2 }[m[0].toLowerCase()]);
  } else if ((m = nimm(wort(`(?:(?:am|nächsten|kommenden) )*(${TAGE.join("|")})`)))) {
    datum = plusTage(heute, ((TAGE.indexOf(m[1].toLowerCase()) - heute.getDay() + 7) % 7) || 7);
  }

  // Kalender und Person
  const liste = (s) => s.split(",").map((n) => n.trim()).filter(Boolean);
  const gruppen = [
    ["kind1", [...liste(namenKind1), "kind 1", "kind eins"]],
    ["kind2", [...liste(namenKind2), "kind 2", "kind zwei"]],
    ["privat", ["privat"]],
  ];
  let kalender = "privat";
  for (const [key, namen] of gruppen) {
    const alt = namen.map(escape).join("|");
    if (!wort(`(?:${alt})s?`).test(text)) continue;
    kalender = key;
    // "<Name> hat (einen) Geburtstag" / "für <Name>" / "bei Kind 1" / "im Kalender Privat"
    nimm(wort(`(?:${alt}) hat(?: (?:einen|eine|ein))?`)) ?? nimm(wort(`(?:für|bei|in|im kalender|in den kalender) (?:${alt})`)) ??
      nimm(wort(`(?:kind 1|kind eins|kind 2|kind zwei|privat)`));
    break;
  }

  // Titel: Befehlswörter und Satzzeichen wegräumen
  nimm(wort("(?:(?:bitte|neue[rn]?|einen) )*(?:termin|eintrag)(?: (?:anlegen|eintragen|erstellen))?"));
  nimm(wort("eintragen|anlegen|erstellen"));
  let titel = text.replace(/\s*[,;:]+\s*/g, " ").replace(/(^|\s)\.+(?=\s|$)/g, "$1").replace(/\s+/g, " ").trim()
    .replace(/^(?:und|dass|am|um)\s+/i, "").replace(/[.!?\s-]+$/, "").replace(/^[.\s-]+/, "");
  if (titel) titel = titel[0].toUpperCase() + titel.slice(1);

  return { titel, datum: datum ? isoTag(datum) : "", zeit, kalender, jaehrlich };
}
