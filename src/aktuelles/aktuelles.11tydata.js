// Entwürfe (Schalter „Noch nicht veröffentlichen“) und Weihnachtsbeiträge außerhalb der Saison
// bekommen keine eigene Seite und erscheinen weder in Listen noch in der Sitemap. Gelöscht wird nichts.
function versteckt(data) {
  if (data.entwurf) return true;
  return !!(data.saison && !(data.sortiment && data.sortiment.weihnachten && data.sortiment.weihnachten.an));
}
module.exports = {
  eleventyComputed: {
    permalink: (data) => (versteckt(data) ? false : `/aktuelles/${data.page.fileSlug}/`),
    eleventyExcludeFromCollections: (data) => versteckt(data),
  },
};
