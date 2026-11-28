/* Süßer Fink · Nest: Bestellzettel drucken
   Druckt eine oder mehrere Bestellungen als A5-Zettel, aufgebaut wie Anjutas Papierformular
   (KW + Wochentag oben als Ablageschlüssel, Abholung/Lieferung, Kontakt, Anlass, Portionen,
   Positionen mit Preis, Sonstiges, Zahlung, Gesamtpreis, Bestellkanal eingekreist).
   Papier: Standard A4 quer (2 Zettel nebeneinander, Schnittlinie), weil Anjutas Drucker A4 druckt;
   echtes A5 (1 Zettel pro Blatt) bleibt als Umschalter.
   Die Wahl merkt sich das Gerät. Nichts wird gespeichert oder verschickt. */
(function () {
  'use strict';
  var PAPIER_KEY = 'sf-zettel-papier';
  var WT = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var KANAELE = ['Telefon', 'Mail', 'WhatsApp', 'Website', 'Persönlich', 'Markt', 'Instagram'];

  function $(i) { return document.getElementById(i); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function papier() { try { return localStorage.getItem(PAPIER_KEY) === 'A5' ? 'A5' : 'A4'; } catch (e) { return 'A4'; } }
  function setzPapier(p) { try { localStorage.setItem(PAPIER_KEY, p); } catch (e) { } }

  /* ISO-Kalenderwoche, so wie im österreichischen Kalender */
  function kw(d) {
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    var n = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - n);
    var j = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - j) / 864e5 + 1) / 7);
  }
  function datum(d) { return d ? d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear() : ''; }
  function geld(n) {
    if (n === '' || n == null || isNaN(Number(n))) return '';
    return Number(n).toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  /* „Sachertorte, 12 Portionen (€ 54,-)“ → { text: 'Sachertorte, 12 Portionen', preis: 54 } */
  function zerlege(p) {
    var m = String(p).match(/\(\s*€\s*([\d.]+(?:,\d{1,2})?)(?:,-)?\s*\)/);
    var preis = m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : null;
    return { text: String(p).replace(/\s*\(\s*€[^)]*\)/, '').trim(), preis: preis };
  }
  function kanal(a) {
    if (a.art !== 'Manuell') return 'Website';
    var q = String(a.quelle || '');
    if (q === 'E-Mail') return 'Mail';
    return KANAELE.indexOf(q) > -1 ? q : '';
  }
  function kasten(an) { return '<span class="sz-box' + (an ? ' an' : '') + '">' + (an ? '✕' : '') + '</span>'; }

  function zettel(a) {
    var d = a.tag, pos = (a.pos || []).map(zerlege);
    var summe = pos.reduce(function (s, p) { return s + (p.preis || 0); }, 0);
    var gesamt = a.betrag !== '' && a.betrag != null && !isNaN(Number(a.betrag)) ? Number(a.betrag) : (summe || null);
    var leer = Math.max(0, 5 - pos.length), k = kanal(a), lief = a.uebergabe === 'Lieferung';
    var sonst = [a.nachricht, a.notiz].filter(Boolean).join('\n');
    return '<article class="sz">' +
      '<header class="sz-kopf"><div class="sz-marke"><img src="/assets/img/logo-suesser-fink.png" alt=""><div><b>Bestellung</b><small>' + esc(a.nr) + '</small></div></div>' +
      '<div class="sz-ablage"><span>KW ' + (d ? kw(d) : '__') + '</span><b>' + (d ? WT[d.getDay()] : '________') + '</b><small>' + esc(d ? datum(d) : (a.terminText || '')) + '</small></div></header>' +

      '<div class="sz-zeile sz-ueb"><label>' + kasten(!lief) + ' Abholung</label><label>' + kasten(lief) + ' Lieferung</label>' +
      '<div class="sz-f sz-uhr"><span>Uhrzeit</span><b>' + esc(a.zeit || '') + '</b></div></div>' +
      (lief ? '<div class="sz-f"><span>Adresse</span><b>' + esc(a.adresse || '') + '</b></div>' : '') +

      '<div class="sz-block"><div class="sz-f"><span>Name</span><b>' + esc(a.name) + '</b></div>' +
      '<div class="sz-zwei"><div class="sz-f"><span>Tel</span><b>' + esc(a.tel || '') + '</b></div><div class="sz-f"><span>Mail</span><b class="sz-klein">' + esc(a.mail || '') + '</b></div></div></div>' +

      '<div class="sz-zwei sz-block"><div class="sz-f"><span>Anlass</span><b>' + esc(a.anlass || '') + '</b></div><div class="sz-f sz-port"><span>Portionen</span><b>' + esc(a.personen || '') + '</b></div></div>' +

      '<table class="sz-pos"><thead><tr><th>Was · Geschmack · Dekor · Text</th><th>€</th></tr></thead><tbody>' +
      pos.map(function (p) { return '<tr><td>' + esc(p.text) + '</td><td>' + geld(p.preis) + '</td></tr>'; }).join('') +
      new Array(leer + 1).join('<tr class="leer"><td></td><td></td></tr>') + '</tbody></table>' +

      '<div class="sz-sonst"><span>Sonstiges</span><p>' + esc(sonst).replace(/\n/g, '<br>') + '</p></div>' +

      '<div class="sz-fuss"><div class="sz-zahl"><label>' + kasten(a.bba) + ' bar bei Abholung</label><label>' + kasten(!a.bba) + ' Rechnung</label><label>' + kasten(a.bezahlt) + ' bezahlt</label></div>' +
      '<div class="sz-gesamt"><span>Gesamt</span><b>' + (gesamt != null ? '€ ' + geld(gesamt) : '') + '</b></div></div>' +

      '<div class="sz-kanal"><span>Per</span>' + KANAELE.map(function (x) { return '<i class="' + (x === k ? 'an' : '') + '">' + esc(x) + '</i>'; }).join('') +
      '<label class="sz-abg">' + kasten(a.abgeholt) + ' ' + (lief ? 'geliefert' : 'abgeholt') + '</label></div>' +
      '</article>';
  }

  function seiten(liste, p) {
    if (p === 'A5') return liste.map(function (a) { return '<div class="sz-seite a5">' + zettel(a) + '</div>'; }).join('');
    var h = '';
    for (var i = 0; i < liste.length; i += 2) {
      h += '<div class="sz-seite a4">' + zettel(liste[i]) + '<div class="sz-schnitt"></div>' + (liste[i + 1] ? zettel(liste[i + 1]) : '<div class="sz-frei"></div>') + '</div>';
    }
    return h;
  }

  function seitenregel(p) {
    var st = $('szPage');
    if (!st) { st = document.createElement('style'); st.id = 'szPage'; document.head.appendChild(st); }
    st.textContent = '@media print{@page{size:' + (p === 'A5' ? 'A5 portrait' : 'A4 landscape') + ';margin:0}}';
  }

  /* Vorschau mit Papierwahl, dann Drucken */
  function zeige(liste, titel) {
    liste = (liste || []).filter(Boolean);
    if (!liste.length) { if (window.SFR) window.SFR.toast('Hier gibt es keine Bestellung zum Drucken.'); return; }
    var alt = $('szOverlay'); if (alt) alt.remove();
    var p = papier();
    var o = document.createElement('div'); o.id = 'szOverlay'; o.className = 'sz-overlay';
    function zeichne() {
      var blaetter = p === 'A5' ? liste.length : Math.ceil(liste.length / 2);
      o.innerHTML = '<div class="sz-leiste"><div><b>' + esc(titel || (liste.length === 1 ? 'Zettel drucken' : liste.length + ' Zettel drucken')) + '</b>' +
        '<small>' + liste.length + (liste.length === 1 ? ' Bestellung' : ' Bestellungen') + ' · ' + blaetter + (blaetter === 1 ? ' Blatt' : ' Blätter') + '</small></div>' +
        '<div class="sz-papier" role="group" aria-label="Papier"><span>Papier</span>' +
        '<button data-p="A4" class="' + (p === 'A4' ? 'on' : '') + '">A4 · 2 pro Blatt</button><button data-p="A5" class="' + (p === 'A5' ? 'on' : '') + '">A5</button></div>' +
        '<div class="sz-knoepfe"><button class="btn btn-sec" id="szZu">Schließen</button><button class="btn btn-acc" id="szDruck">🖨 Drucken</button></div></div>' +
        '<div class="sz-buehne ' + p.toLowerCase() + '">' + seiten(liste, p) + '</div>';
      [].forEach.call(o.querySelectorAll('.sz-papier button'), function (b) { b.onclick = function () { p = b.dataset.p; setzPapier(p); zeichne(); }; });
      o.querySelector('#szZu').onclick = zu;
      o.querySelector('#szDruck').onclick = function () { seitenregel(p); document.body.classList.add('sz-druckt'); window.print(); };
    }
    function zu() { o.remove(); document.body.classList.remove('sz-druckt'); document.removeEventListener('keydown', esc_); }
    function esc_(e) { if (e.key === 'Escape') zu(); }
    window.addEventListener('afterprint', function () { document.body.classList.remove('sz-druckt'); });
    document.addEventListener('keydown', esc_);
    zeichne();
    document.body.appendChild(o);
  }

  window.SFZettel = { zeige: zeige, html: zettel };
})();
