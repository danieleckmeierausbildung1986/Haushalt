// Modul „Kalender“: Wochen- und Monatsansicht der vier Outlook-Kalender,
// neue Termine per Formular oder Sprache.

import { KALENDER, ladeKalender, ladeTermine, legeFehlendeKalenderAn, erstelleTermin, traegeUrlaubEin, amTag } from "../calendar.js";
import { liesPdfText } from "../pdf.js";
import { findeSchliesstage } from "../schliesstage.js";
import { getAccount } from "../auth.js";
import { getSettings } from "../settings.js";
import { parseTermin } from "../parse.js";
import { h, todayIso, formatDateDe, showMessage } from "../ui.js";
import { WOCHENTAGE, isoTag, plusTage, wochenBeginn, monatsName, tagKurz, uhrzeit } from "../dates.js";

export const id = "kalender";
export const title = "Kalender";

export function legende() {
  return h("ul", { class: "legende" },
    KALENDER.map((k) => h("li", { class: `k-${k.key}` }, k.schreibbar ? k.name : `${k.name} (nur lesen)`)));
}

function terminChip(t) {
  const zeit = t.ganztags ? "" : uhrzeit(t.start);
  return h("li", { class: `termin k-${t.kalender.key}`, title: `${t.kalender.name}: ${zeit} ${t.titel}`.trim() },
    zeit && h("span", { class: "termin-zeit" }, zeit), t.titel);
}

/** Raster ab `start` mit `anzahl` Tagen; für Woche, Monat und die Vorschau im Dashboard. */
export function raster(termine, start, anzahl, { monat, maxProTag = Infinity } = {}) {
  const heute = todayIso();
  const tage = Array.from({ length: anzahl }, (_, i) => plusTage(start, i));
  const istWoche = monat === undefined;
  return h("div", { class: `raster ${istWoche ? "woche" : "monat"}` },
    !istWoche && WOCHENTAGE.map((w) => h("div", { class: "raster-kopf" }, w)),
    tage.map((tag, i) => {
      const passend = termine.filter((t) => amTag(t, tag));
      const rest = passend.length - maxProTag;
      return h("div", { class: ["tag", isoTag(tag) === heute && "heute", !istWoche && tag.getMonth() !== monat && "fremd"].filter(Boolean).join(" ") },
        h("div", { class: "tag-kopf" }, istWoche ? `${WOCHENTAGE[i % 7]} ${tagKurz(tag)}` : String(tag.getDate())),
        h("ul", {}, passend.slice(0, maxProTag).map(terminChip), rest > 0 && h("li", { class: "mehr" }, `+${rest} weitere`)));
    }));
}

