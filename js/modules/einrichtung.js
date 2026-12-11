// Modul „Einrichtung“: prüft die Verbindung zur privaten Website und legt die Liste „Belege“ an.
// Wird nur einmal gebraucht.

import { CONFIG, HAENDLER, KATEGORIEN, KINDER } from "../../config.js";
import { getSite, findListId, createList, ApiError } from "../api.js";
import { getAccount, REDIRECT_URI } from "../auth.js";
import { h, showMessage } from "../ui.js";

export const id = "einrichtung";
export const title = "Einrichtung";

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
      { name: "Foto", displayName: "Foto", hyperlinkOrPicture: { isPicture: false } },
    ],
  };
}

export function render(root, { requireLogin }) {
  const ausgabe = h("div", { class: "meldung", role: "status", "aria-live": "polite", hidden: true });
  const pruefen = h("button", { type: "button" }, "Verbindung prüfen");
  const anlegen = h("button", { type: "button", class: "primary" }, `Liste „${CONFIG.belegeListName}“ anlegen`);

  root.replaceChildren(h("section", { class: "card" },
    h("h1", {}, "Einrichtung"),
    h("p", {}, "Einmalig nötig: prüft, ob die App die private SharePoint-Website erreicht, und legt die Liste mit allen Spalten an."),
    h("dl", { class: "werte" },
      h("dt", {}, "Redirect-URI für die App-Registrierung"), h("dd", {}, h("code", {}, REDIRECT_URI)),
      h("dt", {}, "Site-ID"), h("dd", {}, h("code", {}, CONFIG.siteId)),
    ),
    h("div", { class: "button-row" }, pruefen, anlegen),
    ausgabe,
  ));

  const laufen = async (button, fn) => {
    if (!getAccount()) { requireLogin(); showMessage(ausgabe, "fehler", "Bitte zuerst anmelden."); return; }
    button.disabled = true;
    try {
      await fn();
    } catch (err) {
      console.error(err);
      let text = err instanceof ApiError ? err.message : String(err.message ?? err);
      if (err instanceof ApiError && err.status === 403 && button === anlegen) {
        text = "Keine Berechtigung, Listen anzulegen. Dafür braucht die App auf der Website die Rolle „manage“ " +
          "(statt „write“) – oder du legst die Liste einmal von Hand in SharePoint an (siehe README).";
      }
      if (err instanceof ApiError && err.detail && err.detail !== text) text += ` (Details: ${err.detail})`;
      showMessage(ausgabe, "fehler", text);
    } finally {
      button.disabled = false;
    }
  };

  pruefen.addEventListener("click", () => laufen(pruefen, async () => {
    const site = await getSite();
    const listId = await findListId(CONFIG.belegeListName);
    showMessage(ausgabe, "erfolg",
      `Verbunden mit „${site.displayName}“ (${site.webUrl}). ` +
      (listId ? `Liste „${CONFIG.belegeListName}“ ist vorhanden.` : `Liste „${CONFIG.belegeListName}“ fehlt noch.`));
  }));

  anlegen.addEventListener("click", () => laufen(anlegen, async () => {
    if (await findListId(CONFIG.belegeListName)) {
      showMessage(ausgabe, "info", `Die Liste „${CONFIG.belegeListName}“ gibt es schon. Nichts zu tun.`);
      return;
    }
    const list = await createList(belegeListDefinition());
    showMessage(ausgabe, "erfolg", `Liste angelegt: ${list.webUrl ?? list.displayName}`);
  }));
}
