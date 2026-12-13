// Modul „Einstellungen“: Strompreis, Namen, Kalender und die einmalige Einrichtung in SharePoint.

import { CONFIG, HAENDLER, KATEGORIEN, KINDER } from "../../config.js";
import { getSite, findListId, createList, ApiError } from "../api.js";
import { getAccount, REDIRECT_URI } from "../auth.js";
import { alleOutlookKalender, legeFehlendeKalenderAn, vergissKalender } from "../calendar.js";
import { getSettings, saveSettings } from "../settings.js";
import { h, showMessage } from "../ui.js";

export const id = "einrichtung";
export const title = "Einstellungen";

const choice = (choices, extra = {}) => ({ choices, displayAs: "dropDownMenu", allowTextEntry: false, ...extra });

export function belegeListDefinition() {
  return {
    displayName: CONFIG.belegeListName,
    list: { template: "genericList" },
    columns: [
      { name: "Datum", displayName: "Datum", required: true, dateTime: { format: "dateOnly", displayAs: "standard" } },
      // allowTextEntry: erlaubt freie Händlernamen, wenn im Formular „Sonstige“ gewählt wird
      { name: "Haendler", displayName: "Haendler", required: true, choice: choice(HAENDLER, { allowTextEntry: true }) },
      { name: "Kategorie", displayName: "Kategorie", choice: choice(KATEGORIEN) },
      { name: "Betrag", displayName: "Betrag", required: true, currency: { locale: "de-DE" } },
      { name: "Kind", displayName: "Kind", choice: choice(KINDER), defaultValue: { value: "-" } },
      { name: "Foto", displayName: "Foto", text: {} },
    ],
  };
}

export function fahrzeugListDefinition() {
  const nummer = (name) => ({ name, displayName: name, number: { decimalPlaces: "automatic" } });
  return {
    displayName: CONFIG.fahrzeugListName,
    list: { template: "genericList" },
    columns: [{ name: "Monat", displayName: "Monat", text: {} }, nummer("kWh"), nummer("Strompreis"), nummer("Kilometerstand")],
  };
}