/** Schließtage aus einem PDF auslesen, prüfen und als Urlaub eintragen. */
function schliesstageKarte(nachDemEintragen = () => {}) {
  const datei = h("input", { id: "pdf", type: "file", accept: "application/pdf,.pdf" });
  const meldung = h("div", { class: "meldung", role: "status", "aria-live": "polite", hidden: true });
  const liste = h("div", {});
  const titelFeld = h("input", { id: "pdf-titel", type: "text", value: "Schließtag", maxLength: 100 });
  const privat = h("input", { id: "pdf-privat", type: "checkbox", checked: true });
  const arbeit = h("input", { id: "pdf-arbeit", type: "checkbox", checked: true });
  const eintragen = h("button", { type: "button", class: "primary", hidden: true }, "Ausgewählte eintragen");
  const optionen = h("div", { hidden: true },
    h("div", { class: "field" }, h("label", { for: "pdf-titel" }, "Titel im Kalender"), titelFeld),
    h("p", {}, h("label", { class: "haken" }, privat, " in Kalender „Privat“"), h("br"),
      h("label", { class: "haken" }, arbeit, " in den ProDrive-Kalender")),
    h("p", { class: "meldung warnung" }, "Der ProDrive-Kalender ist dein Arbeitskalender. Hier wird erst geschrieben, wenn du unten auf „eintragen“ klickst."),
    eintragen);
  let zeilen = [];
  const listenFeld = h("textarea", { id: "pdf-liste", rows: 6, placeholder: "z. B.\n04.01.2027 - 05.01.2027 vereinbart" });
  const listePruefen = h("button", { type: "button" }, "Liste prüfen");

  const pruefe = (text) => {
    const tage = findeSchliesstage(text);
    if (!tage.length) {
      return showMessage(meldung, "warnung", text.trim()
        ? "Ich habe keine Schließtage gefunden. Ich erkenne Angaben wie „24.12.2026“, „27.–31.12.“ oder „24. Dezember“."
        : "In diesem PDF steht kein lesbarer Text. Vermutlich ist es ein Scan (nur Bild). Du kannst die Tage unten auch als Liste einfügen.");
    }
    zeilen = tage.map((t) => {
      const haken = h("input", { type: "checkbox", checked: true, "aria-label": `${t.von} übernehmen` });
      return { ...t, haken };
    });
    liste.replaceChildren(h("ul", { class: "liste" }, zeilen.map((z) => h("li", {},
      h("label", { class: "haken" }, z.haken,
        h("span", { class: "liste-datum" }, z.bis === z.von ? formatDateDe(z.von) : `${formatDateDe(z.von)} – ${formatDateDe(z.bis)}`),
        h("span", { class: "liste-titel" }, z.bezeichnung || "")))))
    );
    optionen.hidden = false; eintragen.hidden = false;
    showMessage(meldung, "info", `${tage.length} Einträge gefunden. Bitte prüfen, nicht Passendes abwählen. Noch ist nichts eingetragen.`);
  };

  datei.addEventListener("change", async () => {
    const pdf = datei.files?.[0];
    liste.replaceChildren(); optionen.hidden = true; eintragen.hidden = true;
    if (!pdf) return showMessage(meldung, null);
    showMessage(meldung, "info", "Lese das PDF …");
    try {
      pruefe(await liesPdfText(pdf));
    } catch (err) {
      console.error(err);
      showMessage(meldung, "fehler", `Das PDF konnte nicht gelesen werden. ${err.message ?? err}`);
    }
  });

  listePruefen.addEventListener("click", () => {
    liste.replaceChildren(); optionen.hidden = true; eintragen.hidden = true;
    pruefe(listenFeld.value);
  });

  eintragen.addEventListener("click", async () => {
    const auswahl = zeilen.filter((z) => z.haken.checked).map((z) => ({
      von: z.von, bis: z.bis, titel: [titelFeld.value.trim() || "Schließtag", z.bezeichnung].filter(Boolean).join(": ") }));
    const ziele = [privat.checked && "privat", arbeit.checked && "prodrive"].filter(Boolean);
    if (!auswahl.length || !ziele.length) return showMessage(meldung, "fehler", "Bitte mindestens einen Eintrag und einen Kalender auswählen.");
    eintragen.disabled = true;
    const berichte = [];
    try {
      for (const key of ziele) {
        const r = await traegeUrlaubEin(key, auswahl);
        berichte.push(`${KALENDER.find((k) => k.key === key).name}: ${r.filter((x) => x === "neu").length} neu, ${r.filter((x) => x === "vorhanden").length} schon vorhanden`);
      }
      showMessage(meldung, "erfolg", `Eingetragen. ${berichte.join(". ")}.`);
      liste.replaceChildren(); optionen.hidden = true; eintragen.hidden = true; datei.value = ""; listenFeld.value = "";
      nachDemEintragen();
    } catch (err) {
      console.error(err);
      showMessage(meldung, "fehler", `Nicht vollständig eingetragen. ${[...berichte, err.message].join(". ")}`);
    } finally {
      eintragen.disabled = false;
    }
  });

  return h("section", { class: "card" },
    h("h2", {}, "Schließtage aus PDF"),
    h("p", { class: "leise" }, "Das PDF wird nur in deinem Browser gelesen und nirgends hochgeladen."),
    h("div", { class: "field" }, h("label", { for: "pdf" }, "PDF auswählen"), datei),
    h("div", { class: "field" }, h("label", { for: "pdf-liste" }, "Oder Liste einfügen (ein Eintrag pro Zeile)"), listenFeld, listePruefen),
    meldung, liste, optionen);
}

