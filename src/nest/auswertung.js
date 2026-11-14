/* Süßer Fink · Nest: Auswertung (im Bereich Kunden)
   Was geht gut, wonach wird gefragt, wann und woher kommen die Bestellungen, was steht in den nächsten Wochen an.
   Rechnet nur im Browser aus den Anfragen, speichert nichts. Umsatz = Betrag € der bestätigten und erledigten Bestellungen. */
(function () {
  'use strict';
  var URL_SCRIPT = 'https://script.google.com/macros/s/AKfycbyZyFvddXPg7hKZQNbWyEa4aS_FhcTI4axRd7tznned8RWLDbnRt6IzFf8noaa8Q-7Gkw/exec';
  var KEY_NAME = 'sf-zentrale-key';
  var MON = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  var WT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  var FEST = ['Bestätigt', 'Abgeholt'];
  var ALLE = [], ZEIT = 'jahr';

  function $(i) { return document.getElementById(i); }
  function R() { return window.SFR; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function key() { try { return localStorage.getItem(KEY_NAME) || ''; } catch (e) { return ''; } }
  function eur(n) { n = Math.round((Number(n) || 0) * 100) / 100; return '€ ' + n.toLocaleString('de-AT', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + (n % 1 ? '' : ',-'); }
  function zahl(v) { if (typeof v === 'number') return v; var m = String(v || '').replace(/\./g, '').match(/(\d+(?:,\d{1,2})?)/); return m ? Number(m[1].replace(',', '.')) : 0; }
  function datum(v) { if (!v) return null; var d = new Date(v); return isNaN(d) ? null : d; }
  function prozent(a, b) { return b ? Math.round(a / b * 100) + ' %' : '–'; }

  function holen() {
    return fetch(URL_SCRIPT + '?key=' + encodeURIComponent(key()) + '&t=' + Date.now(), { redirect: 'follow' })
      .then(function (r) { return r.json(); }).then(function (j) { if (!j.ok) throw new Error(j.fehler || 'Fehler'); return j.anfragen || []; });
  }

  /* Eine Position zerlegen: „2 × Kekse im Goldkarton 1000 g, bunte Mischung (€ 108,-) · Sorten: …“ */
  function position(p) {
    p = String(p || '').replace(/^\d+\.\s*/, '').trim();
    var teile = p.split(' · '), kopf = teile[0], n = 1, preis = 0, m;
    if ((m = kopf.match(/^(\d+)\s*×\s*(.+)$/))) { n = +m[1]; kopf = m[2]; }
    if ((m = kopf.match(/\(€\s*([\d.,]+)/))) preis = zahl(m[1]);
    kopf = kopf.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim().replace(/,\s*(bunte Mischung|eigene Auswahl)$/i, '');
    var sorten = [];
    teile.slice(1).forEach(function (t) {
      var s = t.match(/^(Sorten|Geschmack|Sorte|Inhalt):\s*(.+)$/i);
      if (s && !/bunte Mischung/i.test(s[2])) s[2].replace(/\(.*?\)/g, '').split(',').forEach(function (x) { x = x.trim(); if (x) sorten.push(x); });
      if (/^Wunschtorte/i.test(t)) kopf = 'Wunschtorte';
    });
    if (/^Wunschtorte/i.test(p) || /^Wunschtorte/i.test(kopf)) kopf = 'Wunschtorte';
    if (!kopf || /^Preis folgt/i.test(kopf)) kopf = '';
    return { name: kopf, n: n, preis: preis, sorten: sorten };
  }
  function norm(r) {
    return {
      nr: r['Nr'], status: r['Status'] || 'Neu', mail: String(r['E-Mail'] || '').trim().toLowerCase(), name: r['Name'] || '',
      eingang: datum(r['Eingang']), tag: datum(r['Termin (Datum)']), betrag: zahl(r['Betrag €']) || zahl(r['Richtpreis']),
      pos: String(r['Positionen'] || '').split('\n').filter(Boolean).map(position).filter(function (p) { return p.name; }),
      art: String(r['Bestellart'] || ''), anlass: String(r['Anlass'] || '').trim(), quelle: r['Quelle'] || 'Website',
      uebergabe: r['Übergabe'] || 'Abholung', zeit: String(r['Uhrzeit'] || '')
    };
  }
  function imZeitraum(a) {
    var d = a.eingang || a.tag; if (!d) return ZEIT === 'alles';
    var h = new Date();
    if (ZEIT === '30') return (h - d) / 864e5 <= 30;
    if (ZEIT === 'jahr') return d.getFullYear() === h.getFullYear();
    return true;
  }
  function zaehle(liste, f) { var o = {}; liste.forEach(function (a) { [].concat(f(a)).forEach(function (k) { if (k) o[k] = (o[k] || 0) + 1; }); }); return o; }
  function top(o, n) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a] || a.localeCompare(b); }).slice(0, n || 8).map(function (k) { return { name: k, wert: o[k] }; }); }

  /* Waagrechte Balken, eine Farbe, Wert daneben in Schrift, Hinweis beim Drüberfahren */
  function balken(liste, form, tip) {
    if (!liste.length) return '<p class="kd-leer">Noch keine Daten.</p>';
    var max = Math.max.apply(null, liste.map(function (x) { return x.wert; })) || 1;
    return '<ul class="aw-bar">' + liste.map(function (x) {
      return '<li title="' + esc(tip ? tip(x) : x.name + ': ' + form(x.wert)) + '"><span class="aw-l">' + esc(x.name) + '</span><span class="aw-s"><span style="width:' + Math.max(2, Math.round(x.wert / max * 100)) + '%"></span></span><span class="aw-w">' + esc(form(x.wert)) + '</span></li>';
    }).join('') + '</ul>';
  }
  /* Senkrechte Säulen (Wochentage, Wochen) */
  function saeulen(liste, form) {
    var max = Math.max.apply(null, liste.map(function (x) { return x.wert; })) || 1;
    return '<div class="aw-col">' + liste.map(function (x) {
      return '<div class="aw-c" title="' + esc(x.name + ': ' + form(x.wert)) + '"><span class="aw-cw">' + (x.wert ? esc(form(x.wert)) : '') + '</span><span class="aw-cb"><span style="height:' + (x.wert ? Math.max(3, Math.round(x.wert / max * 100)) : 0) + '%"></span></span><span class="aw-cl">' + esc(x.name) + '</span></div>';
    }).join('') + '</div>';
  }

  function seite() {
    var main = $('main');
    if (!key()) { main.innerHTML = '<div class="zf"><h1>Auswertung</h1><div class="card">Bitte zuerst einmal „Anfragen“ öffnen und den Zugangsschlüssel eingeben.</div></div>'; return Promise.resolve(); }
    R().laden(true, 'Auswertung wird gerechnet …');
    return holen().then(function (l) { R().laden(false); ALLE = l.map(norm); zeichne(); })
      .catch(function () { R().laden(false); main.innerHTML = '<div class="zf"><h1>Auswertung</h1><div class="card">Konnte gerade nicht geladen werden. Bitte Seite neu laden.</div></div>'; });
  }

  function zeichne() {
    var L = ALLE.filter(imZeitraum), fest = L.filter(function (a) { return FEST.indexOf(a.status) >= 0; });
    var umsatz = fest.reduce(function (s, a) { return s + a.betrag; }, 0);
    var kunden = {}; fest.forEach(function (a) { var k = a.mail || a.name.toLowerCase(); kunden[k] = (kunden[k] || 0) + 1; });
    var wieder = Object.keys(kunden).filter(function (k) { return kunden[k] > 1; }).length;
    var vorlauf = L.filter(function (a) { return a.eingang && a.tag; }).map(function (a) { return Math.max(0, Math.round((a.tag - a.eingang) / 864e5)); });
    var vl = vorlauf.length ? Math.round(vorlauf.reduce(function (s, x) { return s + x; }, 0) / vorlauf.length) : 0;

    // Was gut geht: Menge und Umsatz je Produkt (nur fixe Bestellungen)
    var menge = {}, eurP = {};
    fest.forEach(function (a) { a.pos.forEach(function (p) { menge[p.name] = (menge[p.name] || 0) + p.n; eurP[p.name] = (eurP[p.name] || 0) + p.preis; }); });
    // Wonach gefragt wird: alle Anfragen, auch offene und abgesagte
    var gefragt = zaehle(L, function (a) { return a.pos.map(function (p) { return p.name; }); });
    var sorten = zaehle(L, function (a) { return [].concat.apply([], a.pos.map(function (p) { return p.sorten; })); });
    var anlass = zaehle(L.filter(function (a) { return a.anlass && a.anlass !== 'Einfach so'; }), function (a) { return a.anlass; });
    var abgesagt = L.filter(function (a) { return a.status === 'Storniert'; });
    var offen = L.filter(function (a) { return a.status === 'Neu' || a.status === 'Rückfrage offen'; });
    // Wann
    var wt = [0, 0, 0, 0, 0, 0, 0]; fest.forEach(function (a) { if (a.tag) wt[(a.tag.getDay() + 6) % 7]++; });
    var zeiten = zaehle(fest.filter(function (a) { return a.uebergabe === 'Abholung' && /\d/.test(a.zeit); }), function (a) { var m = a.zeit.match(/(\d{1,2})[:.]?(\d{2})?/); return m ? (+m[1]) + ' Uhr' : ''; });
    // Woher
    var quelle = zaehle(L, function (a) { return a.quelle; });
    var ueb = zaehle(fest, function (a) { return a.uebergabe; });
    // Ausblick: nächste 6 Wochen, bestätigt vs. noch offen
    var heute = new Date(); heute.setHours(0, 0, 0, 0);
    var montag = new Date(heute); montag.setDate(heute.getDate() - (heute.getDay() + 6) % 7);
    var wochen = [];
    for (var w = 0; w < 6; w++) {
      var von = new Date(montag); von.setDate(montag.getDate() + w * 7); var bis = new Date(von); bis.setDate(von.getDate() + 7);
      var drin = ALLE.filter(function (a) { return a.tag && a.tag >= von && a.tag < bis; });
      wochen.push({
        name: von.getDate() + '. ' + MON[von.getMonth()],
        wert: drin.filter(function (a) { return FEST.indexOf(a.status) >= 0; }).reduce(function (s, a) { return s + a.betrag; }, 0),
        n: drin.filter(function (a) { return FEST.indexOf(a.status) >= 0; }).length,
        offen: drin.filter(function (a) { return a.status === 'Neu' || a.status === 'Rückfrage offen'; }).length
      });
    }
    var kommend = ALLE.filter(function (a) { return a.tag && a.tag >= heute && FEST.indexOf(a.status) >= 0; });
    // Verlauf nach Monat (Umsatz), nur wenn es mehr als einen Monat gibt
    var monate = {};
    ALLE.filter(function (a) { return FEST.indexOf(a.status) >= 0 && a.tag; }).forEach(function (a) { var k = a.tag.getFullYear() + '-' + String(a.tag.getMonth() + 1).padStart(2, '0'); monate[k] = (monate[k] || 0) + a.betrag; });
    var mk = Object.keys(monate).sort().slice(-12);

    var zr = [['30', 'Letzte 30 Tage'], ['jahr', 'Dieses Jahr'], ['alles', 'Alles']];
    var h = '<div class="zf kd aw">' + umschalter('aus') +
      '<div class="zf-kopf"><div><h1>Auswertung</h1><p class="zf-sub">Was gut geht, wonach gefragt wird und was als Nächstes ansteht. Umsatz zählt nur bestätigte und erledigte Bestellungen.</p></div>' +
      '<div class="zf-reiter aw-zeit">' + zr.map(function (z) { return '<button data-z="' + z[0] + '" class="' + (ZEIT === z[0] ? 'on' : '') + '">' + z[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="kd-zahlen aw-zahlen">' +
      kachel(L.length, 'Anfragen', offen.length ? offen.length + ' davon noch offen' : 'keine offen') +
      kachel(prozent(fest.length, L.length - offen.length), 'werden zur Bestellung', fest.length + ' bestätigt, ' + abgesagt.length + ' abgesagt') +
      kachel(eur(umsatz), 'Umsatz', 'Ø ' + eur(fest.length ? umsatz / fest.length : 0) + ' pro Bestellung') +
      kachel(vl ? vl + ' Tage' : '–', 'Vorlauf im Schnitt', 'zwischen Anfrage und Termin') + '</div>' +

      '<div class="aw-raster">' +
      karte('Was gut geht', 'Bestellte Stück je Produkt', balken(top(menge, 8), function (v) { return v + ' ×'; }, function (x) { return x.name + ': ' + x.wert + ' Stück, ' + eur(eurP[x.name] || 0); })) +
      karte('Wo der Umsatz herkommt', 'Umsatz je Produkt', balken(top(eurP, 8).filter(function (x) { return x.wert > 0; }), eur)) +
      karte('Wonach gefragt wird', 'Alle Anfragen, auch offene und abgesagte', balken(top(gefragt, 8), function (v) { return v + '×'; })) +
      karte('Beliebte Sorten und Geschmäcker', 'Aus eigenen Kekszusammenstellungen und Wunschtorten', balken(top(sorten, 8), function (v) { return v + '×'; })) +
      karte('Anlässe', 'Wofür bei dir bestellt wird', balken(top(anlass, 6), function (v) { return v + '×'; })) +
      karte('Woher die Anfragen kommen', '', balken(top(quelle, 6), function (v) { return v + '×'; }) +
        '<p class="aw-klein">' + Object.keys(ueb).map(function (k) { return esc(k) + ': ' + ueb[k]; }).join(' · ') + '</p>') +
      karte('An welchen Tagen abgeholt wird', 'Bestätigte Bestellungen nach Wochentag', saeulen(WT.map(function (n, i) { return { name: n, wert: wt[i] }; }), function (v) { return String(v); })) +
      karte('Beliebte Abholzeiten', '', balken(top(zeiten, 6), function (v) { return v + '×'; })) +
      '</div>' +

      '<div class="card aw-ausblick"><div class="aw-kh"><div><h3>Ausblick: die nächsten 6 Wochen</h3><p>Bestätigter Umsatz je Woche. Darunter, wie viele Anfragen in der Woche noch offen sind.</p></div>' +
      '<div class="aw-gross"><b>' + eur(kommend.reduce(function (s, a) { return s + a.betrag; }, 0)) + '</b><span>schon fix, ' + kommend.length + ' Bestellungen</span></div></div>' +
      saeulen(wochen, eur) + '<div class="aw-offen">' + wochen.map(function (w) { return '<span>' + (w.offen ? w.offen + ' offen' : '') + '</span>'; }).join('') + '</div></div>' +

      (mk.length > 1 ? '<div class="card aw-verlauf"><h3>Umsatz nach Monat</h3>' + saeulen(mk.map(function (k) { var p = k.split('-'); return { name: MON[+p[1] - 1] + ' ' + p[0].slice(2), wert: monate[k] }; }), eur) + '</div>' : '') +
      '<p class="kd-fuss">Wiederkehrende Kundinnen und Kunden im Zeitraum: ' + wieder + ' von ' + Object.keys(kunden).length + '. Kassa-Verkäufe (ready2order, Markt) sind noch nicht dabei.</p></div>';
    $('main').innerHTML = h; window.scrollTo(0, 0);
    if (window.SFBrot) window.SFBrot([['Kunden', 'kunden'], 'Auswertung']);
    [].forEach.call(document.querySelectorAll('.aw-zeit button'), function (b) { b.onclick = function () { ZEIT = b.dataset.z; zeichne(); }; });
    umschalterBinden();
  }
  function kachel(wert, was, klein) { return '<div class="card"><b>' + esc(wert) + '</b><span>' + esc(was) + '</span>' + (klein ? '<small>' + esc(klein) + '</small>' : '') + '</div>'; }
  function karte(titel, sub, inhalt) { return '<div class="card aw-karte"><h3>' + esc(titel) + '</h3>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + inhalt + '</div>'; }

  /* Umschalter oben im Bereich Kunden: Kartei | Auswertung */
  function umschalter(aktiv) {
    return '<div class="aw-schalter"><button data-zu="kartei" class="' + (aktiv === 'kartei' ? 'on' : '') + '">Kundenkartei</button><button data-zu="aus" class="' + (aktiv === 'aus' ? 'on' : '') + '">Auswertung</button></div>';
  }
  function umschalterBinden() {
    [].forEach.call(document.querySelectorAll('.aw-schalter button'), function (b) {
      b.onclick = function () { if (b.dataset.zu === 'aus') seite(); else if (window.SFKunden) window.SFKunden.liste(); };
    });
  }

  window.SFAuswertung = { seite: seite, umschalter: umschalter, umschalterBinden: umschalterBinden, _position: position };
})();
