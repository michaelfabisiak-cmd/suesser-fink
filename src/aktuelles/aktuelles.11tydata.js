// Entwürfe (Schalter „Noch nicht veröffentlichen“ im Portal) bekommen keine eigene Seite
// und erscheinen weder in Listen noch in der Sitemap.
module.exports = {
  eleventyComputed: {
    permalink: (data) => (data.entwurf ? false : `/aktuelles/${data.page.fileSlug}/`),
    eleventyExcludeFromCollections: (data) => !!data.entwurf,
  },
};