export function render(root, { requireLogin }) {
  let aktiv = true;
  let ansicht = sessionStorage.getItem("haushalt.kalender.ansicht") || "woche";
  let bezug = new Date();
  let anfrage = 0;
  let erkennung;

  const titelZeile = h("h2", {});
  const inhalt = h("div", {});
  const status = h("div", { class: "meldung", role: "status", "aria-live": "polite", hidden: true });
  const umschalter = ["woche", "monat"].map((a) =>
    h("button", { type: "button", onclick: () => { ansicht = a; sessionStorage.setItem("haushalt.kalender.ansicht", a); laden(); } },
      a === "woche" ? "Woche" : "Monat"));

  const blaettern = (richtung) => {
    bezug = ansicht === "woche" ? plusTage(bezug, 7 * richtung) : new Date(bezug.getFullYear(), bezug.getMonth() + richtung, 1);
    laden();
  };

  // ---- Formular -----------------------------------------------------------

  const ziel = h("select", { id: "t-kalender" }, KALENDER.filter((k) => k.schreibbar).map((k) => h("option", { value: k.key }, k.name)));
  const titel = h("input", { id: "t-titel", type: "text", maxLength: 200, autocomplete: "off" });
  const datum = h("input", { id: "t-datum", type: "date", value: todayIso() });
  const zeit = h("input", { id: "t-zeit", type: "time" });
  const wdh = h("select", { id: "t-wdh" }, h("option", { value: "" }, "einmalig"), h("option", { value: "jaehrlich" }, "jährlich"));
  const speichern = h("button", { type: "submit", class: "primary" }, "Termin speichern");
  const meldung = h("div", { class: "meldung", role: "status", "aria-live": "polite", hidden: true });
  const feld = (label, el) => h("div", { class: "field" }, h("label", { for: el.id }, label), el);

  const satz = h("input", { id: "t-satz", type: "text", autocomplete: "off", placeholder: "z. B. jedes Jahr am 15.02. Geburtstag von Oma" });
  const uebernehmen = () => {
    if (!satz.value.trim()) return;
    const p = parseTermin(satz.value, getSettings());
    ziel.value = p.kalender;
    titel.value = p.titel;
    datum.value = p.datum;
    zeit.value = p.zeit;
    wdh.value = p.jaehrlich ? "jaehrlich" : "";
    form.classList.add("pruefen");
    const fehlt = [!p.titel && "Titel", !p.datum && "Datum"].filter(Boolean);
    showMessage(meldung, fehlt.length ? "warnung" : "info",
      (fehlt.length ? `Nicht erkannt: ${fehlt.join(" und ")}. Bitte ergänzen. ` : "") +
      "Bitte prüfen und erst dann speichern. Noch ist nichts angelegt.");
  };
  satz.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); uebernehmen(); } });

  const Erkennung = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mikro = Erkennung && h("button", { type: "button", class: "mikro", "aria-label": "Termin einsprechen", title: "Termin einsprechen" }, "🎤");
  if (mikro) {
    mikro.addEventListener("click", () => {
      if (erkennung) { erkennung.stop(); return; }
      erkennung = new Erkennung();
      erkennung.lang = "de-DE";
      erkennung.onresult = (ev) => { satz.value = ev.results[0][0].transcript; uebernehmen(); };
      erkennung.onerror = (ev) => showMessage(meldung, "fehler",
        ev.error === "not-allowed" ? "Das Mikrofon ist für diese Seite nicht erlaubt." : `Spracherkennung fehlgeschlagen (${ev.error}).`);
      erkennung.onend = () => { erkennung = undefined; mikro.classList.remove("hoert"); };
      mikro.classList.add("hoert");
      showMessage(meldung, "info", "Ich höre zu …");
      erkennung.start();
    });
  }

  const form = h("form", { class: "card", novalidate: true },
    h("h2", {}, "Neuer Termin"),
    h("div", { class: "field" },
      h("label", { for: "t-satz" }, mikro ? "Einsprechen oder tippen" : "In einem Satz tippen"),
      h("div", { class: "eingabe-zeile" }, satz, mikro, h("button", { type: "button", onclick: uebernehmen }, "Übernehmen")),
      mikro && h("small", {}, "Die Spracherkennung macht der Browser. Chrome und Edge schicken die Aufnahme dafür an ihren Hersteller.")),
    h("div", { class: "felder" }, feld("Kalender", ziel), feld("Titel", titel), feld("Datum", datum), feld("Uhrzeit (leer = ganztägig)", zeit), feld("Wiederholung", wdh)),
    speichern, meldung);

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!getAccount()) { requireLogin(); showMessage(meldung, "fehler", "Bitte zuerst anmelden."); return; }
    if (!titel.value.trim() || !datum.value) { showMessage(meldung, "fehler", "Bitte Titel und Datum ausfüllen."); return; }
    speichern.disabled = true;
    try {
      await erstelleTermin(ziel.value, { titel: titel.value.trim(), datum: datum.value, zeit: zeit.value, jaehrlich: wdh.value === "jaehrlich" });
      const text = `Gespeichert: ${titel.value.trim()} am ${formatDateDe(datum.value)}.`;
      titel.value = ""; satz.value = ""; zeit.value = ""; wdh.value = "";
      form.classList.remove("pruefen");
      showMessage(meldung, "erfolg", text);
      laden();
    } catch (err) {
      console.error(err);
      showMessage(meldung, "fehler", `Nicht gespeichert. ${err.message}`);
    } finally {
      speichern.disabled = false;
    }
  });

  root.replaceChildren(
    h("section", { class: "card" },
      h("div", { class: "kopfzeile" },
        h("div", { class: "blaettern" },
          h("button", { type: "button", "aria-label": "Zurück", onclick: () => blaettern(-1) }, "‹"),
          h("button", { type: "button", onclick: () => { bezug = new Date(); laden(); } }, "Heute"),
          h("button", { type: "button", "aria-label": "Weiter", onclick: () => blaettern(1) }, "›")),
        titelZeile,
        h("div", { class: "umschalter" }, umschalter)),
      legende(), status, inhalt),
    form, schliesstageKarte(() => laden()));

  async function laden() {
    const nr = ++anfrage;
    let start, anzahl, optionen = {};
    if (ansicht === "woche") {
      start = wochenBeginn(bezug);
      anzahl = 7;
      titelZeile.textContent = `${tagKurz(start)} – ${tagKurz(plusTage(start, 6))}${plusTage(start, 6).getFullYear()}`;
    } else {
      const erster = new Date(bezug.getFullYear(), bezug.getMonth(), 1);
      start = wochenBeginn(erster);
      anzahl = Math.ceil((((erster.getDay() + 6) % 7) + new Date(bezug.getFullYear(), bezug.getMonth() + 1, 0).getDate()) / 7) * 7;
      optionen = { monat: bezug.getMonth(), maxProTag: 4 };
      titelZeile.textContent = monatsName(bezug);
    }
    umschalter.forEach((b, i) => b.setAttribute("aria-pressed", String(["woche", "monat"][i] === ansicht)));
    inhalt.replaceChildren(raster([], start, anzahl, optionen));
    if (!getAccount()) return;
    try {
      const fehlend = (await ladeKalender()).filter((k) => k.schreibbar && !k.id);
      const termine = await ladeTermine(start, plusTage(start, anzahl));
      if (!aktiv || nr !== anfrage) return;
      inhalt.replaceChildren(raster(termine, start, anzahl, optionen));
      if (fehlend.length) {
        const anlegen = h("button", { type: "button", class: "primary" }, "Jetzt in Outlook anlegen");
        anlegen.addEventListener("click", async () => {
          anlegen.disabled = true;
          try {
            await legeFehlendeKalenderAn();
            laden();
          } catch (err) {
            showMessage(status, "fehler", `Kalender nicht angelegt. ${err.message}`);
          }
        });
        status.className = "meldung warnung";
        status.hidden = false;
        status.replaceChildren(`Diese Kalender fehlen noch: ${fehlend.map((k) => k.name).join(", ")}. `, anlegen);
      } else {
        showMessage(status, null);
      }
    } catch (err) {
      console.error(err);
      if (aktiv) showMessage(status, "fehler", `Termine nicht geladen. ${err.message}`);
    }
  }
  laden();

  return () => { aktiv = false; erkennung?.abort(); };
}
