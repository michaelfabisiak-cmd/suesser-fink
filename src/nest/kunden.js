/* Süßer Fink · Nest: Kundenkartei (Vorschau, Stufe 1 ohne ready2order)
   Baut die Kundenliste aus dem, was schon da ist: Anfragen, Nachrichten (Kontaktformular) und dem Blatt „Kunden“.
   Schlüssel je Kundin: E-Mail, sonst Telefon, sonst Name. Speichert nichts, liest nur.
   ready2order-Kunden kommen erst mit der Schnittstelle dazu (siehe Konzept „Nest: Kundendatenbank und Rechnungen“). */
(function () {
  'use strict';
  var URL_SCRIPT = 'https://script.google.com/macros/s/AKfycbyZyFvddXPg7hKZQNbWyEa4aS_FhcTI4axRd7tznned8RWLDbnRt6IzFf8noaa8Q-7Gkw/exec';
  var KEY_NAME = 'sf-zentrale-key';
  /* Stammkunden-Regel (mit Anjuta festlegen) */
  var STAMM_BESTELLUNGEN = 3, STAMM_TAGE = 365, STAMM_UMSATZ = 300, NEU_TAGE = 30;
  var M = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  var STAT = { 'Neu': ['Neu', 'p-neu'], 'Rückfrage offen': ['Rückfrage offen', 'p-wart'], 'Bestätigt': ['Bestätigt', 'p-best'], 'Abgeholt': ['Erledigt', 'p-erl'], 'Storniert': ['Abgesagt', 'p-erl'] };
  var KUNDEN = [], FILTER = 'alle', SUCHE = '';

  function $(i) { return document.getElementById(i); }
  function R() { return window.SFR; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function key() { try { return localStorage.getItem(KEY_NAME) || ''; } catch (e) { return ''; } }
  function eur(n) { n = Number(n) || 0; return '€ ' + n.toLocaleString('de-AT', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + (n % 1 ? '' : ',-'); }
  function datum(d) { return d ? d.getDate() + '. ' + M[d.getMonth()] + ' ' + d.getFullYear() : ''; }
  function kurz(d) { return d ? d.getDate() + '. ' + M[d.getMonth()] : ''; }
  function vor(d) {
    if (!d) return '';
    var t = Math.floor((Date.now() - d.getTime()) / 864e5);
    return t <= 0 ? 'heute' : t === 1 ? 'gestern' : t < 30 ? 'vor ' + t + ' Tagen' : t < 60 ? 'vor einem Monat' : t < 365 ? 'vor ' + Math.round(t / 30) + ' Monaten' : 'vor über einem Jahr';
  }
  function tel(t) { t = String(t || ''); return /^[1-9]\d{6,}$/.test(t) ? '0' + t : t; }
  function datumAus(v) { if (!v) return null; var d = new Date(v); return isNaN(d) ? null : d; }
  function zahl(v) { if (typeof v === 'number') return v; var m = String(v || '').replace(/\./g, '').match(/(\d+(?:,\d{1,2})?)/); return m ? Number(m[1].replace(',', '.')) : 0; }

  /* gleiche Logik wie vornameAus() in anfragen.js und sfVorname() im Script */
  function vornameAus(n) {
    n = String(n || '').replace(/\s+/g, ' ').trim();
    if (!n) return '';
    if (istFirma(n)) return '';
    var anrede = /(^|\s)(frau|herr|fr\.|hr\.)(\s|$)/i.test(n);
    n = n.replace(/(^|[\s,.])(univ\.?-?|prof|dr|mag|mag\.a|di|dipl|ing|med|vet|rer|nat|phil|jur|bsc|msc|ba|ma|mba|phd|llm|bed|frau|herr|fr|hr)(\.|(?=[\s,]|$))(-\w+\.?)?/gi, ' ').replace(/\s+/g, ' ').trim();
    if (n.indexOf(',') > 0) { var t = n.split(','); n = t[1].trim() || t[0].trim(); }
    var ws = n.split(' ').filter(function (x) { return /[a-zäöüß]/i.test(x); });
    if (anrede && ws.length < 2) return '';
    var w = ws[0] || '', laut = n === n.toUpperCase();
    if (w.length < 2 || /\d/.test(w) || (/^[A-ZÄÖÜ]{2,5}$/.test(w) && (!laut || w.length <= 3))) return '';
    return w.split('-').map(function (x) { return x.charAt(0).toUpperCase() + (x === x.toUpperCase() || x === x.toLowerCase() ? x.slice(1).toLowerCase() : x.slice(1)); }).join('-');
  }
  function istFirma(n) {
    return /(^|[\s,.&(])(gmbh|ges\.?\s?m\.?\s?b\.?\s?h|kg|og|ag|e\.\s?u\.?|gbr|ltd|inc|co|firma|fa|vertrieb\w*|handel\w*|holding|verein|gruppe|team|services?|agentur|kanzlei|praxis|ordination|hotel|restaurant|gasthaus|caf[eé]|schule|kindergarten|magistrat|gemeinde|pfarre)(?=[\s,.&)]|$)/i.test(String(n || ''));
  }
  function initialen(n) {
    var w = String(n || '?').replace(/(^|\s)(dr|mag|di|ing|prof)\.?(?=\s|$)/gi, ' ').trim().split(/\s+/).filter(Boolean);
    return ((w[0] || '?').charAt(0) + (w.length > 1 ? w[w.length - 1].charAt(0) : '')).toUpperCase();
  }

  /* ---------- Laden ---------- */
  function hole(was) {
    return fetch(URL_SCRIPT + '?key=' + encodeURIComponent(key()) + (was ? '&was=' + was : '') + '&t=' + Date.now(), { redirect: 'follow' })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) { var e = new Error(j.fehler || 'Fehler'); e.zugang = /Zugriff/.test(j.fehler || ''); throw e; } return j; });
  }
  function laden() {
    return Promise.all([
      hole(''),
      hole('nachrichten').catch(function () { return { nachrichten: [] }; }),
      hole('kunden').catch(function () { return { kunden: [] }; })
    ]).then(function (r) { KUNDEN = bauen(r[0].anfragen || [], r[1].nachrichten || [], r[2].kunden || []); STAND = Date.now(); return KUNDEN; });
  }

  /* ---------- Kunden zusammenbauen ---------- */
  function schluessel(mail, telefon, name) {
    mail = String(mail || '').trim().toLowerCase();
    if (mail) return 'm:' + mail;
    var t = String(telefon || '').replace(/\D/g, '').replace(/^(43|0043)/, '0');
    if (t.length > 6) return 't:' + t;
    return 'n:' + String(name || '').trim().toLowerCase();
  }
  function pos(text) {
    return String(text || '').split('\n').filter(Boolean).map(function (p) { return p.replace(/^\d+\.\s*/, '').trim(); });
  }
  function bauen(anf, nachr, blatt) {
    var map = {};
    function kunde(mail, telefon, name) {
      var k = schluessel(mail, telefon, name);
      if (!map[k]) map[k] = { id: k, name: '', mail: '', tel: '', adresse: '', notiz: '', quelle: '', anfragen: [], nachrichten: [], erst: null, zuletzt: null };
      return map[k];
    }
    function setze(k, name, mail, telefon, wann) {
      if (name && (!k.name || (wann && (!k.zuletzt || wann >= k.zuletzt)))) k.name = name;
      if (mail && !k.mail) k.mail = mail;
      if (telefon && !k.tel) k.tel = tel(telefon);
      if (wann) { if (!k.erst || wann < k.erst) k.erst = wann; if (!k.zuletzt || wann > k.zuletzt) k.zuletzt = wann; }
    }
    anf.forEach(function (r) {
      if (!r['Nr']) return;
      var a = {
        quelle: r['Quelle'] || '', manuell: r['Bestellart'] === 'Manuell', nr: r['Nr'], status: r['Status'] || 'Neu', eingang: datumAus(r['Eingang']), tag: datumAus(r['Termin (Datum)']),
        pos: pos(r['Positionen']), anlass: r['Anlass'] || '', personen: r['Personen'] || '', uebergabe: r['Übergabe'] || '',
        adresse: r['Lieferadresse'] || '', richt: typeof r['Richtpreis'] === 'number' ? eur(r['Richtpreis']) : String(r['Richtpreis'] || ''),
        betrag: zahl(r['Betrag €']), nachricht: r['Nachricht'] || '', notiz: r['Notiz'] || '', rechnung: r['Rechnung'] || '', bezahlt: r['Bezahlt'] === true, du: String(r['Anrede'] || '').toLowerCase() === 'du'
      };
      var k = kunde(r['E-Mail'], r['Telefon'], r['Name']);
      setze(k, r['Name'], r['E-Mail'], r['Telefon'], a.eingang);
      if (a.adresse) k.adresse = a.adresse;
      k.anfragen.push(a);
    });
    nachr.forEach(function (r) {
      var n = { eingang: datumAus(r['Eingang']), status: r['Status'] || 'Neu', betreff: r['Betreff'] || '', text: r['Nachricht'] || '' };
      var k = kunde(r['E-Mail'], r['Telefon'], r['Name']);
      setze(k, r['Name'], r['E-Mail'], r['Telefon'], n.eingang);
      k.nachrichten.push(n);
    });
    /* Blatt „Kunden“: nur ergänzen (Notiz, Quelle), niemand Neues ohne Anfrage oder Nachricht */
    blatt.forEach(function (r) {
      if (!r['E-Mail'] && !r['Name']) return;
      var k = map[schluessel(r['E-Mail'], r['Telefon'], r['Name'])];
      if (!k) { k = kunde(r['E-Mail'], r['Telefon'], r['Name']); setze(k, r['Name'], r['E-Mail'], r['Telefon'], datumAus(r['Erste Anfrage'])); }
      if (r['Notiz']) k.notiz = r['Notiz'];
      if (r['Quelle']) k.quelle = r['Quelle'];
      if (r['Anrede'] !== undefined) k.anredeBlatt = String(r['Anrede'] || '');
      if (!k.tel && r['Telefon']) k.tel = tel(r['Telefon']);
    });
    return Object.keys(map).map(function (id) { return kennzahlen(map[id]); })
      .sort(function (a, b) { return (b.zuletzt || 0) - (a.zuletzt || 0); });
  }

  function kennzahlen(k) {
    var heute = new Date(); heute.setHours(0, 0, 0, 0);
    var jahr = Date.now() - STAMM_TAGE * 864e5;
    k.anfragen.sort(function (a, b) { return (b.eingang || 0) - (a.eingang || 0); });
    k.nachrichten.sort(function (a, b) { return (b.eingang || 0) - (a.eingang || 0); });
    k.bestellungen = k.anfragen.filter(function (a) { return a.status === 'Bestätigt' || a.status === 'Abgeholt'; });
    k.umsatz = k.bestellungen.reduce(function (s, a) { return s + (a.betrag || 0); }, 0);
    k.umsatzJahr = k.bestellungen.filter(function (a) { return a.eingang && a.eingang.getTime() >= jahr; }).reduce(function (s, a) { return s + (a.betrag || 0); }, 0);
    k.offen = k.anfragen.filter(function (a) { return a.status === 'Neu' || a.status === 'Rückfrage offen'; });
    k.unbezahlt = k.bestellungen.filter(function (a) { return a.rechnung && !a.bezahlt; });
    k.naechster = k.anfragen.filter(function (a) { return a.tag && a.tag >= heute && a.status !== 'Storniert'; }).sort(function (a, b) { return a.tag - b.tag; })[0] || null;
    k.vorname = vornameAus(k.name);
    k.firma = istFirma(k.name);
    var bestJahr = k.bestellungen.filter(function (a) { return a.eingang && a.eingang.getTime() >= jahr; }).length;
    k.stamm = bestJahr >= STAMM_BESTELLUNGEN || k.umsatzJahr >= STAMM_UMSATZ;
    k.neu = !!k.erst && (Date.now() - k.erst.getTime()) < NEU_TAGE * 864e5 && k.bestellungen.length <= 1;
    k.vorlieben = vorlieben(k);
    k.hinweise = hinweise(k);
    k.anlaesse = anlaesse(k);
    /* Standard „Sie“. „Du“, wenn Anjuta es bei der Kundin eingestellt hat (Blatt „Kunden“, sonst eine Anfrage mit Anrede Du). */
    k.anrede = k.anredeBlatt !== undefined && k.anredeBlatt !== '' ? (k.anredeBlatt.toLowerCase() === 'du' ? 'Du' : 'Sie') : (k.anfragen.some(function (a) { return a.du; }) ? 'Du' : 'Sie');
    return k;
  }

  /* „2 × Kekse im Goldkarton 1000 g, eigene Auswahl (€ 108,-) · Sorten: Vanillekipferl, …“ → Artikel + Sorten zählen */
  function vorlieben(k) {
    var art = {}, sorten = {};
    k.anfragen.forEach(function (a) {
      if (a.status === 'Storniert') return;
      a.pos.forEach(function (p) {
        var teile = p.split(' · ');
        var kopf = teile[0].replace(/^\d+\s*×\s*/, '').replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim().replace(/,\s*(bunte Mischung|eigene Auswahl)$/i, '');
        if (/^Preis folgt/i.test(kopf) || !kopf) kopf = '';
        teile.forEach(function (t) {
          var m = t.match(/^(Sorten|Geschmack|Sorte):\s*(.+)$/i);
          if (m) m[2].replace(/\(.*?\)/g, '').split(',').forEach(function (s) { s = s.trim(); if (s) sorten[s] = (sorten[s] || 0) + 1; });
          if (/^Wunschtorte/i.test(t)) kopf = 'Wunschtorte';
        });
        if (kopf) art[kopf] = (art[kopf] || 0) + 1;
      });
    });
    function top(o, n) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a] || a.localeCompare(b); }).slice(0, n).map(function (x) { return { name: x, n: o[x] }; }); }
    return { artikel: top(art, 5), sorten: top(sorten, 8) };
  }
  /* Allergien, Wünsche zur Rechnung, Lieferung: was Anjuta beim nächsten Mal wissen sollte */
  function hinweise(k) {
    var out = [];
    var texte = k.anfragen.map(function (a) { return a.nachricht; }).concat(k.nachrichten.map(function (n) { return n.text; }), [k.notiz]).filter(Boolean);
    texte.forEach(function (t) {
      if (/allerg|unverträg|laktose|gluten|nuss|nüsse|zöliak|vegan/i.test(t)) out.push({ art: 'Allergie / Ernährung', text: t });
      else if (/rechnung|firma|uid|kostenstelle/i.test(t)) out.push({ art: 'Rechnung', text: t });
    });
    if (k.anfragen.some(function (a) { return /lieferung/i.test(a.uebergabe); })) out.push({ art: 'Lieferung', text: 'Hat schon liefern lassen' + (k.adresse ? ': ' + k.adresse.replace(/\n/g, ', ') : '') });
    return out;
  }
  /* Anlass mit Termin → Erinnerung fürs nächste Jahr vorschlagen (Weihnachtskekse = jedes Jahr Anfang November) */
  function anlaesse(k) {
    var out = [], gesehen = {};
    k.anfragen.forEach(function (a) {
      if (a.status === 'Storniert' || !a.tag) return;
      var kekse = a.pos.some(function (p) { return /kekse|zimtstern|lebkuchen|stollen/i.test(p); });
      var name = a.anlass && a.anlass !== 'Einfach so' ? a.anlass : kekse ? 'Weihnachtskekse' : '';
      if (!name || gesehen[name]) return;
      gesehen[name] = 1;
      var naechst = new Date(a.tag); naechst.setFullYear(a.tag.getFullYear() + 1);
      var erinnern = new Date(naechst); erinnern.setDate(erinnern.getDate() - (kekse && !a.anlass ? 35 : 21));
      out.push({ name: name, tag: a.tag, naechst: naechst, erinnern: erinnern });
    });
    return out;
  }

  /* ---------- Liste ---------- */
  function liste() {
    var main = $('main');
    if (!key()) { main.innerHTML = '<div class="zf"><h1>Kunden</h1><div class="card">Bitte zuerst einmal „Anfragen“ öffnen und den Zugangsschlüssel eingeben.</div></div>'; return Promise.resolve(); }
    R().laden(true, 'Kundenkartei wird zusammengestellt …');
    return laden().then(function () { R().laden(false); zeichneListe(); }).catch(function () {
      R().laden(false);
      main.innerHTML = '<div class="zf"><h1>Kunden</h1><div class="card">Die Kunden konnten gerade nicht geladen werden. Bitte Seite neu laden.</div></div>';
    });
  }
  function passt(k) {
    if (FILTER === 'stamm' && !k.stamm) return false;
    if (FILTER === 'neu' && !k.neu) return false;
    if (FILTER === 'firma' && !k.firma) return false;
    if (FILTER === 'offen' && !k.offen.length) return false;
    if (SUCHE) {
      var s = SUCHE.toLowerCase();
      var heu = [k.name, k.mail, k.tel, k.adresse, k.notiz].concat(k.anfragen.map(function (a) { return a.nr + ' ' + a.pos.join(' '); })).join(' ').toLowerCase();
      if (heu.indexOf(s) < 0) return false;
    }
    return true;
  }
  function zeichneListe() {
    var gesamt = KUNDEN.reduce(function (s, k) { return s + k.umsatz; }, 0);
    var anz = function (f) { return KUNDEN.filter(f).length; };
    var tabs = [['alle', 'Alle', KUNDEN.length], ['stamm', 'Stammkunden', anz(function (k) { return k.stamm; })], ['neu', 'Neu', anz(function (k) { return k.neu; })],
      ['firma', 'Firmen', anz(function (k) { return k.firma; })], ['offen', 'Anfrage offen', anz(function (k) { return k.offen.length; })]];
    var h = '<div class="zf kd">' + (window.SFAuswertung ? window.SFAuswertung.umschalter('kartei') : '') + '<div class="zf-kopf"><div><h1>Kunden</h1><p class="zf-sub">Alle, die dir schon geschrieben oder bei dir angefragt haben. Neueste Aktivität zuerst.</p></div>' +
      '<div class="kd-knoepfe"><button class="btn btn-sec btn-klein" id="kdKunde">+ Kunde anlegen</button><button class="btn btn-acc btn-klein" id="kdBest">+ Bestellung eintragen</button></div></div>' +
      '<div class="kd-zahlen">' +
      '<div class="card"><b>' + KUNDEN.length + '</b><span>Kundinnen und Kunden</span></div>' +
      '<div class="card"><b>' + anz(function (k) { return k.bestellungen.length; }) + '</b><span>haben schon bestellt</span></div>' +
      '<div class="card"><b>' + anz(function (k) { return k.bestellungen.length > 1; }) + '</b><span>mehr als einmal</span></div>' +
      '<div class="card"><b>' + eur(gesamt) + '</b><span>bestätigte Bestellungen</span></div></div>' +
      '<div class="kd-leiste"><div class="zf-reiter">' + tabs.map(function (t) { return '<button data-f="' + t[0] + '" class="' + (FILTER === t[0] ? 'on' : '') + '">' + esc(t[1]) + ' <span>' + t[2] + '</span></button>'; }).join('') + '</div>' +
      '<input type="search" id="kdSuche" class="kd-suche" placeholder="Name, E-Mail, Telefon oder Torte suchen" value="' + esc(SUCHE) + '"></div>' +
      '<div class="kd-liste" id="kdListe"></div>' +
      '<p class="kd-fuss">Noch ohne die Kundinnen aus ready2order. Die kommen dazu, sobald die Schnittstelle verbunden ist.</p></div>';
    $('main').innerHTML = h; window.scrollTo(0, 0);
    if (window.SFBrot) window.SFBrot(['Kunden']);
    zeichneZeilen();
    [].forEach.call(document.querySelectorAll('.kd .zf-reiter button'), function (b) { b.onclick = function () { FILTER = b.dataset.f; zeichneListe(); }; });
    $('kdSuche').oninput = function () { SUCHE = this.value.trim(); zeichneZeilen(); };
    $('kdKunde').onclick = function () { window.SFBestellung.kundeNeu(); };
    $('kdBest').onclick = function () { window.SFBestellung.neu(); };
    if (window.SFAuswertung) window.SFAuswertung.umschalterBinden();
  }
  function abzeichen(k) {
    return (k.stamm ? '<span class="kd-tag t-stamm">Stammkunde</span>' : '') + (k.neu ? '<span class="kd-tag t-neu">Neu</span>' : '') +
      (k.firma ? '<span class="kd-tag t-firma">Firma</span>' : '') + (k.offen.length ? '<span class="kd-tag t-offen">Anfrage offen</span>' : '') +
      (k.hinweise.some(function (x) { return x.art === 'Allergie / Ernährung'; }) ? '<span class="kd-tag t-allergie">Allergie</span>' : '');
  }
  function zeichneZeilen() {
    var l = KUNDEN.filter(passt), h = '';
    l.forEach(function (k) {
      h += '<button class="kd-zeile" data-id="' + esc(k.id) + '"><span class="kd-av' + (k.firma ? ' firma' : '') + '">' + esc(initialen(k.name)) + '</span>' +
        '<span class="kd-wer"><b>' + esc(k.name || k.mail) + '</b>' + abzeichen(k) + '<small>' + esc([k.mail, k.tel].filter(Boolean).join(' · ')) + '</small></span>' +
        '<span class="kd-zahl"><b>' + k.bestellungen.length + '</b><small>' + (k.bestellungen.length === 1 ? 'Bestellung' : 'Bestellungen') + '</small></span>' +
        '<span class="kd-zahl"><b>' + (k.umsatz ? eur(k.umsatz) : '–') + '</b><small>Umsatz</small></span>' +
        '<span class="kd-wann"><b>' + (k.naechster ? 'Termin ' + kurz(k.naechster.tag) : esc(vor(k.zuletzt))) + '</b><small>' + (k.naechster ? 'zuletzt ' + esc(vor(k.zuletzt)) : 'zuletzt aktiv') + '</small></span></button>';
    });
    if (!l.length) h = '<div class="card zf-leer">Niemand gefunden.</div>';
    $('kdListe').innerHTML = h;
    [].forEach.call(document.querySelectorAll('.kd-zeile'), function (b) { b.onclick = function () { karte(b.dataset.id); }; });
  }

  /* ---------- Karteikarte ---------- */
  function karte(id) {
    var k = KUNDEN.filter(function (x) { return x.id === id; })[0]; if (!k) return;
    var verlauf = [];
    k.anfragen.forEach(function (a) { verlauf.push({ wann: a.eingang, art: 'anfrage', a: a }); });
    k.nachrichten.forEach(function (n) { verlauf.push({ wann: n.eingang, art: 'nachricht', n: n }); });
    verlauf.sort(function (a, b) { return (b.wann || 0) - (a.wann || 0); });

    var h = '<div class="zf kd"><div class="kd-kopf card"><span class="kd-av gross' + (k.firma ? ' firma' : '') + '">' + esc(initialen(k.name)) + '</span>' +
      '<div class="kd-kopf-t"><h1>' + esc(k.name || k.mail) + '</h1><div class="kd-tags">' + abzeichen(k) + '</div><div class="zf-anrede kd-anrede" role="group" aria-label="Anrede in Mails"><span>Anrede in Mails</span><button type="button" data-an="Sie" class="' + (k.anrede === 'Du' ? '' : 'on') + '">Sie</button><button type="button" data-an="Du" class="' + (k.anrede === 'Du' ? 'on' : '') + '">Du</button></div>' +
      '<div class="kd-kontakt">' + (k.mail ? '<a class="btn btn-sec btn-klein" href="mailto:' + esc(k.mail) + '">✉ ' + esc(k.mail) + '</a>' : '') +
      (k.tel ? '<a class="btn btn-sec btn-klein" href="tel:' + esc(k.tel.replace(/[^\d+]/g, '')) + '">☎ ' + esc(k.tel) + '</a>' : '') +
      '<button class="btn btn-acc btn-klein" id="kdBestK">+ Bestellung eintragen</button></div></div></div>' +
      '<div class="kd-zahlen">' +
      '<div class="card"><b>' + k.bestellungen.length + '</b><span>Bestellungen</span></div>' +
      '<div class="card"><b>' + (k.umsatz ? eur(k.umsatz) : '–') + '</b><span>Umsatz bestätigt</span></div>' +
      '<div class="card"><b>' + esc(k.erst ? datum(k.erst) : '–') + '</b><span>Kundin seit</span></div>' +
      '<div class="card"><b>' + (k.naechster ? esc(kurz(k.naechster.tag)) : '–') + '</b><span>nächster Termin</span></div></div>' +
      '<div class="kd-det"><div><div class="card"><h3 class="kd-h3">Verlauf</h3><ol class="kd-verlauf">';
    verlauf.forEach(function (v) {
      if (v.art === 'anfrage') {
        var a = v.a, s = STAT[a.status] || [a.status, 'p-erl'];
        h += '<li><span class="kd-punkt"></span><div class="kd-vk"><small>' + esc(datum(v.wann)) + ' · ' + (a.manuell ? 'Bestellung ' + esc(a.quelle ? 'per ' + a.quelle : '') + ' ' : 'Anfrage ') + esc(a.nr) + '</small>' +
          '<button class="kd-anf" data-nr="' + esc(a.nr) + '"><span class="zf-pill ' + s[1] + '">' + esc(s[0]) + '</span> <b>' + esc(a.tag ? 'für ' + datum(a.tag) : '') + (a.anlass ? ' · ' + esc(a.anlass) : '') + '</b>' +
          '<span class="kd-pos">' + a.pos.map(esc).join('<br>') + '</span>' +
          '<span class="kd-fuss2">' + esc(a.richt) + (a.uebergabe ? ' · ' + esc(a.uebergabe) : '') + (a.rechnung ? ' · Rechnung ' + (a.bezahlt ? 'bezahlt' : 'offen') : '') + '</span></button>' +
          (a.nachricht ? '<div class="zf-hinweis">„' + esc(a.nachricht) + '“</div>' : '') + '</div></li>';
      } else {
        var n = v.n;
        h += '<li><span class="kd-punkt leise"></span><div class="kd-vk"><small>' + esc(datum(v.wann)) + ' · Nachricht über das Kontaktformular</small>' +
          '<div class="kd-msg"><b>' + esc(n.betreff || 'Nachricht') + '</b><span>' + esc(n.text) + '</span></div></div></li>';
      }
    });
    if (!verlauf.length) h += '<li class="zf-leer">Noch nichts.</li>';
    h += '</ol></div></div><div>';
    /* rechte Spalte */
    h += '<div class="card"><h3 class="kd-h3">Bestellt gern</h3>' +
      (k.vorlieben.artikel.length ? '<ul class="kd-chips">' + k.vorlieben.artikel.map(function (x) { return '<li>' + esc(x.name) + (x.n > 1 ? ' <b>×' + x.n + '</b>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="kd-leer">Noch keine Bestellung.</p>') +
      (k.vorlieben.sorten.length ? '<p class="kd-unter">Sorten und Geschmack</p><ul class="kd-chips gold">' + k.vorlieben.sorten.map(function (x) { return '<li>' + esc(x.name) + (x.n > 1 ? ' <b>×' + x.n + '</b>' : '') + '</li>'; }).join('') + '</ul>' : '') + '</div>';
    if (k.hinweise.length) h += '<div class="card"><h3 class="kd-h3">Gut zu wissen</h3>' + k.hinweise.map(function (x) { return '<div class="kd-hinw"><small>' + esc(x.art) + '</small>' + esc(x.text) + '</div>'; }).join('') + '</div>';
    h += '<div class="card"><h3 class="kd-h3">Anlässe und Erinnerungen</h3>' +
      (k.anlaesse.length ? k.anlaesse.map(function (x) {
        return '<div class="kd-anl"><b>' + esc(x.name) + '</b><span>' + esc(datum(x.tag)) + '</span><small>Vorschlag: am ' + esc(datum(x.erinnern)) + ' freundlich erinnern, für ' + esc(datum(x.naechst)) + '</small></div>';
      }).join('') + '<p class="kd-hinweis-k">Erinnerungen werden in dieser Vorschau noch nicht gespeichert.</p>' : '<p class="kd-leer">Noch kein Anlass bekannt.</p>') + '</div>';
    h += '<div class="card"><h3 class="kd-h3">Notiz</h3><textarea class="kd-notiz" id="kdNotiz" placeholder="z. B. mag es nicht zu süß, Ansprechpartnerin Frau Berger">' + esc(k.notiz) + '</textarea>' +
      '<div class="kd-notiz-fuss"><small id="kdNotizStatus"></small><button class="btn btn-sec btn-klein" id="kdNotizOk">Notiz speichern</button></div></div>';
    h += '<div class="card kd-r2o"><h3 class="kd-h3">ready2order</h3><p>Noch nicht verbunden. Danach siehst du hier auch die Einkäufe an der Kassa, Rechnungen und offene Beträge.</p></div>';
    h += '</div></div></div>';
    $('main').innerHTML = h; window.scrollTo(0, 0);
    if (window.SFBrot) window.SFBrot([['Kunden', 'kunden'], k.name || k.mail]);
    $('kdBestK').onclick = function () { window.SFBestellung.neu({ name: k.name, tel: k.tel, mail: k.mail, anrede: k.anrede }); };
    [].forEach.call(document.querySelectorAll('.kd-anrede button'), function (b) {
      b.onclick = function () {
        var wert = b.dataset.an; if (wert === k.anrede) return;
        fetch(URL_SCRIPT + '?key=' + encodeURIComponent(key()), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ aktion: 'anrede', name: k.name, mail: k.mail, tel: k.tel, wert: wert }), redirect: 'follow' })
          .then(function (r) { return r.json(); }).then(function (r) {
            if (r && r.ok) { k.anrede = wert; k.anredeBlatt = wert === 'Du' ? 'Du' : ''; [].forEach.call(document.querySelectorAll('.kd-anrede button'), function (y) { y.classList.toggle('on', y.dataset.an === wert); }); window.SFR.toast(wert === 'Du' ? 'Gemerkt: ab jetzt per Du ✓' : 'Gemerkt: ab jetzt per Sie ✓'); }
            else window.SFR.toast('Anrede konnte nicht gespeichert werden.', true);
          }).catch(function () { window.SFR.toast('Keine Verbindung.', true); });
      };
    });
    $('kdNotizOk').onclick = function () {
      var t = $('kdNotiz').value.trim(), b = this; b.disabled = true; $('kdNotizStatus').textContent = 'Wird gespeichert …';
      fetch(URL_SCRIPT + '?key=' + encodeURIComponent(key()), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ aktion: 'kunde_notiz', name: k.name, mail: k.mail, tel: k.tel, text: t }), redirect: 'follow' })
        .then(function (r) { return r.json(); }).then(function (r) {
          b.disabled = false;
          if (r && r.ok) { k.notiz = t; $('kdNotizStatus').textContent = 'Gespeichert ✓'; } else $('kdNotizStatus').textContent = 'Hat nicht geklappt.';
        }).catch(function () { b.disabled = false; $('kdNotizStatus').textContent = 'Keine Verbindung.'; });
    };
    [].forEach.call(document.querySelectorAll('.kd-anf'), function (b) {
      b.onclick = function () {
        if (window.SFAnfragen && window.SFAnfragen.detail) {
          var nb = document.querySelector('#side button[data-id="anfragen"]');
          [].forEach.call(document.querySelectorAll('#side button'), function (y) { y.classList.toggle('on', y === nb); });
          window.SFAnfragen.liste().then(function () { window.SFAnfragen.detail(b.dataset.nr); });
        }
      };
    });
  }

  /* Aus einer Anfrage direkt zur Karteikarte: SFKunden.oeffne({ mail, tel, name }) */
  var STAND = 0;
  function oeffne(w) {
    var nb = document.querySelector('#side button[data-id="kunden"]');
    [].forEach.call(document.querySelectorAll('#side button'), function (y) { y.classList.toggle('on', y === nb); });
    try { history.replaceState(null, '', '#kunden'); } catch (x) { }
    var id = schluessel(w && w.mail, w && w.tel, w && w.name);
    var weiter = function () { if (KUNDEN.some(function (k) { return k.id === id; })) karte(id); else zeichneListe(); };
    if (KUNDEN.length && Date.now() - STAND < 60000 && !(w && w.neuLaden)) { weiter(); return Promise.resolve(); }
    R().laden(true, 'Kundenkarte wird geöffnet …');
    return laden().then(function () { R().laden(false); weiter(); }).catch(function () { R().laden(false); liste(); });
  }

  function alle() { return KUNDEN.length && Date.now() - STAND < 300000 ? Promise.resolve(KUNDEN) : laden(); }

  window.SFKunden = { liste: liste, karte: karte, oeffne: oeffne, alle: alle, _bauen: bauen };
})();
