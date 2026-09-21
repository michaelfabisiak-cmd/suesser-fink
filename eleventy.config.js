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

  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  eleventyConfig.addPassthroughCopy({ "src/admin": "admin" });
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

  eleventyConfig.addFilter("jahr", () => new Date().getFullYear());

  return {
    dir: { input: "src", output: "_site", includes: "_includes", data: "_data" },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    templateFormats: ["njk", "html", "md"],
  };
};
