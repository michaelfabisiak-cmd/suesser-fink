const crypto = require("crypto");
const fs = require("fs");

module.exports = function (eleventyConfig) {
  // Versionsstempel fuer das Stylesheet: erzwingt beim Besucher einen frischen Download,
  // sobald sich die Datei aendert. Ohne das haengt der alte Cache bis zu einer Woche fest.
  eleventyConfig.addGlobalData("cssVersion", () =>
    crypto.createHash("md5").update(fs.readFileSync("src/assets/css/style.css")).digest("hex").slice(0, 8)
  );

  // Das Redaktions-Portal wird 1:1 kopiert, nicht als Vorlage verarbeitet
  eleventyConfig.ignores.add("src/admin/**");
  eleventyConfig.ignores.add("src/redaktion/**");

  // „6, 10, 14 oder 20 Portionen“ aus einer Preistabelle
  eleventyConfig.addFilter("portionenListe", (preise = []) => {
    const n = (preise || []).map((p) => parseInt(p.groesse, 10)).filter(Boolean);
    if (!n.length) return "";
    return (n.length > 1 ? n.slice(0, -1).join(", ") + " oder " + n[n.length - 1] : n[0]) + " Portionen";
  });
  // Preis-Platzhalter wie {Tortenpreis} in allen Seiten mit den aktuellen Preisen füllen
  const platzhalter = require("./preis-platzhalter.js");
  let werte = null;
  eleventyConfig.on("eleventy.before", () => { werte = platzhalter.berechnen(); });
  eleventyConfig.addTransform("preisPlatzhalter", function (inhalt) {
    const pfad = this.page && this.page.outputPath;
    if (!pfad || !/\.(html|xml)$/.test(pfad)) return inhalt;
    return platzhalter.ersetzen(inhalt, werte || platzhalter.berechnen());
  });
  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  eleventyConfig.addPassthroughCopy({ "src/admin": "admin" });
  eleventyConfig.addPassthroughCopy({ "src/redaktion": "redaktion" });
  eleventyConfig.addPassthroughCopy({ "src/_redirects": "_redirects" });
  eleventyConfig.addPassthroughCopy({ "src/_headers": "_headers" });
  eleventyConfig.addPassthroughCopy({ "src/favicon.ico": "favicon.ico" });
  eleventyConfig.addPassthroughCopy({ "src/favicon.svg": "favicon.svg" });
  eleventyConfig.addPassthroughCopy({ "src/apple-touch-icon.png": "apple-touch-icon.png" });
  eleventyConfig.addPassthroughCopy({ "src/icon-192.png": "icon-192.png" });
  eleventyConfig.addPassthroughCopy({ "src/icon-512.png": "icon-512.png" });
  eleventyConfig.addPassthroughCopy({ "src/icon-maskable-512.png": "icon-maskable-512.png" });
  eleventyConfig.addPassthroughCopy({ "src/site.webmanifest": "site.webmanifest" });

  // Nur Termine ab heute anzeigen
  eleventyConfig.addFilter("kommend", (termine) => {
    if (!Array.isArray(termine)) return [];
    const heute = new Date().toISOString().slice(0, 10);
    return termine.filter((t) => !t.datum || t.datum >= heute);
  });

  // Text für Meta-Tags: HTML raus, Anführungszeichen escapen
  eleventyConfig.addFilter("plain", (s) =>
    String(s || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );

  // "€ 10,50" -> 10.5 (für die Plus-Knöpfe im Sortiment)
  eleventyConfig.addFilter("euro", (s) => {
    const m = String(s || "").replace(/\./g, "").match(/(\d+)(?:,(\d+))?/);
    return m ? parseFloat(m[1] + "." + (m[2] && m[2] !== "-" ? m[2] : "0")) : 0;
  });
  // Versionsstempel für Skripte
  eleventyConfig.addGlobalData("jsVersion", () =>
    crypto.createHash("md5").update(fs.readFileSync("src/assets/js/korb.js")).update(fs.readFileSync("src/assets/js/anfrage.js")).update(fs.readFileSync("src/assets/js/senden.js")).digest("hex").slice(0, 8)
  );

  eleventyConfig.addFilter("eurotext", (z) => { const n = Number(z); if (isNaN(n)) return ""; return "€\u00a0" + (n % 1 === 0 ? n + ",-" : n.toFixed(2).replace(".", ",")); });
  eleventyConfig.addFilter("zaehle", (arr, key, val) => (Array.isArray(arr) ? arr.filter((x) => x[key] === val).length : 0));
  eleventyConfig.addFilter("jahr", () => new Date().getFullYear());

  // Aktuelles: Beiträge aus src/aktuelles/*.md, neueste zuerst
  eleventyConfig.addCollection("beitraege", (api) =>
    api.getFilteredByGlob("src/aktuelles/*.md")
      .filter((b) => !b.data.entwurf)
      .sort((a, b) => new Date(b.data.datum) - new Date(a.data.datum))
  );
  const MONATE = ["Jänner","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"];
  eleventyConfig.addFilter("datumDe", (d) => {
    if (!d) return "";
    const x = new Date(d);
    return x.getDate() + ". " + MONATE[x.getMonth()] + " " + x.getFullYear();
  });
  eleventyConfig.addFilter("isoDatum", (d) => (d ? new Date(d).toISOString().slice(0, 10) : ""));
  eleventyConfig.addFilter("erste", (arr, n) => (Array.isArray(arr) ? arr.slice(0, n) : []));
  // Symbole (gleiche Zeichnungen wie in der Anfrage), aus _data/icons.json
  eleventyConfig.addShortcode("icon", function (name, cls) {
    const icons = JSON.parse(fs.readFileSync("src/_data/icons.json", "utf8"));
    const inner = icons && icons[name] ? icons[name] : "";
    return '<svg class="ic' + (cls ? " " + cls : "") + '" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + "</svg>";
  });

  return {
    dir: { input: "src", output: "_site", includes: "_includes", data: "_data" },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    templateFormats: ["njk", "html", "md"],
  };
};
