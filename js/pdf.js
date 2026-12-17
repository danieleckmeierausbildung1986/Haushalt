// Text aus einem PDF lesen, lokal im Browser (pdf.js von Mozilla, siehe vendor/pdfjs).
// Das PDF verlässt den Browser nicht. Gescannte PDFs (nur Bild) enthalten keinen Text.

let pdfjs;

/** Gibt den Text zurück, eine Tabellenzeile pro Zeile. */
export async function liesPdfText(datei) {
  pdfjs ??= await import("../vendor/pdfjs/pdf.min.js");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.min.js", import.meta.url).href;
  const auftrag = pdfjs.getDocument({ data: new Uint8Array(await datei.arrayBuffer()) });
  const doc = await auftrag.promise;
  const zeilen = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const seite = await (await doc.getPage(n)).getTextContent();
    const nachY = new Map();
    for (const it of seite.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      const y = Math.round(it.transform[5] / 3); // Elemente auf fast gleicher Höhe = eine Zeile
      (nachY.get(y) ?? nachY.set(y, []).get(y)).push(it);
    }
    for (const y of [...nachY.keys()].sort((a, b) => b - a)) {
      zeilen.push(nachY.get(y).sort((a, b) => a.transform[4] - b.transform[4]).map((i) => i.str.trim()).join(" "));
    }
  }
  await auftrag.destroy();
  return zeilen.join("\n");
}
