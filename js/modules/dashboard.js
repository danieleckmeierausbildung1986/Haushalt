// Modul „Übersicht“: Startseite. Oben der Kalender, darunter die Ausgaben, ganz unten
// die Kacheln für das spätere Verträge-Modul. Jede Kachel lädt für sich,
// damit ein Fehler nicht die ganze Seite leer lässt.

import { CONFIG, KATEGORIEN } from "../../config.js";
import { getListItems } from "../api.js";
import { getAccount } from "../auth.js";
import { ladeTermine } from "../calendar.js";
import { raster, legende } from "./kalender.js";
import { ring } from "../charts.js";
import { h, formatEuro } from "../ui.js";
import { plusTage, wochenBeginn, tagesBeginn, tageZwischen, isoMonat, monatsName, uhrzeit, countdown } from "../dates.js";

export const id = "uebersicht";
export const title = "Übersicht";

const summe = (liste) => Math.round(liste.reduce((s, x) => s + (Number(x.Betrag) || 0), 0) * 100) / 100;
/** SharePoint liefert Datum als UTC-Zeitstempel; lokal umrechnen. */
const monatVon = (beleg) => (beleg.Datum ? isoMonat(new Date(beleg.Datum)) : "");

/** Jahresbeiträge auf den Monat umrechnen (für das spätere Verträge-Modul). */
export const proMonat = (v) => (v.turnus === "jaehrlich" ? v.betrag / 12 : v.betrag);

function kachel(titel, klasse = "") {
  const inhalt = h("div", {}, h("p", { class: "leise" }, "Lade …"));
  const el = h("section", { class: `card kachel ${klasse}` }, h("h2", {}, titel), inhalt);
  return { el, inhalt, zeige: (...k) => inhalt.replaceChildren(...k.filter(Boolean)) };
}
const hinweis = (text) => h("p", { class: "leise" }, text);
const kennzahl = (wert, label) => h("div", { class: "kennzahl" }, h("strong", {}, wert), h("span", {}, label));

/** Verträge-Kacheln: noch ohne Daten, das Layout rechnet jährlich → monatlich schon mit. */
function vertragsKachel(k, vertraege) {
  const monat = vertraege.length ? vertraege.reduce((s, v) => s + proMonat(v), 0) : null;
  k.zeige(
    h("div", { class: "kennzahlen" },
      kennzahl(monat === null ? "–" : formatEuro(monat), "pro Monat"),
      kennzahl(monat === null ? "–" : formatEuro(monat * 12), "pro Jahr")),
    !vertraege.length && hinweis("Noch keine Verträge erfasst."));
}

export function render(root) {
  let aktiv = true;
  const woche = kachel("Diese Woche", "zwei");
  const bald = kachel("Demnächst (30 Tage)");
  const budget = kachel(`Ausgaben ${monatsName(new Date())}`);
  const fristen = kachel("Fällige Fristen");
  const versicherungen = kachel("Versicherungen");
  const fixkosten = kachel("Fixkosten gesamt");
  root.replaceChildren(h("div", { class: "kacheln" },
    [woche, bald].map((k) => k.el),
    h("div", { class: "kacheln-zeile" }, [budget, fristen].map((k) => k.el)),
    h("div", { class: "kacheln-zeile klein" }, [versicherungen, fixkosten].map((k) => k.el))));

  fristen.zeige(hinweis("Noch keine Verträge erfasst."));
  vertragsKachel(versicherungen, []);
  vertragsKachel(fixkosten, []);

  if (!getAccount()) {
    for (const k of [woche, bald, budget]) k.zeige(hinweis("Nach der Anmeldung sichtbar."));
    return () => {};
  }

  const lade = async (ziele, fn) => {
    try {
      await fn();
    } catch (err) {
      console.error(err);
      if (aktiv) for (const k of ziele) k.zeige(h("p", { class: "meldung fehler" }, `Nicht geladen. ${err.message}`));
    }
  };

  lade([woche, bald], async () => {
    const heute = tagesBeginn(new Date());
    const montag = wochenBeginn(heute);
    const termine = await ladeTermine(montag, plusTage(heute, 31));
    if (!aktiv) return;
    woche.zeige(h("a", { href: "#kalender", class: "vorschau", "aria-label": "Zum Kalender" }, raster(termine, montag, 7, { maxProTag: 3 })), legende());
    const kommende = termine.filter((t) => t.start >= heute || t.ende > heute);
    bald.zeige(kommende.length
      ? h("ul", { class: "liste" }, kommende.slice(0, 12).map((t) => {
          const tag = t.start < heute ? heute : t.start;
          return h("li", { class: `k-${t.kalender.key}` },
            h("span", { class: "liste-datum" }, tag.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" })),
            h("span", { class: "liste-titel" }, t.titel, !t.ganztags && h("small", {}, ` ${uhrzeit(t.start)}`), t.wiederkehrend && h("small", { title: "wiederkehrend" }, " ↻")),
            h("span", { class: "leise" }, countdown(tageZwischen(heute, tag))));
        }))
      : hinweis("Keine Termine in den nächsten 30 Tagen."));
  });

  lade([budget], async () => {
    const belege = await getListItems(CONFIG.belegeListName);
    if (!aktiv) return;
    const monat = belege.filter((b) => monatVon(b) === isoMonat(new Date()));
    const kategorien = KATEGORIEN.map((name, i) => ({ name, klasse: `c${i}`, wert: summe(monat.filter((b) => b.Kategorie === name)) }));
    const gesamt = summe(monat);
    budget.zeige(
      h("div", { class: "budget" },
        ring(kategorien, formatEuro(gesamt), `Ausgaben nach Kategorie, gesamt ${formatEuro(gesamt)}`),
        h("ul", { class: "liste" }, kategorien.map((k) =>
          h("li", { class: k.klasse }, h("span", { class: "liste-titel" }, k.name), h("span", {}, formatEuro(k.wert)))))));
  });

  return () => { aktiv = false; };
}
