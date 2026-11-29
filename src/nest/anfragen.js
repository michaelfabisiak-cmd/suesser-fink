/* Süßer Fink · Nest: Anfragen & Bestellungen
   Liest die Anfragen aus Anjutas Google-Sheet (über ihr Apps Script) und verschickt von dort
   Rückfrage, Bestätigung mit Rechnung oder Absage. Alles geht von office@suesser-fink.at raus.
   Der Zugangsschlüssel steht NICHT im Code, er wird einmal pro Gerät eingegeben (localStorage). */
(function () {
  'use strict';
  var URL_SCRIPT = 'https://script.google.com/macros/s/AKfycbyZyFvddXPg7hKZQNbWyEa4aS_FhcTI4axRd7tznned8RWLDbnRt6IzFf8noaa8Q-7Gkw/exec';
  var KEY_NAME = 'sf-zentrale-key';
  var R = function () { return window.SFR; };
  var M = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  var MLANG = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  var WT = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var STAT = {
    'Neu': ['Neu', 'p-neu'], 'Rückfrage offen': ['Rückfrage offen', 'p-wart'], 'Bestätigt': ['Bestätigt', 'p-best'],
    'Abgeholt': ['Erledigt', 'p-erl'], 'Storniert': ['Abgesagt', 'p-erl']
  };
  var DATEN = [], FILTER = 'Neu', GELADEN = 0;

  function $(i) { return document.getElementById(i); }
  function esc(s) { return R().esc(s); }
  function brot(t) { if (window.SFBrot) window.SFBrot(t); }
  function key() { try { return localStorage.getItem(KEY_NAME) || ''; } catch (e) { return ''; } }

  /* ---------- Verbindung zum Script ---------- */
  function holen() {
    return fetch(URL_SCRIPT + '?key=' + encodeURIComponent(key()) + '&t=' + Date.now(), { redirect: 'follow' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok) { var e = new Error(j.fehler || 'Fehler'); e.zugang = /Zugriff/.test(j.fehler || ''); throw e; }
        DATEN = (j.anfragen || []).map(norm); GELADEN = Date.now(); badge(); return DATEN;
      });
  }
  function aktion(obj) {
    return fetch(URL_SCRIPT + '?key=' + encodeURIComponent(key()), {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(obj), redirect: 'follow'
    }).then(function (r) { return r.json(); });
  }

  /* ---------- Daten aufbereiten ---------- */
  /* Detailzeilen weglassen, die schon im Produktnamen stehen.
     „Kekse im Goldkarton 1000 g, bunte Mischung (€ 54,-) · Verpackung: Goldkarton · Größe: 1000 g · Inhalt: Bunte Mischung …“
     → „Kekse im Goldkarton 1000 g, bunte Mischung (€ 54,-)“ */
  function ohneDoppel(p) {
    var teile = String(p).split(' · '), kopf = [], rest = [];
    teile.forEach(function (t) { if (!rest.length && !/^[^:()]{2,30}:\s/.test(t)) kopf.push(t); else rest.push(t); });
    var k = kopf.join(' · ').toLowerCase();
    rest = rest.filter(function (t) {
      var w = t.replace(/^[^:]+:\s*/, '').toLowerCase().trim();
      if (!w || k.indexOf(w) > -1) return false;
      if (/^bunte mischung/.test(w) && k.indexOf('bunte mischung') > -1) return false;
      return true;
    });
    return kopf.concat(rest).join(' · ');
  }
  /* Vorname für die Anrede. Titel weg, Firmen und Abkürzungen ergeben keinen Vornamen.
     Gleiche Logik wie sfVorname() im Anfragen-Script. */
  function vornameAus(n) {
    n = String(n || '').replace(/\s+/g, ' ').trim();
    if (!n) return '';
    if (/(^|[\s,.&(])(gmbh|ges\.?\s?m\.?\s?b\.?\s?h|kg|og|ag|e\.\s?u\.?|gbr|ltd|inc|co|firma|fa|vertrieb\w*|handel\w*|holding|verein|gruppe|team|services?|agentur|kanzlei|praxis|ordination|hotel|restaurant|gasthaus|caf[eé]|schule|kindergarten|magistrat|gemeinde|pfarre|familie|fam)(?=[\s,.&)]|$)/i.test(n)) return '';
    var anrede = /(^|\s)(frau|herr|fr\.|hr\.)(\s|$)/i.test(n);
    n = n.replace(/(^|[\s,.])(univ\.?-?|prof|dr|mag|mag\.a|di|dipl|ing|med|vet|rer|nat|phil|jur|bsc|msc|ba|ma|mba|phd|llm|bed|frau|herr|fr|hr)(\.|(?=[\s,]|$))(-\w+\.?)?/gi, ' ').replace(/\s+/g, ' ').trim();
    if (n.indexOf(',') > 0) { var t = n.split(','); n = t[1].trim() || t[0].trim(); }
    var ws = n.split(' ').filter(function (x) { return /[a-zäöüß]/i.test(x); });
    if (anrede && ws.length < 2) return '';
    var w = ws[0] || '';
    var laut = n === n.toUpperCase();
    if (w.length < 2 || /\d/.test(w) || (/^[A-ZÄÖÜ]{2,5}$/.test(w) && (!laut || w.length <= 3))) return '';
    return w.split('-').map(function (x) { return x.charAt(0).toUpperCase() + (x === x.toUpperCase() || x === x.toLowerCase() ? x.slice(1).toLowerCase() : x.slice(1)); }).join('-');
  }
  /* Anrede: Standard „Sie“ (Guten Tag + voller Name), „Du“ nur, wenn Anjuta es bei der Kundin eingestellt hat.
     Gleiche Logik wie sfNameFuerSie()/sfAnredeZeile() im Anfragen-Script. */
  function nameFuerSie(n) {
    n = String(n || '').replace(/\s+/g, ' ').trim();
    if (!n || n.indexOf('@') >= 0) return '';
    if (/(^|[\s,.&(])(gmbh|ges\.?\s?m\.?\s?b\.?\s?h|kg|og|ag|e\.\s?u\.?|gbr|ltd|inc|co|firma|fa|vertrieb\w*|handel\w*|holding|verein|gruppe|team|services?|agentur|kanzlei|praxis|ordination|hotel|restaurant|gasthaus|caf[eé]|schule|kindergarten|magistrat|gemeinde|pfarre|familie|fam)(?=[\s,.&)]|$)/i.test(n)) return '';
    if (n.split(' ').filter(function (w) { return /[a-zäöüß]{2,}/i.test(w); }).length < 2) return '';
    if (n === n.toUpperCase() || n === n.toLowerCase()) n = n.toLowerCase().replace(/(^|[\s-])([a-zäöüß])/g, function (m, a, b) { return a + b.toUpperCase(); });
    return n;
  }
  function hallo(a) {
    if (a.du) return a.vorname ? 'Hallo ' + a.vorname + ',' : 'Hallo,';
    var n = nameFuerSie(a.name); return n ? 'Guten Tag ' + n + ',' : 'Guten Tag,';
  }
  function istDu(w) { return String(w || '').trim().toLowerCase() === 'du'; }
  /* Gilt die Anrede einer Kundin, gilt sie für alle ihre Anfragen (gleiche E-Mail, sonst gleiche Telefonnummer). */
  function gleicheKundin(x, a) {
    var m1 = String(x.mail || '').toLowerCase(), m2 = String(a.mail || '').toLowerCase();
    if (m1 && m2) return m1 === m2;
    var t1 = String(x.tel || '').replace(/\D/g, ''), t2 = String(a.tel || '').replace(/\D/g, '');
    return !!t1 && t1 === t2 && String(x.name).toLowerCase() === String(a.name).toLowerCase();
  }
  function grussHinweis(du) { return du ? 'Darunter kommt automatisch dein Foto mit „Deine Anjuta“.' : 'Darunter kommt automatisch dein Foto mit „Herzliche Grüße, Anjuta Fink“.'; }
  function anredeSchalter(du) {
    return '<div class="zf-anrede" role="group" aria-label="Anrede"><span>Anrede</span><button type="button" data-an="Sie" class="' + (du ? '' : 'on') + '">Sie</button><button type="button" data-an="Du" class="' + (du ? 'on' : '') + '">Du</button></div>';
  }
  function norm(r) {
    var tag = r['Termin (Datum)'] ? new Date(r['Termin (Datum)']) : null;
    var name = String(r['Name'] || '');
    return {
      nr: r['Nr'], status: r['Status'] || 'Neu', name: name, vorname: vornameAus(r['Vorname']) || vornameAus(name),
      mail: r['E-Mail'] || '', tel: (function (t) { t = String(t || ''); return /^[1-9]\d{6,}$/.test(t) ? '0' + t : t; })(r['Telefon']), art: r['Bestellart'] || '', quelle: r['Quelle'] || '',
      pos: String(r['Positionen'] || '').split('\n').filter(Boolean).map(function (p) { return ohneDoppel(p.replace(/^\d+\.\s*/, '')); }),
      anlass: r['Anlass'] || '', personen: r['Personen'] || '', terminText: /^\d{4}-\d{2}-\d{2}T/.test(String(r['Termin'] || '')) ? '' : (r['Termin'] || ''), tag: tag,
      uebergabe: r['Übergabe'] || 'Abholung', zeit: r['Uhrzeit'] || '', adresse: r['Lieferadresse'] || '',
      richt: typeof r['Richtpreis'] === 'number' ? eur(r['Richtpreis']) : String(r['Richtpreis'] || '').replace(/^€(\d)/, '€ $1'), betrag: r['Betrag €'], nachricht: r['Nachricht'] || '', foto: r['Foto'] || '',
      eingang: r['Eingang'] ? new Date(r['Eingang']) : null, danke: r['Danke-Mail'] ? new Date(r['Danke-Mail']) : null,
      rueckfrage: r['Rückfrage am'] ? new Date(r['Rückfrage am']) : null, bestaetigt: r['Bestätigt am'] ? new Date(r['Bestätigt am']) : null,
      rechnung: r['Rechnung'] || '', abgeholt: r['Abgeholt'] === true, bezahlt: r['Bezahlt'] === true, notiz: r['Notiz'] || '',
      verlauf: String(r['Mail-Verlauf'] || '').split(',').filter(Boolean),
      du: istDu(r['Anrede']), bba: String(r['Zahlung'] || '').toUpperCase() === 'BBA',
      posRoh: String(r['Positionen'] || '').split('\n').filter(Boolean).map(function (p) { return p.replace(/^\d+\.\s*/, ''); })
    };
  }
  function tagLang(d) { return d ? WT[d.getDay()] + ', ' + d.getDate() + '. ' + MLANG[d.getMonth()] : ''; }
  function vor(d) {
    if (!d) return ''; var min = Math.round((Date.now() - d.getTime()) / 60000);
    if (min < 60) return 'vor ' + Math.max(1, min) + ' Min'; var h = Math.round(min / 60); if (h < 24) return 'vor ' + h + ' Std';
    var t = Math.round(h / 24); return t === 1 ? 'gestern' : 'vor ' + t + ' Tagen';
  }
  function uhr(d) { return d ? d.getDate() + '.' + (d.getMonth() + 1) + '., ' + d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0') : ''; }
  function offen() { return DATEN.filter(function (a) { return a.status === 'Neu'; }).length; }
  function badge() {
    var b = document.querySelector('#side button[data-id="anfragen"]'); if (!b) return;
    var x = b.querySelector('.zf-badge'); var n = offen();
    if (!x) { x = document.createElement('span'); x.className = 'zf-badge'; b.appendChild(x); }
    x.textContent = n; x.style.display = n ? '' : 'none';
  }

  /* ---------- Einmalige Einrichtung pro Gerät ---------- */
  function einrichten(main, fehler) {
    R().laden(false);
    main.innerHTML = '<div class="zf"><h1>Willkommen im Nest</h1><div class="card zf-setup">' +
      '<b>Einmalig einrichten</b><p>Damit dieses Gerät deine Anfragen sehen darf, braucht es einmal den Zugangsschlüssel. Michael gibt ihn dir, er steht auch in deinem Sheet im Blatt „Einstellungen“.</p>' +
      (fehler ? '<p class="zf-fehler">' + esc(fehler) + '</p>' : '') +
      '<input type="password" id="zfKey" placeholder="Zugangsschlüssel" autocomplete="off"><button class="btn btn-acc" id="zfKeyOk">Speichern</button></div></div>';
    $('zfKeyOk').onclick = function () {
      var v = $('zfKey').value.trim(); if (!v) return;
      try { localStorage.setItem(KEY_NAME, v); } catch (e) { }
      liste();
    };
  }

  /* ---------- Liste ---------- */
  /* Direktlink aus der Benachrichtigungs-Mail: /nest/?anfrage=SF-1001 bzw. ?nachricht=5 */
  var DEEP = (function () { try { var q = new URLSearchParams(location.search); return { a: q.get('anfrage'), n: q.get('nachricht') }; } catch (x) { return {}; } })();
  function deepWeg() { try { history.replaceState(null, '', location.pathname + location.hash); } catch (x) { } }
  function liste() {
    var main = $('main');
    if (!key()) { einrichten(main); return Promise.resolve(); }
    R().laden(true, 'Anfragen werden geladen …');
    return holen().then(function () { R().laden(false); zeichneListe(); if (DEEP.a) { var d = DEEP.a; DEEP.a = null; deepWeg(); detail(d); } }).catch(function (e) {
      R().laden(false);
      if (e.zugang) { try { localStorage.removeItem(KEY_NAME); } catch (x) { } einrichten(main, 'Der Schlüssel passt nicht. Bitte nochmal eingeben.'); return; }
      main.innerHTML = '<div class="zf"><h1>Anfragen</h1><div class="card">Die Anfragen konnten gerade nicht geladen werden. Bitte prüf das Internet und lade die Seite neu.</div></div>';
    });
  }
  function zeichneListe() {
    var tabs = [['Neu', 'Neu'], ['Rückfrage offen', 'Rückfrage offen'], ['Bestätigt', 'Bestätigt'], ['alle', 'Alle']];
    var h = '<div class="zf"><div class="zf-kopf"><div><h1>Anfragen</h1><p class="zf-sub">Jede Anfrage von der Website landet hier. Die Kundin hat schon automatisch ihre Danke-Mail bekommen.</p></div>' +
      '<div class="kd-knoepfe"><button class="btn btn-sec btn-klein" id="zfNeu">Aktualisieren</button>' + (window.SFBestellung ? '<button class="btn btn-acc btn-klein" id="zfBestNeu2">+ Bestellung eintragen</button>' : '') + '</div></div><div class="zf-reiter">' +
      tabs.map(function (t) {
        var n = t[0] === 'alle' ? DATEN.length : DATEN.filter(function (a) { return a.status === t[0]; }).length;
        return '<button data-f="' + esc(t[0]) + '" class="' + (FILTER === t[0] ? 'on' : '') + '">' + esc(t[1]) + ' <span>' + n + '</span></button>';
      }).join('') + '</div><div class="zf-liste">';
    var l = DATEN.filter(function (a) { return FILTER === 'alle' || a.status === FILTER; })
      .sort(function (a, b) { return (a.tag ? a.tag.getTime() : 9e15) - (b.tag ? b.tag.getTime() : 9e15); });
    l.forEach(function (a) {
      var s = STAT[a.status] || [a.status, 'p-erl'];
      h += '<button class="zf-anf' + (a.status === 'Neu' ? ' neu' : '') + '" data-nr="' + esc(a.nr) + '">' +
        '<div class="zf-dat">' + (a.tag ? '<b>' + a.tag.getDate() + '</b><span>' + M[a.tag.getMonth()] + '</span>' : '<b>?</b>') + '</div>' +
        '<div class="zf-mitte"><div class="zf-t">' + esc(a.name) + (a.anlass ? ' · ' + esc(a.anlass) : '') + '</div>' +
        '<div class="zf-m">' + esc(a.pos.join(', ')) + '</div>' +
        '<div class="zf-m">' + esc(a.uebergabe + (a.zeit ? ', ' + a.zeit : '')) + (a.foto ? ' · 📎 Foto' : '') + (a.bba ? ' · <span class="zf-bba">BBA</span>' : '') + '</div></div>' +
        '<div class="zf-re"><span class="zf-pill ' + s[1] + '">' + esc(s[0]) + '</span><span class="zf-preis">' + esc(a.richt) + '</span><small>' + esc(a.nr) + ' · ' + esc(vor(a.eingang)) + '</small></div></button>';
    });
    if (!l.length) h += '<div class="card zf-leer">Hier ist gerade nichts. 🎉</div>';
    $('main').innerHTML = h + '</div></div>';
    [].forEach.call(document.querySelectorAll('.zf-reiter button'), function (b) { b.onclick = function () { FILTER = b.dataset.f; zeichneListe(); }; });
    [].forEach.call(document.querySelectorAll('.zf-anf'), function (b) { b.onclick = function () { detail(b.dataset.nr); }; });
    $('zfNeu').onclick = function () { liste(); };
    if ($('zfBestNeu2')) $('zfBestNeu2').onclick = function () { window.SFBestellung.neu(); };
  }

  /* ---------- Vorlagen ---------- */
  function terminZeile(a) {
    return a.uebergabe === 'Lieferung' ? 'Lieferung: ' + tagLang(a.tag) + (a.zeit ? ', ' + a.zeit : '') + (a.adresse ? '\n' + a.adresse : '')
      : 'Abholung: ' + tagLang(a.tag) + (a.zeit ? ', ' + a.zeit : '') + '\nHintere Liesingbachstraße 25, 1100 Wien';
  }
  var FIX = { du: ['Damit ist deine Bestellung fix.', 'Deine Rechnung findest du im Anhang. Damit ist deine Bestellung fix.'],
    sie: ['Damit ist Ihre Bestellung fix.', 'Ihre Rechnung finden Sie im Anhang. Damit ist Ihre Bestellung fix.'] };
  var VORL = {
    bestaetigen: function (a, mitRechnung) {
      var f = FIX[a.du ? 'du' : 'sie'], bba = a.bba ? (a.du ? '\n\nBezahlt wird bei der Abholung.' : '\n\nBezahlt wird bequem bei der Abholung.') : '';
      if (a.du) return hallo(a) + '\n\nvielen Dank für deine Anfrage! Sehr gerne backe ich ' + (a.anlass && a.anlass !== 'Einfach so' ? 'für den Anlass „' + a.anlass + '“' : 'für dich') + '.\n\n' +
        a.pos.map(function (p) { return '· ' + p; }).join('\n') + '\n\n' + terminZeile(a) + bba + '\n\n' + (mitRechnung ? f[1] : f[0]) + ' Ich freu mich schon!';
      return hallo(a) + '\n\nvielen Dank für Ihre Anfrage! Sehr gerne backe ich ' + (a.anlass && a.anlass !== 'Einfach so' ? 'für den Anlass „' + a.anlass + '“' : 'für Sie') + '.\n\n' +
        a.pos.map(function (p) { return '· ' + p; }).join('\n') + '\n\n' + terminZeile(a) + bba + '\n\n' + (mitRechnung ? f[1] : f[0]) + ' Ich freue mich schon!';
    },
    rueckfrage: function (a) {
      return a.du ? hallo(a) + '\n\nvielen Dank für deine Anfrage! Bevor ich dir alles fix bestätige, habe ich noch eine kurze Frage:\n\n\n\nAntworte mir einfach auf diese Mail oder ruf mich an: 0677 620 84 787.'
        : hallo(a) + '\n\nvielen Dank für Ihre Anfrage! Bevor ich Ihnen alles fix bestätige, habe ich noch eine kurze Frage:\n\n\n\nAntworten Sie mir gerne auf diese Mail oder rufen Sie mich an: 0677 620 84 787.';
    },
    absagen: function (a) {
      return a.du ? hallo(a) + '\n\nvielen Dank für deine Anfrage, ich hab mich sehr darüber gefreut. Leider bin ich am ' + tagLang(a.tag) + ' schon ausgebucht und kann dir deine Bestellung an diesem Tag nicht zusagen.\n\nWürde dir ein anderer Tag passen? Dann schreib mir einfach, ich schau gerne nach.'
        : hallo(a) + '\n\nvielen Dank für Ihre Anfrage, ich habe mich sehr darüber gefreut. Leider bin ich am ' + tagLang(a.tag) + ' schon ausgebucht und kann Ihnen Ihre Bestellung an diesem Tag nicht zusagen.\n\nWürde Ihnen ein anderer Tag passen? Dann schreiben Sie mir gerne, ich sehe sehr gerne nach.';
    }
  };
  var FRAGEN_DU = ['Wie viele Personen sollen satt werden?', 'Welche Aufschrift wünschst du dir?', 'Gibt es Allergien oder Unverträglichkeiten?', 'Passt dir auch eine andere Uhrzeit?', 'Hast du ein Beispielfoto für mich?'];
  var FRAGEN_SIE = ['Wie viele Personen sollen satt werden?', 'Welche Aufschrift wünschen Sie sich?', 'Gibt es Allergien oder Unverträglichkeiten?', 'Passt Ihnen auch eine andere Uhrzeit?', 'Haben Sie ein Beispielfoto für mich?'];
  function betreffVorlage(t, a) {
    var d = a.du ? ['Deine Bestellung ist fix · ', 'Kurze Frage zu deiner Anfrage · ', 'Deine Anfrage bei Süßer Fink · '] : ['Ihre Bestellung ist fix · ', 'Kurze Frage zu Ihrer Anfrage · ', 'Ihre Anfrage bei Süßer Fink · '];
    return (t === 'bestaetigen' ? d[0] : t === 'rueckfrage' ? d[1] : d[2]) + (a.tag ? tagLang(a.tag) : a.terminText);
  }

  /* ---------- Detail ---------- */
  function detail(nr) {
    var a = DATEN.filter(function (x) { return String(x.nr) === String(nr); })[0]; if (!a) return;
    var s = STAT[a.status] || [a.status, 'p-erl'], art = a.status === 'Neu' ? 'bestaetigen' : (a.status === 'Rückfrage offen' ? 'bestaetigen' : '');
    var verlauf = [];
    if (a.danke) verlauf.push('✓ Danke-Mail automatisch verschickt (' + uhr(a.danke) + ')');
    if (a.rueckfrage) verlauf.push('✓ Rückfrage verschickt (' + uhr(a.rueckfrage) + ')');
    var manuell = a.art === 'Manuell';
    if (manuell) verlauf.push('✓ Eingetragen' + (a.quelle ? ' per ' + a.quelle : '') + (a.eingang ? ' (' + uhr(a.eingang) + ')' : ''));
    var direktBestaetigt = manuell && a.bestaetigt && a.eingang && Math.abs(a.bestaetigt - a.eingang) < 5 * 60000;
    if (a.bestaetigt && !direktBestaetigt) verlauf.push('✓ Bestätigung verschickt (' + uhr(a.bestaetigt) + ')');
    var gmail = a.mail ? 'https://mail.google.com/mail/u/0/#search/' + encodeURIComponent(a.mail) : '';
    var tel = a.tel.replace(/[^\d+]/g, ''), wa = tel.replace(/^0/, '43').replace(/^\+/, '');
    var h = '<div class="zf"><div class="zf-ebar"><button class="btn btn-sec" id="zfZurueck">← Zurück</button><h1>' + esc(a.name) + '</h1><span class="zf-pill ' + s[1] + '">' + esc(s[0]) + '</span>' + (a.bba ? '<span class="zf-pill zf-bba">BBA · Bezahlung bei Abholung</span>' : '') + '<small>' + esc(a.nr) + '</small>' +
      (a.status !== 'Storniert' ? '<button class="btn btn-sec btn-klein zf-bearb" id="zfBearb">✏️ Bestellung ändern</button>' : '') + (window.SFZettel ? '<button class="btn btn-sec btn-klein' + (a.status === 'Storniert' ? ' zf-bearb' : '') + '" id="zfDruck">🖨 Zettel drucken</button>' : '') + '</div>' +
      '<div class="zf-det"><div class="card">' +
      (verlauf.length ? '<div class="zf-auto">' + verlauf.map(esc).join('<br>') + '</div>' : '') +
      '<ul class="zf-zeilen"><li><span>Termin</span><b>' + esc(a.terminText || tagLang(a.tag)) + '</b></li><li><span>' + esc(a.uebergabe) + '</span><b>' + esc(a.zeit || '–') + '</b></li>' +
      (a.adresse ? '<li><span>Adresse</span><b>' + esc(a.adresse) + '</b></li>' : '') +
      (a.anlass ? '<li><span>Anlass</span><b>' + esc(a.anlass) + '</b></li>' : '') +
      (a.personen ? '<li><span>Personen</span><b>' + esc(a.personen) + '</b></li>' : '') +
      '<li><span>Richtpreis</span><b>' + esc(a.richt || '–') + '</b></li></ul>' +
      a.pos.map(function (p) { return '<div class="zf-pos"><b>' + esc(p) + '</b></div>'; }).join('') +
      (a.foto ? '<a class="zf-pos zf-link" href="' + esc(a.foto) + '" target="_blank" rel="noopener"><b>📎 Beispielfoto ansehen</b><small>öffnet in Google Drive</small></a>' : '') +
      (a.nachricht ? '<div class="zf-hinweis"><b>Nachricht:</b> ' + esc(a.nachricht) + '</div>' : '') +
      '<ul class="zf-zeilen" style="margin-top:12px"><li><span>Telefon</span><b>' + esc(a.tel || '–') + '</b></li><li><span>E-Mail</span><b>' + esc(a.mail || '–') + '</b></li></ul>' +
      '<div class="zf-kontakt">' + (tel ? '<a class="btn btn-sec btn-klein" href="tel:' + esc(tel) + '">📞 Anrufen</a><a class="btn btn-sec btn-klein" target="_blank" rel="noopener" href="https://wa.me/' + esc(wa) + '">WhatsApp</a>' : '') +
      (gmail ? '<a class="btn btn-sec btn-klein" target="_blank" rel="noopener" href="' + gmail + '">Mails in Gmail</a>' : '') +
      (window.SFKunden ? '<button class="btn btn-sec btn-klein" id="zfKunde">👤 Kundenkarte</button>' : '') +
      (a.rechnung ? '<a class="btn btn-sec btn-klein" target="_blank" rel="noopener" href="' + esc(a.rechnung) + '">🧾 Rechnung</a>' : '') + '</div>' +
      ((a.status === 'Bestätigt' || a.status === 'Abgeholt') ? '<div class="zf-haken"><label class="zf-sw"><input type="checkbox" id="zfAbgeholt"' + (a.abgeholt ? ' checked' : '') + '> ' + (a.uebergabe === 'Lieferung' ? 'Geliefert' : 'Abgeholt') + '</label><label class="zf-sw"><input type="checkbox" id="zfBezahlt"' + (a.bezahlt ? ' checked' : '') + '> Bezahlt</label></div>' : '') +
      (a.status !== 'Storniert' ? '<div class="zf-bbazeile"><label class="zf-sw"><input type="checkbox" id="zfBBA"' + (a.bba ? ' checked' : '') + '> 💶 Bezahlung bei Abholung (BBA)</label><small>Kein Rechnungsversand, die Kundin zahlt bar oder mit Karte beim Abholen.</small></div>' : '') +
      '<label class="zf-l" for="zfNotiz">Notiz für dich</label><textarea id="zfNotiz" class="zf-notiz" placeholder="z. B. Aufschrift in Gold, Kerze mitgeben …">' + esc(a.notiz) + '</textarea>' +
      '<div class="zf-storno">' + (a.status !== 'Storniert'
        ? '<button type="button" class="btn btn-sec btn-klein" id="zfStorno">✕ Bestellung stornieren</button><small>Die Kundin bekommt keine Mail. Ein Termin im Google Kalender wird gelöscht. Die Bestellung bleibt unter „Abgesagt“ sichtbar.</small>'
        : '<button type="button" class="btn btn-sec btn-klein" id="zfStornoZurueck">↩ Storno zurücknehmen</button><small>Versehentlich storniert? Damit ist sie wieder bestätigt.</small>') + '</div>' +
      '</div>';

    // Antwort-Karte
    h += '<div class="card"><div class="zf-antkopf"><b>Antworten</b>' + anredeSchalter(a.du) + '</div><div class="zf-akt"><button data-a="bestaetigen">Bestätigen</button><button data-a="rueckfrage">Rückfrage</button><button data-a="absagen">Absagen</button></div>' +
      '<div id="zfFragen" class="zf-fragen"></div>' +
      '<label class="zf-l" for="zfBetr">Betreff</label><input type="text" id="zfBetr">' +
      '<label class="zf-l" for="zfTxt">Nachricht <span>(fertig ausgefüllt, du kannst alles ändern)</span></label><textarea id="zfTxt"></textarea>' +
      '<p class="zf-gruss" id="zfGrussH">' + esc(grussHinweis(a.du)) + '</p>' +
      '<div id="zfRechBox" class="zf-rech"><label class="zf-l">Rechnung anhängen <span>(PDF aus deiner Kassa)</span></label>' +
      '<label class="zf-drop" id="zfDrop"><input type="file" id="zfRech" accept="application/pdf,image/*"><span id="zfRechTxt">📄 PDF auswählen oder hierher ziehen</span></label></div>' +
      '<label class="zf-sw" id="zfKal"><input type="checkbox" id="zfKalBox" checked> In meinen Google Kalender eintragen</label>' +
      '<div class="zf-senden"><small>Geht von office@suesser-fink.at raus, eine Kopie landet in deinem Gmail.</small><button class="btn btn-acc" id="zfSend">Senden</button></div></div></div></div>';
    $('main').innerHTML = h; window.scrollTo(0, 0);
    brot([['Anfragen', 'anfragen'], a.name]);

    if ($('zfKunde')) $('zfKunde').onclick = function () { window.SFKunden.oeffne({ mail: a.mail, tel: a.tel, name: a.name }); };
    $('zfZurueck').onclick = function () { brot(['Anfragen']); zeichneListe(); };
    var rech = null;
    function setz(t) {
      art = t;
      [].forEach.call(document.querySelectorAll('.zf-akt button'), function (b) { b.classList.toggle('on', b.dataset.a === t); });
      $('zfTxt').value = VORL[t](a, !!rech);
      $('zfBetr').value = betreffVorlage(t, a);
      var FRAGEN = a.du ? FRAGEN_DU : FRAGEN_SIE; $('zfGrussH').textContent = grussHinweis(a.du);
      $('zfRechBox').style.display = t === 'bestaetigen' ? '' : 'none';
      $('zfKal').style.display = t === 'bestaetigen' ? '' : 'none';
      $('zfFragen').innerHTML = t === 'rueckfrage' ? '<span>Schnell einfügen:</span>' + FRAGEN.map(function (f, i) { return '<button data-i="' + i + '">' + esc(f) + '</button>'; }).join('') : '';
      [].forEach.call(document.querySelectorAll('#zfFragen button'), function (b) {
        b.onclick = function () {
          var ta = $('zfTxt'), f = (a.du ? FRAGEN_DU : FRAGEN_SIE)[+b.dataset.i], v = ta.value, mark = 'eine kurze Frage:\n\n', i = v.indexOf(mark);
          if (i > -1) { var p = i + mark.length; ta.value = v.slice(0, p) + collect(v.slice(p), f); }
          else ta.value = v + '\n· ' + f;
          b.disabled = true;
        };
      });
      $('zfSend').textContent = t === 'bestaetigen' ? (rech ? 'Bestätigung mit Rechnung senden' : 'Bestätigung senden') : t === 'rueckfrage' ? 'Frage senden' : 'Absage senden';
    }
    function collect(rest, f) {
      // Fragen als Liste direkt nach „eine kurze Frage:“ sammeln, Rest der Mail bleibt
      var m = rest.match(/^((?:· [^\n]*\n)*)\n*/); var liste = m ? m[1] : '';
      return liste + '· ' + f + '\n\n' + rest.slice(m ? m[0].length : 0);
    }
    function dateiWahl(file) {
      if (!file) return;
      if (file.size > 15 * 1024 * 1024) { R().toast('Die Datei ist zu groß (max. 15 MB).', true); return; }
      var r = new FileReader();
      r.onload = function () {
        rech = { name: file.name, typ: file.type || 'application/pdf', daten: String(r.result).split(',')[1] };
        $('zfRechTxt').innerHTML = '✓ <b>' + esc(file.name) + '</b> · <u>andere wählen</u>';
        $('zfDrop').classList.add('ok');
        if (art === 'bestaetigen') { var t = $('zfTxt').value, fx = FIX[a.du ? 'du' : 'sie']; if (t.indexOf(fx[1]) < 0) $('zfTxt').value = t.replace(fx[0], fx[1]); $('zfSend').textContent = 'Bestätigung mit Rechnung senden'; }
      };
      r.readAsDataURL(file);
    }
    $('zfRech').onchange = function () { dateiWahl(this.files[0]); };
    var drop = $('zfDrop');
    drop.ondragover = function (e) { e.preventDefault(); drop.classList.add('drag'); };
    drop.ondragleave = function () { drop.classList.remove('drag'); };
    drop.ondrop = function (e) { e.preventDefault(); drop.classList.remove('drag'); dateiWahl(e.dataTransfer.files[0]); };
    [].forEach.call(document.querySelectorAll('.zf-akt button'), function (b) { b.onclick = function () { setz(b.dataset.a); }; });
    setz(art || 'bestaetigen');

    $('zfSend').onclick = function () {
      if (!a.mail) { R().toast('Für diese Anfrage gibt es keine E-Mail-Adresse. Bitte anrufen.', true); return; }
      var txt = $('zfTxt').value.trim(); if (!txt) return;
      var frageTxt = art === 'bestaetigen' ? (rech ? 'Bestätigung mit Rechnung „' + rech.name + '“ an ' + a.mail + ' senden?' : 'Bestätigung OHNE Rechnung an ' + a.mail + ' senden?')
        : art === 'rueckfrage' ? 'Rückfrage an ' + a.mail + ' senden?' : 'Absage an ' + a.mail + ' senden? Die Anfrage wird danach als „Abgesagt“ abgelegt.';
      R().frage(frageTxt, 'Senden', 'Abbrechen').then(function (ok) {
        if (!ok) return;
        R().laden(true, 'Wird verschickt …');
        aktion({ aktion: art, nr: a.nr, anrede: a.du ? 'Du' : 'Sie', betreff: $('zfBetr').value.trim(), text: txt, rechnung: art === 'bestaetigen' ? rech : null, kalender: art === 'bestaetigen' && $('zfKalBox').checked })
          .then(function (r) {
            R().laden(false);
            if (!r || !r.ok) { R().toast('Das hat nicht geklappt: ' + ((r && r.fehler) || 'unbekannter Fehler'), true); return; }
            R().toast(art === 'bestaetigen' ? 'Bestätigung ist raus' + (r.rechnung ? ', Rechnung liegt in Drive' : '') + (r.kalender && r.kalender !== 'fehler' ? ', Termin im Kalender' : '') + ' ✓' : art === 'rueckfrage' ? 'Rückfrage ist raus ✓' : 'Absage ist raus ✓');
            FILTER = art === 'rueckfrage' ? 'Rückfrage offen' : art === 'bestaetigen' ? 'Bestätigt' : 'alle';
            liste();
          }).catch(function () { R().laden(false); R().toast('Verbindung unterbrochen. Bitte in Gmail unter „Gesendet“ schauen, ob die Mail raus ist, bevor du nochmal sendest.', true); });
      });
    };

    // Haken + Notiz speichern sich sofort
    function still(obj, ok) { aktion(obj).then(function (r) { if (r && r.ok) { R().toast(ok); } else R().toast('Speichern hat nicht geklappt.', true); }); }
    if ($('zfAbgeholt')) $('zfAbgeholt').onchange = function () { var v = this.checked; a.abgeholt = v; a.status = v ? 'Abgeholt' : 'Bestätigt'; still({ aktion: 'status', nr: a.nr, status: a.status }, v ? 'Als erledigt markiert ✓' : 'Wieder offen'); };
    if ($('zfBezahlt')) $('zfBezahlt').onchange = function () { var v = this.checked; a.bezahlt = v; still({ aktion: 'bezahlt', nr: a.nr, wert: v }, v ? 'Als bezahlt markiert ✓' : 'Bezahlt entfernt'); };
    if ($('zfBBA')) $('zfBBA').onchange = function () {
      var v = this.checked; a.bba = v;
      still({ aktion: 'zahlung', nr: a.nr, wert: v ? 'BBA' : '' }, v ? 'Bezahlung bei Abholung vermerkt ✓' : 'BBA entfernt');
      detail(a.nr);
    };
    [].forEach.call(document.querySelectorAll('.zf-anrede button'), function (b) {
      b.onclick = function () {
        var du = b.dataset.an === 'Du'; if (du === a.du) return;
        var vorher = $('zfTxt').value, war = VORL[art](a, !!rech);
        DATEN.forEach(function (x) { if (x === a || gleicheKundin(x, a)) x.du = du; });
        [].forEach.call(document.querySelectorAll('.zf-anrede button'), function (y) { y.classList.toggle('on', y === b); });
        if (vorher.trim() === war.trim() || vorher.trim() === '') setz(art);
        else { R().toast(du ? 'Ab jetzt per Du. Dein geänderter Text bleibt, bitte Anrede im Text selbst anpassen.' : 'Ab jetzt per Sie. Dein geänderter Text bleibt, bitte Anrede im Text selbst anpassen.'); $('zfBetr').value = betreffVorlage(art, a); $('zfGrussH').textContent = grussHinweis(a.du); }
        aktion({ aktion: 'anrede', nr: a.nr, mail: a.mail, tel: a.tel, name: a.name, wert: du ? 'Du' : 'Sie' }).then(function (r) {
          if (r && r.ok) R().toast(du ? 'Gemerkt: ' + (a.vorname || a.name) + ' wird ab jetzt geduzt ✓' : 'Gemerkt: ' + a.name + ' wird ab jetzt gesiezt ✓'); else R().toast('Anrede konnte nicht gespeichert werden.', true);
        });
      };
    });
    if ($('zfBearb')) $('zfBearb').onclick = function () { bearbeiten(a); };
    if ($('zfDruck')) $('zfDruck').onclick = function () { window.SFZettel.zeige([a]); };
    function stornoNotiz(txt) {
      var jetzt = new Date(), st = jetzt.getDate() + '.' + (jetzt.getMonth() + 1) + '. ' + String(jetzt.getHours()).padStart(2, '0') + ':' + String(jetzt.getMinutes()).padStart(2, '0');
      a.notiz = (a.notiz ? a.notiz + '\n' : '') + txt + ' am ' + st;
      return aktion({ aktion: 'notiz', nr: a.nr, text: a.notiz });
    }
    if ($('zfStorno')) $('zfStorno').onclick = function () {
      var warBest = a.status === 'Bestätigt';
      R().frage('Bestellung ' + a.nr + ' von ' + a.name + (a.tag ? ' (' + tagLang(a.tag) + ')' : '') + ' stornieren? Die Kundin bekommt keine Mail.', 'Stornieren', 'Abbrechen').then(function (ok) {
        if (!ok) return;
        R().laden(true, 'Wird storniert …');
        aktion({ aktion: 'status', nr: a.nr, status: 'Storniert' }).then(function (r) {
          if (!r || !r.ok) { R().laden(false); R().toast('Stornieren hat nicht geklappt: ' + ((r && r.fehler) || 'unbekannter Fehler'), true); return; }
          a.status = 'Storniert';
          var kal = r.kalender;
          return stornoNotiz('Storniert' + (kal === 'geloescht' ? ', Kalendertermin gelöscht,' : '')).then(function () {
            R().laden(false);
            R().toast('Storniert ✓' + (kal === 'geloescht' ? ' Der Termin im Kalender ist gelöscht.' : kal === 'fehler' ? ' Den Termin im Google Kalender bitte selbst löschen.' : (kal === undefined && warBest) ? ' Falls der Termin in deinem Google Kalender steht, bitte dort selbst löschen.' : ''), kal === 'fehler');
            holen().then(function () { detail(a.nr); });
          });
        }).catch(function () { R().laden(false); R().toast('Verbindung unterbrochen. Bitte Seite neu laden und prüfen, ob die Bestellung storniert ist.', true); });
      });
    };
    if ($('zfStornoZurueck')) $('zfStornoZurueck').onclick = function () {
      R().frage('Storno von ' + a.nr + ' zurücknehmen? Die Bestellung ist dann wieder bestätigt.', 'Zurücknehmen', 'Abbrechen').then(function (ok) {
        if (!ok) return;
        R().laden(true, 'Wird gespeichert …');
        aktion({ aktion: 'status', nr: a.nr, status: 'Bestätigt' }).then(function (r) {
          if (!r || !r.ok) { R().laden(false); R().toast('Das hat nicht geklappt: ' + ((r && r.fehler) || 'unbekannter Fehler'), true); return; }
          a.status = 'Bestätigt';
          var kal = r.kalender;
          return stornoNotiz('Storno zurückgenommen' + (kal === 'eingetragen' ? ', Kalendertermin wieder eingetragen,' : '')).then(function () {
            R().laden(false); R().toast('Wieder bestätigt ✓' + (kal === 'eingetragen' ? ' Der Termin ist wieder im Kalender.' : kal === 'fehler' ? ' Den Kalendertermin bitte selbst eintragen.' : ''), kal === 'fehler');
            holen().then(function () { detail(a.nr); });
          });
        }).catch(function () { R().laden(false); R().toast('Verbindung unterbrochen. Bitte Seite neu laden.', true); });
      });
    };
    var nt = null;
    $('zfNotiz').oninput = function () { var v = this.value; clearTimeout(nt); nt = setTimeout(function () { a.notiz = v; still({ aktion: 'notiz', nr: a.nr, text: v }, 'Notiz gespeichert'); }, 1200); };
  }

  /* ---------- Bestellung nachträglich ändern ---------- */
  function iso(d) { return d ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : ''; }
  function bearbeiten(a) {
    var feld = function (id, label, wert, art, extra) {
      return '<label class="zf-l" for="' + id + '">' + label + '</label>' + (art === 'area'
        ? '<textarea id="' + id + '" rows="' + (extra || 3) + '">' + esc(wert) + '</textarea>'
        : '<input type="' + (art || 'text') + '" id="' + id + '" value="' + esc(wert) + '"' + (extra || '') + '>');
    };
    var h = '<div class="zf"><div class="zf-ebar"><button class="btn btn-sec" id="zfBZurueck">← Zurück</button><h1>Bestellung ändern</h1><small>' + esc(a.nr) + ' · ' + esc(a.name) + '</small></div>' +
      '<div class="card zf-bform"><p class="zf-sub">Änder einfach, was nicht mehr stimmt, und tipp auf „Speichern“. Die Kundin bekommt <b>keine</b> Mail. ' +
      (a.status === 'Bestätigt' ? 'Steht die Bestellung in deinem Google Kalender, wird der Termin automatisch mitverschoben.' : '') + '</p>' +
      '<div class="zf-bgrid">' +
      '<div>' + feld('bfDatum', 'Datum', iso(a.tag), 'date') + '</div>' +
      '<div>' + feld('bfZeit', 'Uhrzeit', a.zeit, 'text', ' placeholder="z. B. 15:30–16:00 Uhr" list="bfZeiten"') + '<datalist id="bfZeiten">' +
        ['9:00–9:30 Uhr', '9:30–10:00 Uhr', '10:00–10:30 Uhr', '10:30–11:00 Uhr', '15:00–15:30 Uhr', '15:30–16:00 Uhr', '16:00–16:30 Uhr', '16:30–17:00 Uhr', '17:00–17:30 Uhr', '17:30–18:00 Uhr'].map(function (z) { return '<option value="' + z + '">'; }).join('') + '</datalist></div>' +
      '</div>' +
      '<label class="zf-l">Übergabe</label><div class="zf-akt" id="bfUeb"><button type="button" data-u="Abholung" class="' + (a.uebergabe !== 'Lieferung' ? 'on' : '') + '">Abholung</button><button type="button" data-u="Lieferung" class="' + (a.uebergabe === 'Lieferung' ? 'on' : '') + '">Lieferung</button></div>' +
      '<div id="bfAdrBox"' + (a.uebergabe === 'Lieferung' ? '' : ' style="display:none"') + '>' + feld('bfAdr', 'Lieferadresse', a.adresse) + '</div>' +
      feld('bfPos', 'Was wird gebacken? <span>(eine Zeile pro Position)</span>', a.posRoh.join('\n'), 'area', Math.max(3, a.posRoh.length + 1)) +
      '<div class="zf-bgrid"><div>' + feld('bfAnlass', 'Anlass', a.anlass) + '</div><div>' + feld('bfPers', 'Personen', a.personen) + '</div><div>' + feld('bfBetrag', 'Betrag in €', a.betrag === '' || a.betrag == null ? '' : String(a.betrag).replace('.', ','), 'text', ' inputmode="decimal" placeholder="z. B. 49,50"') + '</div></div>' +
      feld('bfNachr', 'Wünsche, Allergien, Hinweise der Kundin', a.nachricht, 'area', 2) +
      '<details class="zf-bmehr"><summary>Kontaktdaten der Kundin ändern</summary>' +
      feld('bfName', 'Name', a.name) + feld('bfTel', 'Telefon', a.tel, 'tel') + feld('bfMail', 'E-Mail', a.mail, 'email') + '</details>' +
      '<div class="zf-senden"><button class="btn btn-sec" id="bfAbbr">Abbrechen</button><button class="btn btn-acc" id="bfSpeichern">Speichern</button></div></div></div>';
    $('main').innerHTML = h; window.scrollTo(0, 0);
    brot([['Anfragen', 'anfragen'], a.name, 'Ändern']);
    var ueb = a.uebergabe === 'Lieferung' ? 'Lieferung' : 'Abholung';
    [].forEach.call(document.querySelectorAll('#bfUeb button'), function (b) {
      b.onclick = function () { ueb = b.dataset.u; [].forEach.call(document.querySelectorAll('#bfUeb button'), function (y) { y.classList.toggle('on', y === b); }); $('bfAdrBox').style.display = ueb === 'Lieferung' ? '' : 'none'; };
    });
    $('zfBZurueck').onclick = $('bfAbbr').onclick = function () { detail(a.nr); };
    $('bfSpeichern').onclick = function () {
      var betrag = $('bfBetrag').value.trim().replace(/[€\s]/g, '').replace(',', '.');
      if (betrag && isNaN(Number(betrag))) { R().toast('Beim Betrag bitte nur eine Zahl eingeben, z. B. 49,50.', true); return; }
      var pos = $('bfPos').value.split('\n').map(function (z) { return z.trim(); }).filter(Boolean);
      if (!pos.length) { R().toast('Bitte mindestens eine Position eintragen.', true); return; }
      var felder = {
        'Uhrzeit': $('bfZeit').value.trim(), 'Übergabe': ueb, 'Lieferadresse': ueb === 'Lieferung' ? $('bfAdr').value.trim() : '',
        'Positionen': pos.join('\n'), 'Anlass': $('bfAnlass').value.trim(), 'Personen': $('bfPers').value.trim(), 'Betrag €': betrag,
        'Nachricht': $('bfNachr').value.trim(), 'Name': $('bfName').value.trim() || a.name, 'Telefon': $('bfTel').value.trim(), 'E-Mail': $('bfMail').value.trim(),
        // Das Script liest das Datum aus felder.termin (vorher nur oben mitgeschickt → Datum wurde nie gespeichert)
        'termin': $('bfDatum').value
      };
      R().laden(true, 'Wird gespeichert …');
      aktion({ aktion: 'aendern', nr: a.nr, termin: $('bfDatum').value, felder: felder }).then(function (r) {
        R().laden(false);
        if (!r || !r.ok) { R().toast('Speichern hat nicht geklappt: ' + ((r && r.fehler) || 'unbekannter Fehler'), true); return; }
        if (!r.geaendert || !r.geaendert.length) { R().toast('Es war nichts geändert.'); detail(a.nr); return; }
        R().toast('Gespeichert ✓' + (r.kalender === 'verschoben' ? ' Der Termin im Kalender ist mitgezogen.' : r.kalender === 'fehler' ? ' Den Kalendertermin bitte selbst anpassen.' : ''), r.kalender === 'fehler');
        holen().then(function () { detail(a.nr); });
      }).catch(function () { R().laden(false); R().toast('Verbindung unterbrochen. Bitte Seite neu laden und prüfen, ob die Änderung da ist.', true); });
    };
  }

  /* ---------- Diese Woche ---------- */
  function woche() {
    var main = $('main');
    if (!key()) { einrichten(main); return Promise.resolve(); }
    R().laden(true, 'Wochenplan wird geladen …');
    return holen().then(function () {
      R().laden(false);
      var heute = new Date(); heute.setHours(0, 0, 0, 0);
      var h = '<div class="zf"><div class="zf-kopf"><div><h1>Diese Woche in der Backstube</h1><p class="zf-sub">Was wann fertig sein muss. Bestätigte Bestellungen kräftig, offene Anfragen blass.</p></div><div class="kd-knoepfe"><button class="btn btn-sec btn-klein" onclick="window.print()">Wochenplan drucken</button>' + (window.SFZettel ? '<button class="btn btn-acc btn-klein" id="zfZettelWoche">🖨 Zettel der Woche</button>' : '') + '</div></div><div class="zf-woche">';
      for (var i = 0; i < 7; i++) {
        var t = new Date(heute); t.setDate(t.getDate() + i);
        var l = DATEN.filter(function (a) { return a.tag && a.tag.toDateString() === t.toDateString() && a.status !== 'Storniert'; })
          .sort(function (a, b) { return String(a.zeit).localeCompare(String(b.zeit)); });
        h += '<div class="card zf-tag"><h3>' + (i === 0 ? 'Heute' : i === 1 ? 'Morgen' : WT[t.getDay()]) + ' <small>' + t.getDate() + '. ' + M[t.getMonth()] + '</small></h3>' +
          (l.length ? l.map(function (a) {
            var fest = a.status === 'Bestätigt' || a.status === 'Abgeholt';
            return '<div class="zf-wk' + (fest ? '' : ' blass') + (a.abgeholt ? ' fertig' : '') + '" data-nr="' + esc(a.nr) + '"><span class="z">' + esc(a.uebergabe + (a.zeit ? ' · ' + a.zeit : '')) + '</span><b>' + esc(a.pos.join(', ')) + '</b><small>' + esc(a.name + (a.tel ? ' · ' + a.tel : '')) + '</small>' + (a.bba ? '<small class="zf-bba">💶 BBA, bei Abholung kassieren</small>' : '') + (fest ? '' : '<small>noch nicht bestätigt</small>') + (a.abgeholt ? '<small>✓ erledigt</small>' : '') + '</div>';
          }).join('') : '<p class="zf-leer2">Nichts geplant</p>') + '</div>';
      }
      main.innerHTML = h + '</div></div>';
      [].forEach.call(document.querySelectorAll('.zf-wk'), function (x) { x.onclick = function () { detail(x.dataset.nr); }; });
      if ($('zfZettelWoche')) $('zfZettelWoche').onclick = function () {
        var bis = new Date(heute); bis.setDate(bis.getDate() + 7);
        var l = DATEN.filter(function (a) { return a.tag && a.tag >= heute && a.tag < bis && a.status === 'Bestätigt'; })
          .sort(function (a, b) { return a.tag - b.tag || String(a.zeit).localeCompare(String(b.zeit)); });
        window.SFZettel.zeige(l, 'Zettel der Woche');
      };
    }).catch(function (e) {
      R().laden(false);
      if (e.zugang) { einrichten(main, 'Der Schlüssel passt nicht. Bitte nochmal eingeben.'); return; }
      main.innerHTML = '<div class="zf"><div class="card">Konnte nicht geladen werden. Bitte Seite neu laden.</div></div>';
    });
  }



  /* ---------- Startseite „Zentrale“ ---------- */
  function heuteNull() { var h = new Date(); h.setHours(0, 0, 0, 0); return h; }
  function gleicherTag(a, b) { return a && b && a.toDateString() === b.toDateString(); }
  function eur(n) { n = Number(n) || 0; return '€ ' + n.toLocaleString('de-AT', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + (n % 1 ? '' : ',-'); }
  function zentrale() {
    var main = $('main');
    if (!key()) { einrichten(main); return Promise.resolve(); }
    R().laden(true, 'Nest wird vorbereitet …');
    return Promise.all([holen(), holeNachrichten().catch(function () { return []; })]).then(function () {
      R().laden(false); zeichneZentrale();
    }).catch(function (e) {
      R().laden(false);
      if (e.zugang) { einrichten(main, 'Der Schlüssel passt nicht. Bitte nochmal eingeben.'); return; }
      main.innerHTML = '<div class="zf"><div class="card">Das Nest konnte gerade nicht geladen werden. Bitte prüf das Internet und lade die Seite neu.</div></div>';
    });
  }
  function zeichneZentrale() {
    var h0 = heuteNull(), in7 = new Date(h0); in7.setDate(in7.getDate() + 7);
    var aktiv = DATEN.filter(function (a) { return a.status !== 'Storniert'; });
    var neu = DATEN.filter(function (a) { return a.status === 'Neu'; }).sort(function (a, b) { return (a.eingang || 0) - (b.eingang || 0); });
    var wart = DATEN.filter(function (a) { return a.status === 'Rückfrage offen'; });
    var heute = aktiv.filter(function (a) { return gleicherTag(a.tag, h0) && (a.status === 'Bestätigt' || a.status === 'Abgeholt'); })
      .sort(function (a, b) { return String(a.zeit).localeCompare(String(b.zeit)); });
    var heuteOffen = heute.filter(function (a) { return !a.abgeholt; });
    var woche = aktiv.filter(function (a) { return a.tag && a.tag >= h0 && a.tag < in7 && (a.status === 'Bestätigt' || a.status === 'Abgeholt'); });
    var nachfassen = wart.filter(function (a) { return a.rueckfrage && (Date.now() - a.rueckfrage.getTime()) > 3 * 864e5; });
    var lief = aktiv.filter(function (a) { return a.uebergabe === 'Lieferung' && a.tag && a.tag >= h0 && a.status !== 'Abgeholt'; }).sort(function (a, b) { return a.tag - b.tag; });
    var nNeu = NACHR.filter(function (m) { return m.status === 'Neu'; });
    var m0 = new Date(h0.getFullYear(), h0.getMonth(), 1), m1 = new Date(h0.getFullYear(), h0.getMonth() + 1, 1);
    var imMonat = aktiv.filter(function (a) { return a.tag && a.tag >= m0 && a.tag < m1; });
    var monBest = imMonat.filter(function (a) { return a.status === 'Bestätigt' || a.status === 'Abgeholt'; });
    var monOffen = imMonat.filter(function (a) { return a.status === 'Neu' || a.status === 'Rückfrage offen'; });
    var summe = function (l) { return l.reduce(function (s, a) { return s + (Number(a.betrag) || 0); }, 0); };

    var std = new Date().getHours(), gruss = std < 11 ? 'Guten Morgen' : std < 17 ? 'Hallo' : 'Guten Abend';
    var satz = [];
    if (heuteOffen.length) satz.push('Heute ' + (heuteOffen.length === 1 ? 'kommt noch 1 Bestellung' : 'kommen noch ' + heuteOffen.length + ' Bestellungen') + ' dran');
    else satz.push('Heute ist nichts mehr fällig');
    if (neu.length) satz.push(neu.length === 1 ? '1 Anfrage wartet auf deine Antwort' : neu.length + ' Anfragen warten auf deine Antwort');
    if (nNeu.length) satz.push(nNeu.length === 1 ? '1 neue Nachricht ist da' : nNeu.length + ' neue Nachrichten sind da');

    var h = '<div class="zf"><div class="zf-hero"><div><div class="zf-datum">Im Nest · ' + esc(tagLang(new Date())) + '</div><h1>' + gruss + ', Anjuta!</h1><p>' + esc(satz.join(', ').replace(/, ([^,]*)$/, ' und $1')) + '.</p>' + (window.SFBestellung ? '<button class="zf-hero-btn" id="zfBestNeu">+ Bestellung eintragen</button>' : '') + '</div>' +
      '<div class="zf-chips">' +
      '<button class="zf-chip' + (neu.length ? ' warn' : '') + '" data-go="anfragen" data-f="Neu"><b>' + neu.length + '</b><span>neue Anfragen</span></button>' +
      '<button class="zf-chip" data-go="woche"><b>' + heuteOffen.length + '</b><span>heute fällig</span></button>' +
      '<button class="zf-chip" data-go="woche"><b>' + woche.length + '</b><span>diese Woche</span></button>' +
      '<button class="zf-chip" data-go="anfragen" data-f="Rückfrage offen"><b>' + wart.length + '</b><span>Rückfrage offen</span></button>' +
      '</div></div><div class="zf-grid"><div>';

    // Heute
    h += '<div class="card zf-box"><div class="zf-boxkopf"><b>Heute</b><small>Abholung Hintere Liesingbachstraße 25</small></div>';
    if (!heute.length) h += '<div class="zf-leerbox">Heute steht keine Bestellung an. Zeit zum Vorbereiten! ☕</div>';
    heute.forEach(function (a) {
      var z = String(a.zeit).replace(/\s*Uhr/, '').replace(/:00/g, '');
      h += '<div class="zf-heute' + (a.abgeholt ? ' fertig' : '') + '"><div class="zf-uhr"><b>' + esc(z.split(/[–-]/)[0] || '–') + '</b><span>Uhr</span></div>' +
        '<div><b>' + esc(a.pos.join(', ')) + '</b><small>' + esc(a.uebergabe + ' · ' + a.name + (a.tel ? ' · ' + a.tel : '')) + '</small>' + (a.bba ? '<span class="zf-bba">💶 BBA, bei Abholung kassieren</span>' : '') +
        (a.nachricht && /allerg|nuss|nüsse|gluten|laktose|ohne/i.test(a.nachricht) ? '<span class="zf-allergie">⚠ ' + esc(a.nachricht.slice(0, 60)) + '</span>' : '') + '</div>' +
        '<button class="btn btn-sec btn-klein" data-ab="' + esc(a.nr) + '">' + (a.abgeholt ? '✓ Erledigt' : (a.uebergabe === 'Lieferung' ? 'Geliefert' : 'Abgeholt')) + '</button></div>';
    });
    h += '</div>';

    // Neue Anfragen
    h += '<div class="card zf-box"><div class="zf-boxkopf"><b>Neue Anfragen ' + (neu.length ? '<span class="zf-zahl">' + neu.length + '</span>' : '') + '</b><a href="#" data-go="anfragen" data-f="Neu">Alle Anfragen →</a></div>';
    if (!neu.length) h += '<div class="zf-leerbox">Alles beantwortet. 🎉</div>';
    neu.slice(0, 4).forEach(function (a) {
      var amTag = a.tag ? aktiv.filter(function (x) { return gleicherTag(x.tag, a.tag) && x !== a && (x.status === 'Bestätigt'); }).length : 0;
      var alt = a.eingang && (Date.now() - a.eingang.getTime()) > 864e5 * 0.8;
      h += '<div class="zf-neu"><div><b>' + esc(a.name) + (a.anlass ? ' · ' + esc(a.anlass) : '') + '</b><small>' + esc(a.pos.join(', ')) + '</small>' +
        '<small>📅 ' + esc(a.tag ? tagLang(a.tag) : a.terminText) + (a.zeit ? ', ' + esc(a.zeit) : '') + ' · <span class="' + (alt ? 'zf-alt' : '') + '">⏱ wartet ' + esc(vor(a.eingang)) + '</span> · ' + (amTag ? 'an dem Tag schon ' + amTag + ' Bestellung' + (amTag > 1 ? 'en' : '') : 'Tag ist frei') + '</small></div>' +
        '<div class="zf-neu-re"><b>' + esc(a.richt) + '</b><button class="btn btn-acc btn-klein" data-nr="' + esc(a.nr) + '">Antworten</button></div></div>';
    });
    h += '</div>';

    // Woche kompakt
    h += '<div class="card zf-box"><div class="zf-boxkopf"><b>Die nächsten 7 Tage</b><a href="#" data-go="woche">Wochenplan →</a></div><div class="zf-tage">';
    for (var i = 0; i < 7; i++) {
      var t = new Date(h0); t.setDate(t.getDate() + i);
      var l = aktiv.filter(function (a) { return gleicherTag(a.tag, t); });
      var fest = l.filter(function (a) { return a.status === 'Bestätigt' || a.status === 'Abgeholt'; });
      h += '<div class="zf-t1"><h4>' + (i === 0 ? 'Heute' : i === 1 ? 'Morgen' : WT[t.getDay()].slice(0, 2)) + '</h4><div class="zf-dn">' + t.getDate() + ' <small>' + M[t.getMonth()] + '</small></div>' +
        '<div class="zf-lt">' + (fest.length ? fest.length + ' fix' : 'frei') + '</div><ul>' + l.slice(0, 3).map(function (a) { return '<li class="' + (a.status === 'Bestätigt' || a.status === 'Abgeholt' ? '' : 'o') + '">' + (a.uebergabe === 'Lieferung' ? '🚚 ' : '') + esc(a.pos[0] || a.name) + '</li>'; }).join('') + (l.length > 3 ? '<li class="o">+' + (l.length - 3) + ' mehr</li>' : '') + '</ul></div>';
    }
    h += '</div></div></div><div>';

    // Rechte Spalte
    if (nNeu.length) {
      h += '<div class="card zf-box zf-nachr-box"><div class="zf-boxkopf"><b>Neue Nachrichten <span class="zf-zahl">' + nNeu.length + '</span></b><a href="#" data-go="nachrichten">Alle →</a></div>' +
        nNeu.slice(0, 3).map(function (m) { return '<a href="#" class="zf-nz" data-go="nachrichten"><b>' + esc(m.name) + (m.betreff ? ' · ' + esc(m.betreff) : '') + '</b><small>' + esc(m.text.slice(0, 90)) + (m.text.length > 90 ? ' …' : '') + '</small></a>'; }).join('') + '</div>';
    }
    if (nachfassen.length) {
      var a1 = nachfassen[0], tage = Math.round((Date.now() - a1.rueckfrage.getTime()) / 864e5);
      h += '<div class="zf-nf"><b>Nachfassen</b><p><b>' + esc(a1.name) + '</b> (' + esc(a1.anlass || 'Anfrage') + ', ' + esc(a1.tag ? a1.tag.getDate() + '. ' + M[a1.tag.getMonth()] : '') + ') hat seit ' + tage + ' Tagen nicht auf deine Rückfrage geantwortet.' + (nachfassen.length > 1 ? ' Dazu noch ' + (nachfassen.length - 1) + ' weitere.' : '') + '</p>' +
        '<div class="zf-kontakt"><button class="btn btn-sec btn-klein" data-nr="' + esc(a1.nr) + '">Nochmal schreiben</button>' + (a1.tel ? '<a class="btn btn-sec btn-klein" href="tel:' + esc(a1.tel.replace(/[^\d+]/g, '')) + '">📞 Anrufen</a>' : '') + '</div></div>';
    }
    h += '<div class="card zf-box"><div class="zf-boxkopf"><b>Lieferungen</b><small>' + lief.length + ' geplant</small></div>' +
      (lief.length ? lief.slice(0, 4).map(function (a) {
        return '<a href="#" class="zf-lf" data-nr="' + esc(a.nr) + '"><div class="zf-dat"><b>' + a.tag.getDate() + '</b><span>' + M[a.tag.getMonth()] + '</span></div><div><b>' + esc(a.name) + (a.status !== 'Bestätigt' ? ' <span class="zf-pill p-wart">Anfrage</span>' : '') + '</b><small>' + esc(a.adresse || '–') + '</small><small>' + esc(a.zeit) + '</small></div></a>';
      }).join('') : '<div class="zf-leerbox">Keine Lieferungen geplant.</div>') + '</div>';
    h += '<div class="card zf-box"><div class="zf-boxkopf"><b>' + MLANG[h0.getMonth()] + '</b><small>Termine in diesem Monat</small></div><div class="zf-mon">' +
      '<div><b>' + eur(summe(monBest)) + '</b><span>bestätigt</span></div><div><b>' + monBest.length + '</b><span>Bestellungen</span></div>' +
      '<div class="breit"><b>' + eur(summe(monOffen)) + '</b><span>stecken noch in ' + monOffen.length + ' offenen Anfrage' + (monOffen.length === 1 ? '' : 'n') + '</span></div></div></div>';
    h += '</div></div></div>';
    $('main').innerHTML = h;

    function gehZu(id, f) {
      if (f) FILTER = f;
      if (window.SFGehe) window.SFGehe(id); else (id === 'woche' ? woche() : id === 'nachrichten' ? nachrichten() : liste());
    }
    [].forEach.call(document.querySelectorAll('[data-go]'), function (x) { x.onclick = function (e) { e.preventDefault(); gehZu(x.dataset.go, x.dataset.f); }; });
    if ($('zfBestNeu')) $('zfBestNeu').onclick = function () { window.SFBestellung.neu(); };
    [].forEach.call(document.querySelectorAll('.zf-neu [data-nr], .zf-nf [data-nr], .zf-lf'), function (x) {
      x.onclick = function (e) { e.preventDefault(); var b = document.querySelector('#side button[data-id="anfragen"]'); [].forEach.call(document.querySelectorAll('#side button'), function (y) { y.classList.toggle('on', y === b); }); detail(x.dataset.nr); };
    });
    [].forEach.call(document.querySelectorAll('[data-ab]'), function (x) {
      x.onclick = function () {
        var a = DATEN.filter(function (y) { return y.nr === x.dataset.ab; })[0]; if (!a) return;
        var neuSt = a.abgeholt ? 'Bestätigt' : 'Abgeholt';
        aktion({ aktion: 'status', nr: a.nr, status: neuSt }).then(function (r) {
          if (r && r.ok) { a.abgeholt = !a.abgeholt; a.status = neuSt; R().toast(a.abgeholt ? 'Erledigt ✓' : 'Wieder offen'); zeichneZentrale(); } else R().toast('Hat nicht geklappt.', true);
        });
      };
    });
  }

  /* ---------- Nachrichten (Kontaktformular) ---------- */
  var NACHR = [], NFILTER = 'Neu';
  function holeNachrichten() {
    return fetch(URL_SCRIPT + '?key=' + encodeURIComponent(key()) + '&was=nachrichten&t=' + Date.now(), { redirect: 'follow' })
      .then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok) { var e = new Error(j.fehler || 'Fehler'); e.zugang = /Zugriff/.test(j.fehler || ''); throw e; }
        NACHR = (j.nachrichten || []).map(function (r) {
          return { zeile: r._zeile, eingang: r['Eingang'] ? new Date(r['Eingang']) : null, status: r['Status'] || 'Neu', name: r['Name'] || '',
            vorname: vornameAus(r['Name']), mail: r['E-Mail'] || '', tel: (function (t) { t = String(t || ''); return /^[1-9]\d{6,}$/.test(t) ? '0' + t : t; })(r['Telefon']),
            betreff: r['Betreff'] || '', text: r['Nachricht'] || '', notiz: r['Notiz'] || '', du: false };
        }).sort(function (a, b) { return (b.eingang || 0) - (a.eingang || 0); });
        nbadge(); return NACHR;
      });
  }
  function nbadge() {
    var b = document.querySelector('#side button[data-id="nachrichten"]'); if (!b) return;
    var x = b.querySelector('.zf-badge'), n = NACHR.filter(function (m) { return m.status === 'Neu'; }).length;
    if (!x) { x = document.createElement('span'); x.className = 'zf-badge'; b.appendChild(x); }
    x.textContent = n; x.style.display = n ? '' : 'none';
  }
  function nachrichten() {
    var main = $('main');
    if (!key()) { einrichten(main); return Promise.resolve(); }
    R().laden(true, 'Nachrichten werden geladen …');
    return holeNachrichten().then(function () { R().laden(false); zeichneNachrichten(); if (DEEP.n) { var d = +DEEP.n; DEEP.n = null; deepWeg(); nachricht(d); } }).catch(function (e) {
      R().laden(false);
      if (e.zugang) { einrichten(main, 'Der Schlüssel passt nicht. Bitte nochmal eingeben.'); return; }
      main.innerHTML = '<div class="zf"><div class="card">Konnte nicht geladen werden. Bitte Seite neu laden.</div></div>';
    });
  }
  var NSTAT = { 'Neu': 'p-neu', 'Beantwortet': 'p-best', 'Erledigt': 'p-erl' };
  function zeichneNachrichten() {
    var tabs = ['Neu', 'Beantwortet', 'Erledigt', 'alle'];
    var h = '<div class="zf"><div class="zf-kopf"><div><h1>Nachrichten</h1><p class="zf-sub">Alles, was übers Kontaktformular kommt. Die Person hat schon automatisch eine Danke-Mail bekommen.</p></div>' +
      '<button class="btn btn-sec btn-klein" id="zfNNeu">Aktualisieren</button></div><div class="zf-reiter">' +
      tabs.map(function (t) {
        var n = t === 'alle' ? NACHR.length : NACHR.filter(function (m) { return m.status === t; }).length;
        return '<button data-f="' + t + '" class="' + (NFILTER === t ? 'on' : '') + '">' + (t === 'alle' ? 'Alle' : t) + ' <span>' + n + '</span></button>';
      }).join('') + '</div><div class="zf-liste">';
    var l = NACHR.filter(function (m) { return NFILTER === 'alle' || m.status === NFILTER; });
    l.forEach(function (m) {
      h += '<button class="zf-anf zf-nachr' + (m.status === 'Neu' ? ' neu' : '') + '" data-z="' + m.zeile + '"><div class="zf-dat">' + (m.eingang ? '<b>' + m.eingang.getDate() + '</b><span>' + M[m.eingang.getMonth()] + '</span>' : '') + '</div>' +
        '<div class="zf-mitte"><div class="zf-t">' + esc(m.name) + (m.betreff ? ' · ' + esc(m.betreff) : '') + '</div><div class="zf-m zf-vorschau">' + esc(m.text.slice(0, 160)) + (m.text.length > 160 ? ' …' : '') + '</div></div>' +
        '<div class="zf-re"><span class="zf-pill ' + (NSTAT[m.status] || 'p-erl') + '">' + esc(m.status) + '</span><small>' + esc(vor(m.eingang)) + '</small></div></button>';
    });
    if (!l.length) h += '<div class="card zf-leer">Hier ist gerade nichts. 🎉</div>';
    $('main').innerHTML = h + '</div></div>';
    [].forEach.call(document.querySelectorAll('.zf-reiter button'), function (b) { b.onclick = function () { NFILTER = b.dataset.f; zeichneNachrichten(); }; });
    [].forEach.call(document.querySelectorAll('.zf-nachr'), function (b) { b.onclick = function () { nachricht(+b.dataset.z); }; });
    $('zfNNeu').onclick = function () { nachrichten(); };
  }
  function nachricht(zeile) {
    var m = NACHR.filter(function (x) { return x.zeile === zeile; })[0]; if (!m) return;
    if (DATEN.some(function (x) { return x.du && gleicheKundin(x, m); })) m.du = true;
    var nVorlage = function () { return hallo(m) + (m.du ? '\n\nvielen Dank für deine Nachricht!\n\n' : '\n\nvielen Dank für Ihre Nachricht!\n\n'); };
    var tel = m.tel.replace(/[^\d+]/g, ''), wa = tel.replace(/^0/, '43').replace(/^\+/, '');
    var h = '<div class="zf"><div class="zf-ebar"><button class="btn btn-sec" id="zfNZurueck">← Zurück</button><h1>' + esc(m.name) + '</h1><span class="zf-pill ' + (NSTAT[m.status] || 'p-erl') + '">' + esc(m.status) + '</span></div>' +
      '<div class="zf-det"><div class="card">' +
      '<div class="zf-auto">✓ Danke-Mail automatisch verschickt' + (m.eingang ? ' (' + uhr(m.eingang) + ')' : '') + '</div>' +
      (m.betreff ? '<div class="zf-pos"><small>Worum geht es?</small><b>' + esc(m.betreff) + '</b></div>' : '') +
      '<div class="zf-text">' + esc(m.text) + '</div>' +
      '<ul class="zf-zeilen" style="margin-top:12px"><li><span>E-Mail</span><b>' + esc(m.mail || '–') + '</b></li><li><span>Telefon</span><b>' + esc(m.tel || '–') + '</b></li></ul>' +
      '<div class="zf-kontakt">' + (tel ? '<a class="btn btn-sec btn-klein" href="tel:' + esc(tel) + '">📞 Anrufen</a><a class="btn btn-sec btn-klein" target="_blank" rel="noopener" href="https://wa.me/' + esc(wa) + '">WhatsApp</a>' : '') +
      (m.mail ? '<a class="btn btn-sec btn-klein" target="_blank" rel="noopener" href="https://mail.google.com/mail/u/0/#search/' + encodeURIComponent(m.mail) + '">Mails in Gmail</a>' : '') + '</div>' +
      '<div class="zf-haken"><button class="btn btn-sec btn-klein" id="zfNErl">' + (m.status === 'Erledigt' ? 'Wieder als neu markieren' : '✓ Als erledigt markieren') + '</button></div>' +
      (m.notiz ? '<p class="zf-gruss" style="white-space:pre-line">' + esc(m.notiz) + '</p>' : '') + '</div>' +
      '<div class="card"><div class="zf-antkopf"><b>Antworten</b>' + anredeSchalter(m.du) + '</div>' +
      '<label class="zf-l" for="zfNBetr">Betreff</label><input type="text" id="zfNBetr" value="' + esc('Re: ' + (m.betreff || (m.du ? 'Deine Nachricht an Süßer Fink' : 'Ihre Nachricht an Süßer Fink'))) + '">' +
      '<label class="zf-l" for="zfNTxt">Nachricht</label><textarea id="zfNTxt">' + esc(nVorlage()) + '</textarea>' +
      '<p class="zf-gruss" id="zfNGruss">' + esc(grussHinweis(m.du)) + '</p>' +
      '<div class="zf-senden"><small>Geht von office@suesser-fink.at raus, eine Kopie landet in deinem Gmail.</small><button class="btn btn-acc" id="zfNSend">Antwort senden</button></div></div></div></div>';
    $('main').innerHTML = h; window.scrollTo(0, 0);
    brot([['Nachrichten', 'nachrichten'], m.name]);
    var ta = $('zfNTxt'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
    $('zfNZurueck').onclick = function () { brot(['Nachrichten']); zeichneNachrichten(); };
    [].forEach.call(document.querySelectorAll('.zf-anrede button'), function (b) {
      b.onclick = function () {
        var du = b.dataset.an === 'Du'; if (du === m.du) return;
        var war = nVorlage(); m.du = du;
        [].forEach.call(document.querySelectorAll('.zf-anrede button'), function (y) { y.classList.toggle('on', y === b); });
        if ($('zfNTxt').value.trim() === war.trim()) $('zfNTxt').value = nVorlage();
        $('zfNGruss').textContent = grussHinweis(du);
        DATEN.forEach(function (x) { if (gleicheKundin(x, m)) x.du = du; });
        aktion({ aktion: 'anrede', mail: m.mail, tel: m.tel, name: m.name, wert: du ? 'Du' : 'Sie' }).then(function (r) { if (r && r.ok) R().toast(du ? 'Gemerkt: ab jetzt per Du ✓' : 'Gemerkt: ab jetzt per Sie ✓'); });
      };
    });
    $('zfNErl').onclick = function () {
      var neu = m.status === 'Erledigt' ? 'Neu' : 'Erledigt';
      aktion({ aktion: 'nachricht_status', zeile: m.zeile, mail: m.mail, status: neu }).then(function (r) {
        if (r && r.ok) { m.status = neu; nbadge(); R().toast(neu === 'Erledigt' ? 'Erledigt ✓' : 'Wieder offen'); zeichneNachrichten(); } else R().toast('Hat nicht geklappt: ' + ((r && r.fehler) || ''), true);
      });
    };
    $('zfNSend').onclick = function () {
      var txt = $('zfNTxt').value.trim(); if (!txt || !m.mail) return;
      R().frage('Antwort an ' + m.mail + ' senden?', 'Senden', 'Abbrechen').then(function (ok) {
        if (!ok) return;
        R().laden(true, 'Wird verschickt …');
        aktion({ aktion: 'nachricht_antwort', zeile: m.zeile, mail: m.mail, anrede: m.du ? 'Du' : 'Sie', betreff: $('zfNBetr').value.trim(), text: txt }).then(function (r) {
          R().laden(false);
          if (r && r.ok) { R().toast('Antwort ist raus ✓'); NFILTER = 'Neu'; nachrichten(); } else R().toast('Hat nicht geklappt: ' + ((r && r.fehler) || ''), true);
        }).catch(function () { R().laden(false); R().toast('Verbindung unterbrochen. Bitte in Gmail unter „Gesendet“ nachsehen.', true); });
      });
    };
  }

  /* Zähler im Menü auch ohne Klick aktuell halten */
  function zaehlerImHintergrund() { if (key()) { holen().catch(function () { }); holeNachrichten().catch(function () { }); } }

  window.SFAnfragen = { detail: function (nr) { detail(nr); }, zentrale: zentrale, liste: liste, woche: woche, nachrichten: nachrichten, zaehler: zaehlerImHintergrund, offen: function () { return DATEN.length ? offen() : null; } };
})();
