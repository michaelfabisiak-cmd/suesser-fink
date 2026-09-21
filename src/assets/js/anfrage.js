/* Süßer Fink · Anfrage-Strecke
   Eine Frage pro Bildschirm, vier Wege (Sortiment, Wunschtorte, Weihnachten, Kleines).
   Alle Inhalte kommen aus _data/sortiment.json und _data/anfrage.json (window.AF_DATA). */
(function () {
  'use strict';
  var D = window.AF_DATA; if (!D) return;
  var form = document.getElementById('anfrageForm');
  var stage = document.getElementById('afStage');
  var side = document.getElementById('afSide');
  var btnNext = document.getElementById('afNext');
  var btnBack = document.getElementById('afBack');
  var navPreis = document.getElementById('afNavPreis');
  var fileInput = document.getElementById('afFile');
  var fileHome = document.getElementById('afFileHome');
  var A = D.anfrage, SO = D.sortiment;
  var KEY = 'sf-anfrage-v2';

  /* ---------- Hilfen ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(s) { var m = String(s).replace(/\./g, '').match(/(\d+)(?:,(\d+))?/); return m ? parseFloat(m[1] + '.' + (m[2] && m[2] !== '-' ? m[2] : '0')) : 0; }
  function eur(n) { if (n == null) return ''; var r = Math.round(n * 100) / 100; return '€ ' + (r % 1 === 0 ? r.toLocaleString('de-AT') + ',-' : r.toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })); }
  function wochentag(d) { return ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'][d.getDay()]; }
  function datumLang(iso) { if (!iso) return ''; var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); return wochentag(d) + ', ' + (+p[2]) + '. ' + ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'][+p[1] - 1] + ' ' + p[0]; }
  function tageBis(iso) { var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]), h = new Date(); h.setHours(0, 0, 0, 0); return Math.round((d - h) / 864e5); }
  function isoIn(t) { var d = new Date(); d.setDate(d.getDate() + t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  /* ---------- Daten aufbereiten ---------- */
  var tortenTabelle = (SO.tortenPreise || []).map(function (p) { return { n: num(p.groesse), p: num(p.preis) }; });
  var mousseTabelle = (SO.moussePreise || []).map(function (p) { return { n: num(p.groesse), p: num(p.preis) }; });
  function groessenAus(text, tabelle) {
    var zahlen = (String(text).match(/\d+/g) || []).map(Number);
    if (/bis/.test(text) && zahlen.length === 2) return tabelle.filter(function (r) { return r.n >= zahlen[0] && r.n <= zahlen[1]; });
    return tabelle.filter(function (r) { return zahlen.indexOf(r.n) > -1; });
  }
  var SORTEN = [];
  (SO.torten || []).forEach(function (t) { SORTEN.push({ name: t.name, typ: 'Torte', foto: t.foto, text: t.text, preise: groessenAus(t.groessen, tortenTabelle) }); });
  (SO.moussetoertchen || []).forEach(function (m) { SORTEN.push({ name: 'Moussetörtchen ' + m.name, kurz: m.name, typ: 'Moussetörtchen', foto: m.foto, text: m.text, saison: m.saison, preise: groessenAus(m.groessen, mousseTabelle) }); });
  /* Sorten mit Foto zuerst, damit das Raster ruhig bleibt. Nach dem Fotoshooting ohne Wirkung. */
  SORTEN.sort(function (a, b) { return (b.foto ? 1 : 0) - (a.foto ? 1 : 0); });
  var BERATUNG = { name: 'Sorte noch offen, bitte beraten', typ: 'Torte', preise: tortenTabelle, beratung: true };
  function sorteNach(name) { for (var i = 0; i < SORTEN.length; i++) if (SORTEN[i].name === name) return SORTEN[i]; return name === BERATUNG.name ? BERATUNG : null; }
  var weihnachtenAn = !!(SO.weihnachten && SO.weihnachten.an);
  var KEKSSORTEN = (SO.weihnachten && SO.weihnachten.sorten) || [];

  /* ---------- Zustand ---------- */
  function leer() {
    return { weg: '', sorte: '', personen: '', personenFrei: '', aufschrift: false, aufschriftText: '', anlass: '', stil: '', dekor: {},
      wunschText: '', geschmack: '', laktose: false, gluten: false, allergien: '', menge: {}, sortenModus: '', kekssorten: {},
      termin: '', uebergabe: '', zeit: '', zeitAnders: '', adresse: '', lieferzeit: '', name: '', mail: '', tel: '', nachricht: '', dsgvo: false };
  }
  var S = leer(), idx = 0, fehlerText = '', tiefe = 0;
  function speichern() { try { sessionStorage.setItem(KEY, JSON.stringify({ S: S, idx: idx })); } catch (e) { } }
  function laden() { try { var x = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (x && x.S) { S = Object.assign(leer(), x.S); idx = x.idx || 0; } } catch (e) { } }

  /* ---------- Wege und Schritte ---------- */
  var TITEL = { start: 'Was darf es sein?', sorte: 'Sorte', groesse: 'Größe', anlass: 'Anlass', gaeste: 'Gäste', aussehen: 'Aussehen', geschmack: 'Geschmack',
    artikel: 'Auswahl', kekssorten: 'Sorten', termin: 'Termin', kontakt: 'Kontakt', pruefen: 'Prüfen und senden' };
  function hatKekse() {
    var g = (A.kekse || []).slice(0, 2), n = 0;
    g.forEach(function (gr) { gr.artikel.forEach(function (a) { n += S.menge[a.name] || 0; }); });
    return n > 0;
  }
  function schritte() {
    switch (S.weg) {
      case 'klassiker': return ['start', 'sorte', 'groesse', 'termin', 'kontakt', 'pruefen'];
      case 'wunsch': return ['start', 'anlass', 'gaeste', 'aussehen', 'geschmack', 'termin', 'kontakt', 'pruefen'];
      case 'kekse': return hatKekse() ? ['start', 'artikel', 'kekssorten', 'termin', 'kontakt', 'pruefen'] : ['start', 'artikel', 'termin', 'kontakt', 'pruefen'];
      case 'klein': return ['start', 'artikel', 'termin', 'kontakt', 'pruefen'];
      default: return ['start', 'x', 'termin', 'kontakt', 'pruefen'];
    }
  }
  function aktuell() { return schritte()[idx]; }
  function vorlauf() { return S.weg === 'wunsch' ? (A.vorlaufWunschtorte || 14) : (S.weg === 'kekse' ? (A.vorlaufKekse || 4) : (A.vorlaufKlassiker || 4)); }
  function artikelGruppen() { return S.weg === 'kekse' ? (A.kekse || []) : (A.klein || []); }

  /* ---------- Preis ---------- */
  function preis() {
    var r = { summe: null, ab: false, text: '' };
    if (S.weg === 'klassiker') {
      var so = sorteNach(S.sorte); if (!so || !S.personen) return r;
      var zeile = so.preise.filter(function (x) { return x.n === +S.personen; })[0];
      if (!zeile) return r;
      r.summe = zeile.p + (S.aufschrift ? 7.5 : 0); r.ab = !!so.beratung; return r;
    }
    if (S.weg === 'wunsch') {
      var stil = (A.wunschStile || []).filter(function (s) { return s.id === S.stil; })[0] || (A.wunschStile || [])[0];
      var n = +S.personen; if (!n) { r.text = 'ab € 6,50 pro Portion'; return r; }
      var basis = Math.max(stil.abPreis, Math.round(n * stil.proPortion));
      (A.wunschDekor || []).forEach(function (d) { if (S.dekor[d.titel]) basis += d.preis; });
      r.summe = basis; r.ab = true; return r;
    }
    if (S.weg === 'kekse' || S.weg === 'klein') {
      var s = 0, any = false;
      artikelGruppen().forEach(function (g) { g.artikel.forEach(function (a) { var q = S.menge[a.name] || 0; if (q) { any = true; s += q * a.preis; } }); });
      if (any) r.summe = s; return r;
    }
    return r;
  }
  /* Preis als HTML: kleines „ab ca." vor dem Betrag, damit die Zahl ruhig steht */
  function preisHtml() {
    var p = preis();
    if (p.summe != null) return (p.ab ? '<small>ab ca.</small> ' : '') + '<b>' + esc(eur(p.summe)) + '</b>';
    return p.text ? '<small>ab</small> <b>€ 6,50</b> <small>pro Portion</small>' : '';
  }
  function preisText() { var p = preis(); if (p.summe != null) return (p.ab ? 'ab ca. ' : '') + eur(p.summe); return p.text; }

  /* ---------- Zusammenfassung ---------- */
  function auswahlZeilen(kurz) {
    var z = [];
    if (S.weg === 'klassiker') {
      if (S.sorte) z.push(['Sorte', S.sorte]);
      if (S.personen) z.push(['Größe', S.personen === 'frei' ? (S.personenFrei || 'andere Größe') : S.personen + ' Portionen']);
      if (S.aufschrift) z.push(['Aufschrift', S.aufschriftText ? '„' + S.aufschriftText + '“' : 'ja']);
    } else if (S.weg === 'wunsch') {
      if (S.anlass) z.push(['Anlass', S.anlass]);
      if (S.personen) z.push(['Gäste', S.personen === 'offen' ? 'noch offen' : S.personen === 'mehr' ? 'mehr als 50' : 'ca. ' + S.personen]);
      var st = (A.wunschStile || []).filter(function (s) { return s.id === S.stil; })[0];
      if (S.stil) z.push(['Ausführung', st ? st.titel : 'bitte beraten']);
      var dk = Object.keys(S.dekor).filter(function (k) { return S.dekor[k]; });
      if (dk.length) z.push(['Dekor', dk.join(', ')]);
      if (S.wunschText) z.push(['Ihre Idee', S.wunschText]);
      if (fileInput && fileInput.files && fileInput.files[0]) z.push(['Beispielfoto', fileInput.files[0].name]);
      if (S.geschmack) z.push(['Geschmack', S.geschmack]);
      var b = []; if (S.laktose) b.push('laktosefrei'); if (S.gluten) b.push('ohne glutenhaltige Zutaten'); if (S.allergien) b.push(S.allergien);
      if (b.length) z.push(['Besonderheiten', b.join(', ')]);
    } else if (S.weg === 'kekse' || S.weg === 'klein') {
      artikelGruppen().forEach(function (g) { g.artikel.forEach(function (a) { var q = S.menge[a.name] || 0; if (q) z.push(['Artikel', q + ' × ' + a.name + (kurz ? '' : ' (' + eur(q * a.preis) + ')')]); }); });
      if (S.weg === 'kekse' && hatKekse() && S.sortenModus) {
        var ks = Object.keys(S.kekssorten).filter(function (k) { return S.kekssorten[k]; });
        z.push(['Sorten', S.sortenModus === 'mix' ? 'bunte Mischung' : (ks.join(', ') || 'selbst gewählt')]);
      }
    }
    if (S.termin) z.push(['Termin', datumLang(S.termin)]);
    if (S.uebergabe === 'abholen') z.push(['Übergabe', 'Abholung' + (S.zeit === 'anders' ? (S.zeitAnders ? ' ' + S.zeitAnders : ', Uhrzeit folgt') : (S.zeit ? ' ' + S.zeit : ''))]);
    if (S.uebergabe === 'liefern') z.push(['Übergabe', 'Lieferung' + (S.lieferzeit ? ', ' + S.lieferzeit : '')]);
    return z;
  }
  var WEGNAME = { klassiker: 'Torte aus dem Sortiment', wunsch: 'Wunschtorte', kekse: 'Weihnachtsbäckerei', klein: 'Etwas Kleines' };

  function seite() {
    var z = auswahlZeilen(true), p = preisText();
    var h = '<div class="af-side-in"><div class="af-side-t">Ihre Anfrage</div>';
    if (!S.weg) h += '<p class="af-side-leer">Hier sehen Sie gleich Ihre Auswahl und den Preis.</p>';
    else {
      h += '<div class="af-side-weg">' + esc(WEGNAME[S.weg]) + '</div><dl>';
      z.forEach(function (r) { h += '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; });
      h += '</dl>';
      if (p) h += '<div class="af-side-preis"><span class="k">Richtpreis</span><span class="v">' + preisHtml() + '</span>' + (S.uebergabe === 'liefern' ? '<span class="n">zzgl. Lieferung ab € 10</span>' : '') + '</div>';
    }
    h += '<p class="af-side-klein">Noch unverbindlich. Den Preis bestätige ich Ihnen persönlich.</p></div>';
    side.innerHTML = h;
    navPreis.innerHTML = p ? '<span>Richtpreis</span><strong>' + preisHtml() + '</strong>' : '';
  }

  /* ---------- Symbole (eigene Linienzeichnungen, 48 × 48) ---------- */
  var IC = {
    torte: '<ellipse cx="24" cy="19" rx="14" ry="4.5"/><path d="M10 19v12c0 2.5 6.3 4.5 14 4.5s14-2 14-4.5V19"/><path d="M10 25.5c0 2.5 6.3 4.5 14 4.5s14-2 14-4.5"/><ellipse cx="24" cy="37" rx="19" ry="4"/><circle cx="24" cy="18.5" r="2.2"/>',
    mousse: '<ellipse cx="24" cy="20" rx="13" ry="4.2"/><path d="M11 20v11c0 2.3 5.8 4.2 13 4.2s13-1.9 13-4.2V20"/><path d="M15 17.6c3-1.3 8-1.6 12-.8" stroke-width="1.4"/><path d="M11 23c2 1.6 4 .2 5.5 1.8s3.4.4 5 1.6 3.2-.2 5 .9 3.6-.4 5.3.7 3.2.2 5.2-1"/><ellipse cx="24" cy="37" rx="18" ry="3.8"/>',
    wunsch: '<path d="M11 28h26v8H11z"/><path d="M16 20h16v8H16z"/><path d="M24 20v-5"/><path d="M24 9.5l1.4 2.8 3 .4-2.2 2.1.5 3-2.7-1.4-2.7 1.4.5-3-2.2-2.1 3-.4z"/><path d="M11 32c3 1.5 5-1.5 8 0s5-1.5 8 0 5-1.5 8 0"/><path d="M7 39h34"/>',
    stern: '<path d="M24 7l4.9 10 11 1.6-8 7.8 1.9 11L24 32.2l-9.8 5.2 1.9-11-8-7.8 11-1.6z"/><circle cx="24" cy="23" r="3.2"/>',
    kekse: '<circle cx="17" cy="27" r="9.5"/><circle cx="17" cy="27" r="3"/><path d="M33 10l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/><circle cx="34" cy="34" r="5.5"/><path d="M31.5 33.5h.1M36 35h.1M34 31.8h.1"/>',
    dose: '<ellipse cx="24" cy="16" rx="15" ry="4.5"/><path d="M9 16v16c0 2.5 6.7 4.5 15 4.5s15-2 15-4.5V16"/><path d="M9 20c0 2.5 6.7 4.5 15 4.5s15-2 15-4.5"/><path d="M20 30l4-3 4 3M24 27v5"/>',
    karton: '<path d="M9 19h30v18H9z"/><path d="M7 14h34v5H7z"/><path d="M24 14v23"/><path d="M24 14c-3-5-9-6-9-2.5 0 2.5 5 2.5 9 2.5zM24 14c3-5 9-6 9-2.5 0 2.5-5 2.5-9 2.5z"/>',
    gugelhupf: '<path d="M12 36l3.5-18h17L36 36z"/><ellipse cx="24" cy="18" rx="8.5" ry="2.6"/><ellipse cx="24" cy="18" rx="2.6" ry="1"/><path d="M18.5 20.5L17 36M24 20.8V36M29.5 20.5L31 36"/><path d="M8 38h32"/>',
    linzer: '<circle cx="24" cy="24" r="15"/><circle cx="24" cy="24" r="11.5"/><path d="M15 17l18 14M13.5 24l12 9.5M22.5 14.5l12 9.5M33 17L15 31M34.5 24l-12 9.5M25.5 14.5l-12 9.5"/>',
    schoko: '<path d="M10 14l14-4 14 4v20l-14 4-14-4z"/><path d="M10 14l14 4 14-4M24 18v20M10 21l14 4 14-4M10 28l14 4 14-4"/>',
    stollen: '<path d="M7 30c0-7 7.5-12 17-12s17 5 17 12c0 3-7.5 5-17 5S7 33 7 30z"/><path d="M13 23c4 3 18 3 22 0"/><path d="M15 27h.1M20 29h.1M26 29h.1M31 27h.1M24 24h.1M18 24.5h.1"/>',
    kerze: '<path d="M18 22h12v16H18z"/><path d="M24 22v-4"/><path d="M24 9c2.5 3 3 5 0 8-3-3-2.5-5 0-8z"/><path d="M12 38h24"/><path d="M18 27c3 2 9 2 12 0" stroke-width="1.4"/>',
    tropfen: '<path d="M24 7c6 8 11 14 11 20a11 11 0 01-22 0c0-6 5-12 11-20z"/><path d="M24 22v10M20 26h8"/>',
    kelch: '<path d="M14 9h20c0 9-4 15-10 15S14 18 14 9z"/><path d="M24 24v10M17 39h14M19 39c0-3 2-5 5-5s5 2 5 5"/><path d="M24 13v6M21 15.5h6" stroke-width="1.4"/>',
    ringe: '<circle cx="19" cy="28" r="9"/><circle cx="30" cy="28" r="9"/><path d="M26 13l4-4 4 4-4 4z"/>',
    glaeser: '<path d="M11 10h9l-1 11a3.5 3.5 0 01-7 0z"/><path d="M15.5 25v10M12 38h7"/><path d="M28 10h9l-1 11a3.5 3.5 0 01-7 0z"/><path d="M32.5 25v10M29 38h7"/><path d="M20 7l3 2M28 7l-3 2"/>',
    herz: '<path d="M24 38S9 29 9 19a7.5 7.5 0 0115-2.5A7.5 7.5 0 0139 19c0 10-15 19-15 19z"/>',
    klassisch: '<ellipse cx="24" cy="21" rx="14" ry="4.5"/><path d="M10 21v10c0 2.5 6.3 4.5 14 4.5s14-2 14-4.5V21"/><path d="M15 19.5c0-2 2.5-2 2.5 0M22.7 18c0-2 2.6-2 2.6 0M30.5 19.5c0-2 2.5-2 2.5 0"/><ellipse cx="24" cy="38" rx="18" ry="3.5"/>',
    buttercreme: '<ellipse cx="22" cy="21" rx="13" ry="4.2"/><path d="M9 21v11c0 2.3 5.8 4.2 13 4.2s13-1.9 13-4.2V21"/><path d="M31 9l8 8-9 5-4-4z"/><path d="M13 27c4 1.5 14 1.5 18 0" stroke-width="1.4"/>',
    fondant: '<ellipse cx="24" cy="21" rx="14" ry="4.5"/><path d="M10 21v10c0 2.5 6.3 4.5 14 4.5s14-2 14-4.5V21"/><path d="M24 29c-2-3-6-3-6 0s6 2 6 0zm0 0c2-3 6-3 6 0s-6 2-6 0z"/><ellipse cx="24" cy="38" rx="18" ry="3.5"/>',
    etagen: '<path d="M10 31h28v7H10zM14 24h20v7H14zM18 17h12v7H18z"/><path d="M24 17v-5"/><circle cx="24" cy="10" r="2"/><path d="M7 40h34"/>',
    frage: '<path d="M9 12h30v19H22l-8 7v-7H9z"/><path d="M20.5 18a3.5 3.5 0 117 .5c0 2.5-3.5 2.5-3.5 5M24 27h.1"/>',
    haus: '<path d="M8 22L24 9l16 13"/><path d="M12 19v19h24V19"/><path d="M20 38V28h8v10"/>',
    wagen: '<path d="M5 14h23v17H5z"/><path d="M28 20h8l6 6v5H28z"/><circle cx="13" cy="33" r="3.5"/><circle cx="35" cy="33" r="3.5"/>',
    liste: '<path d="M11 10h26v30H11z"/><path d="M16 18l2 2 3-4M16 26l2 2 3-4M16 34l2 2 3-4M25 18h7M25 26h7M25 34h7"/>'
  };
  function ic(n, cls) { return IC[n] ? '<svg class="af-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[n] + '</svg>' : ''; }
  var ANLASS_IC = { 'Geburtstag': 'kerze', 'Taufe': 'tropfen', 'Erstkommunion oder Firmung': 'kelch', 'Hochzeit': 'ringe', 'Firmenfeier': 'glaeser', 'Einfach so': 'herz' };
  var STIL_IC = { klassisch: 'klassisch', buttercreme: 'buttercreme', fondant: 'fondant', mehrstoeckig: 'etagen' };
  function gruppenIcon(name) { return /Goldkarton/.test(name) ? 'karton' : /Dose/.test(name) ? 'dose' : /Backstube/.test(name) ? 'stollen' : /Gugelhupf/.test(name) ? 'gugelhupf' : /Linzer/.test(name) ? 'linzer' : /schokolade/i.test(name) ? 'schoko' : /Teeb/.test(name) ? 'kekse' : 'torte'; }

  /* ---------- Bausteine ---------- */
  function kopf(titel, sub) { return '<h2 class="af-h" tabindex="-1">' + esc(titel) + '</h2>' + (sub ? '<p class="af-sub">' + sub + '</p>' : ''); }
  function karte(act, wert, gewaehlt, icon, titel, text, preisZ, extraCls) {
    return '<button type="button" class="af-card' + (extraCls ? ' ' + extraCls : '') + (icon ? ' af-card-ic' : ' af-card-text') + (gewaehlt ? ' sel' : '') + '" data-act="' + act + '" data-val="' + esc(wert) + '" aria-pressed="' + (gewaehlt ? 'true' : 'false') + '">' +
      (icon ? '<span class="af-card-sym">' + ic(icon) + '</span>' : '') +
      '<span class="af-card-body"><span class="af-card-t">' + esc(titel) + '</span>' + (text ? '<span class="af-card-x">' + esc(text) + '</span>' : '') +
      (preisZ ? '<span class="af-card-p">' + esc(preisZ) + '</span>' : '') + '</span><span class="af-tick" aria-hidden="true"></span></button>';
  }
  /* Produktkarte: Foto, sobald eines da ist, sonst das Symbol im selben Rahmen */
  function produkt(act, wert, gewaehlt, foto, icon, titel, text, preisZ, extraCls, kicker) {
    titel = String(titel).replace('Schokoladenhimmel', 'Schokoladen\u00adhimmel');
    return '<button type="button" class="af-card af-card-prod' + (extraCls ? ' ' + extraCls : '') + (gewaehlt ? ' sel' : '') + '" data-act="' + act + '" data-val="' + esc(wert) + '" aria-pressed="' + (gewaehlt ? 'true' : 'false') + '">' +
      '<span class="af-prod-bild">' + (foto ? '<img src="' + esc(foto) + '" alt="" loading="lazy">' : ic(icon)) + '</span>' +
      '<span class="af-card-body">' + (kicker ? '<span class="af-card-k">' + esc(kicker) + '</span>' : '') + '<span class="af-card-t">' + esc(titel) + '</span>' + (text ? '<span class="af-card-x">' + esc(text) + '</span>' : '') +
      (preisZ ? '<span class="af-card-p">' + esc(preisZ) + '</span>' : '') + '</span><span class="af-tick" aria-hidden="true"></span></button>';
  }
  function pill(act, wert, gewaehlt, titel, klein, icon) {
    return '<button type="button" class="af-pill' + (icon ? ' af-pill-ic' : '') + (gewaehlt ? ' sel' : '') + '" data-act="' + act + '" data-val="' + esc(wert) + '" aria-pressed="' + (gewaehlt ? 'true' : 'false') + '">' + (icon ? ic(icon) : '') + '<span>' + esc(titel) + '</span>' + (klein ? '<small>' + esc(klein) + '</small>' : '') + '</button>';
  }
  function feld(id, label, bind, wert, typ, ph, pflicht, extra) {
    var inp = typ === 'textarea'
      ? '<textarea id="' + id + '" data-bind="' + bind + '" rows="3" placeholder="' + esc(ph || '') + '"' + (extra || '') + '>' + esc(wert) + '</textarea>'
      : '<input id="' + id + '" type="' + (typ || 'text') + '" data-bind="' + bind + '" value="' + esc(wert) + '" placeholder="' + esc(ph || '') + '"' + (extra || '') + '>';
    return '<div class="af-field"><label for="' + id + '">' + esc(label) + (pflicht ? '' : ' <em>(freiwillig)</em>') + '</label>' + inp + '</div>';
  }
  function check(bind, wert, text, klein) {
    return '<label class="af-check"><input type="checkbox" data-bind="' + bind + '"' + (wert ? ' checked' : '') + '><span>' + text + (klein ? ' <small>' + esc(klein) + '</small>' : '') + '</span></label>';
  }

  /* ---------- Schritte rendern ---------- */
  var R = {};
  R.start = function () {
    var ab = function (arr) { return arr.length ? Math.min.apply(null, arr) : 0; };
    var kleinAb = ab((A.klein || []).reduce(function (a, g) { return a.concat(g.artikel.map(function (x) { return x.preis; })); }, []));
    var keksAb = ab((A.kekse || []).slice(0, 1).reduce(function (a, g) { return a.concat(g.artikel.map(function (x) { return x.preis; })); }, []));
    var h = kopf('Was darf ich für Sie backen?', 'Tippen Sie einfach an, was am besten passt.') + '<div class="af-grid af-grid-2">';
    h += karte('weg', 'klassiker', S.weg === 'klassiker', 'torte', 'Eine Torte aus meinem Sortiment', 'Fertige Sorten, fixe Preise. Sie wählen Sorte und Größe.', 'ab € 27,-');
    h += karte('weg', 'wunsch', S.weg === 'wunsch', 'wunsch', 'Ihre Wunschtorte', 'Für Geburtstag, Taufe, Hochzeit. Wir planen sie gemeinsam.', 'ab € 6,50 pro Portion');
    if (weihnachtenAn) h += karte('weg', 'kekse', S.weg === 'kekse', 'stern', 'Weihnachtsbäckerei', 'Kekse im Goldkarton oder in der Dose, Stollen, Lebkuchen.', 'ab ' + eur(keksAb));
    h += karte('weg', 'klein', S.weg === 'klein', 'gugelhupf', 'Etwas Kleines', 'Gugelhupf, Linzertorte, Bruchschokolade' + (weihnachtenAn ? '' : ', Teebäckerei') + '.', 'ab ' + eur(kleinAb));
    return h + '</div>';
  };
  R.sorte = function () {
    var h = kopf('Welche Torte darf es sein?', 'Tippen Sie auf Ihre Lieblingssorte. Jede Torte trägt meine Goldmedaille.') + '<div class="af-grid af-grid-3">';
    SORTEN.forEach(function (s) {
      var ab = s.preise[0] ? 'ab ' + eur(s.preise[0].p) : '';
      h += produkt('sorte', s.name, S.sorte === s.name, s.foto, s.typ === 'Moussetörtchen' ? 'mousse' : 'torte', s.kurz || s.name, '', ab, s.saison ? 'af-card-saison' : '', s.kurz ? 'Moussetörtchen' : '');
    });
    h += produkt('sorte', BERATUNG.name, S.sorte === BERATUNG.name, '', 'frage', 'Ich weiß es noch nicht', 'Ich berate Sie gerne.', '');
    return h + '</div>';
  };
  R.groesse = function () {
    var so = sorteNach(S.sorte) || BERATUNG;
    var h = kopf('Für wie viele Personen?', 'Ich rechne mit einer Portion pro Gast. Der Preis steht gleich dabei.') + '<div class="af-pills af-pills-grid">';
    so.preise.forEach(function (r) { h += pill('personen', String(r.n), String(S.personen) === String(r.n), r.n + ' Personen', eur(r.p)); });
    h += pill('personen', 'frei', S.personen === 'frei', 'Andere Größe', 'z. B. für 3 Personen') + '</div>';
    if (S.personen === 'frei') h += feld('afFrei', 'Wie viele Personen genau?', 'personenFrei', S.personenFrei, 'text', 'z. B. 3 Personen oder 50 Personen', true);
    h += '<div class="af-extra">' + check('aufschrift', S.aufschrift, 'Soll etwas auf der Torte stehen?', '+ € 7,50, handgeschrieben in Schokolade') +
      (S.aufschrift ? feld('afAufschrift', 'Was soll draufstehen?', 'aufschriftText', S.aufschriftText, 'text', 'z. B. Alles Gute, Maria!', true, ' maxlength="60"') : '') + '</div>';
    return h;
  };
  R.anlass = function () {
    var h = kopf('Wofür ist Ihre Torte?', 'Dann weiß ich, worauf es ankommt.') + '<div class="af-pills af-pills-grid">';
    (A.anlaesse || []).forEach(function (a) { h += pill('anlass', a, S.anlass === a, a, '', ANLASS_IC[a] || 'herz'); });
    return h + '</div>';
  };
  R.gaeste = function () {
    var h = kopf('Wie viele Gäste erwarten Sie?', 'Eine ungefähre Zahl reicht. Daneben sehen Sie, womit Sie ungefähr rechnen können.') + '<div class="af-pills af-pills-grid">';
    (A.gaeste || []).forEach(function (n) { h += pill('personen', String(n), String(S.personen) === String(n), n + ' Gäste', 'ab ca. ' + eur(Math.max(28, Math.round(n * 6.5)))); });
    h += pill('personen', 'mehr', S.personen === 'mehr', 'Mehr als 50', 'sprechen wir gemeinsam ab');
    h += pill('personen', 'offen', S.personen === 'offen', 'Weiß ich noch nicht', 'kein Problem');
    return h + '</div>';
  };
  R.aussehen = function () {
    var n = +S.personen || 0;
    var h = kopf('Wie soll Ihre Torte aussehen?', 'Wählen Sie die Grundform. Alles Weitere besprechen wir gerne persönlich.') + '<div class="af-grid af-grid-2 af-grid-tight">';
    (A.wunschStile || []).forEach(function (s) {
      var gesperrt = s.abPersonen && n && n < s.abPersonen;
      h += karte('stil', s.id, S.stil === s.id, STIL_IC[s.id], s.titel, s.text, 'ab ' + eur(s.abPreis), gesperrt ? 'af-dis' : '');
    });
    h += karte('stil', 'beratung', S.stil === 'beratung', 'frage', 'Weiß ich noch nicht', 'Beraten Sie mich gerne.', '');
    var dekorOffen = S.dekorOffen || Object.keys(S.dekor).some(function (k) { return S.dekor[k]; });
    h += '</div>';
    if (!dekorOffen) h += '<button type="button" class="af-more" data-act="dekorAuf">+ Dekor dazu wählen <em>(freiwillig, z. B. Schriftzug, Figur, Blumen)</em></button>';
    else h += '<h3 class="af-h3">Was darf dazukommen? <em>(freiwillig)</em></h3>';
    h += '<div class="af-checks"' + (dekorOffen ? '' : ' hidden') + '>';
    (A.wunschDekor || []).forEach(function (d) {
      h += '<label class="af-check"><input type="checkbox" data-dekor="' + esc(d.titel) + '"' + (S.dekor[d.titel] ? ' checked' : '') + '><span>' + esc(d.titel) +
        ' <small>' + (d.ab ? 'ab ' : '') + eur(d.preis) + (d.hinweis ? ' · ' + esc(d.hinweis) : '') + '</small></span></label>';
    });
    h += '</div>';
    h += feld('afIdee', 'Beschreiben Sie Ihre Idee', 'wunschText', S.wunschText, 'textarea', 'Farben, Thema, Schriftzug, zum Beispiel: rosa und weiß, Schriftzug „Paula“, kleine Blüten', false);
    h += '<div class="af-field"><label for="afFile">Haben Sie ein Beispielfoto? <em>(freiwillig)</em></label><div id="afFileSlot"></div><p class="af-hint">Ein Foto von Pinterest oder Instagram hilft mir sehr. Maximal 8 MB.</p></div>';
    return h;
  };
  R.geschmack = function () {
    var h = kopf('Welcher Geschmack innen?', 'Die Füllung darf ganz anders sein als das Aussehen.') + '<div class="af-pills af-pills-grid">';
    SORTEN.filter(function (s) { return s.typ === 'Torte'; }).forEach(function (s) { h += pill('geschmack', s.name, S.geschmack === s.name, s.name); });
    h += pill('geschmack', 'Überraschen Sie mich', S.geschmack === 'Überraschen Sie mich', 'Überraschen Sie mich') + '</div>';
    h += '<h3 class="af-h3">Gibt es etwas zu beachten? <em>(freiwillig)</em></h3><div class="af-checks">' +
      check('laktose', S.laktose, 'Laktosefrei', '+ € 0,50 pro Portion') +
      check('gluten', S.gluten, 'Ohne glutenhaltige Zutaten', '+ € 0,50 pro Portion, Spuren möglich') + '</div>' +
      feld('afAllerg', 'Allergien oder andere Wünsche', 'allergien', S.allergien, 'text', 'z. B. ohne Nüsse, vegan', false);
    return h;
  };
  R.artikel = function () {
    var kekse = S.weg === 'kekse';
    var h = kopf(kekse ? 'Was darf ich Ihnen backen?' : 'Was darf es sein?', 'Mit Plus und Minus stellen Sie die Stückzahl ein. Der Preis rechnet sich gleich mit.');
    artikelGruppen().forEach(function (g) {
      h += '<div class="af-gruppe"><span class="af-gruppe-sym' + (g.foto ? ' af-gruppe-foto' : '') + '">' + (g.foto ? '<img src="' + esc(g.foto) + '" alt="" loading="lazy">' : ic(gruppenIcon(g.gruppe))) + '</span>' +
        '<div class="af-gruppe-in"><h3 class="af-h3">' + esc(g.gruppe) + '</h3>' + (g.hinweis ? '<p class="af-hint">' + esc(g.hinweis) + '</p>' : '');
      g.artikel.forEach(function (a) {
        var q = S.menge[a.name] || 0;
        h += '<div class="af-row' + (q ? ' on' : '') + '"><div class="af-row-t">' + esc(a.name) + '<small>' + eur(a.preis) + '</small></div>' +
          '<div class="af-step"><button type="button" data-act="minus" data-val="' + esc(a.name) + '" aria-label="' + esc(a.name) + ' weniger"' + (q ? '' : ' disabled') + '>−</button>' +
          '<output aria-live="polite">' + q + '</output><button type="button" data-act="plus" data-val="' + esc(a.name) + '" aria-label="' + esc(a.name) + ' mehr">+</button></div></div>';
      });
      h += '</div></div>';
    });
    if (!kekse) h += feld('afKleinNotiz', 'Besondere Wünsche, z. B. welche Gugelhupf-Sorte', 'nachricht', S.nachricht, 'text', 'z. B. 1 × Marmor', false);
    return h;
  };
  R.kekssorten = function () {
    var h = kopf('Welche Kekse sollen hinein?', 'Die meisten nehmen die bunte Mischung.') + '<div class="af-grid af-grid-2 af-grid-tight">' +
      karte('smodus', 'mix', S.sortenModus === 'mix', 'kekse', 'Bunte Mischung', 'Aus allen ' + KEKSSORTEN.length + ' Sorten, am beliebtesten.', '') +
      karte('smodus', 'wahl', S.sortenModus === 'wahl', 'liste', 'Meine Lieblingssorten', 'Sie wählen selbst aus.', '') + '</div>';
    if (S.sortenModus === 'wahl') {
      h += '<div class="af-checks af-checks-2">';
      KEKSSORTEN.forEach(function (k) { h += '<label class="af-check"><input type="checkbox" data-keks="' + esc(k) + '"' + (S.kekssorten[k] ? ' checked' : '') + '><span>' + esc(k) + '</span></label>'; });
      h += '</div>';
    }
    return h;
  };
  R.termin = function () {
    var v = vorlauf();
    var h = kopf('Wann brauchen Sie es?', 'Für ' + (S.weg === 'wunsch' ? 'Wunschtorten plane ich am liebsten 2 Wochen' : 'meine Klassiker brauche ich ' + v + ' Tage') + ' Vorlauf.');
    h += '<div class="af-field"><label for="afDatum">Datum</label><input type="date" id="afDatum" data-bind="termin" value="' + esc(S.termin) + '" min="' + isoIn(1) + '"></div><div id="afDatumInfo">' + datumInfo() + '</div>';
    h += '<h3 class="af-h3">Abholen oder liefern lassen?</h3><div class="af-grid af-grid-2 af-grid-tight">' +
      karte('uebergabe', 'abholen', S.uebergabe === 'abholen', 'haus', 'Ich hole ab', D.site.strasse + ', 1100 Wien-Oberlaa. Kostenlos.', '') +
      karte('uebergabe', 'liefern', S.uebergabe === 'liefern', 'wagen', 'Bitte liefern', 'Bis 5 km € 10 · bis 10 km € 20 · bis 15 km € 25', '') + '</div>';
    if (S.uebergabe === 'abholen') {
      h += '<h3 class="af-h3">Um wie viel Uhr holen Sie ab?</h3><div class="af-pills">';
      (A.abholzeiten || []).forEach(function (z) { h += pill('zeit', z, S.zeit === z, z); });
      h += pill('zeit', 'anders', S.zeit === 'anders', 'Andere Uhrzeit') + '</div>';
      if (S.zeit === 'anders') h += feld('afZeitA', 'Welche Uhrzeit passt Ihnen?', 'zeitAnders', S.zeitAnders, 'text', 'z. B. 13 Uhr', true);
    }
    if (S.uebergabe === 'liefern') {
      h += feld('afAdr', 'Wohin darf ich liefern?', 'adresse', S.adresse, 'textarea', 'Straße, Hausnummer, PLZ, Ort, bei einer Location gerne auch den Namen', true, ' autocomplete="street-address"');
      h += feld('afLz', 'Wunschzeit für die Lieferung', 'lieferzeit', S.lieferzeit, 'text', 'z. B. bis 14 Uhr', false);
    }
    return h;
  };
  function datumInfo() {
    if (!S.termin) return '';
    var t = tageBis(S.termin), v = vorlauf();
    if (t < 1) return '<p class="af-info af-warn">Dieses Datum liegt in der Vergangenheit oder ist heute. Für heute rufen Sie mich bitte an: <a href="tel:' + esc(D.site.telefonLink) + '">' + esc(D.site.telefon) + '</a></p>';
    var s = '<strong>' + esc(datumLang(S.termin)) + '</strong>, in ' + t + (t === 1 ? ' Tag' : ' Tagen');
    if (t < v) return '<p class="af-info af-warn">' + s + '. Das ist knapp. Schicken Sie mir die Anfrage gerne trotzdem, oft kann ich Ihren Wunsch noch erfüllen.</p>';
    return '<p class="af-info af-ok">' + s + '. Das passt gut.</p>';
  }
  R.kontakt = function () {
    return kopf('Wie erreiche ich Sie?', 'Ich melde mich spätestens am nächsten Werktag mit Preis und Bestätigung.') +
      feld('afName', 'Ihr Name', 'name', S.name, 'text', 'Vor- und Nachname', true, ' autocomplete="name"') +
      '<div class="af-2col">' + feld('afMail', 'E-Mail', 'mail', S.mail, 'email', 'name@beispiel.at', true, ' autocomplete="email" inputmode="email"') +
      feld('afTel', 'Telefon', 'tel', S.tel, 'tel', '0660 123 45 67', false, ' autocomplete="tel" inputmode="tel"') + '</div>' +
      '<p class="af-hint">Die Telefonnummer hilft, falls ich eine kurze Rückfrage habe.</p>' +
      (S.weg !== 'klein' ? feld('afMsg', 'Möchten Sie mir noch etwas sagen?', 'nachricht', S.nachricht, 'textarea', '', false) : '');
  };
  R.pruefen = function () {
    var z = auswahlZeilen(), p = preisText(), st = schritte();
    var h = kopf('Passt alles so?', 'Sie können jeden Punkt noch ändern.') + '<div class="af-review">';
    h += '<div class="af-rv-row"><span>Was</span><b>' + esc(WEGNAME[S.weg]) + '</b><button type="button" class="af-edit" data-act="goto" data-val="0">Ändern</button></div>';
    z.forEach(function (r) {
      var ziel = { 'Sorte': 'sorte', 'Größe': 'groesse', 'Aufschrift': 'groesse', 'Anlass': 'anlass', 'Gäste': 'gaeste', 'Ausführung': 'aussehen', 'Dekor': 'aussehen', 'Ihre Idee': 'aussehen', 'Beispielfoto': 'aussehen', 'Geschmack': 'geschmack', 'Besonderheiten': 'geschmack', 'Sorten': 'kekssorten', 'Termin': 'termin', 'Übergabe': 'termin' }[r[0]] || 'artikel';
      var i = st.indexOf(ziel);
      h += '<div class="af-rv-row"><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b>' + (i > -1 ? '<button type="button" class="af-edit" data-act="goto" data-val="' + i + '">Ändern</button>' : '') + '</div>';
    });
    if (S.uebergabe === 'liefern' && S.adresse) h += '<div class="af-rv-row"><span>Adresse</span><b>' + esc(S.adresse) + '</b><button type="button" class="af-edit" data-act="goto" data-val="' + st.indexOf('termin') + '">Ändern</button></div>';
    h += '<div class="af-rv-row"><span>Kontakt</span><b>' + esc([S.name, S.mail, S.tel].filter(Boolean).join(' · ')) + '</b><button type="button" class="af-edit" data-act="goto" data-val="' + st.indexOf('kontakt') + '">Ändern</button></div>';
    if (p) h += '<div class="af-rv-preis"><span>Richtpreis' + (S.uebergabe === 'liefern' ? ', zzgl. Lieferung' : '') + '</span><strong>' + preisHtml() + '</strong></div>';
    h += '</div><div class="af-trust"><p><strong>So geht es weiter:</strong> Ich lese Ihre Anfrage persönlich und melde mich spätestens am nächsten Werktag mit dem genauen Preis. Verbindlich wird es erst, wenn ich Ihnen den Termin bestätige.</p></div>';
    h += '<label class="af-check af-dsgvo"><input type="checkbox" data-bind="dsgvo"' + (S.dsgvo ? ' checked' : '') + '><span>Ich bin einverstanden, dass meine Angaben zur Bearbeitung meiner Anfrage gespeichert werden. Details in der <a href="/datenschutz/" target="_blank">Datenschutzerklärung</a>.</span></label>';
    return h;
  };
  R.x = function () { return ''; };

  /* ---------- Prüfen, ob es weitergehen darf ---------- */
  function pruefe(step) {
    switch (step) {
      case 'start': return S.weg ? '' : 'Bitte wählen Sie aus, was ich für Sie backen darf.';
      case 'sorte': return S.sorte ? '' : 'Bitte tippen Sie eine Sorte an.';
      case 'groesse':
        if (!S.personen) return 'Bitte wählen Sie die Größe.';
        if (S.personen === 'frei' && !S.personenFrei.trim()) return 'Schreiben Sie mir kurz, für wie viele Personen.';
        return '';
      case 'anlass': return S.anlass ? '' : 'Bitte wählen Sie den Anlass.';
      case 'gaeste': return S.personen ? '' : 'Bitte wählen Sie ungefähr die Zahl der Gäste.';
      case 'aussehen':
        if (!S.stil) return 'Bitte wählen Sie eine Grundform, oder „Weiß ich noch nicht“.';
        if (fileInput.files[0] && fileInput.files[0].size > 8e6) return 'Das Foto ist größer als 8 MB. Bitte wählen Sie ein kleineres.';
        return '';
      case 'geschmack': return S.geschmack ? '' : 'Bitte wählen Sie einen Geschmack, oder „Überraschen Sie mich“.';
      case 'artikel': return preis().summe ? '' : 'Bitte wählen Sie mit dem Plus mindestens einen Artikel.';
      case 'kekssorten':
        if (!S.sortenModus) return 'Bitte wählen Sie Mischung oder Lieblingssorten.';
        if (S.sortenModus === 'wahl' && !Object.keys(S.kekssorten).some(function (k) { return S.kekssorten[k]; })) return 'Bitte haken Sie mindestens eine Sorte an.';
        return '';
      case 'termin':
        if (!S.termin) return 'Bitte wählen Sie ein Datum.';
        if (tageBis(S.termin) < 1) return 'Bitte wählen Sie ein Datum ab morgen.';
        if (!S.uebergabe) return 'Bitte wählen Sie: abholen oder liefern.';
        if (S.uebergabe === 'abholen' && !S.zeit) return 'Bitte wählen Sie eine Abholzeit.';
        if (S.uebergabe === 'abholen' && S.zeit === 'anders' && !S.zeitAnders.trim()) return 'Bitte schreiben Sie mir Ihre Wunsch-Uhrzeit.';
        if (S.uebergabe === 'liefern' && !S.adresse.trim()) return 'Bitte geben Sie die Lieferadresse an.';
        return '';
      case 'kontakt':
        if (!S.name.trim()) return 'Bitte geben Sie Ihren Namen an.';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(S.mail.trim())) return 'Bitte prüfen Sie Ihre E-Mail-Adresse, dorthin schicke ich Ihnen den Preis.';
        return '';
      case 'pruefen': return S.dsgvo ? '' : 'Bitte bestätigen Sie noch den Haken zum Datenschutz.';
    }
    return '';
  }

  /* ---------- Anzeige ---------- */
  function render(fokus) {
    if (fileInput.parentNode !== fileHome) fileHome.appendChild(fileInput);
    var st = schritte(), step = st[idx];
    stage.innerHTML = '<div class="af-panel">' + R[step]() + '</div>' + (fehlerText ? '<p class="af-err" role="alert">' + esc(fehlerText) + '</p>' : '');
    var slot = document.getElementById('afFileSlot'); if (slot) slot.appendChild(fileInput);
    var gesamt = st.length - 1;
    document.getElementById('afBar').style.width = Math.round((idx / gesamt) * 100) + '%';
    document.getElementById('afStepTxt').textContent = idx === 0 ? 'Los geht es' : 'Schritt ' + idx + ' von ' + gesamt + ' · ' + TITEL[step];
    btnBack.style.visibility = idx === 0 ? 'hidden' : 'visible';
    btnNext.textContent = step === 'pruefen' ? 'Anfrage absenden' : 'Weiter';
    btnNext.classList.toggle('af-send', step === 'pruefen');
    navPreis.classList.toggle('af-hide-m', step === 'pruefen');
    seite(); speichern();
    if (fokus) { var hd = stage.querySelector('.af-h'); var top = form.getBoundingClientRect().top + window.pageYOffset - 90; window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); if (hd) hd.focus({ preventScroll: true }); }
  }
  function geh(i, push) {
    idx = Math.max(0, Math.min(i, schritte().length - 1)); fehlerText = '';
    if (push !== false) try { history.pushState({ af: idx }, '', '#' + schritte()[idx]); tiefe++; } catch (e) { }
    render(true);
  }
  function weiter() {
    var st = schritte(), f = pruefe(st[idx]);
    if (f) { fehlerText = f; render(false); var e = stage.querySelector('.af-err'); if (e) e.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (st[idx] === 'pruefen') return absenden();
    geh(idx + 1);
  }
  function autoWeiter() { setTimeout(function () { if (!pruefe(aktuell())) weiter(); }, 260); }

  /* ---------- Eingaben ---------- */
  stage.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-act]'); if (!b || b.classList.contains('af-dis')) return;
    var act = b.dataset.act, val = b.dataset.val; fehlerText = '';
    switch (act) {
      case 'weg':
        if (S.weg !== val) { var alt = S; S = leer(); ['termin', 'uebergabe', 'zeit', 'zeitAnders', 'adresse', 'lieferzeit', 'name', 'mail', 'tel', 'dsgvo'].forEach(function (k) { S[k] = alt[k]; }); S.weg = val; }
        render(false); return autoWeiter();
      case 'sorte':
        if (S.sorte !== val) { S.personen = ''; }
        S.sorte = val; render(false); return autoWeiter();
      case 'personen': S.personen = val; render(false); if (S.weg === 'wunsch') autoWeiter(); else if (val === 'frei') { var f = document.getElementById('afFrei'); if (f) f.focus(); } return;
      case 'anlass': S.anlass = val; render(false); return autoWeiter();
      case 'stil': S.stil = val; render(false); return;
      case 'geschmack': S.geschmack = val; render(false); return;
      case 'smodus': S.sortenModus = val; render(false); if (val === 'mix') autoWeiter(); return;
      case 'uebergabe': S.uebergabe = val; if (val === 'liefern') S.zeit = ''; render(false); return;
      case 'zeit': S.zeit = val; render(false); if (val === 'anders') { var z = document.getElementById('afZeitA'); if (z) z.focus(); } return;
      case 'plus': S.menge[val] = (S.menge[val] || 0) + 1; render(false); return;
      case 'minus': S.menge[val] = Math.max(0, (S.menge[val] || 0) - 1); render(false); return;
      case 'goto': geh(+val); return;
      case 'dekorAuf': S.dekorOffen = true; render(false); return;
    }
  });
  function fehlerWeg() { if (fehlerText) { fehlerText = ''; var e = stage.querySelector('.af-err'); if (e) e.remove(); } }
  stage.addEventListener('input', function (ev) {
    var t = ev.target; fehlerWeg();
    if (t.dataset.bind) {
      S[t.dataset.bind] = t.type === 'checkbox' ? t.checked : t.value;
      if (t.dataset.bind === 'termin') { var inf = document.getElementById('afDatumInfo'); if (inf) inf.innerHTML = datumInfo(); }
      if (t.type === 'checkbox') { render(false); return; }
      seite(); speichern(); return;
    }
    if (t.dataset.dekor) { S.dekor[t.dataset.dekor] = t.checked; seite(); speichern(); }
    if (t.dataset.keks) { S.kekssorten[t.dataset.keks] = t.checked; seite(); speichern(); }
  });
  stage.addEventListener('change', function (ev) {
    if (ev.target === fileInput) { seite(); return; }
    if (ev.target.dataset.bind === 'termin') { S.termin = ev.target.value; var inf = document.getElementById('afDatumInfo'); if (inf) inf.innerHTML = datumInfo(); seite(); speichern(); }
  });
  stage.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && ev.target.tagName === 'INPUT' && ev.target.type !== 'checkbox') { ev.preventDefault(); weiter(); }
  });
  btnNext.addEventListener('click', weiter);
  btnBack.addEventListener('click', function () { if (idx <= 0) return; if (tiefe > 0) { history.back(); } else { geh(idx - 1, false); try { history.replaceState({ af: idx }, '', '#' + schritte()[idx]); } catch (e) { } } });
  window.addEventListener('popstate', function (e) {
    var i = e.state && typeof e.state.af === 'number' ? e.state.af : 0; tiefe = Math.max(0, tiefe - 1);
    idx = Math.min(i, schritte().length - 1); fehlerText = ''; render(true);
  });

  /* ---------- Absenden ---------- */
  function absenden() {
    var z = auswahlZeilen(), p = preisText();
    var set = function (id, v) { document.getElementById(id).value = v || ''; };
    set('hBestellart', WEGNAME[S.weg]);
    set('hAuswahl', z.filter(function (r) { return ['Termin', 'Übergabe'].indexOf(r[0]) < 0; }).map(function (r) { return r[0] + ': ' + r[1]; }).join('\n'));
    set('hAnlass', S.anlass);
    set('hPersonen', S.personen === 'frei' ? S.personenFrei : S.personen);
    set('hTermin', datumLang(S.termin));
    set('hUebergabe', S.uebergabe === 'liefern' ? 'Lieferung' : 'Abholung');
    set('hZeit', S.uebergabe === 'abholen' ? (S.zeit === 'anders' ? S.zeitAnders : S.zeit) : S.lieferzeit);
    set('hAdresse', S.uebergabe === 'liefern' ? S.adresse : '');
    set('hPreis', p ? p + ' (Richtpreis' + (S.uebergabe === 'liefern' ? ', zzgl. Lieferung' : '') + ')' : '');
    set('hName', S.name.trim()); set('hMail', S.mail.trim()); set('hTel', S.tel.trim()); set('hNachricht', S.nachricht);
    set('hZusammenfassung', ['Was: ' + WEGNAME[S.weg]].concat(z.map(function (r) { return r[0] + ': ' + r[1]; })).concat(p ? ['Richtpreis: ' + p] : []).join('\n'));
    var d = S.termin ? S.termin.split('-').reverse().join('.') : '';
    set('fsubject', 'Anfrage ' + WEGNAME[S.weg] + (S.anlass ? ' · ' + S.anlass : '') + (d ? ' · ' + d : '') + ' · ' + S.name.trim());
    if (fileInput.parentNode !== fileHome) fileHome.appendChild(fileInput);
    btnNext.disabled = true; btnNext.textContent = 'Wird gesendet …';
    try { sessionStorage.removeItem(KEY); } catch (e) { }
    HTMLFormElement.prototype.submit.call(form);
  }

  /* ---------- Start ---------- */
  laden();
  var q = new URLSearchParams(location.search);
  if (q.get('torte') && sorteNach(q.get('torte'))) { S = Object.assign(leer(), { weg: 'klassiker', sorte: q.get('torte') }); idx = 2; }
  else if (q.get('weg') && WEGNAME[q.get('weg')] && (q.get('weg') !== 'kekse' || weihnachtenAn)) { S = Object.assign(leer(), { weg: q.get('weg') }); idx = 1; }
  if (idx >= schritte().length) idx = 0;
  try { history.replaceState({ af: idx }, '', location.pathname + location.search + (idx ? '#' + schritte()[idx] : '')); } catch (e) { }
  render(false);
})();
