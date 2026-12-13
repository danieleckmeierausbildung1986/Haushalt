// Modul „Übersicht“: Startseite mit Kacheln. Jede Kachel lädt für sich,
// damit ein Fehler nicht die ganze Seite leer lässt.

import { CONFIG, KATEGORIEN } from "../../config.js";
import { getListItems, findListId, createListItem, updateListItem } from "../api.js";
import { getAccount } from "../auth.js";
import { ladeTermine } from "../calendar.js";
import { getSettings } from "../settings.js";
import { raster, legende } from "./kalender.js";
import { ring, saeulen } from "../charts.js";
import { h, formatEuro, parseBetrag, showMessage } from "../ui.js";
import { plusTage, wochenBeginn, tagesBeginn, tageZwischen, isoMonat, monatsName, uhrzeit, countdown } from "../dates.js";

export const id = "uebersicht";
export const title = "Übersicht";

const summe = (liste) => Math.round(liste.reduce((s, x) => s + (Number(x.Betrag) || 0), 0) * 100) / 100;
/** SharePoint liefert Datum als UTC-Zeitstempel; lokal umrechnen. */
const monatVon = (beleg) => (beleg.Datum ? isoMonat(new Date(beleg.Datum)) : "");
const zahl = (n, stellen = 2) => n.toLocaleString("de-DE", { maximumFractionDigits: stellen });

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

