// Outlook-Kalender über Microsoft Graph.
// Drei private Kalender (lesen und schreiben) plus der Arbeitskalender (nur lesen).

import { graph, graphAll, ApiError } from "./api.js";
import { CALENDAR_SCOPES } from "./auth.js";
import { getSettings } from "./settings.js";
import { isoTag, ausIso, plusTage } from "./dates.js";

export const KALENDER = [
  { key: "privat", name: "Privat", schreibbar: true },
  { key: "kind1", name: "Kind 1", schreibbar: true },
  { key: "kind2", name: "Kind 2", schreibbar: true },
  { key: "prodrive", name: "ProDrive", schreibbar: false },
];

const zeitzone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Berlin";
const optionen = (extra = {}) => ({ scopes: CALENDAR_SCOPES, ...extra });

let cache;
export function vergissKalender() { cache = undefined; }

export async function alleOutlookKalender() {
  return graphAll("/me/calendars?$select=id,name,isDefaultCalendar&$top=100", optionen());
}

/**
 * Ordnet die vier App-Kalender den Outlook-Kalendern zu.
 * id ist null, wenn es den Kalender noch nicht gibt.
 */
export async function ladeKalender() {
  cache ??= alleOutlookKalender().then((alle) => {
    const wahl = getSettings().prodriveKalenderId;
    const arbeit = alle.find((k) => k.id === wahl) ?? alle.find((k) => k.isDefaultCalendar);
    return KALENDER.map((k) => ({
      ...k,
      id: k.schreibbar
        ? alle.find((o) => o.name === k.name && o.id !== arbeit?.id)?.id ?? null
        : arbeit?.id ?? null,
    }));
  }).catch((e) => { cache = undefined; throw e; });
  return cache;
}

export async function legeFehlendeKalenderAn() {
  vergissKalender();
  const fehlend = (await ladeKalender()).filter((k) => k.schreibbar && !k.id);
  for (const k of fehlend) {
    await graph("/me/calendars", optionen({ method: "POST", body: { name: k.name } }));
  }
  vergissKalender();
  return fehlend.map((k) => k.name);
}

function alsTermin(ev, kalender) {
  // Mit Prefer-Header liefert Graph die Zeiten schon in lokaler Zeit (ohne Offset).
  const lokal = (t) => new Date(t.dateTime.slice(0, 19));
  return {
    id: ev.id,
    titel: ev.subject || "(ohne Titel)",
    start: ev.isAllDay ? ausIso(ev.start.dateTime.slice(0, 10)) : lokal(ev.start),
    ende: ev.isAllDay ? ausIso(ev.end.dateTime.slice(0, 10)) : lokal(ev.end),
    ganztags: ev.isAllDay,
    wiederkehrend: Boolean(ev.seriesMasterId),
    kalender,
  };
}

/** Termine aller vorhandenen Kalender im Zeitraum [von, bis), Serien sind aufgelöst. */
export async function ladeTermine(von, bis) {
  const kalender = (await ladeKalender()).filter((k) => k.id);
  const listen = await Promise.all(kalender.map(async (k) => {
    const events = await graphAll(
      `/me/calendars/${encodeURIComponent(k.id)}/calendarView` +
      `?startDateTime=${encodeURIComponent(von.toISOString())}&endDateTime=${encodeURIComponent(bis.toISOString())}` +
      "&$select=id,subject,start,end,isAllDay,seriesMasterId&$top=200",
      optionen({ headers: { Prefer: `outlook.timezone="${zeitzone()}"` } }),
    );
    return events.map((ev) => alsTermin(ev, k));
  }));
  return listen.flat().sort((a, b) => a.start - b.start || b.ganztags - a.ganztags);
}

/** Liegt der Termin (auch mehrtägig) an diesem Tag? */
export function amTag(termin, tag) {
  const naechster = plusTage(tag, 1);
  return termin.start < naechster && (termin.ende > tag || termin.start >= tag);
}

/** Request-Body für POST /events. Ohne Uhrzeit ganztägig, sonst eine Stunde. */
export function terminBody({ titel, datum, bis, zeit, jaehrlich, abwesend }, zone = zeitzone()) {
  const tag = ausIso(datum);
  const body = { subject: titel, isAllDay: !zeit };
  if (zeit) {
    const [h, m] = zeit.split(":").map(Number);
    const ende = new Date(tag.getFullYear(), tag.getMonth(), tag.getDate(), h + 1, m);
    const hm = `${String(ende.getHours()).padStart(2, "0")}:${String(ende.getMinutes()).padStart(2, "0")}`;
    body.start = { dateTime: `${datum}T${zeit}:00`, timeZone: zone };
    body.end = { dateTime: `${isoTag(ende)}T${hm}:00`, timeZone: zone };
  } else {
    body.start = { dateTime: `${datum}T00:00:00`, timeZone: zone };
    body.end = { dateTime: `${isoTag(plusTage(ausIso(bis || datum), 1))}T00:00:00`, timeZone: zone };
  }
  if (abwesend) body.showAs = "oof"; // in Outlook als „Abwesend“ markiert
  if (jaehrlich) {
    body.recurrence = {
      pattern: { type: "absoluteYearly", interval: 1, dayOfMonth: tag.getDate(), month: tag.getMonth() + 1 },
      range: { type: "noEnd", startDate: datum },
    };
  }
  return body;
}

export async function erstelleTermin(key, daten) {
  const ziel = (await ladeKalender()).find((k) => k.key === key);
  // Der Arbeitskalender wird nie beschrieben, egal was die Oberfläche schickt.
  if (!ziel?.schreibbar) throw new ApiError("In diesen Kalender schreibt die App nicht.");
  if (!ziel.id) throw new ApiError(`Den Kalender „${ziel.name}“ gibt es noch nicht.`);
  return graph(`/me/calendars/${encodeURIComponent(ziel.id)}/events`, optionen({ method: "POST", body: terminBody(daten) }));
}

// Der Arbeitskalender ist sonst gesperrt. Nur dieser Import (ganztägige Schließtage)
// darf dort hineinschreiben, und nur nach Bestätigung in der Oberfläche.
const URLAUB_ZIELE = ["privat", "prodrive"];

/**
 * Trägt Schließtage als ganztägigen Urlaub ein. tage: [{ von, bis, titel }].
 * Gibt je Eintrag "neu" oder "vorhanden" zurück (gleicher Titel am gleichen Starttag wird nicht doppelt angelegt).
 */
export async function traegeUrlaubEin(key, tage) {
  if (!URLAUB_ZIELE.includes(key)) throw new ApiError("Dieser Kalender ist für den Import nicht vorgesehen.");
  const ziel = (await ladeKalender()).find((k) => k.key === key);
  if (!ziel?.id) throw new ApiError(`Den Kalender „${ziel?.name ?? key}“ gibt es nicht.`);
  const von = ausIso(tage.map((t) => t.von).sort()[0]);
  const bis = plusTage(ausIso(tage.map((t) => t.bis).sort().at(-1)), 1);
  const vorhanden = (await ladeTermine(von, bis)).filter((t) => t.kalender.key === key && t.ganztags);
  const ergebnis = [];
  for (const t of tage) {
    if (vorhanden.some((v) => v.titel === t.titel && isoTag(v.start) === t.von)) { ergebnis.push("vorhanden"); continue; }
    await graph(`/me/calendars/${encodeURIComponent(ziel.id)}/events`,
      optionen({ method: "POST", body: terminBody({ titel: t.titel, datum: t.von, bis: t.bis, abwesend: true }) }));
    ergebnis.push("neu");
  }
  return ergebnis;
}
