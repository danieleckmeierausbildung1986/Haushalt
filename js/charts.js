// Kleine SVG-Diagramme ohne fremde Bibliothek. Farben kommen aus style.css.

const NS = "http://www.w3.org/2000/svg";

function svg(tag, attrs = {}, ...kinder) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kinder);
  return el;
}

/** Ring-Diagramm. segmente: [{ wert, klasse }]; mitte: Text in der Ringmitte */
export function ring(segmente, mitte, beschreibung) {
  const summe = segmente.reduce((s, x) => s + x.wert, 0);
  const r = 46, umfang = 2 * Math.PI * r;
  const bild = svg("svg", { viewBox: "0 0 120 120", class: "ring", role: "img", "aria-label": beschreibung },
    svg("circle", { cx: 60, cy: 60, r, class: "ring-grund" }));
  let start = 0;
  for (const s of segmente) {
    if (summe <= 0 || s.wert <= 0) continue;
    const laenge = (s.wert / summe) * umfang;
    bild.append(svg("circle", {
      cx: 60, cy: 60, r, class: `ring-teil ${s.klasse}`,
      "stroke-dasharray": `${laenge} ${umfang - laenge}`, "stroke-dashoffset": -start,
      transform: "rotate(-90 60 60)",
    }));
    start += laenge;
  }
  bild.append(svg("text", { x: 60, y: 64, "text-anchor": "middle", class: "ring-text" }, mitte));
  return bild;
}

/** Gestapelte Säulen. saeulen: [{ label, teile: [{ wert, klasse, titel }] }] */
export function saeulen(werte, beschreibung) {
  const breite = 30, hoehe = 100;
  const max = Math.max(1, ...werte.map((w) => w.teile.reduce((s, t) => s + t.wert, 0)));
  const bild = svg("svg", { viewBox: `0 0 ${werte.length * breite} ${hoehe + 16}`, class: "saeulen", role: "img", "aria-label": beschreibung });
  werte.forEach((w, i) => {
    let y = hoehe;
    for (const t of w.teile) {
      if (t.wert <= 0) continue;
      const h = (t.wert / max) * (hoehe - 4);
      y -= h;
      bild.append(svg("rect", { x: i * breite + 6, y, width: breite - 12, height: h, class: t.klasse }, svg("title", {}, t.titel)));
    }
    bild.append(svg("text", { x: i * breite + breite / 2, y: hoehe + 12, "text-anchor": "middle" }, w.label));
  });
  return bild;
}