export function render(root, { requireLogin }) {
  let aktiv = true;
  const woche = kachel("Diese Woche", "breit");
  const bald = kachel("Demnächst (30 Tage)", "breit");
  const fristen = kachel("Fällige Fristen");
  const budget = kachel(`Ausgaben ${monatsName(new Date())}`);
  const versicherungen = kachel("Versicherungen");
  const fixkosten = kachel("Fixkosten gesamt");
  const auto = kachel("E-Auto-Ladekosten");
  const kinder = kachel("Kinder-Ausgaben");
  root.replaceChildren(h("div", { class: "kacheln" },
    [woche, bald, fristen, budget, versicherungen, fixkosten, auto, kinder].map((k) => k.el)));

  fristen.zeige(hinweis("Noch keine Verträge erfasst."));
  vertragsKachel(versicherungen, []);
  vertragsKachel(fixkosten, []);

  if (!getAccount()) {
    for (const k of [woche, bald, budget, auto, kinder]) k.zeige(hinweis("Nach der Anmeldung sichtbar."));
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

  // ---- Kalender -----------------------------------------------------------

  lade([woche, bald], async () => {
    const heute = tagesBeginn(new Date());
    const montag = wochenBeginn(heute);
    const ende = plusTage(heute, 31);
    const termine = await ladeTermine(montag, ende);
    if (!aktiv) return;
    woche.zeige(h("a", { href: "#kalender", class: "vorschau", "aria-label": "Zum Kalender" }, raster(termine, montag, 7, { maxProTag: 3 })), legende());
    const kommende = termine.filter((t) => t.start >= heute || t.ende > heute);
    bald.zeige(kommende.length
      ? h("ul", { class: "liste" }, kommende.map((t) => {
          const tag = t.start < heute ? heute : t.start;
          return h("li", { class: `k-${t.kalender.key}` },
            h("span", { class: "liste-datum" }, tag.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" })),
            h("span", { class: "liste-titel" }, t.titel, !t.ganztags && h("small", {}, ` ${uhrzeit(t.start)}`), t.wiederkehrend && h("small", { title: "wiederkehrend" }, " ↻")),
            h("span", { class: "leise" }, countdown(tageZwischen(heute, tag))));
        }))
      : hinweis("Keine Termine in den nächsten 30 Tagen."));
  });

  // ---- Belege: Budget und Kinder -----------------------------------------

  lade([budget, kinder], async () => {
    const belege = await getListItems(CONFIG.belegeListName);
    if (!aktiv) return;
    const jetzt = new Date();
    const monat = belege.filter((b) => monatVon(b) === isoMonat(jetzt));

    const kategorien = KATEGORIEN.map((name, i) => ({ name, klasse: `c${i}`, wert: summe(monat.filter((b) => b.Kategorie === name)) }));
    const gesamt = summe(monat);
    budget.zeige(
      ring(kategorien, formatEuro(gesamt), `Ausgaben nach Kategorie, gesamt ${formatEuro(gesamt)}`),
      h("ul", { class: "liste" }, kategorien.map((k) =>
        h("li", { class: k.klasse }, h("span", { class: "liste-titel" }, k.name), h("span", {}, formatEuro(k.wert))))));

    const gruppen = [["Kind 1", "k-kind1"], ["Kind 2", "k-kind2"], ["ohne Zuordnung", "k-prodrive"]];
    const kindBelege = belege.filter((b) => b.Kategorie === "Kind");
    const gehoert = (b, name) => (name === "ohne Zuordnung" ? b.Kind !== "Kind 1" && b.Kind !== "Kind 2" : b.Kind === name);
    const jahr = jetzt.getFullYear();
    const verlauf = Array.from({ length: 12 }, (_, m) => {
      const key = isoMonat(new Date(jahr, m, 1));
      const imMonat = kindBelege.filter((b) => monatVon(b) === key);
      return {
        label: "JFMAMJJASOND"[m],
        teile: gruppen.map(([name, klasse]) => {
          const wert = summe(imMonat.filter((b) => gehoert(b, name)));
          return { wert, klasse, titel: `${name}: ${formatEuro(wert)}` };
        }),
      };
    });
    const offen = summe(monat.filter((b) => b.Kategorie === "Kind" && gehoert(b, "ohne Zuordnung")));
    kinder.zeige(
      h("div", { class: "kennzahlen" }, gruppen.slice(0, 2).map(([name]) =>
        kennzahl(formatEuro(summe(monat.filter((b) => b.Kategorie === "Kind" && b.Kind === name))), `${name}, diesen Monat`))),
      offen > 0 && hinweis(`Dazu ohne Zuordnung: ${formatEuro(offen)}`),
      h("h3", {}, `Verlauf ${jahr}`),
      saeulen(verlauf, `Kinder-Ausgaben je Monat ${jahr}`));
  });

  // ---- E-Auto -------------------------------------------------------------

  lade([auto], async () => {
    const liste = CONFIG.fahrzeugListName;
    if (!(await findListId(liste))) {
      if (aktiv) auto.zeige(hinweis(`Die Liste „${liste}“ gibt es noch nicht.`), h("a", { href: "#einrichtung" }, "In den Einstellungen anlegen"));
      return;
    }
    let eintraege = await getListItems(liste);
    if (!aktiv) return;
    const monat = isoMonat(new Date());
    let aktuell = eintraege.find((e) => e.Monat === monat);
    const preis = () => getSettings().strompreis ?? aktuell?.Strompreis ?? null;

    const kwh = h("input", { id: "kwh", type: "text", inputMode: "decimal", autocomplete: "off", value: aktuell?.kWh != null ? zahl(aktuell.kWh) : "" });
    const km = h("input", { id: "km", type: "text", inputMode: "numeric", autocomplete: "off", value: aktuell?.Kilometerstand != null ? String(aktuell.Kilometerstand) : "" });
    const ergebnis = h("div", { class: "kennzahlen" });
    const meldung = h("div", { class: "meldung", role: "status", "aria-live": "polite", hidden: true });
    const speichern = h("button", { type: "submit", class: "primary" }, "Speichern");

    const rechne = () => {
      // Ein gespeicherter Monat behält seinen damaligen Strompreis
      const p = getSettings().strompreis ?? aktuell?.Strompreis;
      const kosten = aktuell && p != null ? aktuell.kWh * (aktuell.Strompreis ?? p) : null;
      const vorher = eintraege.filter((e) => e.Monat < monat && e.Kilometerstand > 0).sort((a, b) => b.Monat.localeCompare(a.Monat))[0];
      const strecke = vorher && aktuell?.Kilometerstand > vorher.Kilometerstand ? aktuell.Kilometerstand - vorher.Kilometerstand : 0;
      ergebnis.replaceChildren(
        kennzahl(kosten === null ? "–" : formatEuro(kosten), "diesen Monat"),
        kennzahl(kosten !== null && strecke ? formatEuro((kosten / strecke) * 100) : "–", "je 100 km"));
    };

    const form = h("form", { novalidate: true },
      h("div", { class: "felder" },
        h("div", { class: "field" }, h("label", { for: "kwh" }, "kWh diesen Monat"), kwh),
        h("div", { class: "field" }, h("label", { for: "km" }, "Kilometerstand (optional)"), km)),
      speichern, meldung);

    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const menge = parseBetrag(kwh.value);
      const stand = km.value.trim() ? Number(km.value.replace(/[.\s]/g, "")) : null;
      if (menge === null) return showMessage(meldung, "fehler", "Bitte die kWh als Zahl eingeben.");
      if (stand !== null && !Number.isInteger(stand)) return showMessage(meldung, "fehler", "Der Kilometerstand muss eine ganze Zahl sein.");
      if (preis() === null) return showMessage(meldung, "fehler", "Bitte zuerst den Strompreis in den Einstellungen eintragen.");
      speichern.disabled = true;
      try {
        const felder = { Title: monat, Monat: monat, kWh: menge, Strompreis: preis(), ...(stand !== null && { Kilometerstand: stand }) };
        if (aktuell) await updateListItem(liste, aktuell.id, felder);
        else await createListItem(liste, felder);
        eintraege = await getListItems(liste);
        aktuell = eintraege.find((e) => e.Monat === monat);
        rechne();
        showMessage(meldung, "erfolg", "Gespeichert.");
      } catch (err) {
        console.error(err);
        showMessage(meldung, "fehler", `Nicht gespeichert. ${err.message}`);
      } finally {
        speichern.disabled = false;
      }
    });

    rechne();
    auto.zeige(ergebnis,
      hinweis(getSettings().strompreis == null ? "Noch kein Strompreis hinterlegt." : `Strompreis: ${zahl(getSettings().strompreis, 4)} €/kWh`),
      h("a", { href: "#einrichtung" }, "Strompreis ändern"),
      form);
  });

  return () => { aktiv = false; };
}