export function render(root, { requireLogin }) {
  const einstellungen = getSettings();
  const meldungen = () => h("div", { class: "meldung", role: "status", "aria-live": "polite", hidden: true });
  const feld = (label, el) => h("div", { class: "field" }, h("label", { for: el.id }, label), el);

  // ---- Persönliche Einstellungen (nur in diesem Browser) ------------------

  const preis = h("input", { id: "preis", type: "text", inputMode: "decimal", placeholder: "€ je kWh",
    value: einstellungen.strompreis == null ? "" : String(einstellungen.strompreis).replace(".", ",") });
  const namen1 = h("input", { id: "namen1", type: "text", autocomplete: "off", value: einstellungen.namenKind1 });
  const namen2 = h("input", { id: "namen2", type: "text", autocomplete: "off", value: einstellungen.namenKind2 });
  const gespeichert = meldungen();
  const persoenlich = h("form", { class: "card", novalidate: true },
    h("h1", {}, "Einstellungen"),
    h("p", { class: "leise" }, "Bleiben nur in diesem Browser. Am Handy bitte noch einmal eintragen."),
    feld("Strompreis in € je kWh", preis),
    feld("Vorname(n) für Kind 1 (für die Spracheingabe, mit Komma getrennt)", namen1),
    feld("Vorname(n) für Kind 2", namen2),
    h("button", { type: "submit", class: "primary" }, "Speichern"), gespeichert);
  persoenlich.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const roh = preis.value.trim().replace(",", ".");
    const wert = roh ? Number(roh) : null;
    if (wert !== null && !(wert > 0 && wert < 5)) return showMessage(gespeichert, "fehler", "Bitte den Preis je kWh eingeben, z. B. mit Komma in Euro.");
    saveSettings({ strompreis: wert, namenKind1: namen1.value.trim(), namenKind2: namen2.value.trim() });
    showMessage(gespeichert, "erfolg", "Gespeichert.");
  });

  // ---- Outlook-Kalender ---------------------------------------------------

  const arbeit = h("select", { id: "arbeit" }, h("option", { value: "" }, "Standardkalender des Kontos"));
  const kalStatus = meldungen();
  const kalAnlegen = h("button", { type: "button", class: "primary" }, "Privat, Kind 1, Kind 2 anlegen");
  const kalLaden = h("button", { type: "button" }, "Kalender-Liste laden");
  const kalender = h("section", { class: "card" },
    h("h2", {}, "Outlook-Kalender"),
    feld("Welcher Kalender ist ProDrive? (wird nur gelesen)", arbeit),
    h("div", { class: "button-row" }, kalLaden, kalAnlegen), kalStatus);
  arbeit.addEventListener("change", () => {
    saveSettings({ prodriveKalenderId: arbeit.value });
    vergissKalender();
    showMessage(kalStatus, "erfolg", "Gespeichert.");
  });

  // ---- SharePoint ---------------------------------------------------------

  const ausgabe = meldungen();
  const pruefen = h("button", { type: "button" }, "Verbindung prüfen");
  const listen = [belegeListDefinition(), fahrzeugListDefinition()].map((def) =>
    ({ def, knopf: h("button", { type: "button" }, `Liste „${def.displayName}“ anlegen`) }));
  const sharepoint = h("section", { class: "card" },
    h("h2", {}, "SharePoint-Einrichtung"),
    h("p", { class: "leise" }, "Einmalig nötig."),
    h("dl", { class: "werte" },
      h("dt", {}, "Redirect-URI für die App-Registrierung"), h("dd", {}, h("code", {}, REDIRECT_URI)),
      h("dt", {}, "Site-ID"), h("dd", {}, h("code", {}, CONFIG.siteId))),
    h("div", { class: "button-row" }, pruefen, listen.map((l) => l.knopf)),
    ausgabe);

  root.replaceChildren(persoenlich, kalender, sharepoint);

  const laufen = async (button, meldung, fn, fehlertext) => {
    if (!getAccount()) { requireLogin(); showMessage(meldung, "fehler", "Bitte zuerst anmelden."); return; }
    button.disabled = true;
    try {
      await fn();
    } catch (err) {
      console.error(err);
      let text = fehlertext?.(err) ?? String(err.message ?? err);
      if (err instanceof ApiError && err.detail && err.detail !== text) text += ` (Details: ${err.detail})`;
      showMessage(meldung, "fehler", text);
    } finally {
      button.disabled = false;
    }
  };

  const fuelleKalender = async () => {
    const alle = await alleOutlookKalender();
    arbeit.replaceChildren(h("option", { value: "" }, "Standardkalender des Kontos"),
      ...alle.map((k) => h("option", { value: k.id }, k.name)));
    arbeit.value = getSettings().prodriveKalenderId;
    return alle;
  };
  kalLaden.addEventListener("click", () => laufen(kalLaden, kalStatus, async () => {
    const alle = await fuelleKalender();
    showMessage(kalStatus, "erfolg", `Gefunden: ${alle.map((k) => k.name).join(", ")}.`);
  }));
  kalAnlegen.addEventListener("click", () => laufen(kalAnlegen, kalStatus, async () => {
    const neu = await legeFehlendeKalenderAn();
    await fuelleKalender();
    showMessage(kalStatus, "erfolg", neu.length ? `Angelegt: ${neu.join(", ")}.` : "Alle drei Kalender gibt es schon.");
  }));

  pruefen.addEventListener("click", () => laufen(pruefen, ausgabe, async () => {
    const site = await getSite();
    const stand = await Promise.all(listen.map(async ({ def }) =>
      `Liste „${def.displayName}“ ${(await findListId(def.displayName)) ? "ist vorhanden" : "fehlt noch"}.`));
    showMessage(ausgabe, "erfolg", `Verbunden mit „${site.displayName}“ (${site.webUrl}). ${stand.join(" ")}`);
  }));

  for (const { def, knopf } of listen) {
    knopf.addEventListener("click", () => laufen(knopf, ausgabe, async () => {
      if (await findListId(def.displayName)) {
        showMessage(ausgabe, "info", `Die Liste „${def.displayName}“ gibt es schon. Nichts zu tun.`);
        return;
      }
      const list = await createList(def);
      showMessage(ausgabe, "erfolg", `Liste angelegt: ${list.webUrl ?? list.displayName}`);
    }, (err) => (err.status === 403
      ? "Keine Berechtigung, Listen anzulegen. Dafür braucht die App kurz die Rolle „manage“ statt „write“ (siehe README)."
      : undefined)));
  }
}
