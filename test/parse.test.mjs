// node test/parse.test.mjs
import assert from "node:assert/strict";
import { parseTermin } from "../js/parse.js";
// calendar.js lädt auth.js, das im Browser `window` erwartet
globalThis.window = { location: { href: "http://localhost/" } };
const { terminBody } = await import("../js/calendar.js");

const opt = { heute: new Date(2026, 11, 13), namenKind1: "Max", namenKind2: "Mia" };
const p = (s) => parseTermin(s, opt);

assert.deepEqual(p("Termin am 15.02., Mia hat Geburtstag"),
  { titel: "Geburtstag", datum: "2027-02-15", zeit: "", kalender: "kind2", jaehrlich: false });
assert.deepEqual(p("jedes Jahr am 15.02., Mia hat Geburtstag"),
  { titel: "Geburtstag", datum: "2027-02-15", zeit: "", kalender: "kind2", jaehrlich: true });
assert.deepEqual(p("Zahnarzt für Max morgen um 14 Uhr 30"),
  { titel: "Zahnarzt", datum: "2026-12-14", zeit: "14:30", kalender: "kind1", jaehrlich: false });
assert.deepEqual(p("Neuer Termin am 3. März um 9 Uhr Werkstatt"),
  { titel: "Werkstatt", datum: "2027-03-03", zeit: "09:00", kalender: "privat", jaehrlich: false });
assert.equal(p("Elternabend am Dienstag um 19:00").datum, "2026-12-15");
assert.equal(p("am fünfzehnten Februar Geburtstag Oma").datum, "2027-02-15");
assert.equal(p("Kind 2 hat Schwimmen am 20.12.").kalender, "kind2");
assert.equal(p("Kind 2 hat Schwimmen am 20.12.").titel, "Schwimmen");
assert.equal(p("Müll rausbringen").datum, "");
assert.equal(p("Termin am 31.02. Test").datum, "");

const b = terminBody({ titel: "x", datum: "2027-02-15", zeit: "", jaehrlich: true }, "Europe/Berlin");
assert.equal(b.end.dateTime, "2027-02-16T00:00:00");
assert.equal(b.recurrence.pattern.type, "absoluteYearly");
assert.equal(terminBody({ titel: "x", datum: "2027-12-31", zeit: "23:30" }, "Europe/Berlin").end.dateTime, "2028-01-01T00:30:00");
console.log("Alle Tests bestanden.");

// Mehrtägiger ganztägiger Urlaub: Ende ist der Tag NACH dem letzten Urlaubstag
const u = terminBody({ titel: "Schließtag", datum: "2026-12-28", bis: "2026-12-31", abwesend: true }, "Europe/Berlin");
assert.equal(u.start.dateTime, "2026-12-28T00:00:00");
assert.equal(u.end.dateTime, "2027-01-01T00:00:00");
assert.equal(u.showAs, "oof");
assert.equal(u.isAllDay, true);
console.log("Urlaub-Test bestanden.");
