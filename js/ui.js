// Kleine Helfer für Oberfläche und Formatierung, gemeinsam für alle Module.

/** Element erzeugen: h("div", { class: "x", hidden: true }, kind1, "Text", …) */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2), value);
    else if (key in el && !key.includes("-")) el[key] = value;
    else el.setAttribute(key, value === true ? "" : value);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const pad = (n) => String(n).padStart(2, "0");

/** Heutiges Datum in lokaler Zeit als YYYY-MM-DD (für <input type="date">). */
export function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "2026-12-11" → "11.12.2026" */
export function formatDateDe(iso) {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

/**
 * Betrag aus Nutzereingabe lesen. Akzeptiert "12,34", "12.34", "1.234,56", "1,234.56", "12 €".
 * Gibt eine Zahl mit höchstens 2 Nachkommastellen zurück, oder null bei ungültiger Eingabe.
 */
export function parseBetrag(input) {
  let s = String(input ?? "").replace(/[€\s]/g, "");
  if (!s) return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma !== -1 && lastDot !== -1) {
    // Beides vorhanden: das letzte Zeichen ist das Dezimaltrennzeichen.
    const dec = lastComma > lastDot ? "," : ".";
    const thousands = dec === "," ? "." : ",";
    s = s.split(thousands).join("").replace(dec, ".");
  } else if (lastComma !== -1) {
    s = s.replace(",", ".");
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100) / 100;
}

const euro = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const zahl = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });

export function formatEuro(value, withSymbol = true) {
  return withSymbol ? euro.format(value) : zahl.format(value);
}

/** Meldung anzeigen. type: "erfolg" | "fehler" | "warnung" | "info" | null (ausblenden) */
export function showMessage(el, type, text = "") {
  el.className = type ? `meldung ${type}` : "meldung";
  el.textContent = text;
  el.hidden = !type;
}
