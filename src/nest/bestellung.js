/* Süßer Fink · Nest: Bestellung eintragen und Kunde anlegen
   Für alles, was nicht über die Website kommt: Telefon, WhatsApp, persönlich, Markt.
   Sortiment und Preise kommen live aus der Website (sortiment.json, anfrage.json), damit nichts doppelt gepflegt wird.
   Gespeichert wird über das Anfragen-Script (Aktionen „anlegen“, „kunde_anlegen“). Keine Mail an die Kundin,
   außer Anjuta will eine Bestätigung schicken: dann landet die Bestellung als „Neu“ und öffnet sich direkt zum Bestätigen. */
(function () {
  'use strict';
  var URL_SCRIPT = 'https://script.google.com/macros/s/AKfycbyZyFvddXPg7hKZQNbWyEa4aS_FhcTI4axRd7tznned8RWLDbnRt6IzFf8noaa8Q-7Gkw/exec';
  var KEY_NAME = 'sf-zentrale-key';
  var QUELLEN = ['Telefon', 'WhatsApp', 'Persönlich', 'Markt', 'E-Mail', 'Instagram'];
  var KAT = null, S = null, KUNDENLISTE = [];

  function $(i) { return document.getElementById(i); }
  function R() { return window.SFR; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function key() { try { return localStorage.getItem(KEY_NAME) || ''; } catch (e) { return ''; } }
  function num(p) { var m = String(p || '').replace(/\./g, '').match(/(\d+(?:,\d{1,2})?)/); return m ? Number(m[1].replace(',', '.')) : 0; }
  function eur(n) { n = Math.round((Number(n) || 0) * 100) / 100; return '€ ' + n.toLocaleString('de-AT', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + (n % 1 ? '' : ',-'); }
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function aktion(obj) {
    return fetch(URL_SCRIPT + '?key=' + encodeURIComponent(key()), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(obj), redirect: 'follow' })
      .then(function (r) { return r.json(); });
  }

  /* ---------- Sortiment aus der Website ---------- */
  function katalog() {
    if (KAT) return Promise.resolve(KAT);
    var lies = function (p) { return R().datei(p).then(function (d) { return JSON.parse(d.text); }); };
    return Promise.all([lies('src/_data/sortiment.json'), lies('src/_data/anfrage.json')]).then(function (r) {
      var so = r[0], an = r[1], g = [];
      var an_ = function (x) { return !x.aus; };
      var tp = (so.tortenPreise || []).map(function (p) { return { v: p.groesse, p: num(p.preis) }; });
      var mp = (so.moussePreise || []).map(function (p) { return { v: p.groesse, p: num(p.preis) }; });
      (so.torten || []).filter(an_).forEach(function (t) { g.push({ kat: 'Torten', name: t.name, varianten: tp, foto: t.foto }); });
      (so.moussetoertchen || []).filter(an_).forEach(function (t) { g.push({ kat: 'Torten', name: 'Moussetörtchen ' + t.name, varianten: mp, foto: t.foto }); });
      (so.klein || []).filter(an_).forEach(function (t) {
        g.push({ kat: 'Kleines', name: t.name, foto: t.foto, varianten: (t.preise || []).map(function (p) { return { v: [p.groesse, p.zusatz && /^\d/.test(p.zusatz) ? '' : ''].filter(Boolean).join(' '), p: num(p.preis) }; }) });
      });
      var w = so.weihnachten || {};
      if (w.an) {
        (w.packungen || []).forEach(function (pk) {
          var titel = /gold/i.test(pk.kurz || pk.titel) ? 'Kekse im Goldkarton' : 'Kekse in der Keksdose';
          g.push({ kat: 'Weihnachten', name: titel, kekse: true, foto: pk.foto, varianten: (pk.preise || []).map(function (p) { return { v: p.menge, p: num(p.preis) }; }) });
        });
        (w.dazu || []).filter(an_).forEach(function (t) { g.push({ kat: 'Weihnachten', name: t.name, foto: t.foto, varianten: (t.preise || []).map(function (p) { return { v: p.menge || p.groesse, p: num(p.preis) }; }) }); });
      }
      KAT = { artikel: g, sorten: (w.kekse || []).filter(an_).map(function (k) { return k.name; }), anlaesse: an.anlaesse || [], abholzeiten: an.abholzeiten || [] };
      return KAT;
    });
  }
  function halbeStunden(fenster) {
    var m = String(fenster).match(/(\d{1,2})(?:[:.](\d{2}))?\s*(?:bis|-|–)\s*(\d{1,2})(?:[:.](\d{2}))?/); if (!m) return [];
    var von = (+m[1]) * 60 + (+(m[2] || 0)), bis = (+m[3]) * 60 + (+(m[4] || 0)), out = [];
    var f = function (t) { return Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); };
    for (var t = von; t + 30 <= bis; t += 30) out.push(f(t) + '–' + f(t + 30) + ' Uhr');
    return out;
  }

  /* ---------- Zustand ---------- */
  function neu(kunde) {
    return { kunde: { name: (kunde && kunde.name) || '', tel: (kunde && kunde.tel) || '', mail: (kunde && kunde.mail) || '' }, gewaehlt: !!(kunde && kunde.name),
      termin: '', uebergabe: 'Abholung', zeit: '', zeitFrei: '', adresse: '', pos: [], anlass: '', personen: '', nachricht: '', notiz: '',
      quelle: 'Telefon', kalender: true, mailen: false, kat: 'Torten', offen: null, suche: '', bba: false, anrede: (kunde && kunde.anrede === 'Du') ? 'Du' : 'Sie' };
  }
  function summe() { return S.pos.reduce(function (s, p) { return s + p.preis * p.menge; }, 0); }
  function posText(p) {
    var t = (p.menge > 1 ? p.menge + ' × ' : '') + p.name + (p.variante ? (p.kekse ? ' ' + p.variante + ', ' + (p.sorten.length ? 'eigene Auswahl' : 'bunte Mischung') : ', ' + p.variante) : '');
    if (p.preis) t += ' (' + eur(p.preis * p.menge) + ')';
    if (p.sorten && p.sorten.length) t += ' · Sorten: ' + p.sorten.join(', ');
    if (p.zusatz) t += ' · ' + p.zusatz;
    return t;
  }

  /* ---------- Formular ---------- */
  function formular(kunde) {
    var main = $('main');
    if (!key()) { main.innerHTML = '<div class="zf"><div class="card">Bitte zuerst einmal „Anfragen“ öffnen und den Zugangsschlüssel eingeben.</div></div>'; return Promise.resolve(); }
    S = neu(kunde);
    R().laden(true, 'Sortiment wird geladen …');
    var kl = window.SFKunden && window.SFKunden.alle ? window.SFKunden.alle() : Promise.resolve([]);
    return Promise.all([katalog(), kl.catch(function () { return []; })]).then(function (r) {
      KUNDENLISTE = r[1] || [];
      R().laden(false); zeichne();
    }).catch(function (e) {
      R().laden(false); console.error(e);
      main.innerHTML = '<div class="zf"><div class="card">Das Sortiment konnte nicht geladen werden. Bitte Seite neu laden.</div></div>';
    });
  }

  function zeichne() {
    var h = '<div class="zf be"><div class="zf-kopf"><div><h1>Bestellung eintragen</h1><p class="zf-sub">Für Bestellungen per Telefon, WhatsApp, persönlich oder am Markt. Die Kundin bekommt keine Mail, außer du willst eine schicken.</p></div></div>' +
      '<div class="be-raster"><div class="be-links">' +
      /* 1 Kunde */
      '<div class="card be-teil"><h3><span>1</span> Wer bestellt?</h3>' +
      (S.gewaehlt ? '<div class="be-kunde-ok"><div><b>' + esc(S.kunde.name) + '</b><small>' + esc([S.kunde.tel, S.kunde.mail].filter(Boolean).join(' · ') || 'keine Kontaktdaten') + '</small></div><button class="btn btn-sec btn-klein" data-act="kunde-weg">Ändern</button></div>' :
        '<label class="zf-l" for="beName">Name</label><div class="be-such"><input type="text" id="beName" autocomplete="off" placeholder="Name eintippen, bekannte Kunden werden vorgeschlagen" value="' + esc(S.kunde.name) + '"><div class="be-vorschlag" id="beVorschlag"></div></div>' +
        '<div class="be-2"><div><label class="zf-l" for="beTel">Telefon</label><input type="text" id="beTel" value="' + esc(S.kunde.tel) + '" inputmode="tel"></div>' +
        '<div><label class="zf-l" for="beMail">E-Mail <span>(optional)</span></label><input type="text" id="beMail" value="' + esc(S.kunde.mail) + '" inputmode="email"></div></div>') +
      '<label class="zf-l">Wie hat sie bestellt?</label><div class="be-pills">' + QUELLEN.map(function (q) { return '<button data-quelle="' + esc(q) + '" class="' + (S.quelle === q ? 'on' : '') + '">' + esc(q) + '</button>'; }).join('') + '</div></div>' +
      /* 2 Was */
      '<div class="card be-teil"><h3><span>2</span> Was darf es sein?</h3>' +
      '<div class="be-katleiste"><div class="be-pills">' + ['Torten', 'Kleines'].concat(KAT.artikel.some(function (a) { return a.kat === 'Weihnachten'; }) ? ['Weihnachten'] : []).concat(['Individuell']).map(function (k) {
        return '<button data-kat="' + k + '" class="' + (S.kat === k ? 'on' : '') + '">' + k + '</button>';
      }).join('') + '</div><input type="search" id="beSuche" placeholder="Suchen" value="' + esc(S.suche) + '"></div>' +
      '<div id="beKatalog"></div></div>' +
      /* 3 Wann */
      '<div class="card be-teil"><h3><span>3</span> Wann und wie?</h3>' +
      '<div class="be-2"><div><label class="zf-l" for="beDatum">Datum</label><input type="date" id="beDatum" value="' + esc(S.termin) + '" min="' + iso(new Date()) + '"></div>' +
      '<div><label class="zf-l">Übergabe</label><div class="be-pills">' + ['Abholung', 'Lieferung'].map(function (u) { return '<button data-ueb="' + u + '" class="' + (S.uebergabe === u ? 'on' : '') + '">' + u + '</button>'; }).join('') + '</div></div></div>' +
      (S.uebergabe === 'Abholung' ? '<label class="zf-l">Uhrzeit</label><div class="be-pills be-zeiten">' +
        KAT.abholzeiten.map(function (f) { return halbeStunden(f).map(function (z) { return '<button data-zeit="' + esc(z) + '" class="' + (S.zeit === z ? 'on' : '') + '">' + esc(z.replace(' Uhr', '')) + '</button>'; }).join(''); }).join('<span class="be-trenn"></span>') +
        '<button data-zeit="anders" class="' + (S.zeit === 'anders' ? 'on' : '') + '">Andere Zeit</button></div>' +
        (S.zeit === 'anders' ? '<input type="text" id="beZeitFrei" placeholder="z. B. 13 Uhr" value="' + esc(S.zeitFrei) + '">' : '') :
        '<label class="zf-l" for="beAdr">Lieferadresse</label><textarea id="beAdr" class="zf-notiz" placeholder="Straße, Hausnummer, PLZ, Ort">' + esc(S.adresse) + '</textarea>' +
        '<label class="zf-l" for="beZeitFrei">Lieferzeit <span>(optional)</span></label><input type="text" id="beZeitFrei" placeholder="z. B. bis 14 Uhr" value="' + esc(S.zeitFrei) + '">') +
      '</div>' +
      /* 4 Details */
      '<div class="card be-teil"><h3><span>4</span> Noch etwas?</h3>' +
      '<label class="zf-l">Anlass <span>(optional)</span></label><div class="be-pills">' + KAT.anlaesse.map(function (a) { return '<button data-anlass="' + esc(a) + '" class="' + (S.anlass === a ? 'on' : '') + '">' + esc(a) + '</button>'; }).join('') + '</div>' +
      '<label class="zf-l" for="beNachricht">Allergien und Wünsche der Kundin <span>(optional)</span></label><textarea id="beNachricht" class="zf-notiz" placeholder="z. B. ohne Nüsse, Aufschrift „Alles Gute Mia“">' + esc(S.nachricht) + '</textarea>' +
      '<label class="zf-l" for="beNotiz">Notiz für dich <span>(optional)</span></label><textarea id="beNotiz" class="zf-notiz" placeholder="z. B. zahlt bar bei Abholung">' + esc(S.notiz) + '</textarea></div>' +
      '</div>' +
      /* rechts: Zusammenfassung */
      '<div class="be-rechts"><div class="card be-zus" id="beZus"></div></div></div></div>';
    $('main').innerHTML = h; window.scrollTo(0, 0);
    if (window.SFBrot) window.SFBrot(['Bestellung eintragen']);
    zeichneKatalog(); zeichneZus(); verdrahten();
  }

  function zeichneKatalog() {
    var box = $('beKatalog'); if (!box) return;
    if (S.kat === 'Individuell') {
      box.innerHTML = '<p class="be-hinweis">Für Wunschtorten und alles, was nicht im Sortiment steht. Den Preis legst du fest.</p>' +
        '<label class="zf-l" for="beIndText">Was genau?</label><input type="text" id="beIndText" placeholder="z. B. Wunschtorte Geburtstag, 20 Portionen, Fondant rosa, Figur Einhorn">' +
        '<div class="be-2"><div><label class="zf-l" for="beIndPreis">Preis in €</label><input type="text" id="beIndPreis" inputmode="decimal" placeholder="z. B. 180"></div>' +
        '<div class="be-unten"><button class="btn btn-acc" data-act="ind-dazu">Dazugeben</button></div></div>';
      return;
    }
    var s = S.suche.toLowerCase();
    var l = KAT.artikel.filter(function (a) { return s ? a.name.toLowerCase().indexOf(s) > -1 : a.kat === S.kat; });
    box.innerHTML = '<div class="be-artikel">' + l.map(function (a, i) {
      var idx = KAT.artikel.indexOf(a), offen = S.offen === idx;
      return '<div class="be-art' + (offen ? ' offen' : '') + '"><button class="be-art-kopf" data-art="' + idx + '"><b>' + esc(a.name) + '</b><small>' +
        (a.varianten.length ? 'ab ' + eur(Math.min.apply(null, a.varianten.map(function (v) { return v.p; }))) : '') + '</small></button>' +
        (offen ? '<div class="be-var">' + a.varianten.map(function (v, j) { return '<button data-var="' + idx + ':' + j + '">' + esc(v.v || 'Stück') + ' <b>' + eur(v.p) + '</b></button>'; }).join('') + '</div>' : '') + '</div>';
    }).join('') + '</div>' + (l.length ? '' : '<p class="be-hinweis">Nichts gefunden. Unter „Individuell“ kannst du alles frei eintragen.</p>');
  }

  function zeichneZus() {
    var box = $('beZus'); if (!box) return;
    var hatMail = !!String(S.kunde.mail || '').trim();
    box.innerHTML = '<h3>Bestellung</h3>' +
      (S.pos.length ? '<ul class="be-pos">' + S.pos.map(function (p, i) {
        return '<li><div class="be-pos-t"><b>' + esc(p.name) + (p.variante ? ' · ' + esc(p.variante) : '') + '</b>' +
          (p.kekse ? '<div class="be-sorten">' + (p.sorten.length ? 'Eigene Auswahl: ' : 'Bunte Mischung · ') + '<button class="be-link" data-sorten="' + i + '">' + (p.sorten.length ? esc(p.sorten.join(', ')) + ' ändern' : 'Sorten wählen') + '</button></div>' : '') +
          (p.sortenOffen ? '<div class="be-pills klein">' + KAT.sorten.map(function (s) { return '<button data-sorte="' + i + ':' + esc(s) + '" class="' + (p.sorten.indexOf(s) > -1 ? 'on' : '') + '">' + esc(s) + '</button>'; }).join('') + '</div>' : '') +
          '<input type="text" class="be-zusatz" data-zusatz="' + i + '" placeholder="Zusatz, z. B. Aufschrift" value="' + esc(p.zusatz) + '"></div>' +
          '<div class="be-menge"><button data-minus="' + i + '">−</button><span>' + p.menge + '</span><button data-plus="' + i + '">+</button></div>' +
          '<div class="be-preis"><input type="text" inputmode="decimal" data-preis="' + i + '" value="' + esc(String(p.preis).replace('.', ',')) + '"><small>je Stück</small></div>' +
          '<button class="be-weg" data-weg="' + i + '" title="Entfernen">×</button></li>';
      }).join('') + '</ul><div class="be-summe"><span>Summe</span><b>' + eur(summe()) + '</b></div>' : '<p class="be-leer">Noch nichts ausgewählt. Links antippen, was sie bestellt.</p>') +
      '<div class="be-optionen">' +
      '<label class="zf-sw"><input type="checkbox" id="beBBA"' + (S.bba ? ' checked' : '') + '> 💶 Bezahlung bei Abholung (BBA)</label>' +
      (hatMail ? '<div class="zf-anrede be-anrede" role="group" aria-label="Anrede in Mails"><span>Anrede in Mails</span><button type="button" data-an="Sie" class="' + (S.anrede === 'Du' ? '' : 'on') + '">Sie</button><button type="button" data-an="Du" class="' + (S.anrede === 'Du' ? 'on' : '') + '">Du</button></div>' : '') +
      '<label class="zf-sw"><input type="checkbox" id="beKal"' + (S.kalender && !S.mailen ? ' checked' : '') + (S.mailen ? ' disabled' : '') + '> In meinen Google Kalender eintragen</label>' +
      (hatMail ? '<label class="zf-sw"><input type="checkbox" id="beMailen"' + (S.mailen ? ' checked' : '') + '> Bestätigung per Mail an die Kundin</label>' +
        (S.mailen ? '<p class="be-hinweis">Nach dem Speichern öffnet sich die Bestellung. Dort siehst du die Mail, kannst die Rechnung anhängen und schickst sie ab.</p>' : '') : '') +
      '</div><p class="zf-fehler hidden" id="beFehler"></p>' +
      '<button class="btn btn-acc btn-gross" id="beSpeichern">' + (S.mailen ? 'Speichern und Mail vorbereiten' : 'Bestellung speichern') + '</button>';
    verdrahtenZus();
  }

  function lesen() {
    var v = function (id) { var e = $(id); return e ? e.value.trim() : null; };
    if (!S.gewaehlt) { S.kunde.name = v('beName') || ''; S.kunde.tel = v('beTel') || ''; S.kunde.mail = v('beMail') || ''; }
    if (v('beDatum') !== null) S.termin = v('beDatum');
    if (v('beZeitFrei') !== null) S.zeitFrei = v('beZeitFrei');
    if (v('beAdr') !== null) S.adresse = v('beAdr');
    if (v('beNachricht') !== null) S.nachricht = v('beNachricht');
    if (v('beNotiz') !== null) S.notiz = v('beNotiz');
  }
  function neuZeichnen() { lesen(); var y = window.scrollY; zeichne(); window.scrollTo(0, y); }

  function vorschlaege() {
    var box = $('beVorschlag'), q = ($('beName').value || '').trim().toLowerCase();
    if (!box) return;
    if (q.length < 2) { box.innerHTML = ''; return; }
    var l = KUNDENLISTE.filter(function (k) { return [k.name, k.mail, k.tel].join(' ').toLowerCase().indexOf(q) > -1; }).slice(0, 5);
    box.innerHTML = l.map(function (k, i) { return '<button data-vk="' + i + '"><b>' + esc(k.name) + '</b><small>' + esc([k.tel, k.mail].filter(Boolean).join(' · ')) + '</small></button>'; }).join('');
    [].forEach.call(box.querySelectorAll('[data-vk]'), function (b) {
      b.onmousedown = function (e) { e.preventDefault(); var k = l[+b.dataset.vk]; lesen(); S.kunde = { name: k.name, tel: k.tel || '', mail: k.mail || '' }; S.gewaehlt = true; neuZeichnen(); };
    });
  }

  function verdrahten() {
    var m = $('main');
    if ($('beName')) { $('beName').oninput = vorschlaege; $('beName').onblur = function () { setTimeout(function () { var b = $('beVorschlag'); if (b) b.innerHTML = ''; }, 150); }; }
    if ($('beMail')) $('beMail').oninput = function () { var vorher = !!S.kunde.mail; S.kunde.mail = this.value.trim(); if (vorher !== !!S.kunde.mail) { if (!S.kunde.mail) S.mailen = false; zeichneZus(); } };
    if ($('beSuche')) $('beSuche').oninput = function () { S.suche = this.value.trim(); S.offen = null; zeichneKatalog(); verdrahtenKatalog(); };
    [].forEach.call(m.querySelectorAll('[data-quelle]'), function (b) { b.onclick = function () { S.quelle = b.dataset.quelle; neuZeichnen(); }; });
    [].forEach.call(m.querySelectorAll('[data-kat]'), function (b) { b.onclick = function () { S.kat = b.dataset.kat; S.suche = ''; S.offen = null; neuZeichnen(); }; });
    [].forEach.call(m.querySelectorAll('[data-ueb]'), function (b) { b.onclick = function () { S.uebergabe = b.dataset.ueb; S.zeit = ''; neuZeichnen(); }; });
    [].forEach.call(m.querySelectorAll('[data-zeit]'), function (b) { b.onclick = function () { S.zeit = b.dataset.zeit; neuZeichnen(); }; });
    [].forEach.call(m.querySelectorAll('[data-anlass]'), function (b) { b.onclick = function () { S.anlass = S.anlass === b.dataset.anlass ? '' : b.dataset.anlass; neuZeichnen(); }; });
    [].forEach.call(m.querySelectorAll('[data-act="kunde-weg"]'), function (b) { b.onclick = function () { lesen(); S.gewaehlt = false; neuZeichnen(); }; });
    verdrahtenKatalog();
  }
  function verdrahtenKatalog() {
    var m = $('beKatalog'); if (!m) return;
    [].forEach.call(m.querySelectorAll('[data-art]'), function (b) {
      b.onclick = function () {
        var i = +b.dataset.art, a = KAT.artikel[i];
        if (a.varianten.length === 1) { dazu(a, a.varianten[0]); return; }
        S.offen = S.offen === i ? null : i; zeichneKatalog(); verdrahtenKatalog();
      };
    });
    [].forEach.call(m.querySelectorAll('[data-var]'), function (b) {
      b.onclick = function () { var x = b.dataset.var.split(':'), a = KAT.artikel[+x[0]]; dazu(a, a.varianten[+x[1]]); };
    });
    var ind = m.querySelector('[data-act="ind-dazu"]');
    if (ind) ind.onclick = function () {
      var t = $('beIndText').value.trim(), p = num($('beIndPreis').value);
      if (!t) { $('beIndText').focus(); return; }
      S.pos.push({ name: t, variante: '', preis: p, menge: 1, zusatz: '', sorten: [], kekse: false });
      $('beIndText').value = ''; $('beIndPreis').value = ''; zeichneZus();
    };
  }
  function dazu(a, v) {
    var gleich = S.pos.filter(function (p) { return p.name === a.name && p.variante === (v.v || '') && !p.zusatz && !(p.sorten || []).length; })[0];
    if (gleich) gleich.menge++;
    else S.pos.push({ name: a.name, variante: v.v || '', preis: v.p, menge: 1, zusatz: '', sorten: [], kekse: !!a.kekse });
    S.offen = null; zeichneKatalog(); verdrahtenKatalog(); zeichneZus();
    R().toast(a.name + (v.v ? ' · ' + v.v : '') + ' dazugegeben');
  }
  function verdrahtenZus() {
    var m = $('beZus'); if (!m) return;
    [].forEach.call(m.querySelectorAll('[data-plus]'), function (b) { b.onclick = function () { S.pos[+b.dataset.plus].menge++; zeichneZus(); }; });
    [].forEach.call(m.querySelectorAll('[data-minus]'), function (b) { b.onclick = function () { var p = S.pos[+b.dataset.minus]; if (p.menge > 1) p.menge--; zeichneZus(); }; });
    [].forEach.call(m.querySelectorAll('[data-weg]'), function (b) { b.onclick = function () { S.pos.splice(+b.dataset.weg, 1); zeichneZus(); }; });
    [].forEach.call(m.querySelectorAll('[data-preis]'), function (b) { b.onchange = function () { S.pos[+b.dataset.preis].preis = num(b.value); zeichneZus(); }; });
    [].forEach.call(m.querySelectorAll('[data-zusatz]'), function (b) { b.oninput = function () { S.pos[+b.dataset.zusatz].zusatz = b.value.trim(); }; });
    [].forEach.call(m.querySelectorAll('[data-sorten]'), function (b) { b.onclick = function () { var p = S.pos[+b.dataset.sorten]; p.sortenOffen = !p.sortenOffen; zeichneZus(); }; });
    [].forEach.call(m.querySelectorAll('[data-sorte]'), function (b) {
      b.onclick = function () { var x = b.dataset.sorte.split(':'), p = S.pos[+x[0]], s = x.slice(1).join(':'), i = p.sorten.indexOf(s); if (i > -1) p.sorten.splice(i, 1); else p.sorten.push(s); zeichneZus(); };
    });
    if ($('beKal')) $('beKal').onchange = function () { S.kalender = this.checked; };
    if ($('beBBA')) $('beBBA').onchange = function () { S.bba = this.checked; };
    [].forEach.call(m.querySelectorAll('.be-anrede button'), function (b) { b.onclick = function () { S.anrede = b.dataset.an; zeichneZus(); }; });
    if ($('beMailen')) $('beMailen').onchange = function () { S.mailen = this.checked; zeichneZus(); };
    $('beSpeichern').onclick = speichern;
  }

  function fehler(t) { var f = $('beFehler'); f.textContent = t; f.classList.remove('hidden'); }
  function speichern() {
    lesen();
    if (!S.kunde.name) return fehler('Bitte einen Namen eintragen.');
    if (!S.pos.length) return fehler('Bitte mindestens eine Position auswählen.');
    if (!S.termin) return fehler('Bitte ein Datum wählen.');
    if (S.uebergabe === 'Lieferung' && !S.adresse) return fehler('Bitte die Lieferadresse eintragen.');
    if (S.kunde.mail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(S.kunde.mail)) return fehler('Die E-Mail-Adresse sieht nicht richtig aus.');
    var zeit = S.uebergabe === 'Abholung' ? (S.zeit === 'anders' ? S.zeitFrei : S.zeit) : S.zeitFrei;
    var btn = $('beSpeichern'); btn.disabled = true; btn.textContent = 'Wird gespeichert …';
    aktion({
      aktion: 'anlegen', kunde: S.kunde, termin: S.termin, uebergabe: S.uebergabe, zeit: zeit, adresse: S.adresse,
      positionen: S.pos.map(posText), betrag: Math.round(summe() * 100) / 100, anlass: S.anlass, nachricht: S.nachricht, notiz: S.notiz,
      quelle: S.quelle, status: S.mailen ? 'Neu' : 'Bestätigt', kalender: S.kalender && !S.mailen,
      zahlung: S.bba ? 'BBA' : '', anrede: S.kunde.mail ? S.anrede : ''
    }).then(function (r) {
      if (!r || !r.ok) { btn.disabled = false; btn.textContent = 'Bestellung speichern'; return fehler('Hat nicht geklappt: ' + ((r && r.fehler) || 'unbekannter Fehler')); }
      R().toast(r.nr + ' ist gespeichert' + (r.kalender && r.kalender !== 'fehler' ? ' und im Kalender ✓' : ' ✓'));
      var nb = document.querySelector('#side button[data-id="anfragen"]');
      [].forEach.call(document.querySelectorAll('#side button'), function (y) { y.classList.toggle('on', y === nb); });
      try { history.replaceState(null, '', '#anfragen'); } catch (x) { }
      window.SFAnfragen.liste().then(function () { window.SFAnfragen.detail(r.nr); });
    }).catch(function () { btn.disabled = false; btn.textContent = 'Bestellung speichern'; fehler('Keine Verbindung. Bitte nochmal versuchen.'); });
  }

  /* ---------- Kunde anlegen (ohne Bestellung) ---------- */
  function kundeNeu() {
    var h = '<div class="zf be"><div class="zf-kopf"><div><h1>Kunde anlegen</h1><p class="zf-sub">Zum Beispiel eine Firma, mit der du gerade sprichst. Eine Bestellung kannst du später dazu eintragen.</p></div></div>' +
      '<div class="card be-teil be-schmal"><label class="zf-l" for="knName">Name oder Firma</label><input type="text" id="knName">' +
      '<div class="be-2"><div><label class="zf-l" for="knTel">Telefon</label><input type="text" id="knTel" inputmode="tel"></div><div><label class="zf-l" for="knMail">E-Mail</label><input type="text" id="knMail" inputmode="email"></div></div>' +
      '<label class="zf-l" for="knNotiz">Notiz <span>(optional)</span></label><textarea id="knNotiz" class="zf-notiz" placeholder="z. B. Ansprechpartnerin Frau Berger, bestellt jedes Jahr Weihnachtskekse für das Team"></textarea>' +
      '<p class="zf-fehler hidden" id="beFehler"></p><div class="be-knoepfe"><button class="btn btn-sec" id="knAbbr">Abbrechen</button><button class="btn btn-acc" id="knOk">Kunde speichern</button></div></div></div>';
    $('main').innerHTML = h; window.scrollTo(0, 0);
    if (window.SFBrot) window.SFBrot([['Kunden', 'kunden'], 'Kunde anlegen']);
    $('knName').focus();
    $('knAbbr').onclick = function () { window.SFGehe('kunden'); };
    $('knOk').onclick = function () {
      var d = { name: $('knName').value.trim(), tel: $('knTel').value.trim(), mail: $('knMail').value.trim(), notiz: $('knNotiz').value.trim() };
      if (!d.name) return fehler('Bitte einen Namen eintragen.');
      if (d.mail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.mail)) return fehler('Die E-Mail-Adresse sieht nicht richtig aus.');
      var b = $('knOk'); b.disabled = true; b.textContent = 'Wird gespeichert …';
      aktion({ aktion: 'kunde_anlegen', name: d.name, tel: d.tel, mail: d.mail, notiz: d.notiz, quelle: 'Nest' }).then(function (r) {
        if (!r || !r.ok) { b.disabled = false; b.textContent = 'Kunde speichern'; return fehler(r && r.schon ? 'Diese Kundin gibt es schon in der Kartei.' : 'Hat nicht geklappt: ' + ((r && r.fehler) || '')); }
        R().toast(d.name + ' ist angelegt ✓');
        window.SFKunden.oeffne({ mail: d.mail, tel: d.tel, name: d.name, neuLaden: true });
      }).catch(function () { b.disabled = false; b.textContent = 'Kunde speichern'; fehler('Keine Verbindung. Bitte nochmal versuchen.'); });
    };
  }

  window.SFBestellung = { neu: formular, kundeNeu: kundeNeu, _posText: posText };
})();
