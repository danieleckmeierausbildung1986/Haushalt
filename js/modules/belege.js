// Modul „Belege“: Kassenbeleg erfassen und in die SharePoint-Liste schreiben.

import { CONFIG, HAENDLER, KATEGORIEN, KINDER, HAENDLER_KATEGORIE } from "../../config.js";
import { createListItem, uploadPhoto, setItemLink, ApiError } from "../api.js";
import { getAccount, onBeforeAuthRedirect, NotLoggedInError } from "../auth.js";
import { h, todayIso, formatDateDe, parseBetrag, formatEuro, showMessage } from "../ui.js";
import { shrinkImage } from "../image.js";

const DRAFT_KEY = "haushalt.belege.entwurf";

export const id = "belege";
export const title = "Belege";

export function render(root, { requireLogin }) {
  const options = (values) => values.map((v) => h("option", { value: v }, v));

  const haendler = h("select", { id: "haendler", required: true },
    h("option", { value: "" }, "Bitte wählen …"), ...options(HAENDLER));
  const haendlerFrei = h("input", { id: "haendler-frei", type: "text", placeholder: "Name des Händlers", autocomplete: "off", maxLength: 100 });
  const haendlerFreiRow = h("div", { class: "field", hidden: true },
    h("label", { for: "haendler-frei" }, "Händler (Freitext)"), haendlerFrei);

  const kategorie = h("select", { id: "kategorie" }, ...options(KATEGORIEN));
  kategorie.value = "Sonstiges";

  const betrag = h("input", { id: "betrag", type: "text", inputMode: "decimal", placeholder: "0,00", autocomplete: "off", required: true });
  const datum = h("input", { id: "datum", type: "date", value: todayIso(), required: true });

  const foto = h("input", { id: "foto", type: "file", accept: "image/*", capture: "environment" });
  const fotoVorschau = h("img", { class: "foto-vorschau", alt: "Vorschau des Belegfotos", hidden: true });

  const kind = h("select", { id: "kind" }, ...options(KINDER));
  const kindRow = h("div", { class: "field", hidden: true }, h("label", { for: "kind" }, "Kind"), kind);

  const speichern = h("button", { type: "submit", class: "primary" }, "Speichern");
  const meldung = h("div", { class: "meldung", role: "status", "aria-live": "polite" });

  const form = h("form", { class: "card", novalidate: true },
    h("h1", {}, "Beleg erfassen"),
    h("div", { class: "field" }, h("label", { for: "haendler" }, "Händler *"), haendler),
    haendlerFreiRow,
    h("div", { class: "field" }, h("label", { for: "kategorie" }, "Kategorie"), kategorie),
    h("div", { class: "field" }, h("label", { for: "betrag" }, "Betrag in € *"), betrag),
    h("div", { class: "field" }, h("label", { for: "datum" }, "Datum *"), datum),
    h("div", { class: "field" }, h("label", { for: "foto" }, "Foto"), foto, fotoVorschau),
    kindRow,
    speichern,
    meldung,
  );
  root.replaceChildren(form);

  // ---- Verhalten ----------------------------------------------------------

  const syncSichtbarkeit = () => {
    haendlerFreiRow.hidden = haendler.value !== "Sonstige";
    kindRow.hidden = kategorie.value !== "Kind";
  };

  haendler.addEventListener("change", () => {
    const vorschlag = HAENDLER_KATEGORIE[haendler.value];
    if (vorschlag) kategorie.value = vorschlag;
    syncSichtbarkeit();
    if (haendler.value === "Sonstige") haendlerFrei.focus();
  });
  kategorie.addEventListener("change", syncSichtbarkeit);

  betrag.addEventListener("blur", () => {
    const wert = parseBetrag(betrag.value);
    if (wert !== null) betrag.value = formatEuro(wert, false);
  });

  let vorschauUrl;
  foto.addEventListener("change", () => {
    if (vorschauUrl) URL.revokeObjectURL(vorschauUrl);
    const file = foto.files?.[0];
    fotoVorschau.hidden = !file;
    if (file) {
      vorschauUrl = URL.createObjectURL(file);
      fotoVorschau.src = vorschauUrl;
    }
  });

  const zuruecksetzen = () => {
    form.reset();
    datum.value = todayIso();
    kategorie.value = "Sonstiges";
    kind.value = "-";
    foto.dispatchEvent(new Event("change"));
    syncSichtbarkeit();
  };

  // Formular sichern, falls für ein neues Token zur Anmeldung weitergeleitet wird.
  const entwurfSichern = () => {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({
      haendler: haendler.value, haendlerFrei: haendlerFrei.value, kategorie: kategorie.value,
      betrag: betrag.value, datum: datum.value, kind: kind.value, mitFoto: Boolean(foto.files?.length),
    }));
  };
  const abmelden = onBeforeAuthRedirect(entwurfSichern);

  const entwurf = sessionStorage.getItem(DRAFT_KEY);
  if (entwurf) {
    sessionStorage.removeItem(DRAFT_KEY);
    try {
      const d = JSON.parse(entwurf);
      haendler.value = d.haendler; haendlerFrei.value = d.haendlerFrei; kategorie.value = d.kategorie;
      betrag.value = d.betrag; datum.value = d.datum || todayIso(); kind.value = d.kind || "-";
      showMessage(meldung, "info", d.mitFoto
        ? "Deine Eingaben wurden nach der Anmeldung wiederhergestellt. Bitte das Foto noch einmal auswählen und erneut speichern."
        : "Deine Eingaben wurden nach der Anmeldung wiederhergestellt. Bitte erneut speichern.");
    } catch { /* kaputter Entwurf: ignorieren */ }
  }
  syncSichtbarkeit();

  // ---- Speichern ----------------------------------------------------------

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    showMessage(meldung, null);

    if (!getAccount()) {
      requireLogin();
      showMessage(meldung, "fehler", "Bitte zuerst anmelden.");
      return;
    }

    // Validierung
    const fehler = [];
    const haendlerWert = haendler.value === "Sonstige" ? (haendlerFrei.value.trim() || "Sonstige") : haendler.value;
    if (!haendler.value) fehler.push("Händler");
    const betragWert = parseBetrag(betrag.value);
    if (betragWert === null || betragWert <= 0) fehler.push("Betrag (z. B. 12,34)");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datum.value)) fehler.push("Datum");
    for (const [el, bad] of [[haendler, !haendler.value], [betrag, betragWert === null || betragWert <= 0], [datum, !datum.value]]) {
      el.toggleAttribute("aria-invalid", bad);
    }
    if (fehler.length) {
      showMessage(meldung, "fehler", `Bitte ausfüllen: ${fehler.join(", ")}.`);
      return;
    }

    const kategorieWert = kategorie.value;
    const fields = {
      Title: `${haendlerWert} ${formatDateDe(datum.value)}`,
      Datum: `${datum.value}T12:00:00Z`, // Mittag UTC: bleibt in jeder europäischen Zeitzone derselbe Tag
      Haendler: haendlerWert,
      Kategorie: kategorieWert,
      Betrag: betragWert,
      Kind: kategorieWert === "Kind" ? kind.value : "-",
    };
    const datei = foto.files?.[0];

    speichern.disabled = true;
    speichern.textContent = "Speichere …";
    let item;
    try {
      item = await createListItem(CONFIG.belegeListName, fields);

      if (datei) {
        speichern.textContent = "Lade Foto hoch …";
        let schritt = "Verkleinern";
        try {
          const blob = await shrinkImage(datei, CONFIG.fotoMaxKante);
          const endung = blob.type === "image/jpeg" ? "jpg" : (datei.name.split(".").pop() || "jpg");
          const name = `Beleg_${datum.value}_${haendlerWert}`.replace(/[^\wäöüÄÖÜß-]+/g, "_").slice(0, 80) + `.${endung}`;
          schritt = "Hochladen";
          const hochgeladen = await uploadPhoto(CONFIG.fotoOrdner, name, blob);
          schritt = "Link eintragen";
          await setItemLink(CONFIG.belegeListName, item.id, "Foto", hochgeladen.url, hochgeladen.name);
        } catch (err) {
          console.error(err);
          showMessage(meldung, "warnung",
            `Beleg gespeichert (${fields.Title}, ${formatEuro(betragWert)}), aber das Foto konnte nicht gespeichert werden (Schritt: ${schritt}): ` +
            `${err.message}${err.detail ? ` (SharePoint: ${err.code ? err.code + " – " : ""}${err.detail})` : ""} ` +
            `Der Eintrag ist trotzdem gespeichert.`);
          zuruecksetzen();
          return;
        }
      }

      showMessage(meldung, "erfolg", `Gespeichert: ${fields.Title}, ${formatEuro(betragWert)}${datei ? " mit Foto" : ""}.`);
      zuruecksetzen();
    } catch (err) {
      console.error(err);
      if (err instanceof NotLoggedInError) {
        requireLogin();
        showMessage(meldung, "fehler", "Bitte zuerst anmelden.");
      } else {
        const text = err instanceof ApiError ? err.message : `Unerwarteter Fehler: ${err.message ?? err}`;
        showMessage(meldung, "fehler", `Nicht gespeichert. ${text}`);
      }
    } finally {
      speichern.disabled = false;
      speichern.textContent = "Speichern";
    }
  });

  return () => {
    abmelden();
    if (vorschauUrl) URL.revokeObjectURL(vorschauUrl);
  };
}
