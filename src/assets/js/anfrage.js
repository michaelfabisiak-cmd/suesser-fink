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
  (SO.moussetoertchen || []).forEach(function (m) { SORTEN.push({ name: 'Moussetörtchen ' + m.name, typ: 'Moussetörtchen', foto: m.foto, text: m.text, saison: m.saison, preise: groessenAus(m.groessen, mousseTabelle) }); });
  SORTEN.sort(function (a, b) { return (b.foto ? 1 : 0) - (a.foto ? 1 : 0); });
  var BERATUNG = { name: 'Sorte noch offen, bitte beraten', typ: 'Torte', preise: tortenTabelle, beratung: true };
  function sorteNach(name) { for (var i = 0; i < SORTEN.length; i++) if (SORTEN[i].name === name) return SORTEN[i]; return name === BERATUNG.name ? BERATUNG : null; }
  var weihnachtenAn = !!(SO.weihnachten && SO.weihnachten.an);
  var KEKSSORTEN = (SO.weihnachten && SO.weihnachten.sorten) || [];
  var FOTO = {
    klassiker: (SO.torten || []).filter(function (t) { return t.foto; })[0],
    wunsch: '/assets/img/torten/tauftorte.jpg',
    kekse: SO.weihnachten ? SO.weihnachten.foto : '',
    klein: '/assets/img/torten/gugelhupf-quartett.jpg'
  };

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
  function preisText() { var p = preis(); if (p.summe != null) return (p.ab ? 'ab ca. ' : '') + eur(p.summe); return p.text; }

  /* ---------- Zusammenfassung ---------- */
  function auswahlZeilen() {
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
      artikelGruppen().forEach(function (g) { g.artikel.forEach(function (a) { var q = S.menge[a.name] || 0; if (q) z.push(['Artikel', q + ' × ' + a.name + ' (' + eur(q * a.preis) + ')']); }); });
      if (S.weg === 'kekse' && hatKekse() && S.sortenModus) {
        var ks = Object.keys(S.kekssorten).filter(function (k) { return S.kekssorten[k]; });
        z.push(['Sorten', S.sortenModus === 'mix' ? 'bunte Mischung' : (ks.join(', ') || 'selbst gewählt')]);
      }
    }
    if (S.termin) z.push(['Termin', datumLang(S.termin)]);
    if (S.uebergabe === 'abholen') z.push(['Übergabe', 'Abholung ' + (S.zeit === 'anders' ? (S.zeitAnders || 'andere Zeit') : S.zeit)]);
    if (S.uebergabe === 'liefern') z.push(['Übergabe', 'Lieferung' + (S.lieferzeit ? ', ' + S.lieferzeit : '')]);
    return z;
  }
  var WEGNAME = { klassiker: 'Torte aus dem Sortiment', wunsch: 'Wunschtorte', kekse: 'Weihnachtsbäckerei', klein: 'Etwas Kleines' };

  function seite() {
    var z = auswahlZeilen(), p = preisText();
    var h = '<div class="af-side-in"><div class="af-side-t">Ihre Anfrage</div>';
    if (!S.weg) h += '<p class="af-side-leer">Hier sehen Sie gleich Ihre Auswahl und den Preis.</p>';
    else {
      h += '<div class="af-side-weg">' + esc(WEGNAME[S.weg]) + '</div><dl>';
      z.forEach(function (r) { h += '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; });
      h += '</dl>';
      if (p) h += '<div class="af-side-preis"><span>Richtpreis</span><strong>' + esc(p) + '</strong></div>';
      if (S.uebergabe === 'liefern') h += '<p class="af-side-klein">zzgl. Lieferung ab € 10</p>';
    }
    h += '<p class="af-side-klein">Noch unverbindlich. Den Preis bestätige ich Ihnen persönlich.</p></div>';
    side.innerHTML = h;
    navPreis.innerHTML = p ? '<span>Richtpreis</span><strong>' + esc(p) + '</strong>' : '';
  }

  /* ---------- Bausteine ---------- */
  function kopf(titel, sub) { return '<h2 class="af-h" tabindex="-1">' + esc(titel) + '</h2>' + (sub ? '<p class="af-sub">' + sub + '</p>' : ''); }
  function bild(src, alt) { return src ? '<img src="' + esc(src) + '" alt="' + esc(alt || '') + '" loading="lazy">' : '<span class="af-marke"><img src="/assets/img/logo-suesser-fink.png" alt=""></span>'; }
  function karte(act, wert, gewaehlt, fotoSrc, titel, text, preisZ, extraCls) {
    return '<button type="button" class="af-card' + (extraCls ? ' ' + extraCls : '') + (gewaehlt ? ' sel' : '') + '" data-act="' + act + '" data-val="' + esc(wert) + '" aria-pressed="' + (gewaehlt ? 'true' : 'false') + '">' +
      (fotoSrc !== false ? '<span class="af-card-img">' + bild(fotoSrc, '') + '</span>' : '') +
      '<span class="af-card-body"><span class="af-card-t">' + esc(titel) + '</span>' + (text ? '<span class="af-card-x">' + esc(text) + '</span>' : '') +
      (preisZ ? '<span class="af-card-p">' + esc(preisZ) + '</span>' : '') + '</span><span class="af-tick" aria-hidden="true"></span></button>';
  }
  function pill(act, wert, gewaehlt, titel, klein) {
    return '<button type="button" class="af-pill' + (gewaehlt ? ' sel' : '') + '" data-act="' + act + '" data-val="' + esc(wert) + '" aria-pressed="' + (gewaehlt ? 'true' : 'false') + '"><span>' + esc(titel) + '</span>' + (klein ? '<small>' + esc(klein) + '</small>' : '') + '</button>';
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
    h += karte('weg', 'klassiker', S.weg === 'klassiker', FOTO.klassiker ? FOTO.klassiker.foto : '', 'Eine Torte aus meinem Sortiment', 'Fertige Sorten, fixe Preise. Sie wählen Sorte und Größe.', 'ab € 27,-');
    h += karte('weg', 'wunsch', S.weg === 'wunsch', FOTO.wunsch, 'Ihre Wunschtorte', 'Für Geburtstag, Taufe, Hochzeit. Wir planen sie gemeinsam.', 'ab € 6,50 pro Portion');
    if (weihnachtenAn) h += karte('weg', 'kekse', S.weg === 'kekse', FOTO.kekse, 'Weihnachtsbäckerei', 'Kekse im Goldkarton oder in der Dose, Stollen, Lebkuchen.', 'ab ' + eur(keksAb), 'af-card-saison');
    h += karte('weg', 'klein', S.weg === 'klein', FOTO.klein, 'Etwas Kleines', 'Gugelhupf, Linzertorte, Bruchschokolade' + (weihnachtenAn ? '' : ', Teebäckerei') + '.', 'ab ' + eur(kleinAb));
    return h + '</div>';
  };
  R.sorte = function () {
    var h = kopf('Welche Torte darf es sein?', 'Tippen Sie auf Ihre Lieblingssorte. Alle Torten tragen meine Goldmedaille.') + '<div class="af-grid af-grid-3">';
    SORTEN.forEach(function (s) {
      var ab = s.preise[0] ? 'ab ' + eur(s.preise[0].p) : '';
      h += karte('sorte', s.name, S.sorte === s.name, s.foto || '', s.name, s.saison ? 'Wintersorte' : '', ab, 'af-card-s');
    });
    h += karte('sorte', BERATUNG.name, S.sorte === BERATUNG.name, false, 'Ich weiß es noch nicht', 'Beraten Sie mich gerne.', '', 'af-card-s af-card-text');
    return h + '</div>';
  };
  R.groesse = function () {
    var so = sorteNach(S.sorte) || BERATUNG;
    var h = kopf('Für wie viele Personen?', 'Ich rechne mit einer Portion pro Gast. Der Preis steht gleich dabei.') + '<div class="af-pills af-pills-grid">';
    so.preise.forEach(function (r) { h += pill('personen', String(r.n), String(S.personen) === String(r.n), r.n + ' Personen', eur(r.p)); });
    h += pill('personen', 'frei', S.personen === 'frei', 'Andere Größe', 'z. B. für 3 Personen') + '</div>';
    if (S.personen === 'frei') h += feld('afFrei', 'Für wie viele Personen?', 'personenFrei', S.personenFrei, 'text', 'z. B. 3 Personen oder 50 Personen', true);
    h += '<div class="af-extra">' + check('aufschrift', S.aufschrift, 'Soll etwas auf der Torte stehen?', '+ € 7,50, handgeschrieben in Schokolade') +
      (S.aufschrift ? feld('afAufschrift', 'Was soll draufstehen?', 'aufschriftText', S.aufschriftText, 'text', 'z. B. Alles Gute, Maria!', true, ' maxlength="60"') : '') + '</div>';
    return h;
  };
  R.anlass = function () {
    var h = kopf('Wofür ist Ihre Torte?', 'Dann weiß ich, worauf es ankommt.') + '<div class="af-pills af-pills-grid">';
    (A.anlaesse || []).forEach(function (a) { h += pill('anlass', a, S.anlass === a, a); });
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
      h += karte('stil', s.id, S.stil === s.id, false, s.titel, s.text + (gesperrt ? ' Erst ab ' + s.abPersonen + ' Personen.' : ''), 'ab ' + eur(s.abPreis), 'af-card-text' + (gesperrt ? ' af-dis' : ''));
    });
    h += karte('stil', 'beratung', S.stil === 'beratung', false, 'Weiß ich noch nicht', 'Beraten Sie mich gerne.', '', 'af-card-text');
    h += '</div><h3 class="af-h3">Was darf dazukommen? <em>(freiwillig)</em></h3><div class="af-checks">';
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
      h += '<div class="af-gruppe">' + (g.foto ? '<img class="af-gruppe-img" src="' + esc(g.foto) + '" alt="" loading="lazy">' : '') +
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
      karte('smodus', 'mix', S.sortenModus === 'mix', false, 'Bunte Mischung', 'Aus allen ' + KEKSSORTEN.length + ' Sorten, am beliebtesten.', '', 'af-card-text') +
      karte('smodus', 'wahl', S.sortenModus === 'wahl', false, 'Meine Lieblingssorten', 'Sie wählen selbst aus.', '', 'af-card-text') + '</div>';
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
      karte('uebergabe', 'abholen', S.uebergabe === 'abholen', false, 'Ich hole ab', D.site.strasse + ', 1100 Wien-Oberlaa. Kostenlos.', '', 'af-card-text') +
      karte('uebergabe', 'liefern', S.uebergabe === 'liefern', false, 'Bitte liefern', 'Bis 5 km € 10 · bis 10 km € 20 · bis 15 km € 25', '', 'af-card-text') + '</div>';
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
    if (p) h += '<div class="af-rv-preis"><span>Richtpreis' + (S.uebergabe === 'liefern' ? ', zzgl. Lieferung' : '') + '</span><strong>' + esc(p) + '</strong></div>';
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
    }
  });
  stage.addEventListener('input', function (ev) {
    var t = ev.target;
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
