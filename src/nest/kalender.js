/* Süßer Fink · Nest: Kalender mit ausgebuchten Tagen
   Zeigt pro Tag, wie viele Anfragen/Bestellungen schon da sind. Ein Tag kann gesperrt werden (Urlaub, Markt, voll),
   dann ist er im Anfrage-Formular der Website nicht mehr wählbar. Optional: Höchstzahl pro Tag, dann sperrt sich ein Tag von selbst.
   Speichert über das Anfragen-Script (Blatt „Kalender“ und „Einstellungen“). */
(function () {
  'use strict';
  var URL_SCRIPT = 'https://script.google.com/macros/s/AKfycbyZyFvddXPg7hKZQNbWyEa4aS_FhcTI4axRd7tznned8RWLDbnRt6IzFf8noaa8Q-7Gkw/exec';
  var KEY_NAME = 'sf-zentrale-key';
  var MON = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  var WT = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var AKTIV = ['Neu', 'Rückfrage offen', 'Bestätigt', 'Abgeholt'];
  var K = { gesperrt: {}, max: 0 }, ANF = [], MONAT = null, GEWAEHLT = '';

  function $(i) { return document.getElementById(i); }
  function R() { return window.SFR; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function key() { try { return localStorage.getItem(KEY_NAME) || ''; } catch (e) { return ''; } }
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function ausIso(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function heuteIso() { return iso(new Date()); }
  function minuten(t) { var m = String(t || '').match(/(\d{1,2})(?:[:.](\d{2}))?/); return m ? (+m[1]) * 60 + (+(m[2] || 0)) : 9999; }
  function lang(s) { var d = ausIso(s); return WT[d.getDay()] + ', ' + d.getDate() + '. ' + MON[d.getMonth()]; }

  function hole(was) {
    return fetch(URL_SCRIPT + '?key=' + encodeURIComponent(key()) + (was ? '&was=' + was : '') + '&t=' + Date.now(), { redirect: 'follow' })
      .then(function (r) { return r.json(); }).then(function (j) { if (!j.ok) throw new Error(j.fehler || 'Fehler'); return j; });
  }
  function senden(obj) {
    return fetch(URL_SCRIPT + '?key=' + encodeURIComponent(key()), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(obj), redirect: 'follow' })
      .then(function (r) { return r.json(); }).then(function (j) { if (!j.ok) throw new Error(j.fehler || 'Fehler'); return j; });
  }

  /* Anfragen pro Tag (gleiche Regel wie im Script: alles außer Storniert) */
  function proTag() {
    var z = {};
    ANF.forEach(function (a) {
      if (AKTIV.indexOf(a['Status']) < 0 || !a['Termin (Datum)']) return;
      var d = new Date(a['Termin (Datum)']); if (isNaN(d)) return;
      var k = iso(d); (z[k] = z[k] || []).push(a);
    });
    return z;
  }
  function zustand(tag, n) {
    if (K.gesperrt[tag] != null) return 'gesperrt';
    if (K.max && n >= K.max) return 'voll';
    if (K.max && n >= Math.max(1, K.max - 1)) return 'fast';
    return n ? 'belegt' : 'frei';
  }

  function seite() {
    var main = $('main');
    if (!key()) { main.innerHTML = '<div class="zf"><h1>Kalender</h1><div class="card">Bitte zuerst einmal „Anfragen“ öffnen und den Zugangsschlüssel eingeben.</div></div>'; return Promise.resolve(); }
    R().laden(true, 'Kalender wird geladen …');
    return Promise.all([hole('kalender'), hole('')]).then(function (r) {
      R().laden(false);
      K = r[0]; K.gesperrt = K.gesperrt || {}; ANF = r[1].anfragen || [];
      if (!MONAT) { var h = new Date(); MONAT = new Date(h.getFullYear(), h.getMonth(), 1); }
      zeichne();
    }).catch(function () {
      R().laden(false);
      main.innerHTML = '<div class="zf"><h1>Kalender</h1><div class="card">Der Kalender konnte gerade nicht geladen werden. Bitte Seite neu laden.</div></div>';
    });
  }

  function zeichne() {
    var z = proTag(), heute = heuteIso();
    var gesperrtAb = Object.keys(K.gesperrt).filter(function (t) { return t >= heute; }).sort();
    var h = '<div class="zf kl"><div class="zf-kopf"><div><h1>Kalender</h1><p class="zf-sub">Wie voll ist welcher Tag? Tipp einen Tag an, um die Bestellungen zu sehen oder ihn zu sperren. Gesperrte Tage kann auf der Website niemand mehr wählen.</p></div>' +
      '<button class="btn btn-sec btn-klein" id="klUrlaub">Zeitraum sperren</button></div>' +
      '<div class="kl-oben"><div class="card kl-max"><b>Höchstens pro Tag</b><p>Ab so vielen Anfragen ist ein Tag automatisch ausgebucht. Leer lassen = keine Grenze, dann sperrst nur du.</p>' +
      '<div class="kl-max-zeile"><input type="number" min="1" max="50" id="klMax" value="' + (K.max || '') + '" placeholder="z. B. 6"><span>Anfragen</span><button class="btn btn-acc btn-klein" id="klMaxOk">Speichern</button></div></div>' +
      '<div class="card kl-legende"><b>So liest du den Kalender</b><ul>' +
      '<li><i class="kl-f frei"></i>frei</li><li><i class="kl-f belegt"></i>schon etwas da</li>' + (K.max ? '<li><i class="kl-f fast"></i>fast voll</li><li><i class="kl-f voll"></i>voll, sperrt sich selbst</li>' : '') +
      '<li><i class="kl-f gesperrt"></i>von dir gesperrt</li></ul>' +
      (gesperrtAb.length ? '<p class="kl-kl">Gesperrt: ' + gesperrtAb.slice(0, 6).map(function (t) { return esc(lang(t).replace(/^\w+, /, '')); }).join(' · ') + (gesperrtAb.length > 6 ? ' …' : '') + '</p>' : '') + '</div></div>' +
      '<div class="kl-wrap"><div class="card kl-monat">' + monat(z, heute) + '</div><div class="kl-seite" id="klSeite">' + tagPanel(z) + '</div></div></div>';
    $('main').innerHTML = h;
    if (window.SFBrot) window.SFBrot(['Kalender']);
    binden(z);
  }

  function monat(z, heute) {
    var j = MONAT.getFullYear(), m = MONAT.getMonth(), erster = new Date(j, m, 1), off = (erster.getDay() + 6) % 7, tage = new Date(j, m + 1, 0).getDate();
    var h = '<div class="kl-mkopf"><button class="kl-nav" id="klVor" aria-label="Monat zurück">‹</button><h2>' + MON[m] + ' ' + j + '</h2><button class="kl-nav" id="klNach" aria-label="Monat vor">›</button></div>' +
      '<div class="kl-grid"><span class="kl-wt">Mo</span><span class="kl-wt">Di</span><span class="kl-wt">Mi</span><span class="kl-wt">Do</span><span class="kl-wt">Fr</span><span class="kl-wt">Sa</span><span class="kl-wt">So</span>';
    for (var i = 0; i < off; i++) h += '<span></span>';
    for (var t = 1; t <= tage; t++) {
      var d = iso(new Date(j, m, t)), n = (z[d] || []).length, st = zustand(d, n), vorbei = d < heute;
      var balken = K.max ? Math.min(100, Math.round(n / K.max * 100)) : Math.min(100, n * 20);
      h += '<button class="kl-tag ' + st + (vorbei ? ' vorbei' : '') + (d === heute ? ' heute' : '') + (d === GEWAEHLT ? ' sel' : '') + '" data-tag="' + d + '"' + (vorbei ? ' disabled' : '') + '>' +
        '<span class="kl-nr">' + t + '</span>' +
        (st === 'gesperrt' ? '<span class="kl-zahl">gesperrt</span>' : n ? '<span class="kl-zahl">' + n + (K.max ? ' / ' + K.max : '') + '</span>' : '') +
        (n && st !== 'gesperrt' ? '<span class="kl-balken"><span style="width:' + balken + '%"></span></span>' : '') + '</button>';
    }
    return h + '</div>';
  }

  /* Rechte Spalte: gewählter Tag mit Bestellungen, Backstuben-Summe und Sperren */
  function tagPanel(z) {
    if (!GEWAEHLT) return '<div class="card kl-hinweis"><b>Tipp einen Tag an</b><p>Dann siehst du, was an dem Tag schon bestellt ist, und kannst ihn sperren.</p></div>';
    var l = (z[GEWAEHLT] || []).slice().sort(function (a, b) { return minuten(a['Uhrzeit']) - minuten(b['Uhrzeit']); });
    var gesp = K.gesperrt[GEWAEHLT] != null, st = zustand(GEWAEHLT, l.length);
    var summe = {};
    l.forEach(function (a) {
      String(a['Positionen'] || '').split('\n').filter(String).forEach(function (p) {
        var m = p.replace(/^\d+\.\s*/, '').split(' · ')[0].replace(/\s*\(.*?\)\s*/g, ' ').trim();
        var n = 1, mm = m.match(/^(\d+)\s*×\s*(.+)$/); if (mm) { n = +mm[1]; m = mm[2]; }
        m = m.replace(/,\s*(bunte Mischung|eigene Auswahl)$/i, ''); if (!m || /^Preis folgt/i.test(m)) return;
        summe[m] = (summe[m] || 0) + n;
      });
    });
    var h = '<div class="card kl-panel"><div class="kl-ptitel"><h3>' + esc(lang(GEWAEHLT)) + '</h3><span class="zf-pill ' + ({ gesperrt: 'p-wart', voll: 'p-neu', fast: 'p-wart' }[st] || 'p-best') + '">' +
      ({ gesperrt: 'gesperrt', voll: 'ausgebucht', fast: 'fast voll', belegt: 'noch frei', frei: 'frei' }[st]) + '</span></div>';
    h += l.length ? '<ul class="kl-best">' + l.map(function (a) {
      var fest = a['Status'] === 'Bestätigt' || a['Status'] === 'Abgeholt';
      return '<li data-nr="' + esc(a['Nr']) + '" class="' + (fest ? '' : 'blass') + '"><span class="z">' + esc((a['Übergabe'] || 'Abholung') + (a['Uhrzeit'] ? ' · ' + a['Uhrzeit'] : '')) + '</span><b>' + esc(a['Name']) + '</b>' +
        '<small>' + esc(String(a['Positionen'] || '').split('\n').map(function (p) { return p.replace(/^\d+\.\s*/, '').split(' · ')[0].replace(/\s*\(€.*?\)/g, ''); }).join(', ')) + '</small>' +
        (fest ? '' : '<small class="kl-offen">noch nicht bestätigt</small>') + '</li>';
    }).join('') + '</ul>' : '<p class="kd-leer">Noch nichts bestellt.</p>';
    var s = Object.keys(summe);
    if (s.length) h += '<div class="kl-summe"><b>Zusammen für die Backstube</b><ul>' + s.sort(function (a, b) { return summe[b] - summe[a]; }).map(function (k) { return '<li><span>' + summe[k] + ' ×</span> ' + esc(k) + '</li>'; }).join('') + '</ul></div>';
    h += '<div class="kl-sperre">' + (gesp
      ? '<p><b>Dieser Tag ist gesperrt.</b>' + (K.gesperrt[GEWAEHLT] ? ' <span>' + esc(K.gesperrt[GEWAEHLT]) + '</span>' : '') + '</p><button class="btn btn-sec" id="klFrei">Wieder freigeben</button>'
      : '<label for="klNotiz">Notiz (nur für dich)</label><input id="klNotiz" placeholder="z. B. Urlaub, Adventmarkt, schon voll"><button class="btn btn-acc" id="klSperr">Tag sperren</button><small>Auf der Website ist der Tag dann nicht mehr wählbar. Was schon bestellt ist, bleibt.</small>') + '</div></div>';
    return h;
  }

  function binden(z) {
    $('klVor').onclick = function () { MONAT = new Date(MONAT.getFullYear(), MONAT.getMonth() - 1, 1); zeichne(); };
    $('klNach').onclick = function () { MONAT = new Date(MONAT.getFullYear(), MONAT.getMonth() + 1, 1); zeichne(); };
    [].forEach.call(document.querySelectorAll('.kl-tag'), function (b) { b.onclick = function () { GEWAEHLT = b.dataset.tag; zeichne(); var p = $('klSeite'); if (p && window.innerWidth < 900) p.scrollIntoView({ behavior: 'smooth' }); }; });
    [].forEach.call(document.querySelectorAll('.kl-best li'), function (li) { li.onclick = function () { if (window.SFAnfragen && window.SFAnfragen.liste) window.SFAnfragen.liste().then(function () { window.SFAnfragen.detail(li.dataset.nr); }); }; });
    $('klMaxOk').onclick = function () {
      var v = Number($('klMax').value) || 0;
      R().laden(true, 'Wird gespeichert …');
      senden({ aktion: 'kalender_max', max: v }).then(function () { R().laden(false); K.max = v; R().toast(v ? 'Gespeichert: höchstens ' + v + ' pro Tag' : 'Keine Grenze mehr'); zeichne(); })
        .catch(function (e) { R().laden(false); R().toast('Hat nicht geklappt: ' + e.message, true); });
    };
    if ($('klSperr')) $('klSperr').onclick = function () { sperren([GEWAEHLT], true, $('klNotiz').value.trim()); };
    if ($('klFrei')) $('klFrei').onclick = function () { sperren([GEWAEHLT], false, ''); };
    $('klUrlaub').onclick = zeitraum;
  }

  function sperren(tage, an, notiz) {
    R().laden(true, an ? 'Wird gesperrt …' : 'Wird freigegeben …');
    var kette = Promise.resolve();
    tage.forEach(function (t) { kette = kette.then(function () { return senden({ aktion: 'tag_sperren', datum: t, gesperrt: an, notiz: notiz }); }).then(function () { if (an) K.gesperrt[t] = notiz; else delete K.gesperrt[t]; }); });
    return kette.then(function () {
      R().laden(false);
      R().toast(tage.length > 1 ? tage.length + ' Tage ' + (an ? 'gesperrt' : 'freigegeben') : (an ? 'Tag gesperrt' : 'Tag wieder frei'));
      zeichne();
    }).catch(function (e) { R().laden(false); R().toast('Hat nicht geklappt: ' + e.message, true); zeichne(); });
  }

  /* Urlaub oder Markt-Wochenende: mehrere Tage auf einmal */
  function zeitraum() {
    var m = document.createElement('div'); m.className = 'modal kl-modal';
    m.innerHTML = '<div class="modal-box"><h3>Zeitraum sperren</h3><p>Zum Beispiel für Urlaub. Alle Tage dazwischen sind dann auf der Website nicht wählbar.</p>' +
      '<div class="kl-zr"><label>Von<input type="date" id="klVon" min="' + heuteIso() + '"></label><label>Bis<input type="date" id="klBis" min="' + heuteIso() + '"></label></div>' +
      '<label class="kl-zr-n">Notiz<input id="klZrNotiz" placeholder="z. B. Urlaub"></label>' +
      '<div class="modal-btns"><button class="btn btn-sec" id="klZrNein">Abbrechen</button><button class="btn btn-acc" id="klZrJa">Sperren</button></div></div>';
    document.body.appendChild(m);
    $('klZrNein').onclick = function () { m.remove(); };
    $('klZrJa').onclick = function () {
      var v = $('klVon').value, b = $('klBis').value || v; if (!v) { R().toast('Bitte ein Datum wählen', true); return; }
      if (b < v) { var x = v; v = b; b = x; }
      var tage = [], d = ausIso(v); while (iso(d) <= b && tage.length < 62) { tage.push(iso(d)); d.setDate(d.getDate() + 1); }
      var notiz = $('klZrNotiz').value.trim(); m.remove(); sperren(tage, true, notiz);
    };
  }

  window.SFKalender = { seite: seite };
})();
