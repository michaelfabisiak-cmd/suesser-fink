// Platzhalter für Preise in Texten, z. B. „Torten ab {Tortenpreis}“.
// Die Website setzt beim Bauen die aktuellen Werte aus den Preistabellen ein. So stimmt jeder Text,
// sobald Anjuta in der Redaktion einen Preis ändert. Verwendet von eleventy.config.js.
const fs = require("fs");
function zahl(v) { const m = String(v || "").replace(/\./g, "").match(/(\d+)(?:,(\d{1,2}))?/); return m ? parseFloat(m[1] + "." + (m[2] || "0")) : null; }
function euro(z) { if (z == null || isNaN(z)) return ""; const r = Math.round(z * 100) / 100; return "€ " + (r % 1 === 0 ? String(r) : r.toFixed(2).replace(".", ",")); }
function liste(arr) { return arr.length > 1 ? arr.slice(0, -1).join(", ") + " und " + arr[arr.length - 1] : arr[0] || ""; }
function preisliste(preise, ersteMitEinheit) {
  const z = (preise || []).filter((p) => p.preis);
  return liste(z.map((p, i) => euro(zahl(p.preis)) + " für " + ((i === 0 && ersteMitEinheit) || i === z.length - 1 ? p.groesse : parseInt(p.groesse, 10))));
}
function berechnen() {
  const lade = (n) => JSON.parse(fs.readFileSync("src/_data/" + n + ".json", "utf8"));
  const s = lade("sortiment"), a = lade("anfrage"), site = lade("site");
  const T = s.tortenPreise || [], Mo = s.moussePreise || [], w = s.weihnachten || {};
  const min = (arr) => { const z = arr.map(zahl).filter((x) => x != null); return z.length ? Math.min(...z) : null; };
  const max = (arr) => { const z = arr.map(zahl).filter((x) => x != null); return z.length ? Math.max(...z) : null; };
  const stil = (a.wunschStile || [])[0] || {};
  const pk = w.packungen || [];
  const t = {
    "Tortenpreis": euro(min(T.map((p) => p.preis))),
    "Torten-Preisliste": preisliste(T, true),
    "Moussepreis": euro(min(Mo.map((p) => p.preis))),
    "Mousse-Preisliste": preisliste(Mo),
    "Klassiker ab": euro(min(T.concat(Mo).map((p) => p.preis))),
    "Wunschtortenpreis": euro(stil.proPortion),
    "Wunschtorte für 20 Gäste": euro(Math.round(20 * (stil.proPortion || 0))),
    "Fotodruckpreis": euro(zahl((s.druck || {}).preis)),
    "Kekspreis": euro(min(((pk[0] || {}).preise || []).map((p) => p.preis))),
    "Keksdosenpreis": euro(min(((pk[1] || {}).preise || []).map((p) => p.preis))),
    "Kleines ab": euro(min((s.klein || []).filter((k) => !k.aus).flatMap((k) => (k.preise || []).map((q) => q.preis).concat((k.varianten || []).map((v) => v.preis))))),
    "Lieferpreise": site.lieferzonen || "",
    "Zahl Tortenpreis": (min(T.map((p) => p.preis)) || 0).toFixed(2), "Zahl Torten max": (max(T.map((p) => p.preis)) || 0).toFixed(2),
    "Zahl Moussepreis": (min(Mo.map((p) => p.preis)) || 0).toFixed(2), "Zahl Mousse max": (max(Mo.map((p) => p.preis)) || 0).toFixed(2),
    "Zahl Kekspreis": (min(((pk[0] || {}).preise || []).map((p) => p.preis)) || 0).toFixed(2)
  };
  /* {Preis Linzertorte} = kleinster Preis, {Preise Linzertorte} = alle Preise */
  (s.klein || []).concat(w.dazu || []).forEach((k) => {
    const p = (k.preise || []).map((q) => q.preis).concat((k.varianten || []).map((v) => v.preis));
    t["Preis " + k.name] = euro(min(p));
    t["Preise " + k.name] = liste([...new Set(p.map((x) => euro(zahl(x))))]);
  });
  return t;
}
function ersetzen(text, t) {
  return text.replace(/\{([A-ZÄÖÜ][^{}<>"\n]{1,40})\}/g, (ganz, name, pos) => {
    if (!Object.prototype.hasOwnProperty.call(t, name)) return ganz;
    let v = String(t[name]);
    /* am Satzanfang groß schreiben, z. B. „bis 5 km …“ */
    const davor = text.slice(Math.max(0, pos - 3), pos).replace(/\s+$/, "");
    if (!davor || /[>".!?]$/.test(davor)) v = v.charAt(0).toUpperCase() + v.slice(1);
    return v;
  });
}
module.exports = { berechnen, ersetzen };
