/* Süßer Fink · Anfrage-Strecke mit Anfragekorb
   Ablauf: etwas auswählen (Torte, Wunschtorte, Weihnachtsbäckerei, Kleines) → in die Anfrage legen →
   Übersicht „Deine Anfrage“ mit „+ Noch etwas dazu“ → Termin → Kontakt → Prüfen und senden.
   Der Korb (window.SFKorb aus korb.js) ist derselbe wie im Sortiment.
   Inhalte kommen aus _data/sortiment.json und _data/anfrage.json (window.AF_DATA). */
(function () {
  'use strict';
  var D = window.AF_DATA, K = window.SFKorb; if (!D || !K) return;
  var form = document.getElementById('anfrageForm');
  var stage = document.getElementById('afStage');
  var side = document.getElementById('afSide');
  var btnNext = document.getElementById('afNext');
  var btnBack = document.getElementById('afBack');
  var navPreis = document.getElementById('afNavPreis');
  var fileInput = document.getElementById('afFile');
  var fileHome = document.getElementById('afFileHome');
  var A = D.anfrage, SO = D.sortiment;
  var KEY = 'sf-anfrage-v3';
  var esc = K.esc, eur = K.eur, num = K.num;

  /* ---------- Hilfen ---------- */
  function wochentag(d) { return ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'][d.getDay()]; }
  function datumLang(iso) { if (!iso) return ''; var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); return wochentag(d) + ', ' + (+p[2]) + '. ' + ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'][+p[1] - 1] + ' ' + p[0]; }
  function tageBis(iso) { var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]), h = new Date(); h.setHours(0, 0, 0, 0); return Math.round((d - h) / 864e5); }
  function isoIn(t) { var d = new Date(); d.setDate(d.getDate() + t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  /* Weihnachtsbäckerei gibt es bis 31. Dezember (danach ist eine Woche zu). Ab Juli zählt der 31. Dezember dieses Jahres, davor der des Vorjahres. */
  function saisonEndeIso() { var h = new Date(), j = h.getMonth() >= 6 ? h.getFullYear() : h.getFullYear() - 1; return j + '-12-31'; }
  function hatWeihnachtsware() { return alleItems().some(function (x) { return x.gruppe === 'kekse'; }); }
  function nachSaison(iso) { return !!iso && hatWeihnachtsware() && iso > saisonEndeIso(); }
  function jahrVon(iso) { return +String(iso).slice(0, 4); }
  /* Ausgebuchte oder gesperrte Tage: kommen aus Anjutas Script (nur Daten, keine Namen). Klappt das Laden nicht, geht alles wie bisher. */
  var TAGE = null;
  /* Feste Sperren aus anfrage.json (z. B. Bestellschluss Silvester, Urlaub). „ab“ = gilt erst ab diesem Zeitpunkt. */
  function sperre(iso) { return iso ? (A.sperren || []).filter(function (s) { return iso >= s.von && iso <= s.bis && (!s.ab || new Date() >= new Date(s.ab)); })[0] || null : null; }
  function ausgebucht(iso) { return !!sperre(iso) || !!(TAGE && iso && (TAGE.gesperrt.indexOf(iso) >= 0 || TAGE.voll.indexOf(iso) >= 0)); }
  function freieTage(iso, n) {
    var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]), out = [];
    for (var k = 1; k <= 28 && out.length < n; k++) {
      var i = k % 2 ? (k + 1) / 2 : -k / 2;   /* nächstgelegene zuerst: +1, -1, +2, -2 … */
      var x = new Date(d); x.setDate(d.getDate() + i);
      var xi = x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
      if (tageBis(xi) >= 1 && !ausgebucht(xi) && !nachSaison(xi)) out.push(xi);
    }
    return out.sort();
  }
  (function tageLaden() {
    var CFG = window.SF_SCRIPT || {}; if (!CFG.url || !CFG.key || !window.fetch) return;
    fetch(CFG.url + '?key=' + encodeURIComponent(CFG.key) + '&was=tage', { redirect: 'follow' }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) return;
      TAGE = { gesperrt: j.gesperrt || [], voll: j.voll || [] };
      var inf = document.getElementById('afDatumInfo'); if (inf) inf.innerHTML = datumInfo();
    }).catch(function () { });
  })();

  /* ---------- Daten aufbereiten ---------- */
  var tortenTabelle = (SO.tortenPreise || []).map(function (p) { return { n: num(p.groesse), p: num(p.preis) }; });
  var mousseTabelle = (SO.moussePreise || []).map(function (p) { return { n: num(p.groesse), p: num(p.preis) }; });
  function groessenAus(text, tabelle) {
    if (!text || !/\d/.test(String(text))) return tabelle.slice(); /* nichts angegeben: alle Größen */
    var t = String(text).split(',')[0];
    if (/bis/.test(t)) { var z = (t.match(/\d+/g) || []).map(Number); return tabelle.filter(function (r) { return r.n >= z[0] && r.n <= z[1]; }); }
    var zahlen = (String(text).match(/\d+/g) || []).map(Number);
    return tabelle.filter(function (r) { return zahlen.indexOf(r.n) > -1; });
  }
  var SORTEN = [];
  function aktiv(x) { return x && !x.aus && x.name; }
  (SO.torten || []).filter(aktiv).forEach(function (t) { SORTEN.push({ name: t.name, typ: 'Torte', foto: t.foto, text: t.text, preise: groessenAus(t.groessen, tortenTabelle) }); });
  (SO.moussetoertchen || []).filter(aktiv).filter(function (m) { return !m.saison || (SO.weihnachten && SO.weihnachten.an); }).forEach(function (m) { SORTEN.push({ name: 'Moussetörtchen ' + m.name, kurz: m.name, typ: 'Moussetörtchen', foto: m.foto, text: m.text, saison: m.saison, preise: groessenAus(m.groessen, mousseTabelle) }); });
  var BERATUNG = { name: 'Sorte noch offen, bitte beraten', typ: 'Torte', preise: tortenTabelle, beratung: true };
  function sorteNach(name) { for (var i = 0; i < SORTEN.length; i++) if (SORTEN[i].name === name) return SORTEN[i]; return name === BERATUNG.name ? BERATUNG : null; }
  var weihnachtenAn = !!(SO.weihnachten && SO.weihnachten.an);
  /* kekseAn: false = Kekse aus, Stollen und Lebkuchen bleiben */
  var kekseAn = weihnachtenAn && SO.weihnachten.kekseAn !== false;
  var KEKSDATEN = kekseAn ? {
    kekse: (SO.weihnachten.kekse || []).filter(aktiv), packungen: SO.weihnachten.packungen || []
  } : null;
  /* „Etwas Kleines“ kommt direkt aus dem Sortiment (eine einzige Stelle zum Pflegen).
     Dazu kommen nur Gruppen aus anfrage.json, die es im Sortiment nicht gibt (z. B. Teebäckerei außerhalb der Saison). */
  function kleinAusSortiment() {
    return (SO.klein || []).filter(aktiv).map(function (k) {
      if (k.varianten && k.varianten.length) {
        return { gruppe: k.name, foto: k.foto, hinweis: k.varianten[0].menge ? k.varianten[0].menge + ' je Sorte' : '',
          artikel: k.varianten.filter(aktiv).map(function (v) { return { name: v.name, preis: num(v.preis), foto: v.foto }; }) };
      }
      var g = { gruppe: k.name, foto: k.foto, artikel: (k.preise || []).filter(function (q) { return q.preis; }).map(function (q) {
        var n = k.name + (q.groesse && (k.preise.length > 1 || q.groesse !== k.name) ? ' ' + q.groesse : '') + (q.zusatz ? ' (' + q.zusatz + ')' : '');
        return { name: n, preis: num(q.preis) };
      }) };
      if (k.sorten && k.sorten.length) {
        g.sortenwahl = k.sorten.filter(aktiv).map(function (x) { return x.name.replace(new RegExp('-?' + k.name + '$', 'i'), '').trim() || x.name; });
        g.hinweis = g.sortenwahl.join(', ') + '. Bei Mini einzeln und Groß wählst du die Sorte gleich darunter, das Mini-Quartett hat alle vier.';
      }
      return g;
    }).filter(function (g) { return g.artikel.length; });
  }
  function kleinGruppen() {
    var aus = kleinAusSortiment(), namen = aus.map(function (g) { return g.gruppe.toLowerCase(); });
    var extra = (A.klein || []).filter(function (g) { return !g.aus && !(g.nurOhneWeihnachten && weihnachtenAn) && namen.indexOf(String(g.gruppe).toLowerCase()) < 0; });
    return aus.concat(extra);
  }
  /* „Dazu aus der Backstube“ (Stollen, Lebkuchen …) kommt direkt aus der Weihnachtsbäckerei im Sortiment */
  var BACKSTUBE = null;
  if (weihnachtenAn) {
    var dz = (SO.weihnachten.dazu || []).filter(aktiv);
    BACKSTUBE = { gruppe: kekseAn ? SO.weihnachten.dazuTitel || 'Dazu aus der Backstube' : 'Frisch aus der Backstube', foto: dz[0] && dz[0].foto,
      artikel: dz.reduce(function (a, d) { return a.concat((d.preise || []).map(function (q) { return { name: d.name + (q.menge ? ' ' + q.menge : ''), preis: num(q.preis) }; })); }, []) };
    if (!BACKSTUBE.artikel.length) BACKSTUBE = null;
  }

  /* ---------- Zustand ----------
     S.phase 'item' = gerade wird etwas ausgewählt, 'ende' = Übersicht, Termin, Kontakt, Prüfen. */
  function leerItem() {
    return { weg: '', sorte: '', personen: '', personenFrei: '', aufschrift: false, aufschriftText: '', anlass: '', stil: '', dekor: {},
      wunschText: '', geschmack: '', laktose: false, gluten: false, allergien: '', menge: {}, gugelSorte: '', keks: K.keksNorm(), bearbeite: '', pos: -1 };
  }
  var GLOBAL = ['termin', 'uebergabe', 'zeit', 'zeitAnders', 'adresse', 'lieferzeit', 'name', 'mail', 'tel', 'nachricht', 'dsgvo', 'newsletter', 'keineErinnerung'];
  function leer() { var s = leerItem(); s.phase = 'item'; GLOBAL.forEach(function (k) { s[k] = (k === 'dsgvo' || k === 'newsletter' || k === 'keineErinnerung') ? false : ''; }); return s; }
  var S = leer(), idx = 0, fehlerText = '', tiefe = 0, kd = null;
  function speichern() { try { sessionStorage.setItem(KEY, JSON.stringify({ S: S, idx: idx })); } catch (e) { } }
  function laden() { try { var x = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (x && x.S) { S = Object.assign(leer(), x.S); S.keks = K.keksNorm(S.keks && S.keks.verp !== undefined ? S.keks : null); idx = x.idx || 0; } } catch (e) { } }
  function itemZuruecksetzen() { var g = {}; GLOBAL.forEach(function (k) { g[k] = S[k]; }); S = Object.assign(leerItem(), g); S.phase = 'item'; }

  /* ---------- Wege und Schritte ---------- */
  var TITEL = { start: 'Was darf es sein?', sorte: 'Sorte', groesse: 'Größe', anlass: 'Anlass', gaeste: 'Gäste', aussehen: 'Aussehen', geschmack: 'Geschmack',
    artikel: 'Auswahl', keksdose: 'Keksdose', backstube: 'Dazu', korb: 'Deine Anfrage', termin: 'Termin', kontakt: 'Kontakt', pruefen: 'Prüfen und senden' };
  var WEGE = { klassiker: ['sorte', 'groesse'], wunsch: ['anlass', 'gaeste', 'aussehen', 'geschmack'], kekse: kekseAn ? ['keksdose', 'backstube'] : ['backstube'], klein: ['artikel'] };
  var WEGNAME = { klassiker: 'Torte aus dem Sortiment', wunsch: 'Wunschtorte', kekse: 'Weihnachtsbäckerei', klein: 'Etwas Kleines' };
  function schritte() {
    if (S.phase === 'ende') return ['korb', 'termin', 'kontakt', 'pruefen'];
    return ['start'].concat(WEGE[S.weg] || []);
  }
  function aktuell() { return schritte()[idx]; }
  function letzterItemSchritt() { var st = schritte(); return S.phase === 'item' && S.weg && idx === st.length - 1; }

  /* ---------- Preis für das, was gerade ausgewählt wird ---------- */
  function itemPreis() {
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
    if (S.weg === 'klein' || S.weg === 'kekse') {
      var s = 0, any = false;
      var gruppen = S.weg === 'klein' ? kleinGruppen() : (BACKSTUBE ? [BACKSTUBE] : []);
      gruppen.forEach(function (g) { g.artikel.forEach(function (a) { var q = S.menge[a.name] || 0; if (q) { any = true; s += q * a.preis; } }); });
      if (S.weg === 'kekse' && K.keksFertig(S.keks)) { any = true; s += S.keks.preis * S.keks.anzahl; }
      if (any) r.summe = s; return r;
    }
    return r;
  }

  /* ---------- Aus der Auswahl Einträge für den Korb machen ---------- */
  function itemsBauen() {
    var out = [], v4 = A.vorlaufKlassiker || 4;
    if (S.weg === 'klassiker' && S.sorte) {
      var p = itemPreis(), z = [];
      z.push(['Größe', S.personen === 'frei' ? (S.personenFrei || 'andere Größe') : S.personen + ' Portionen']);
      if (S.aufschrift) z.push(['Aufschrift', S.aufschriftText ? '„' + S.aufschriftText + '“' : 'ja']);
      out.push({ art: 'torte', titel: S.sorte === BERATUNG.name ? 'Torte, Sorte noch offen' : S.sorte, zeilen: z, preis: p.summe, ab: p.ab, vorlauf: v4, gruppe: 'torte', data: snapshot() });
    }
    if (S.weg === 'wunsch') {
      var pw = itemPreis(), zw = [];
      if (S.anlass) zw.push(['Anlass', S.anlass]);
      if (S.personen) zw.push(['Gäste', S.personen === 'offen' ? 'noch offen' : S.personen === 'mehr' ? 'mehr als 100' : 'ca. ' + S.personen]);
      var st = (A.wunschStile || []).filter(function (s) { return s.id === S.stil; })[0];
      if (S.stil) zw.push(['Ausführung', st ? st.titel : 'bitte beraten']);
      var dk = Object.keys(S.dekor).filter(function (k) { return S.dekor[k]; });
      if (dk.length) zw.push(['Dekor', dk.join(', ')]);
      if (S.wunschText) zw.push(['Idee', S.wunschText]);
      if (S.geschmack) zw.push(['Geschmack', S.geschmack]);
      var b = []; if (S.laktose) b.push('laktosefrei'); if (S.gluten) b.push('ohne glutenhaltige Zutaten'); if (S.allergien) b.push(S.allergien);
      if (b.length) zw.push(['Besonderheiten', b.join(', ')]);
      out.push({ art: 'wunsch', titel: 'Wunschtorte' + (S.anlass ? ' · ' + S.anlass : ''), zeilen: zw, preis: pw.summe, ab: true, vorlauf: A.vorlaufWunschtorte || 14, gruppe: 'torte', anlass: S.anlass, data: snapshot() });
    }
    if (S.weg === 'klein') {
      kleinGruppen().forEach(function (g) {
        g.artikel.forEach(function (a) {
          var q = S.menge[a.name] || 0; if (!q) return;
          var sorte = (g.sortenwahl && !/Quartett/.test(a.name)) ? (S.gugelSorte || '') : '';
          out.push(K.artikel(a.name, a.preis, q, { sorte: sorte, gruppe: 'klein', vorlauf: v4 }));
        });
      });
    }
    if (S.weg === 'kekse') {
      if (K.keksFertig(S.keks)) out.push(K.keksItem(S.keks));
      if (BACKSTUBE) BACKSTUBE.artikel.forEach(function (a) { var q = S.menge[a.name] || 0; if (q) out.push(K.artikel(a.name, a.preis, q, { gruppe: 'kekse', vorlauf: A.vorlaufKekse || 4 })); });
    }
    return out;
  }
  function snapshot() { var x = {}; Object.keys(leerItem()).forEach(function (k) { x[k] = JSON.parse(JSON.stringify(S[k])); }); return x; }
  function inDieAnfrage() {
    var neu = itemsBauen(), pos = S.pos;
    neu.forEach(function (it, i) { if (pos > -1) it.pos = pos + i; K.add(it); });
    itemZuruecksetzen(); S.phase = 'ende'; idx = 0;
    try { history.replaceState({ af: 0, ph: 'ende' }, '', location.pathname + '#anfrage'); } catch (e) { }
    tiefe = 0;
  }
  function bearbeiten(id) {
    var it = K.get(id); if (!it || !it.data) return;
    var pos = K.index(id); K.remove(id);
    if (it.art === 'keksdose') { itemZuruecksetzen(); S.weg = 'kekse'; S.keks = K.keksNorm(it.data); }
    else { itemZuruecksetzen(); Object.assign(S, JSON.parse(JSON.stringify(it.data))); }
    S.pos = pos; S.phase = 'item'; S.bearbeite = id;
    geh(1);
  }

  /* ---------- Gesamtpreis und Vorlauf über alles ---------- */
  function alleItems() { return K.items(); }
  function vorlauf() { var v = 0; alleItems().forEach(function (x) { v = Math.max(v, x.vorlauf || 4); }); return v || 4; }
  function gesamt() {
    var s = K.summe(alleItems());
    if (S.phase === 'item') { var p = itemPreis(); if (p.summe != null) { s.summe += p.summe; if (p.ab) s.ab = true; } }
    return s;
  }
  function preisHtml(s, kurz) {
    if (!s.summe && !s.offen) return '';
    if (kurz) return (s.ab ? '<small>ab ca.</small> ' : '') + '<b>' + esc(s.summe ? eur(s.summe) : 'folgt') + '</b>' + (s.offen && s.summe ? ' <small>+ …</small>' : '');
    var h = (s.ab ? '<small>ab ca.</small> ' : '') + '<b>' + esc(eur(s.summe)) + '</b>';
    if (s.offen) h = (s.summe ? h + ' <small>+ ' : '<small>') + (s.offen === 1 ? 'Preis für 1 Position folgt' : 'Preis für ' + s.offen + ' Positionen folgt') + '</small>';
    return h;
  }
  function preisText(s) {
    if (!s.summe && !s.offen) return '';
    var t = s.summe ? (s.ab ? 'ab ca. ' : '') + eur(s.summe) : '';
    if (s.offen) t += (t ? ' + ' : '') + 'Preis für ' + s.offen + (s.offen === 1 ? ' Position' : ' Positionen') + ' folgt';
    return t;
  }
  function itemPreisZ(x) { return x.preis == null ? 'Preis folgt' : (x.ab ? 'ab ca. ' : '') + eur(x.preis); }

  /* ---------- Seitenleiste ---------- */
  function seite() {
    var items = alleItems(), g = gesamt();
    var h = '<div class="af-side-in"><div class="af-side-t">Deine Anfrage</div>';
    if (!items.length && !(S.phase === 'item' && S.weg)) h += '<p class="af-side-leer">Hier siehst du gleich deine Auswahl und den Preis.</p>';
    if (items.length) {
      h += '<ul class="af-side-liste">';
      items.forEach(function (x) { h += '<li><span>' + esc(x.titel) + '</span><b>' + esc(itemPreisZ(x)) + '</b></li>'; });
      h += '</ul>';
    }
    if (S.phase === 'item' && S.weg) h += '<div class="af-side-weg">' + (items.length ? 'Gerade dabei: ' : '') + esc(WEGNAME[S.weg]) + (S.sorte && S.weg === 'klassiker' ? ' · ' + esc(S.sorte) : '') + '</div>';
    var ph = preisHtml(g);
    if (ph) h += '<div class="af-side-preis"><span class="k">Richtpreis</span><span class="v">' + ph + '</span>' + (S.uebergabe === 'liefern' ? '<span class="n">zzgl. Lieferung ab € 10</span>' : '') + '</div>';
    h += '<p class="af-side-klein">Noch unverbindlich. Den Preis bestätige ich dir persönlich.</p></div>';
    side.innerHTML = h;
    navPreis.innerHTML = ph ? '<span>Richtpreis</span><strong>' + preisHtml(g, true) + '</strong>' : '';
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
  function produkt(act, wert, gewaehlt, foto, icon, titel, text, preisZ, extraCls, kicker) {
    titel = String(titel).replace('Schokoladenhimmel', 'Schokoladen­himmel');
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
  function zeile(a, q) {
    return '<div class="af-row' + (q ? ' on' : '') + '">' + (a.foto ? '<img class="af-row-bild" src="' + esc(a.foto) + '" alt="" loading="lazy">' : '') + '<div class="af-row-t">' + esc(a.name) + '<small>' + eur(a.preis) + '</small></div>' +
      '<div class="af-step"><button type="button" data-act="minus" data-val="' + esc(a.name) + '" aria-label="' + esc(a.name) + ' weniger"' + (q ? '' : ' disabled') + '>−</button>' +
      '<output aria-live="polite">' + q + '</output><button type="button" data-act="plus" data-val="' + esc(a.name) + '" aria-label="' + esc(a.name) + ' mehr">+</button></div></div>';
  }
  function gruppe(g, extraHtml) {
    var h = '<div class="af-gruppe"><span class="af-gruppe-sym' + (g.foto ? ' af-gruppe-foto' : '') + '">' + (g.foto ? '<img src="' + esc(g.foto) + '" alt="" loading="lazy">' : ic(gruppenIcon(g.gruppe))) + '</span>' +
      '<div class="af-gruppe-in"><h3 class="af-h3">' + esc(g.gruppe) + '</h3>' + (g.hinweis ? '<p class="af-hint">' + esc(g.hinweis) + '</p>' : '');
    g.artikel.forEach(function (a) { h += zeile(a, S.menge[a.name] || 0); });
    return h + (extraHtml || '') + '</div></div>';
  }

  /* ---------- Schritte rendern ---------- */
  var R = {};
  R.start = function () {
    var ab = function (arr) { return arr.length ? Math.min.apply(null, arr) : 0; };
    var kleinAb = ab(kleinGruppen().reduce(function (a, g) { return a.concat(g.artikel.map(function (x) { return x.preis; })); }, []));
    var n = alleItems().length;
    var h = kopf(n ? 'Was darf noch dazu?' : 'Was darf ich für dich backen?', n ? 'Du kannst so viel dazunehmen, wie du möchtest.' : 'Tipp einfach an, was am besten passt. Später kannst du noch mehr dazulegen, zum Beispiel eine zweite Torte' + (kekseAn ? ' oder Kekse' : ' oder einen Gugelhupf') + '.') + '<div class="af-grid af-grid-2">';
    if (weihnachtenAn) h += karte('weg', 'kekse', S.weg === 'kekse', 'stern', 'Weihnachtsbäckerei', kekseAn ? 'Kekse als bunte Mischung, Stollen, Zimtsterne, Lebkuchen.' : 'Christstollen und Lebkuchen.', 'ab ' + (kekseAn || !BACKSTUBE ? '€ 18,50' : eur(Math.min.apply(null, BACKSTUBE.artikel.map(function (a) { return a.preis; })))), 'af-card-saison');
    h += karte('weg', 'klassiker', S.weg === 'klassiker', 'torte', 'Eine Torte aus meinem Sortiment', 'Fertige Sorten, fixe Preise. Du wählst Sorte und Größe.', 'ab € 27,-');
    h += karte('weg', 'wunsch', S.weg === 'wunsch', 'wunsch', 'Deine Wunschtorte', 'Für Geburtstag, Taufe, Hochzeit, auch mit Fotodruck. Wir planen sie gemeinsam.', 'ab € 6,50 pro Portion');
    h += karte('weg', 'klein', S.weg === 'klein', 'gugelhupf', 'Etwas Kleines', 'Gugelhupf, Linzertorte, Bruchschokolade' + (kleinGruppen().some(function (g) { return g.gruppe === 'Teebäckerei'; }) ? ', Teebäckerei' : '') + '.', 'ab ' + eur(kleinAb));
    h += '</div>';
    if (n) h += '<button type="button" class="af-more af-zurueck-korb" data-act="zumKorb">&larr; Zurück zu deiner Anfrage (' + n + ')</button>';
    return h;
  };
  R.sorte = function () {
    var h = kopf('Welche Torte darf es sein?', 'Tipp auf deine Lieblingssorte.') + '<div class="af-grid af-grid-3">';
    SORTEN.forEach(function (s) {
      var ab = s.preise[0] ? 'ab ' + eur(s.preise[0].p) : '';
      h += produkt('sorte', s.name, S.sorte === s.name, s.foto, s.typ === 'Moussetörtchen' ? 'mousse' : 'torte', s.kurz || s.name, '', ab, s.saison ? 'af-card-saison' : '', s.kurz ? 'Moussetörtchen' : '');
    });
    h += produkt('sorte', BERATUNG.name, S.sorte === BERATUNG.name, '', 'frage', 'Ich weiß es noch nicht', 'Ich berate dich gerne.', '');
    return h + '</div>';
  };
  R.groesse = function () {
    var so = sorteNach(S.sorte) || BERATUNG;
    var h = kopf('Für wie viele Personen?', 'Ich rechne mit einer Portion pro Gast. Der Preis steht gleich dabei.') + '<div class="af-pills af-pills-grid">';
    so.preise.forEach(function (r) { h += pill('personen', String(r.n), String(S.personen) === String(r.n), r.n + ' Personen', eur(r.p)); });
    h += pill('personen', 'frei', S.personen === 'frei', 'Andere Größe', 'von 3 bis über 100 Personen') + '</div>';
    if (S.personen === 'frei') h += feld('afFrei', 'Wie viele Personen genau?', 'personenFrei', S.personenFrei, 'text', 'z. B. 3 Personen oder 80 Personen', true);
    h += '<div class="af-extra">' + check('aufschrift', S.aufschrift, 'Soll etwas auf der Torte stehen?', '+ € 7,50, handgeschrieben in Schokolade') +
      (S.aufschrift ? feld('afAufschrift', 'Was soll draufstehen?', 'aufschriftText', S.aufschriftText, 'text', 'z. B. Alles Gute, Maria!', true, ' maxlength="60"') : '') + '</div>';
    return h;
  };
  R.anlass = function () {
    var h = kopf('Wofür ist deine Torte?', 'Dann weiß ich, worauf es ankommt.') + '<div class="af-pills af-pills-grid">';
    (A.anlaesse || []).forEach(function (a) { h += pill('anlass', a, S.anlass === a, a, '', ANLASS_IC[a] || 'herz'); });
    return h + '</div>';
  };
  R.gaeste = function () {
    var h = kopf('Wie viele Gäste erwartest du?', 'Eine ungefähre Zahl reicht. Daneben siehst du, womit du ungefähr rechnen kannst.') + '<div class="af-pills af-pills-grid">';
    (A.gaeste || []).forEach(function (n) { h += pill('personen', String(n), String(S.personen) === String(n), n + ' Gäste', 'ab ca. ' + eur(Math.max(28, Math.round(n * 6.5)))); });
    h += pill('personen', 'mehr', S.personen === 'mehr', 'Mehr als 100', 'sprechen wir gemeinsam ab');
    h += pill('personen', 'offen', S.personen === 'offen', 'Weiß ich noch nicht', 'kein Problem');
    return h + '</div>';
  };
  R.aussehen = function () {
    var n = +S.personen || 0;
    var h = kopf('Wie soll deine Torte aussehen?', 'Wähl die Grundform. Alles Weitere besprechen wir gerne persönlich.') + '<div class="af-grid af-grid-2 af-grid-tight">';
    (A.wunschStile || []).forEach(function (s) {
      var gesperrt = s.abPersonen && n && n < s.abPersonen;
      h += karte('stil', s.id, S.stil === s.id, STIL_IC[s.id], s.titel, s.text, 'ab ' + eur(s.abPreis), gesperrt ? 'af-dis' : '');
    });
    h += karte('stil', 'beratung', S.stil === 'beratung', 'frage', 'Weiß ich noch nicht', 'Berate mich gerne.', '');
    var dekorOffen = S.dekorOffen || Object.keys(S.dekor).some(function (k) { return S.dekor[k]; });
    h += '</div>';
    if (!dekorOffen) h += '<button type="button" class="af-more" data-act="dekorAuf">+ Dekor dazu wählen <em>(freiwillig, z. B. Fotodruck, Schriftzug, Figur, Blumen)</em></button>';
    else h += '<h3 class="af-h3">Was darf dazukommen? <em>(freiwillig)</em></h3>';
    h += '<div class="af-checks"' + (dekorOffen ? '' : ' hidden') + '>';
    (A.wunschDekor || []).forEach(function (d) {
      h += '<label class="af-check"><input type="checkbox" data-dekor="' + esc(d.titel) + '"' + (S.dekor[d.titel] ? ' checked' : '') + '><span>' + esc(d.titel) +
        ' <small>' + (d.ab ? 'ab ' : '') + eur(d.preis) + (d.hinweis ? ' · ' + esc(d.hinweis) : '') + '</small></span></label>';
    });
    h += '</div>';
    h += feld('afIdee', 'Beschreib deine Idee', 'wunschText', S.wunschText, 'textarea', 'Farben, Thema, Schriftzug, zum Beispiel: rosa und weiß, Schriftzug „Paula“, kleine Blüten', false);
    h += '<p class="af-hint">Ein Beispielfoto oder deine Vorlage für den Fotodruck kannst du am Ende bei den Kontaktdaten anhängen.</p>';
    return h;
  };
  R.geschmack = function () {
    var h = kopf('Welcher Geschmack innen?', 'Die Füllung darf ganz anders sein als das Aussehen.') + '<div class="af-pills af-pills-grid">';
    SORTEN.filter(function (s) { return s.typ === 'Torte'; }).forEach(function (s) { h += pill('geschmack', s.name, S.geschmack === s.name, s.name); });
    h += pill('geschmack', 'Überrasch mich', S.geschmack === 'Überrasch mich', 'Überrasch mich') + '</div>';
    h += '<h3 class="af-h3">Gibt es etwas zu beachten? <em>(freiwillig)</em></h3><div class="af-checks">' +
      check('laktose', S.laktose, 'Laktosefrei', '+ € 0,50 pro Portion') +
      check('gluten', S.gluten, 'Ohne glutenhaltige Zutaten', '+ € 0,50 pro Portion, Spuren möglich') + '</div>' +
      feld('afAllerg', 'Allergien oder andere Wünsche', 'allergien', S.allergien, 'text', 'z. B. ohne Nüsse, vegan', false);
    return h;
  };
  R.artikel = function () {
    var h = kopf('Was darf es sein?', 'Mit Plus und Minus stellst du die Stückzahl ein. Der Preis rechnet sich gleich mit.');
    kleinGruppen().forEach(function (g) {
      var extra = '';
      if (g.sortenwahl) {
        var any = g.artikel.some(function (a) { return S.menge[a.name] && !/Quartett/.test(a.name); });
        if (any) { extra = '<div class="af-sortenwahl"><span class="af-lbl">Welche Sorte?</span><div class="af-pills">'; g.sortenwahl.forEach(function (s) { extra += pill('gugel', s, S.gugelSorte === s, s); }); extra += '</div></div>'; }
      }
      h += gruppe(g, extra);
    });
    return h;
  };
  R.keksdose = function () {
    return kopf('Deine Kekse', 'Erst die Verpackung, dann die Größe. Hinein kommt die bunte Mischung oder deine Lieblingssorten.') + '<div id="afKeksdose"></div>';
  };
  R.backstube = function () {
    var h = kekseAn ? kopf('Darf noch etwas dazu?', 'Christstollen, Zimtsterne und Lebkuchen frisch aus meiner Backstube. Das ist freiwillig, du kannst auch einfach weiter.')
      : kopf('Was darf es sein?', 'Christstollen und Lebkuchen frisch aus meiner Backstube.');
    if (BACKSTUBE) h += gruppe(BACKSTUBE);
    return h;
  };
  R.korb = function () {
    var items = alleItems();
    var h = kopf('Deine Anfrage', items.length ? 'Passt das so? Du kannst noch mehr dazulegen, zum Beispiel eine zweite Torte.' : 'Noch ist deine Anfrage leer.');
    if (!items.length) return h + '<div class="af-korb-leer"><button type="button" class="btn btn-primary" data-act="mehr">Etwas auswählen</button></div>';
    h += '<ul class="af-korb">';
    items.forEach(function (x) {
      h += '<li class="af-korb-pos"><div class="af-korb-k"><b>' + esc(x.titel) + '</b>';
      if (x.zeilen && x.zeilen.length) h += '<span>' + x.zeilen.map(function (r) { return esc(r[0]) + ': ' + esc(r[1]); }).join(' · ') + '</span>';
      h += '</div><div class="af-korb-r"><span class="af-korb-p">' + esc(itemPreisZ(x)) + '</span>';
      if (x.art === 'artikel') h += '<div class="af-step af-step-s"><button type="button" data-act="kminus" data-val="' + esc(x.id) + '" aria-label="weniger">−</button><output>' + x.data.menge + '</output><button type="button" data-act="kplus" data-val="' + esc(x.id) + '" aria-label="mehr">+</button></div>';
      else h += '<button type="button" class="af-edit" data-act="bearbeiten" data-val="' + esc(x.id) + '">Ändern</button>';
      h += '<button type="button" class="af-del" data-act="entfernen" data-val="' + esc(x.id) + '" aria-label="' + esc(x.titel) + ' entfernen">Entfernen</button></div></li>';
    });
    h += '</ul><button type="button" class="af-mehr-btn" data-act="mehr"><span aria-hidden="true">+</span> Noch etwas dazu <em>Torte, Wunschtorte' + (kekseAn ? ', Kekse' : '') + ' oder etwas Kleines</em></button>';
    var g = gesamt(), ph = preisHtml(g);
    if (ph) h += '<div class="af-rv-preis"><span>Richtpreis</span><strong>' + ph + '</strong></div>';
    return h;
  };
  R.termin = function () {
    var v = vorlauf(), wunsch = alleItems().some(function (x) { return x.art === 'wunsch'; });
    var h = kopf('Wann brauchst du es?', wunsch ? 'Für Wunschtorten plane ich am liebsten 2 Wochen Vorlauf.' : 'Für meine Klassiker brauche ich ' + v + ' Tage Vorlauf.');
    h += '<div class="af-field"><label for="afDatum">Datum</label><input type="date" id="afDatum" data-bind="termin" value="' + esc(S.termin) + '" min="' + isoIn(1) + '"' + (hatWeihnachtsware() ? ' max="' + saisonEndeIso() + '"' : ' max="' + isoIn(730) + '"') + '></div><div id="afDatumInfo">' + datumInfo() + '</div>';
    if (alleItems().length > 1) h += '<p class="af-hint">Brauchst du nicht alles am selben Tag? Schreib es mir einfach im nächsten Schritt dazu.</p>';
    h += '<h3 class="af-h3">Abholen oder liefern lassen?</h3><div class="af-grid af-grid-2 af-grid-tight">' +
      karte('uebergabe', 'abholen', S.uebergabe === 'abholen', 'haus', 'Ich hole ab', D.site.strasse + ', 1100 Wien-Oberlaa. Kostenlos.', '') +
      karte('uebergabe', 'liefern', S.uebergabe === 'liefern', 'wagen', 'Bitte liefern', 'Bis 5 km € 10 · bis 10 km € 20 · bis 15 km € 25', '') + '</div>';
    if (S.uebergabe === 'abholen') {
      h += '<h3 class="af-h3">Um wie viel Uhr holst du ab?</h3><p class="af-hint">Wähl ein halbstündiges Zeitfenster, dann ist alles für dich bereit.</p>';
      (A.abholzeiten || []).forEach(function (z) {
        var sl = halbeStunden(z);
        if (!sl.length) { h += '<div class="af-pills">' + pill('zeit', z, S.zeit === z, z) + '</div>'; return; }
        h += '<div class="af-zeitgruppe"><span class="af-lbl">' + esc(z) + '</span><div class="af-pills">';
        sl.forEach(function (x) { h += pill('zeit', x + ' Uhr', S.zeit === x + ' Uhr', x); });
        h += '</div></div>';
      });
      h += '<div class="af-pills">' + pill('zeit', 'anders', S.zeit === 'anders', 'Andere Uhrzeit') + '</div>';
      if (S.zeit === 'anders') h += feld('afZeitA', 'Welche Uhrzeit passt dir?', 'zeitAnders', S.zeitAnders, 'text', 'z. B. 13 Uhr', true);
    }
    if (S.uebergabe === 'liefern') {
      h += feld('afAdr', 'Wohin darf ich liefern?', 'adresse', S.adresse, 'textarea', 'Straße, Hausnummer, PLZ, Ort, bei einer Location gerne auch den Namen', true, ' autocomplete="street-address"');
      h += feld('afLz', 'Wunschzeit für die Lieferung', 'lieferzeit', S.lieferzeit, 'text', 'z. B. bis 14 Uhr', false);
    }
    return h;
  };
  function halbeStunden(fenster) {
    var m = String(fenster).match(/(\d{1,2})(?:[:.](\d{2}))?\s*(?:bis|-|–)\s*(\d{1,2})(?:[:.](\d{2}))?/);
    if (!m) return [];
    var von = (+m[1]) * 60 + (+(m[2] || 0)), bis = (+m[3]) * 60 + (+(m[4] || 0)), out = [];
    var f = function (t) { return Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); };
    for (var t = von; t + 30 <= bis; t += 30) out.push(f(t) + '–' + f(t + 30));
    return out;
  }
  function datumInfo() {
    if (!S.termin) return '';
    var t = tageBis(S.termin), v = vorlauf();
    if (t < 1) return '<p class="af-info af-warn">Dieses Datum liegt in der Vergangenheit oder ist heute. Für heute ruf mich bitte an: <a href="tel:' + esc(D.site.telefonLink) + '">' + esc(D.site.telefon) + '</a></p>';
    var s = '<strong>' + esc(datumLang(S.termin)) + '</strong>, in ' + t + (t === 1 ? ' Tag' : ' Tagen');
    if (ausgebucht(S.termin)) {
      var fr = freieTage(S.termin, 3);
      return '<p class="af-info af-warn"><strong>' + esc(datumLang(S.termin)) + '</strong>: ' + esc(sperre(S.termin) ? sperre(S.termin).text : 'An diesem Tag bin ich leider schon ausgebucht.') +
        (fr.length ? ' Frei wären zum Beispiel: ' + fr.map(function (x) { return '<button type="button" class="af-tagvorschlag" data-tag="' + x + '">' + esc(datumLang(x).replace(/ \d{4}$/, '')) + '</button>'; }).join(' ') : '') +
        ' Oder ruf mich an: <a href="tel:' + esc(D.site.telefonLink) + '">' + esc(D.site.telefon) + '</a></p>';
    }
    if (nachSaison(S.termin)) return '<p class="af-info af-warn">' + s + '. Meine Weihnachtsbäckerei gibt es nur bis 31. Dezember. Bitte prüf das Datum, vielleicht hat sich der Monat oder das Jahr verschoben.</p>';
    if (t > 730) return '<p class="af-info af-warn">' + s + '. So weit im Voraus kann ich leider noch nichts annehmen. Bitte prüf das Datum.</p>';
    if (jahrVon(S.termin) > new Date().getFullYear() && t > 45) return '<p class="af-info af-warn">' + s + '. Achtung, das ist schon ' + jahrVon(S.termin) + '. Stimmt das Datum?</p>';
    if (t > 180) return '<p class="af-info af-warn">' + s + '. Das ist noch lange hin. Stimmt das Datum?</p>';
    if (t < v) return '<p class="af-info af-warn">' + s + '. Das ist knapp. Schick mir die Anfrage gerne trotzdem, oft kann ich deinen Wunsch noch erfüllen.</p>';
    return '<p class="af-info af-ok">' + s + '. Das passt gut.</p>';
  }
  R.kontakt = function () {
    var wunsch = alleItems().some(function (x) { return x.art === 'wunsch'; });
    return kopf('Wie erreiche ich dich?', 'Ich melde mich spätestens am nächsten Werktag mit Preis und Bestätigung.') +
      feld('afName', 'Dein Name', 'name', S.name, 'text', 'Vor- und Nachname', true, ' autocomplete="name"') +
      '<div class="af-2col">' + feld('afMail', 'E-Mail', 'mail', S.mail, 'email', 'name@beispiel.at', true, ' autocomplete="email" inputmode="email"') +
      feld('afTel', 'Telefon', 'tel', S.tel, 'tel', '0660 123 45 67', false, ' autocomplete="tel" inputmode="tel"') + '</div>' +
      '<p class="af-hint">Die Telefonnummer hilft, falls ich eine kurze Rückfrage habe.</p>' +
      feld('afMsg', 'Möchtest du mir noch etwas sagen?', 'nachricht', S.nachricht, 'textarea', '', false) +
      '<div class="af-field"><label for="afFile">' + (wunsch ? 'Beispielfoto oder Vorlage für den Fotodruck' : 'Foto anhängen') + ' <em>(freiwillig)</em></label><div id="afFileSlot"></div><p class="af-hint">Ein Foto von Pinterest oder Instagram hilft mir sehr. Maximal 8 MB.</p></div>';
  };
  R.pruefen = function () {
    var items = alleItems(), g = gesamt(), ph = preisHtml(g);
    var h = kopf('Passt alles so?', 'Du kannst jeden Punkt noch ändern.') + '<div class="af-review">';
    items.forEach(function (x) {
      h += '<div class="af-rv-row"><span>' + esc(x.art === 'artikel' || x.art === 'keksdose' ? 'Auswahl' : x.art === 'wunsch' ? 'Wunschtorte' : 'Torte') + '</span><b>' + esc(x.titel) +
        (x.zeilen && x.zeilen.length ? '<small>' + x.zeilen.map(function (r) { return esc(r[0]) + ': ' + esc(r[1]); }).join(' · ') + '</small>' : '') + '</b><button type="button" class="af-edit" data-act="goto" data-val="0">Ändern</button></div>';
    });
    if (S.termin) h += '<div class="af-rv-row"><span>Termin</span><b>' + esc(datumLang(S.termin)) + '</b><button type="button" class="af-edit" data-act="goto" data-val="1">Ändern</button></div>';
    var ue = S.uebergabe === 'abholen' ? 'Abholung' + (S.zeit === 'anders' ? (S.zeitAnders ? ' ' + S.zeitAnders : ', Uhrzeit folgt') : (S.zeit ? ' ' + S.zeit : '')) : 'Lieferung' + (S.lieferzeit ? ', ' + S.lieferzeit : '');
    h += '<div class="af-rv-row"><span>Übergabe</span><b>' + esc(ue) + (S.uebergabe === 'liefern' && S.adresse ? '<small>' + esc(S.adresse) + '</small>' : '') + '</b><button type="button" class="af-edit" data-act="goto" data-val="1">Ändern</button></div>';
    h += '<div class="af-rv-row"><span>Kontakt</span><b>' + esc([S.name, S.mail, S.tel].filter(Boolean).join(' · ')) + '</b><button type="button" class="af-edit" data-act="goto" data-val="2">Ändern</button></div>';
    if (fileInput && fileInput.files && fileInput.files[0]) h += '<div class="af-rv-row"><span>Foto</span><b>' + esc(fileInput.files[0].name) + '</b><button type="button" class="af-edit" data-act="goto" data-val="2">Ändern</button></div>';
    if (ph) h += '<div class="af-rv-preis"><span>Richtpreis' + (S.uebergabe === 'liefern' ? ', zzgl. Lieferung' : '') + '</span><strong>' + ph + '</strong></div>';
    h += '</div><div class="af-trust"><p><strong>So geht es weiter:</strong> Ich lese deine Anfrage persönlich und melde mich spätestens am nächsten Werktag mit dem genauen Preis. Verbindlich wird es erst, wenn ich dir den Termin bestätige.</p></div>';
    h += '<label class="af-check af-dsgvo"><input type="checkbox" data-bind="dsgvo"' + (S.dsgvo ? ' checked' : '') + '><span>Ich bin einverstanden, dass meine Angaben (auch zu Allergien) zur Bearbeitung meiner Anfrage gespeichert werden. Details in der <a href="/datenschutz/" target="_blank">Datenschutzerklärung</a>. Für Bestellungen gelten die <a href="/bestellbedingungen/" target="_blank">Bestellbedingungen</a>.</span></label>';
    h += '<label class="af-check af-nl"><input type="checkbox" data-bind="newsletter"' + (S.newsletter ? ' checked' : '') + '><span>Ja, ich möchte ab und zu Post aus der Süßer-Fink-Backstube: neue Sorten, Saisonstart und Termine zuerst. <small>Freiwillig, du kannst dich jederzeit mit einem Klick abmelden.</small></span></label>';
    /* Haken „Nein danke, keine Erinnerung“ kommt erst, wenn Anjuta die Service-Erinnerung einschaltet (siehe Vorschau 14.11.2026). */
    return h;
  };

  /* ---------- Prüfen, ob es weitergehen darf ---------- */
  function keksdoseHatWas() { return K.keksFertig(S.keks); }
  function pruefe(step) {
    switch (step) {
      case 'start': return S.weg ? '' : 'Bitte wähl aus, was ich für dich backen darf.';
      case 'sorte': return S.sorte ? '' : 'Bitte tipp eine Sorte an.';
      case 'groesse':
        if (!S.sorte) return 'Bitte wähl zuerst eine Sorte.';
        if (!S.personen) return 'Bitte wähl die Größe.';
        if (S.personen === 'frei' && !S.personenFrei.trim()) return 'Schreib mir kurz, für wie viele Personen.';
        return '';
      case 'anlass': return S.anlass ? '' : 'Bitte wähl den Anlass.';
      case 'gaeste': return S.personen ? '' : 'Bitte wähl ungefähr die Zahl der Gäste.';
      case 'aussehen': return S.stil ? '' : 'Bitte wähl eine Grundform, oder „Weiß ich noch nicht“.';
      case 'geschmack': return S.geschmack ? '' : 'Bitte wähl einen Geschmack, oder „Überrasch mich“.';
      case 'artikel':
        if (!itemPreis().summe) return 'Bitte wähl mit dem Plus mindestens einen Artikel.';
        var gg = kleinGruppen().filter(function (g) { return g.sortenwahl; })[0];
        if (gg && gg.artikel.some(function (a) { return S.menge[a.name] && !/Quartett/.test(a.name); }) && !S.gugelSorte) return 'Welche Gugelhupf-Sorte darf es sein?';
        return '';
      case 'keksdose':
        if (!K.keksBegonnen(S.keks)) return '';
        if (!S.keks.verp) return 'Bitte wähl die Verpackung.';
        if (!S.keks.groesse) return 'Bitte wähl die Größe.';
        if (S.keks.inhalt === 'auswahl' && !S.keks.sorten.length) return 'Bitte tipp mindestens eine Sorte an, oder nimm die bunte Mischung.';
        return '';
      case 'backstube': return keksdoseHatWas() || itemPreis().summe ? '' : kekseAn ? 'Du hast noch keine Kekse gewählt. Geh einen Schritt zurück oder wähl hier etwas aus.' : 'Bitte wähl etwas aus.';
      case 'korb': return alleItems().length ? '' : 'Leg zuerst etwas in deine Anfrage.';
      case 'termin':
        if (!S.termin) return 'Bitte wähl ein Datum.';
        if (tageBis(S.termin) < 1) return 'Bitte wähl ein Datum ab morgen.';
        if (nachSaison(S.termin)) return 'Die Weihnachtsbäckerei gibt es nur bis 31. Dezember. Bitte prüf das Datum.';
        if (ausgebucht(S.termin)) return (sperre(S.termin) ? sperre(S.termin).text : 'An diesem Tag bin ich leider schon ausgebucht.') + ' Bitte wähl einen anderen Tag.';
        if (tageBis(S.termin) > 730) return 'Bitte prüf das Datum, das liegt mehr als zwei Jahre in der Zukunft.';
        if (!S.uebergabe) return 'Bitte wähl: abholen oder liefern.';
        if (S.uebergabe === 'abholen' && !S.zeit) return 'Bitte wähl eine Abholzeit.';
        if (S.uebergabe === 'abholen' && S.zeit === 'anders' && !S.zeitAnders.trim()) return 'Bitte schreib mir deine Wunsch-Uhrzeit.';
        if (S.uebergabe === 'liefern' && !S.adresse.trim()) return 'Bitte gib die Lieferadresse an.';
        return '';
      case 'kontakt':
        if (!S.name.trim()) return 'Bitte gib deinen Namen an.';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(S.mail.trim())) return 'Bitte prüf deine E-Mail-Adresse, dorthin schicke ich dir den Preis.';
        if (fileInput.files[0] && fileInput.files[0].size > 8e6) return 'Das Foto ist größer als 8 MB. Bitte wähl ein kleineres.';
        return '';
      case 'pruefen': return S.dsgvo ? '' : 'Bitte bestätige noch den Haken zum Datenschutz.';
    }
    return '';
  }

  /* ---------- Anzeige ---------- */
  function render(fokus) {
    if (fileInput.parentNode !== fileHome) fileHome.appendChild(fileInput);
    var st = schritte(); if (idx >= st.length) idx = st.length - 1;
    /* Sicherung: nie einen Schritt zeigen, solange ein früherer Schritt unvollständig ist
       (z. B. Größe ohne Sorte nach Browser-Zurück/Vor). Dann zurück zum ersten offenen Schritt. */
    if (S.phase === 'item') { for (var i = 0; i < idx; i++) { if (pruefe(st[i])) { idx = i; break; } } }
    var step = st[idx];
    stage.innerHTML = '<div class="af-panel">' + R[step]() + '</div>' + (fehlerText ? '<p class="af-err" role="alert">' + esc(fehlerText) + '</p>' : '');
    var slot = document.getElementById('afFileSlot'); if (slot) slot.appendChild(fileInput);
    var box = document.getElementById('afKeksdose');
    if (box && KEKSDATEN) kd = K.keksdose(box, { daten: KEKSDATEN, modus: 'anfrage', zustand: S.keks, onChange: function (z) { S.keks = z; if (fehlerText) { fehlerText = ''; var fe = stage.querySelector('.af-err'); if (fe) fe.remove(); } seite(); speichern(); } });
    /* Fortschritt: Auswahl zählt als ein Abschnitt, danach Anfrage, Termin, Kontakt, Prüfen */
    var bar = document.getElementById('afBar'), txt = document.getElementById('afStepTxt');
    if (S.phase === 'item') {
      bar.style.width = Math.round((idx / Math.max(1, st.length)) * 20) + '%';
      txt.textContent = idx === 0 ? 'Auswahl' : 'Auswahl · ' + WEGNAME[S.weg] + ' · ' + TITEL[step];
    } else {
      bar.style.width = (20 + Math.round((idx / 3) * 80)) + '%';
      txt.textContent = 'Schritt ' + (idx + 1) + ' von 4 · ' + TITEL[step];
    }
    btnBack.style.visibility = (S.phase === 'item' && idx === 0 && !alleItems().length) || (S.phase === 'ende' && idx === 0) ? 'hidden' : 'visible';
    btnNext.textContent = step === 'pruefen' ? 'Anfrage absenden' : letzterItemSchritt() ? 'Übernehmen & weiter' : step === 'korb' ? 'Weiter zu Termin' : 'Weiter';
    btnNext.classList.toggle('af-send', step === 'pruefen' || letzterItemSchritt());
    navPreis.classList.toggle('af-hide-m', step === 'pruefen');
    seite(); speichern();
    if (fokus) { var hd = stage.querySelector('.af-h'); var top = form.getBoundingClientRect().top + window.pageYOffset - 90; window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); if (hd) hd.focus({ preventScroll: true }); }
  }
  function geh(i, push) {
    idx = Math.max(0, Math.min(i, schritte().length - 1)); fehlerText = '';
    if (push !== false) try { history.pushState({ af: idx, ph: S.phase }, '', '#' + schritte()[idx]); tiefe++; } catch (e) { }
    render(true);
  }
  function weiter() {
    var st = schritte(), f = pruefe(st[idx]);
    if (f) { fehlerText = f; render(false); var e = stage.querySelector('.af-err'); if (e) e.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (st[idx] === 'pruefen') return absenden();
    if (letzterItemSchritt()) {
      for (var i = 0; i < st.length; i++) { var fi = pruefe(st[i]); if (fi) { fehlerText = fi; idx = i; render(true); return; } }
      inDieAnfrage(); fehlerText = ''; render(true); return; }
    geh(idx + 1);
  }
  function zurueck() {
    if (S.phase === 'item' && idx === 0) { if (alleItems().length) { S.phase = 'ende'; idx = 0; render(true); } return; }
    if (S.phase === 'ende' && idx === 0) return;
    if (tiefe > 0) { history.back(); return; }
    geh(idx - 1, false);
  }
  function autoWeiter() { setTimeout(function () { if (!pruefe(aktuell()) && !letzterItemSchritt()) weiter(); }, 260); }

  /* ---------- Eingaben ---------- */
  stage.addEventListener('click', function (ev) {
    var tv = ev.target.closest('.af-tagvorschlag');
    if (tv) { S.termin = tv.dataset.tag; var di = document.getElementById('afDatum'); if (di) di.value = S.termin; var inf = document.getElementById('afDatumInfo'); if (inf) inf.innerHTML = datumInfo(); fehlerText = ''; speichern(); return; }
    var b = ev.target.closest('[data-act]'); if (!b || b.classList.contains('af-dis')) return;
    var act = b.dataset.act, val = b.dataset.val; fehlerText = '';
    switch (act) {
      case 'weg':
        if (S.weg !== val) { var pos = S.pos; itemZuruecksetzen(); S.weg = val; S.pos = pos; }
        render(false); return autoWeiter();
      case 'sorte':
        if (S.sorte !== val) { S.personen = ''; }
        S.sorte = val; render(false); return autoWeiter();
      case 'personen': S.personen = val; render(false); if (S.weg === 'wunsch') autoWeiter(); else if (val === 'frei') { var f = document.getElementById('afFrei'); if (f) f.focus(); } return;
      case 'anlass': S.anlass = val; render(false); return autoWeiter();
      case 'stil': S.stil = val; render(false); return;
      case 'geschmack': S.geschmack = val; render(false); return;
      case 'gugel': S.gugelSorte = val; render(false); return;
      case 'uebergabe': S.uebergabe = val; if (val === 'liefern') S.zeit = ''; render(false); return;
      case 'zeit': S.zeit = val; render(false); if (val === 'anders') { var z = document.getElementById('afZeitA'); if (z) z.focus(); } return;
      case 'plus': S.menge[val] = (S.menge[val] || 0) + 1; render(false); return;
      case 'minus': S.menge[val] = Math.max(0, (S.menge[val] || 0) - 1); render(false); return;
      case 'goto': if (S.phase !== 'ende') S.phase = 'ende'; geh(+val); return;
      case 'dekorAuf': S.dekorOffen = true; render(false); return;
      case 'mehr': itemZuruecksetzen(); idx = 0; try { history.pushState({ af: 0, ph: 'item' }, '', '#auswahl'); tiefe++; } catch (e) { } render(true); return;
      case 'zumKorb': itemZuruecksetzen(); S.phase = 'ende'; idx = 0; render(true); return;
      case 'entfernen': K.remove(val); render(false); return;
      case 'bearbeiten': bearbeiten(val); return;
      case 'kplus': var x = K.get(val); if (x) K.setMenge(val, x.data.menge + 1); render(false); return;
      case 'kminus': var y = K.get(val); if (y) K.setMenge(val, y.data.menge - 1); render(false); return;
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
  });
  stage.addEventListener('change', function (ev) {
    if (ev.target === fileInput) { seite(); return; }
    if (ev.target.dataset.bind === 'termin') { S.termin = ev.target.value; var inf = document.getElementById('afDatumInfo'); if (inf) inf.innerHTML = datumInfo(); seite(); speichern(); }
  });
  stage.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && ev.target.tagName === 'INPUT' && ev.target.type !== 'checkbox') { ev.preventDefault(); weiter(); }
  });
  btnNext.addEventListener('click', weiter);
  btnBack.addEventListener('click', zurueck);
  window.addEventListener('popstate', function (e) {
    var s = e.state || {}; tiefe = Math.max(0, tiefe - 1);
    if (s.ph && s.ph !== S.phase) { if (s.ph === 'item' && !S.weg) { idx = 0; } S.phase = s.ph; }
    idx = typeof s.af === 'number' ? s.af : 0;
    if (S.phase === 'item' && !S.weg) idx = 0;
    if (S.phase === 'ende' && !alleItems().length) { S.phase = 'item'; idx = 0; }
    fehlerText = ''; render(true);
  });
  K.onChange(function () { seite(); });

  /* ---------- Absenden ---------- */
  function absenden() {
    var items = alleItems(), g = gesamt(), p = preisText(g);
    var set = function (id, v) { document.getElementById(id).value = v || ''; };
    var art = []; items.forEach(function (x) { var n = { torte: 'Torte', wunsch: 'Wunschtorte', keksdose: 'Kekse', artikel: x.gruppe === 'kekse' ? 'Weihnachtsbäckerei' : 'Kleines' }[x.art] || ''; if (art.indexOf(n) < 0) art.push(n); });
    var zeilen = items.map(function (x, i) { return (i + 1) + '. ' + x.titel + ' (' + itemPreisZ(x) + ')' + (x.zeilen && x.zeilen.length ? '\n   ' + x.zeilen.map(function (r) { return r[0] + ': ' + r[1]; }).join('\n   ') : ''); });
    var anl = items.filter(function (x) { return x.anlass; }).map(function (x) { return x.anlass; });
    var pers = items.filter(function (x) { return x.data && x.data.personen; }).map(function (x) { return x.data.personen === 'frei' ? x.data.personenFrei : x.data.personen; });
    set('hBestellart', art.join(', '));
    set('hAuswahl', zeilen.join('\n'));
    set('hAnlass', anl.join(', '));
    set('hPersonen', pers.join(', '));
    set('hTermin', datumLang(S.termin));
    set('hUebergabe', S.uebergabe === 'liefern' ? 'Lieferung' : 'Abholung');
    set('hZeit', S.uebergabe === 'abholen' ? (S.zeit === 'anders' ? S.zeitAnders : S.zeit) : S.lieferzeit);
    set('hAdresse', S.uebergabe === 'liefern' ? S.adresse : '');
    set('hPreis', p ? p + ' (Richtpreis' + (S.uebergabe === 'liefern' ? ', zzgl. Lieferung' : '') + ')' : '');
    set('hName', S.name.trim()); set('hMail', S.mail.trim()); set('hTel', S.tel.trim()); set('hNachricht', S.nachricht); set('hNewsletter', S.newsletter ? 'ja' : ''); set('hKeineErinnerung', S.keineErinnerung ? 'ja' : '');
    set('hZusammenfassung', ['Anfrage mit ' + items.length + (items.length === 1 ? ' Position' : ' Positionen') + ':'].concat(zeilen).concat(['', 'Termin: ' + datumLang(S.termin), 'Übergabe: ' + (S.uebergabe === 'liefern' ? 'Lieferung' + (S.adresse ? ' nach ' + S.adresse : '') : 'Abholung ' + (S.zeit === 'anders' ? S.zeitAnders : S.zeit))]).concat(p ? ['Richtpreis: ' + p] : []).join('\n'));
    var d = S.termin ? S.termin.split('-').reverse().join('.') : '';
    var kurz = items.map(function (x) { return x.titel.replace(/^\d+ × /, ''); }).slice(0, 3).join(', ') + (items.length > 3 ? ' …' : '');
    set('fsubject', 'Anfrage · ' + kurz + (anl.length ? ' · ' + anl[0] : '') + (d ? ' · ' + d : '') + ' · ' + S.name.trim());
    if (fileInput.parentNode !== fileHome) fileHome.appendChild(fileInput);
    var btnText = btnNext.textContent;
    btnNext.disabled = true; btnNext.textContent = 'Wird gesendet …';
    var daten = {};
    Array.prototype.forEach.call(form.querySelectorAll('input[type=hidden], input[name=bot-field]'), function (el) { if (el.name) daten[el.name] = el.value; });
    window.sfSenden('tortenanfrage', daten, fileInput.files && fileInput.files[0]).then(function (r) {
      if (r && r.ok) {
        try { sessionStorage.removeItem(KEY); sessionStorage.setItem('sf-gesendet', '1'); } catch (e) { }
        location.href = '/danke/';
        return;
      }
      btnNext.disabled = false; btnNext.textContent = btnText;
      fehlerText = (r && r.fehler && r.fehler.length > 20 ? r.fehler + ' ' : 'Das hat leider nicht geklappt. Bitte versuch es gleich noch einmal ') +
        'oder ruf mich an: ' + (D.site && D.site.telefon || '0677 620 84 787') + '. Deine Angaben bleiben gespeichert.';
      render(false); var e = stage.querySelector('.af-err'); if (e) e.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  /* ---------- Start ---------- */
  laden();
  var q = new URLSearchParams(location.search);
  var hatKorb = alleItems().length > 0;
  if (q.get('torte') && sorteNach(q.get('torte'))) { itemZuruecksetzen(); S.weg = 'klassiker'; S.sorte = q.get('torte'); idx = 2; }
  else if (q.get('weg') && WEGNAME[q.get('weg')] && (q.get('weg') !== 'kekse' || weihnachtenAn)) {
    itemZuruecksetzen(); S.weg = q.get('weg'); idx = 1;
    if (S.weg === 'wunsch' && q.get('anlass')) { var an = q.get('anlass'); if ((A.anlaesse || []).indexOf(an) > -1) { S.anlass = an; idx = 2; } }
    if (S.weg === 'wunsch' && q.get('druck')) { S.dekor['Essbarer Fotodruck (Foto oder Motiv)'] = true; S.dekorOffen = true; }
  }
  else if (hatKorb && S.phase === 'item' && !S.weg) { S.phase = 'ende'; idx = 0; }
  else if (!hatKorb && S.phase === 'ende') { S.phase = 'item'; idx = 0; }
  if (S.weg === 'klassiker' && idx === 2) S.phase = 'item';
  if (q.get('weg') || q.get('torte')) S.phase = 'item';
  if (idx >= schritte().length) idx = 0;
  try { history.replaceState({ af: idx, ph: S.phase }, '', location.pathname + location.search + (idx ? '#' + schritte()[idx] : '')); } catch (e) { }
  render(false);
})();
