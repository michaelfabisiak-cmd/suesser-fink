/* Süßer Fink · Nest: Weihnachten (Packliste)
   Nur Kekse und Weihnachtsprodukte, Torten bleiben draußen. Aufgebaut wie Anjutas Keks-Excel:
   Abholung, Kunde, Kanal, Zahlung, Gebinde, Mischung/Sorten als Kürzel, Zimtsterne, Elisen, Aranzini, Stollen klein/groß, Betrag.
   „Gepackt“ steht im Sheet (Spalte „Gepackt“, Script v23) und gilt damit auf Laptop, Tablet und Handy gleich.
   Häkchen, die ein Gerät vorher nur bei sich gespeichert hatte, werden beim ersten Laden einmalig ins Sheet übernommen.
   Drucken auf A4 quer, Herunterladen als Excel (CSV). */
(function () {
  'use strict';
  var URL_SCRIPT = 'https://script.google.com/macros/s/AKfycbyZyFvddXPg7hKZQNbWyEa4aS_FhcTI4axRd7tznned8RWLDbnRt6IzFf8noaa8Q-7Gkw/exec';
  var KEY_NAME = 'sf-zentrale-key', PACK_KEY = 'sf-weihnachten-gepackt';
  var SORTEN = [['Vanillekipferl', 'VK'], ['Ischler', 'Isch'], ['Linzeraugen', 'LA'], ['Pistazientaler', 'PT'], ['Linzerkipferl', 'LK'],
    ['Eisenbahner', 'EB'], ['Lebkuchen-Polos', 'LebP'], ['Nougatschnitten', 'NS'], ['Schoko-Orangen-Neros', 'SON'], ['Marillensterne', 'MS']];
  var KURZ = {}; SORTEN.forEach(function (s) { KURZ[s[0]] = s[1]; });
  var DAZU = [
    { id: 'zimt', kopf: 'Zimtst.', re: /zimtstern/i },
    { id: 'elisen', kopf: 'Elisen', re: /elisen/i },
    { id: 'aranzini', kopf: 'Aranzini', re: /aranzini/i },
    { id: 'stk', kopf: 'Stollen kl.', re: /stollen[^,]*\b250\s*g|stollen klein/i },
    { id: 'stg', kopf: 'Stollen gr.', re: /stollen[^,]*\b500\s*g|stollen gro/i }
  ];
  var WEIHNACHT = /kekse? (im goldkarton|in der keksdose)|kekssackerl|zimtstern|elisen|aranzini|stollen|weihnachtsb|lebkuchen(?!-polo)|linzertorte/i;
  var KANAL = { 'E-Mail': 'M', 'Mail': 'M', 'Telefon': 'T', 'WhatsApp': 'W', 'Persönlich': 'P', 'Markt': 'P', 'Instagram': 'I' };
  var WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], WTL = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var MON = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  var ZEITEN = [['woche', 'Nächste 7 Tage', 7], ['zwei', 'Nächste 14 Tage', 14], ['xmas', 'Bis Weihnachten', null], ['alle', 'Alle kommenden', 9999], ['saison', 'Ganze Saison', 0]];
  var ALLE = [], ZEIT = 'xmas', TAB = 'pack', MIT_NEU = true, MIT_ABGEHOLT = false;

  function $(i) { return document.getElementById(i); }
  function R() { return window.SFR; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function key() { try { return localStorage.getItem(KEY_NAME) || ''; } catch (e) { return ''; } }
  function heute() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function plus(n) { var d = heute(); d.setDate(d.getDate() + n); return d; }
  function eur(n) { n = Number(n) || 0; return '€ ' + n.toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function zahl(v) { if (typeof v === 'number') return v; var m = String(v || '').replace(/\./g, '').match(/(\d+(?:,\d{1,2})?)/); return m ? Number(m[1].replace(',', '.')) : 0; }
  function minuten(t) { var m = String(t || '').match(/(\d{1,2})(?:[:.](\d{2}))?/); if (!m) return /vorm|^vm/i.test(t) ? 540 : /mittag/i.test(t) ? 720 : /nachm|^nm/i.test(t) ? 900 : 9999; return (+m[1]) * 60 + (+(m[2] || 0)); }
  var PACK = {}, GELADEN = 0, LAEUFT = {};
  function gepackt() { return PACK; }
  function aktion(obj) {
    return fetch(URL_SCRIPT + '?key=' + encodeURIComponent(key()), {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(obj), redirect: 'follow'
    }).then(function (r) { return r.json(); }).then(function (j) { if (!j || !j.ok) throw new Error((j && j.fehler) || 'Fehler'); return j; });
  }
  /* Sofort anzeigen, im Hintergrund ins Sheet schreiben. Klappt das nicht, Häkchen zurück und Bescheid geben. */
  function setzGepackt(nr, an) {
    if (an) PACK[nr] = 1; else delete PACK[nr];
    LAEUFT[nr] = (LAEUFT[nr] || 0) + 1;
    aktion({ aktion: 'gepackt', nr: nr, wert: !!an }).catch(function () {
      if (an) delete PACK[nr]; else PACK[nr] = 1;
      R().toast('„Gepackt“ konnte nicht gespeichert werden. Bitte Internet prüfen und nochmal antippen.', true);
      if (location.hash === '#weihnachten') zeichne();
    }).then(function () { LAEUFT[nr]--; });
  }
  /* Alte Häkchen, die nur auf diesem Gerät lagen (bis Nest v15), einmalig ins Sheet übernehmen */
  function altesUebernehmen() {
    var alt = {}; try { alt = JSON.parse(localStorage.getItem(PACK_KEY) || '{}'); } catch (e) { }
    var nrs = Object.keys(alt).filter(function (nr) { return !PACK[nr] && ALLE.some(function (a) { return String(a.nr) === nr; }); });
    if (!nrs.length) { try { localStorage.removeItem(PACK_KEY); } catch (e) { } return; }
    nrs.forEach(function (nr) { PACK[nr] = 1; });
    Promise.all(nrs.map(function (nr) { return aktion({ aktion: 'gepackt', nr: nr, wert: true }); })).then(function () {
      try { localStorage.removeItem(PACK_KEY); } catch (e) { }
      R().toast(nrs.length + (nrs.length === 1 ? ' Häkchen' : ' Häkchen') + ' von diesem Gerät ins Nest übernommen ✓');
    }).catch(function () { /* bleibt lokal liegen, nächster Versuch beim nächsten Laden */ });
  }

  function holen() {
    return fetch(URL_SCRIPT + '?key=' + encodeURIComponent(key()) + '&t=' + Date.now(), { redirect: 'follow' })
      .then(function (r) { return r.json(); }).then(function (j) { if (!j.ok) throw new Error(j.fehler || 'Fehler'); return j.anfragen || []; });
  }

  /* „2 × Kekse im Goldkarton 1000 g, bunte Mischung ohne Vanillekipferl (€ 108,-) · Sorten: … · Hinweis: …“ */
  function keks(p) {
    var teile = String(p).split(' · '), kopf = teile[0], n = 1, m = kopf.match(/^(\d+)\s*[×x]\s*/);
    if (m) { n = +m[1]; kopf = kopf.slice(m[0].length); }
    kopf = kopf.replace(/\s*\(\s*€[^)]*\)/, '').trim();
    var k = kopf.match(/^(?:Kekse? (im Goldkarton|in der Keksdose)|(Kekssackerl))\s+(\d+)\s*g\s*,?\s*(.*)$/i);
    if (!k) return null;
    var art = k[2] ? 'Sackerl' : (/gold/i.test(k[1]) ? 'Goldkarton' : 'Dose'), rest = (k[4] || '').trim();
    var sorten = [], hinweis = '';
    teile.slice(1).forEach(function (t) {
      if (/^Sorten:/i.test(t)) sorten = t.replace(/^Sorten:\s*/i, '').replace(/\s*\(gleichmäßig aufgeteilt\)/i, '').split(/,\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
      else if (/^(Hinweis|Inhalt):/i.test(t)) { if (/^Hinweis/i.test(t)) hinweis = t.replace(/^Hinweis:\s*/i, ''); }
      else if (!/^(Verpackung|Größe):/i.test(t)) hinweis = hinweis ? hinweis + ' · ' + t : t;
    });
    var misch;
    if (sorten.length) misch = sorten.map(function (s) { return KURZ[s] || s; }).join(' · ');
    else if (/^bunte mischung/i.test(rest) || !rest) {
      misch = 'Bunte Mischung' + rest.replace(/^bunte mischung/i, '').replace(/ohne\s+(.+)$/i, function (_, l) {
        return 'ohne ' + l.split(/,\s*/).map(function (s) { return KURZ[s] || s; }).join(', ');
      });
    } else if (/^eigene auswahl/i.test(rest)) misch = 'Eigene Auswahl';
    else if (/^sonderwunsch/i.test(rest)) misch = 'Sonderwunsch';
    else misch = rest;
    return { n: n, art: art, g: +k[3], misch: misch.trim(), hinweis: hinweis };
  }
  function zerlege(a) {
    var kekse = [], dazu = {}, sonst = [];
    a.pos.forEach(function (p) {
      var k = keks(p); if (k) { kekse.push(k); return; }
      var roh = String(p).replace(/\s*\(\s*€[^)]*\)/, '').trim(), n = 1, m = roh.match(/^(\d+)\s*[×x]\s*/);
      if (m) { n = +m[1]; roh = roh.slice(m[0].length); }
      for (var i = 0; i < DAZU.length; i++) if (DAZU[i].re.test(roh)) { dazu[DAZU[i].id] = (dazu[DAZU[i].id] || 0) + n; return; }
      sonst.push((n > 1 ? n + ' × ' : '') + roh);
    });
    return { kekse: kekse, dazu: dazu, sonst: sonst };
  }
  function norm(r) {
    var tag = r['Termin (Datum)'] ? new Date(r['Termin (Datum)']) : null; if (tag) tag.setHours(0, 0, 0, 0);
    var pos = String(r['Positionen'] || '').split('\n').filter(Boolean).map(function (p) { return p.replace(/^\d+\.\s*/, ''); });
    var notiz = String(r['Notiz'] || ''), re = (notiz.match(/Rechnung\s+(RG\S+)/i) || [])[1] || String(r['Rechnung'] || '');
    var a = {
      nr: r['Nr'], status: r['Status'] || 'Neu', name: String(r['Name'] || ''), tel: String(r['Telefon'] || ''), tag: tag, zeit: String(r['Uhrzeit'] || ''),
      uebergabe: r['Übergabe'] || 'Abholung', adresse: r['Lieferadresse'] || '', quelle: r['Bestellart'] === 'Manuell' ? (r['Quelle'] || '') : 'Website',
      gepackt: !!r['Gepackt'], bba: String(r['Zahlung'] || '').toUpperCase() === 'BBA', bezahlt: r['Bezahlt'] === true, abgeholt: r['Abgeholt'] === true || r['Status'] === 'Abgeholt',
      rechnung: re, betrag: zahl(r['Betrag €']) || zahl(r['Richtpreis']), notiz: notiz.replace(/\s*·?\s*aus Keks-Excel übernommen/, '').replace(/Rechnung\s+RG\S+\s*·?\s*/i, '').trim(),
      nachricht: String(r['Nachricht'] || ''), pos: pos
    };
    if (/^[1-9]\d{6,}$/.test(a.tel)) a.tel = '0' + a.tel;
    var z = zerlege(a); a.kekse = z.kekse; a.dazu = z.dazu; a.sonst = z.sonst;
    return a;
  }
  function zahlung(a) { return a.bezahlt ? 'bezahlt' : a.bba ? 'BBA' : a.rechnung ? 'Rechnung' : ''; }
  function kanal(a) { return a.quelle === 'Website' ? 'Web' : (KANAL[a.quelle] || ''); }
  /* Ganze Saison: 1. Oktober bis 31. Jänner, inklusive schon abgeholter Bestellungen (für die Jahresauswertung) */
  function saison() { var h = heute(), j = h.getMonth() >= 6 ? h.getFullYear() : h.getFullYear() - 1; return [new Date(j, 9, 1), new Date(j + 1, 1, 1)]; }
  function bis() { var z = ZEITEN.filter(function (x) { return x[0] === ZEIT; })[0]; return z[2] === null ? new Date(heute().getFullYear(), 11, 25) : plus(z[2]); }
  function liste() {
    var h = heute(), b = bis();
    return ALLE.filter(function (a) {
      if (a.status === 'Storniert' || !a.tag) return false;
      if (!MIT_NEU && a.status !== 'Bestätigt' && a.status !== 'Abgeholt') return false;
      if (ZEIT === 'saison') { var sz = saison(); return a.tag >= sz[0] && a.tag < sz[1]; }
      if (!MIT_ABGEHOLT && a.abgeholt) return false;
      return a.tag >= h && a.tag < b;
    }).sort(function (x, y) { return x.tag - y.tag || minuten(x.zeit) - minuten(y.zeit) || x.name.localeCompare(y.name); });
  }
  function keksKopf(k) { return (k.n > 1 ? k.n + ' × ' : '') + k.art + ' ' + k.g + ' g'; }
  function tagKopf(d) { return WTL[d.getDay()] + ', ' + d.getDate() + '. ' + MON[d.getMonth()]; }

  /* ---------- Seite ---------- */
  function seite(still) {
    var main = $('main');
    if (!still) R().laden(true, 'Weihnachtsbestellungen werden geladen …');
    return holen().then(function (roh) {
      R().laden(false);
      ALLE = roh.map(norm).filter(function (a) { return a.pos.some(function (p) { return WEIHNACHT.test(p); }); });
      var neu = {};
      ALLE.forEach(function (a) { if (a.gepackt) neu[a.nr] = 1; });
      Object.keys(LAEUFT).forEach(function (nr) { if (LAEUFT[nr] > 0) { if (PACK[nr]) neu[nr] = 1; else delete neu[nr]; } });   // gerade gespeicherte Häkchen nicht überschreiben
      PACK = neu; GELADEN = Date.now();
      altesUebernehmen();
      zeichne(main);
    });
  }
  /* Packen zu zweit: wenn das Nest wieder in den Vordergrund kommt, frisch laden (Häkchen vom anderen Gerät) */
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && location.hash === '#weihnachten' && Date.now() - GELADEN > 20000 && !document.getElementById('wnOverlay'))
      seite(true).catch(function () { });
  });
  function zeichne(main) {
    main = main || $('main');
    var L = liste(), g = gepackt(), offen = L.filter(function (a) { return !g[a.nr]; }).length;
    var h = '<div class="zf wn"><div class="zf-kopf"><div><h1>Weihnachten</h1><p class="zf-sub">Nur Kekse und Weihnachtsprodukte, Torten bleiben draußen. Zum Einpacken in der Backstube.</p></div>' +
      '<div class="kd-knoepfe"><button class="btn btn-sec btn-klein" id="wnCsv">⬇ Als Excel</button><button class="btn btn-acc btn-klein" id="wnDruck">🖨 Drucken</button></div></div>' +
      '<div class="wn-leiste"><div class="wn-chips">' + ZEITEN.map(function (z) { return '<button data-z="' + z[0] + '" class="' + (ZEIT === z[0] ? 'on' : '') + '">' + z[1] + '</button>'; }).join('') + '</div>' +
      '<div class="wn-opt"><label><input type="checkbox" id="wnNeu"' + (MIT_NEU ? ' checked' : '') + '> auch unbestätigte</label>' + (ZEIT === 'saison' ? '<label class="wn-hinweis">inkl. abgeholte</label>' : '<label><input type="checkbox" id="wnAbg"' + (MIT_ABGEHOLT ? ' checked' : '') + '> auch abgeholte</label>') + '</div></div>' +
      '<div class="wn-kpi"><div class="card"><b>' + L.length + '</b><span>Bestellungen</span></div><div class="card"><b>' + offen + '</b><span>noch zu packen</span></div>' +
      '<div class="card"><b>' + L.reduce(function (s, a) { return s + a.kekse.reduce(function (t, k) { return t + k.n; }, 0); }, 0) + '</b><span>Kartons, Dosen, Sackerl</span></div>' +
      '<div class="card"><b>' + eur(L.reduce(function (s, a) { return s + a.betrag; }, 0)).replace(/,00$/, ',-') + '</b><span>Bestellwert</span></div></div>' +
      '<div class="wn-tabs"><button data-t="pack" class="' + (TAB === 'pack' ? 'on' : '') + '">Packliste</button><button data-t="menge" class="' + (TAB === 'menge' ? 'on' : '') + '">Verpackungen &amp; Stückzahlen</button></div>';
    h += TAB === 'pack' ? packliste(L, g) : mengen(L);
    main.innerHTML = h + '</div>';
    [].forEach.call(main.querySelectorAll('[data-z]'), function (b) { b.onclick = function () { ZEIT = b.dataset.z; if (ZEIT === 'saison') TAB = 'menge'; zeichne(); }; });
    [].forEach.call(main.querySelectorAll('[data-t]'), function (b) { b.onclick = function () { TAB = b.dataset.t; zeichne(); }; });
    $('wnNeu').onchange = function () { MIT_NEU = this.checked; zeichne(); };
    if ($('wnAbg')) $('wnAbg').onchange = function () { MIT_ABGEHOLT = this.checked; zeichne(); };
    [].forEach.call(main.querySelectorAll('[data-pack]'), function (c) { c.onchange = function () { setzGepackt(c.dataset.pack, c.checked); zeichne(); }; });
    [].forEach.call(main.querySelectorAll('[data-nr]'), function (x) { x.onclick = function () { if (window.SFAnfragen) window.SFAnfragen.detail(x.dataset.nr); }; });
    $('wnDruck').onclick = druck;
    $('wnCsv').onclick = csv;
  }
  function zahlTag(z) { return z === 'BBA' ? '<span class="wn-zahl bba">BBA</span>' : z === 'bezahlt' ? '<span class="wn-zahl bez">bezahlt</span>' : z === 'Rechnung' ? '<span class="wn-zahl re">Rechnung</span>' : '<span class="wn-null">–</span>'; }
  function packliste(L, g) {
    if (!L.length) return '<div class="card zf-leer">In diesem Zeitraum gibt es keine Weihnachtsbestellung.</div>';
    var h = '<div class="wn-tab-wrap"><table class="wn-t"><thead><tr><th class="c">Gepackt</th><th>Uhrzeit</th><th>Kunde</th><th class="c">Per</th><th>Zahlung</th><th>Kekse</th>' +
      DAZU.map(function (d) { return '<th class="c">' + d.kopf + '</th>'; }).join('') + '<th>Notiz</th><th class="r">€</th></tr></thead><tbody>', t = '';
    L.forEach(function (a) {
      var k = a.tag.toDateString();
      if (k !== t) { t = k; var n = L.filter(function (x) { return x.tag.toDateString() === k; }).length; h += '<tr class="tag"><td colspan="' + (8 + DAZU.length) + '">' + tagKopf(a.tag) + '<small>' + n + (n === 1 ? ' Bestellung' : ' Bestellungen') + '</small></td></tr>'; }
      var pk = !!g[a.nr];
      h += '<tr class="' + (pk ? 'gepackt' : '') + '"><td class="c"><input type="checkbox" class="wn-check" data-pack="' + esc(a.nr) + '"' + (pk ? ' checked' : '') + ' aria-label="gepackt"></td>' +
        '<td class="nw"><b>' + esc(a.zeit || '–') + '</b></td>' +
        '<td class="kunde"><button class="wn-name" data-nr="' + esc(a.nr) + '">' + esc(a.name) + '</button><small>' + esc(a.tel) + (a.uebergabe === 'Lieferung' ? '<br>🚚 Lieferung' + (a.adresse ? ': ' + esc(a.adresse) : '') : '') + (a.status === 'Neu' || a.status === 'Rückfrage offen' ? '<br><span class="wn-warn">noch nicht bestätigt</span>' : '') + '</small></td>' +
        '<td class="c"><span class="wn-kanal" title="' + esc(a.quelle) + '">' + esc(kanal(a) || '–') + '</span></td><td>' + zahlTag(zahlung(a)) + '</td>' +
        '<td class="keks">' + (a.kekse.length ? a.kekse.map(function (x) { return '<b>' + esc(keksKopf(x)) + '</b><small>' + esc(x.misch) + '</small>' + (x.hinweis ? '<small class="wn-hin">⚠ ' + esc(x.hinweis) + '</small>' : ''); }).join('') : '<span class="wn-null">–</span>') + '</td>' +
        DAZU.map(function (d) { return '<td class="c">' + (a.dazu[d.id] ? '<b>' + a.dazu[d.id] + '</b>' : '<span class="wn-null">–</span>') + '</td>'; }).join('') +
        '<td class="wn-notiz">' + esc([a.sonst.join(', '), a.notiz].filter(Boolean).join(' · ')) + '</td>' +
        '<td class="r">' + (a.betrag ? eur(a.betrag) : '') + '</td></tr>';
    });
    return h + '</tbody></table></div><p class="wn-legende"><b>Kürzel:</b> ' + SORTEN.map(function (s) { return s[1] + ' = ' + s[0]; }).join(' · ') +
      '<br><b>Per:</b> T Telefon · M Mail · W WhatsApp · P persönlich · Web Website &nbsp; · &nbsp; „Gepackt“ sehen alle deine Geräte.</p>';
  }
  function zaehle(L) {
    var geb = {}, dazu = {};
    L.forEach(function (a) {
      a.kekse.forEach(function (k) { var x = k.art + ' ' + k.g + ' g'; geb[x] = (geb[x] || 0) + k.n; });
      DAZU.forEach(function (d) { if (a.dazu[d.id]) dazu[d.kopf] = (dazu[d.kopf] || 0) + a.dazu[d.id]; });
    });
    return { geb: geb, dazu: dazu };
  }
  function mengen(L) {
    var z = zaehle(L), stk = 0, kg = 0;
    L.forEach(function (a) { a.kekse.forEach(function (k) { stk += k.n; kg += k.n * k.g / 1000; }); });
    var summe = '<div class="card wn-summe"><h3 class="wn-h">Kekse gesamt' + (ZEIT === 'saison' ? ' · ganze Saison' : '') + '</h3><p><b>' +
      kg.toLocaleString('de-AT', { maximumFractionDigits: 1 }) + ' kg</b> in ' + stk + ' Kartons, Dosen und Sackerl · ' + L.length + (L.length === 1 ? ' Bestellung' : ' Bestellungen') + ' · ' +
      eur(L.reduce(function (s, a) { return s + a.betrag; }, 0)).replace(/,00$/, ',-') + ' Bestellwert</p></div>';
    function zeilen(o) { var k = Object.keys(o).sort(function (a, b) { return a.localeCompare(b, 'de', { numeric: true }); }); return k.length ? k.map(function (x) { return '<li><span>' + esc(x) + '</span><b>' + o[x] + ' Stück</b></li>'; }).join('') : '<li><span>–</span></li>'; }
    return summe + '<div class="wn-grid"><div class="card"><h3 class="wn-h">Verpackungen</h3><ul class="wn-liste">' + zeilen(z.geb) + '</ul></div>' +
      '<div class="card"><h3 class="wn-h">Weihnachtsprodukte</h3><ul class="wn-liste">' + zeilen(z.dazu) + '</ul></div></div>';
  }

  /* ---------- Drucken ---------- */
  function druck() {
    var L = liste(), z = ZEITEN.filter(function (x) { return x[0] === ZEIT; })[0][1];
    if (!L.length) { R().toast('Hier gibt es nichts zum Drucken.'); return; }
    var alt = $('wnOverlay'); if (alt) alt.remove();
    var o = document.createElement('div'); o.id = 'wnOverlay'; o.className = 'wn-ov';
    var rows = '', t = '';
    L.forEach(function (a) {
      var k = a.tag.toDateString();
      if (k !== t) { t = k; rows += '<tr class="tag"><td colspan="' + (8 + DAZU.length) + '">' + tagKopf(a.tag) + '</td></tr>'; }
      rows += '<tr><td class="c"><span class="box"></span></td><td><b>' + esc(a.zeit) + '</b></td><td><b>' + esc(a.name) + '</b><br><span class="g">' + esc(a.tel) + (a.uebergabe === 'Lieferung' ? ' · Lieferung' : '') + '</span></td>' +
        '<td class="c">' + esc(kanal(a)) + '</td><td>' + esc(zahlung(a)) + '</td>' +
        '<td>' + a.kekse.map(function (x) { return '<b>' + esc(keksKopf(x)) + '</b> ' + esc(x.misch) + (x.hinweis ? ' <b>⚠ ' + esc(x.hinweis) + '</b>' : ''); }).join('<br>') + '</td>' +
        DAZU.map(function (d) { return '<td class="c">' + (a.dazu[d.id] || '') + '</td>'; }).join('') +
        '<td class="klein">' + esc([a.sonst.join(', '), a.notiz].filter(Boolean).join(' · ')) + '</td><td class="r">' + (a.betrag ? eur(a.betrag) : '') + '</td></tr>';
    });
    o.innerHTML = '<div class="wn-leiste2"><div><b>Packliste drucken · A4 quer</b><small>' + L.length + ' Bestellungen · ' + esc(z) + '</small></div>' +
      '<div class="sz-knoepfe"><button class="btn btn-sec" id="wnZu">Schließen</button><button class="btn btn-acc" id="wnGo">🖨 Drucken</button></div></div>' +
      '<div class="wn-blatt"><div class="kopf"><h2>Packliste Weihnachten</h2><small>' + esc(z) + ' · Stand ' + new Date().toLocaleDateString('de-AT') + ' · Süßer Fink</small></div>' +
      '<table><thead><tr><th class="c">✓</th><th>Uhr</th><th>Kunde</th><th class="c">Per</th><th>Zahlung</th><th>Kekse</th>' + DAZU.map(function (d) { return '<th class="c">' + d.kopf + '</th>'; }).join('') + '<th>Notiz</th><th class="r">€</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="leg">' + SORTEN.map(function (s) { return s[1] + ' = ' + s[0]; }).join(' · ') + ' &nbsp;|&nbsp; T Telefon · M Mail · W WhatsApp · P persönlich</p></div>';
    function zu() { o.remove(); document.body.classList.remove('wn-druckt'); }
    o.querySelector('#wnZu').onclick = zu;
    o.querySelector('#wnGo').onclick = function () {
      var st = $('wnPage'); if (!st) { st = document.createElement('style'); st.id = 'wnPage'; document.head.appendChild(st); }
      st.textContent = '@media print{@page{size:A4 landscape;margin:9mm}}';
      document.body.classList.add('wn-druckt'); window.print();
    };
    window.addEventListener('afterprint', function () { document.body.classList.remove('wn-druckt'); });
    document.body.appendChild(o);
  }

  /* ---------- Excel (CSV mit Strichpunkt, öffnet sich direkt in Excel) ---------- */
  function csv() {
    var L = liste(); if (!L.length) { R().toast('Hier gibt es nichts herunterzuladen.'); return; }
    var q = function (v) { v = String(v == null ? '' : v); return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var kopf = ['Abholtag', 'Uhrzeit', 'Name', 'Telefon', 'Per', 'Zahlung', 'Rechnung', 'Kekse', 'Mischung / Sorten', 'Hinweis'].concat(DAZU.map(function (d) { return d.kopf; })).concat(['Lieferung', 'Notiz', 'Betrag €', 'Nr']);
    var zeilen = [kopf];
    L.forEach(function (a) {
      zeilen.push([a.tag.toLocaleDateString('de-AT'), a.zeit, a.name, a.tel, kanal(a), zahlung(a), a.rechnung,
        a.kekse.map(keksKopf).join(' / '), a.kekse.map(function (k) { return k.misch; }).join(' / '), a.kekse.map(function (k) { return k.hinweis; }).filter(Boolean).join(' / ')]
        .concat(DAZU.map(function (d) { return a.dazu[d.id] || ''; }))
        .concat([a.uebergabe === 'Lieferung' ? (a.adresse || 'ja') : '', [a.sonst.join(', '), a.notiz].filter(Boolean).join(' · '), a.betrag ? String(a.betrag).replace('.', ',') : '', a.nr]));
    });
    var text = '﻿' + zeilen.map(function (z) { return z.map(q).join(';'); }).join('\r\n');
    var url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    var l = document.createElement('a'); l.href = url; l.download = 'Weihnachten-Packliste-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(l); l.click(); setTimeout(function () { URL.revokeObjectURL(url); l.remove(); }, 1000);
  }

  window.SFWeihnachten = { seite: seite, norm: norm, keks: keks };
})();
