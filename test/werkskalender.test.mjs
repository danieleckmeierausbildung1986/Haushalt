// node test/werkskalender.test.mjs  – die aus dem Werkskalender-Bild gelesene Liste
import assert from "node:assert/strict";
import { findeSchliesstage } from "../js/schliesstage.js";
const liste = `16.12.2026 - 18.12.2026 vereinbart
21.12.2026 - 24.12.2026 vereinbart
28.12.2026 - 31.12.2026 vereinbart
04.01.2027 - 05.01.2027 vereinbart
18.05.2027 - 21.05.2027 vereinbart
24.05.2027 - 26.05.2027 vereinbart
28.05.2027 vereinbart
02.08.2027 - 06.08.2027 vereinbart
09.08.2027 - 13.08.2027 vereinbart
16.08.2027 - 20.08.2027 vereinbart
24.12.2027 nicht vereinbart
27.12.2027 - 31.12.2027 nicht vereinbart
03.01.2028 - 05.01.2028 nicht vereinbart
07.01.2028 nicht vereinbart`;
const r = findeSchliesstage(liste, 2026);
assert.equal(r.length, 14);
assert.deepEqual(r[0], { von: "2026-12-16", bis: "2026-12-18", bezeichnung: "vereinbart" });
assert.deepEqual(r[10], { von: "2027-12-24", bis: "2027-12-24", bezeichnung: "nicht vereinbart" });
assert.deepEqual(r[13], { von: "2028-01-07", bis: "2028-01-07", bezeichnung: "nicht vereinbart" });
console.log("Werkskalender-Test bestanden.");
