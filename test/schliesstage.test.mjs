// node test/schliesstage.test.mjs
import assert from "node:assert/strict";
import { findeSchliesstage, erkenneJahr } from "../js/schliesstage.js";

const f = (t) => findeSchliesstage(t, 2026).map((x) => `${x.von}${x.bis !== x.von ? "..." + x.bis : ""}${x.bezeichnung ? " " + x.bezeichnung : ""}`);

const pdf = `Schließtage 2027
Unsere Akademie bleibt an folgenden Tagen geschlossen:
02.01. Brückentag
05.04.2027 - 09.04.2027 Osterferien
Mo 17.05. – Fr 21.05.
27.12.–31.12.
28. bis 30. Dezember
24. Dezember Heiligabend
Rückfragen unter 0851 12.34, Montag bis Freitag von 8.30 bis 12.00 Uhr
Preis 12.50 €`;

assert.equal(erkenneJahr(pdf, 2026), 2027);
assert.deepEqual(f(pdf), [
  "2027-01-02 Brückentag",
  "2027-04-05...2027-04-09 Osterferien",
  "2027-05-17...2027-05-21",
  "2027-12-24 Heiligabend",
  "2027-12-27...2027-12-31",
  "2027-12-28...2027-12-30",
]);
// Jahreswechsel im Zeitraum, Jahr nur am Ende
assert.deepEqual(f("Betriebsferien 23.12. – 03.01.2027"), ["2026-12-23...2027-01-03 Betriebsferien"]);
// ungültige Daten und Zahlenlisten
assert.deepEqual(f("1. 24.12.\n31.02.2026\n13. 4"), ["2026-12-24"]);
assert.deepEqual(f("Kein Datum hier"), []);
console.log("Schließtage-Tests bestanden.");
