/* Süßer Fink · Zentrale: Anfragen & Bestellungen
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
  function norm(r) {
    var tag = r['Termin (Datum)'] ? new Date(r['Termin (Datum)']) : null;
    var name = String(r['Name'] || '');
    return {
      nr: r['Nr'], status: r['Status'] || 'Neu', name: name, vorname: r['Vorname'] || name.split(' ')[0],
      mail: r['E-Mail'] || '', tel: (function (t) { t = String(t || ''); return /^[1-9]\d{6,}$/.test(t) ? '0' + t : t; })(r['Telefon']), art: r['Bestellart'] || '',
      pos: String(r['Positionen'] || '').split('\n').filter(Boolean).map(function (p) { return p.replace(/^\d+\.\s*/, ''); }),
      anlass: r['Anlass'] || '', personen: r['Personen'] || '', terminText: /^\d{4}-\d{2}-\d{2}T/.test(String(r['Termin'] || '')) ? '' : (r['Termin'] || ''), tag: tag,
      uebergabe: r['Übergabe'] || 'Abholung', zeit: r['Uhrzeit'] || '', adresse: r['Lieferadresse'] || '',
      richt: r['Richtpreis'] || '', betrag: r['Betrag €'], nachricht: r['Nachricht'] || '', foto: r['Foto'] || '',
      eingang: r['Eingang'] ? new Date(r['Eingang']) : null, danke: r['Danke-Mail'] ? new Date(r['Danke-Mail']) : null,
      rueckfrage: r['Rückfrage am'] ? new Date(r['Rückfrage am']) : null, bestaetigt: r['Bestätigt am'] ? new Date(r['Bestätigt am']) : null,
      rechnung: r['Rechnung'] || '', abgeholt: r['Abgeholt'] === true, bezahlt: r['Bezahlt'] === true, notiz: r['Notiz'] || '',
      verlauf: String(r['Mail-Verlauf'] || '').split(',').filter(Boolean)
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
    main.innerHTML = '<div class="zf"><h1>Anfragen</h1><div class="card zf-setup">' +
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
  function liste() {
    var main = $('main');
    if (!key()) { einrichten(main); return Promise.resolve(); }
    R().laden(true, 'Anfragen werden geladen …');
    return holen().then(function () { R().laden(false); zeichneListe(); }).catch(function (e) {
      R().laden(false);
      if (e.zugang) { try { localStorage.removeItem(KEY_NAME); } catch (x) { } einrichten(main, 'Der Schlüssel passt nicht. Bitte nochmal eingeben.'); return; }
      main.innerHTML = '<div class="zf"><h1>Anfragen</h1><div class="card">Die Anfragen konnten gerade nicht geladen werden. Bitte prüf das Internet und lade die Seite neu.</div></div>';
    });
  }
  function zeichneListe() {
    var tabs = [['Neu', 'Neu'], ['Rückfrage offen', 'Rückfrage offen'], ['Bestätigt', 'Bestätigt'], ['alle', 'Alle']];
    var h = '<div class="zf"><div class="zf-kopf"><div><h1>Anfragen</h1><p class="zf-sub">Jede Anfrage von der Website landet hier. Die Kundin hat schon automatisch ihre Danke-Mail bekommen.</p></div>' +
      '<button class="btn btn-sec btn-klein" id="zfNeu">Aktualisieren</button></div><div class="zf-reiter">' +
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
        '<div class="zf-m">' + esc(a.uebergabe + (a.zeit ? ', ' + a.zeit : '')) + (a.foto ? ' · 📎 Foto' : '') + '</div></div>' +
        '<div class="zf-re"><span class="zf-pill ' + s[1] + '">' + esc(s[0]) + '</span><span class="zf-preis">' + esc(a.richt) + '</span><small>' + esc(a.nr) + ' · ' + esc(vor(a.eingang)) + '</small></div></button>';
    });
    if (!l.length) h += '<div class="card zf-leer">Hier ist gerade nichts. 🎉</div>';
    $('main').innerHTML = h + '</div></div>';
    [].forEach.call(document.querySelectorAll('.zf-reiter button'), function (b) { b.onclick = function () { FILTER = b.dataset.f; zeichneListe(); }; });
    [].forEach.call(document.querySelectorAll('.zf-anf'), function (b) { b.onclick = function () { detail(b.dataset.nr); }; });
    $('zfNeu').onclick = function () { liste(); };
  }

  /* ---------- Vorlagen ---------- */
  var VORL = {
    bestaetigen: function (a, mitRechnung) {
      return 'Hallo ' + a.vorname + ',\n\nvielen Dank für deine Anfrage! Sehr gerne backe ich ' + (a.anlass && a.anlass !== 'Einfach so' ? 'für den Anlass „' + a.anlass + '“' : 'für dich') + '.\n\n' +
        a.pos.map(function (p) { return '· ' + p; }).join('\n') + '\n\n' +
        (a.uebergabe === 'Lieferung' ? 'Lieferung: ' + tagLang(a.tag) + (a.zeit ? ', ' + a.zeit : '') + (a.adresse ? '\n' + a.adresse : '')
          : 'Abholung: ' + tagLang(a.tag) + (a.zeit ? ', ' + a.zeit : '') + '\nHintere Liesingbachstraße 25, 1100 Wien') + '\n\n' +
        (mitRechnung ? 'Deine Rechnung findest du im Anhang. Damit ist deine Bestellung fix.' : 'Damit ist deine Bestellung fix.') + ' Ich freu mich schon!';
    },
    rueckfrage: function (a) {
      return 'Hallo ' + a.vorname + ',\n\nvielen Dank für deine Anfrage! Bevor ich dir alles fix bestätige, habe ich noch eine kurze Frage:\n\n\n\nAntworte mir einfach auf diese Mail oder ruf mich an: 0677 620 84 787.';
    },
    absagen: function (a) {
      return 'Hallo ' + a.vorname + ',\n\nvielen Dank für deine Anfrage, ich hab mich sehr darüber gefreut. Leider bin ich am ' + tagLang(a.tag) + ' schon ausgebucht und kann dir deine Bestellung an diesem Tag nicht zusagen.\n\nWürde dir ein anderer Tag passen? Dann schreib mir einfach, ich schau gerne nach.';
    }
  };
  var FRAGEN = ['Wie viele Personen sollen satt werden?', 'Welche Aufschrift wünschst du dir?', 'Gibt es Allergien oder Unverträglichkeiten?', 'Passt dir auch eine andere Uhrzeit?', 'Hast du ein Beispielfoto für mich?'];

  /* ---------- Detail ---------- */
  function detail(nr) {
    var a = DATEN.filter(function (x) { return String(x.nr) === String(nr); })[0]; if (!a) return;
    var s = STAT[a.status] || [a.status, 'p-erl'], art = a.status === 'Neu' ? 'bestaetigen' : (a.status === 'Rückfrage offen' ? 'bestaetigen' : '');
    var verlauf = [];
    if (a.danke) verlauf.push('✓ Danke-Mail automatisch verschickt (' + uhr(a.danke) + ')');
    if (a.rueckfrage) verlauf.push('✓ Rückfrage verschickt (' + uhr(a.rueckfrage) + ')');
    if (a.bestaetigt) verlauf.push('✓ Bestätigung verschickt (' + uhr(a.bestaetigt) + ')');
    var gmail = a.mail ? 'https://mail.google.com/mail/u/0/#search/' + encodeURIComponent(a.mail) : '';
    var tel = a.tel.replace(/[^\d+]/g, ''), wa = tel.replace(/^0/, '43').replace(/^\+/, '');
    var h = '<div class="zf"><div class="zf-ebar"><button class="btn btn-sec" id="zfZurueck">← Zurück</button><h1>' + esc(a.name) + '</h1><span class="zf-pill ' + s[1] + '">' + esc(s[0]) + '</span><small>' + esc(a.nr) + '</small></div>' +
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
      (a.rechnung ? '<a class="btn btn-sec btn-klein" target="_blank" rel="noopener" href="' + esc(a.rechnung) + '">🧾 Rechnung</a>' : '') + '</div>' +
      ((a.status === 'Bestätigt' || a.status === 'Abgeholt') ? '<div class="zf-haken"><label class="zf-sw"><input type="checkbox" id="zfAbgeholt"' + (a.abgeholt ? ' checked' : '') + '> ' + (a.uebergabe === 'Lieferung' ? 'Geliefert' : 'Abgeholt') + '</label><label class="zf-sw"><input type="checkbox" id="zfBezahlt"' + (a.bezahlt ? ' checked' : '') + '> Bezahlt</label></div>' : '') +
      '<label class="zf-l" for="zfNotiz">Notiz für dich</label><textarea id="zfNotiz" class="zf-notiz" placeholder="z. B. Aufschrift in Gold, Kerze mitgeben …">' + esc(a.notiz) + '</textarea>' +
      '</div>';

    // Antwort-Karte
    h += '<div class="card"><b>Antworten</b><div class="zf-akt"><button data-a="bestaetigen">Bestätigen</button><button data-a="rueckfrage">Rückfrage</button><button data-a="absagen">Absagen</button></div>' +
      '<div id="zfFragen" class="zf-fragen"></div>' +
      '<label class="zf-l" for="zfBetr">Betreff</label><input type="text" id="zfBetr">' +
      '<label class="zf-l" for="zfTxt">Nachricht <span>(fertig ausgefüllt, du kannst alles ändern)</span></label><textarea id="zfTxt"></textarea>' +
      '<p class="zf-gruss">Darunter kommt automatisch dein Foto mit „Deine Anjuta“.</p>' +
      '<div id="zfRechBox" class="zf-rech"><label class="zf-l">Rechnung anhängen <span>(PDF aus deiner Kassa)</span></label>' +
      '<label class="zf-drop" id="zfDrop"><input type="file" id="zfRech" accept="application/pdf,image/*"><span id="zfRechTxt">📄 PDF auswählen oder hierher ziehen</span></label></div>' +
      '<label class="zf-sw" id="zfKal"><input type="checkbox" id="zfKalBox" checked> In meinen Google Kalender eintragen</label>' +
      '<div class="zf-senden"><small>Geht von office@suesser-fink.at raus, eine Kopie landet in deinem Gmail.</small><button class="btn btn-acc" id="zfSend">Senden</button></div></div></div></div>';
    $('main').innerHTML = h; window.scrollTo(0, 0);

    $('zfZurueck').onclick = zeichneListe;
    var rech = null;
    function setz(t) {
      art = t;
      [].forEach.call(document.querySelectorAll('.zf-akt button'), function (b) { b.classList.toggle('on', b.dataset.a === t); });
      $('zfTxt').value = VORL[t](a, !!rech);
      $('zfBetr').value = (t === 'bestaetigen' ? 'Deine Bestellung ist fix · ' : t === 'rueckfrage' ? 'Kurze Frage zu deiner Anfrage · ' : 'Deine Anfrage bei Süßer Fink · ') + (a.tag ? tagLang(a.tag) : a.terminText);
      $('zfRechBox').style.display = t === 'bestaetigen' ? '' : 'none';
      $('zfKal').style.display = t === 'bestaetigen' ? '' : 'none';
      $('zfFragen').innerHTML = t === 'rueckfrage' ? '<span>Schnell einfügen:</span>' + FRAGEN.map(function (f, i) { return '<button data-i="' + i + '">' + esc(f) + '</button>'; }).join('') : '';
      [].forEach.call(document.querySelectorAll('#zfFragen button'), function (b) {
        b.onclick = function () {
          var ta = $('zfTxt'), f = FRAGEN[+b.dataset.i], v = ta.value, mark = 'eine kurze Frage:\n\n', i = v.indexOf(mark);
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
        if (art === 'bestaetigen') { var t = $('zfTxt').value; $('zfTxt').value = t.replace('Damit ist deine Bestellung fix.', 'Deine Rechnung findest du im Anhang. Damit ist deine Bestellung fix.'); $('zfSend').textContent = 'Bestätigung mit Rechnung senden'; }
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
        aktion({ aktion: art, nr: a.nr, betreff: $('zfBetr').value.trim(), text: txt, rechnung: art === 'bestaetigen' ? rech : null, kalender: art === 'bestaetigen' && $('zfKalBox').checked })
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
    var nt = null;
    $('zfNotiz').oninput = function () { var v = this.value; clearTimeout(nt); nt = setTimeout(function () { a.notiz = v; still({ aktion: 'notiz', nr: a.nr, text: v }, 'Notiz gespeichert'); }, 1200); };
  }

  /* ---------- Diese Woche ---------- */
  function woche() {
    var main = $('main');
    if (!key()) { einrichten(main); return Promise.resolve(); }
    R().laden(true, 'Wochenplan wird geladen …');
    return holen().then(function () {
      R().laden(false);
      var heute = new Date(); heute.setHours(0, 0, 0, 0);
      var h = '<div class="zf"><div class="zf-kopf"><div><h1>Diese Woche in der Backstube</h1><p class="zf-sub">Was wann fertig sein muss. Bestätigte Bestellungen kräftig, offene Anfragen blass.</p></div><button class="btn btn-sec btn-klein" onclick="window.print()">Drucken</button></div><div class="zf-woche">';
      for (var i = 0; i < 7; i++) {
        var t = new Date(heute); t.setDate(t.getDate() + i);
        var l = DATEN.filter(function (a) { return a.tag && a.tag.toDateString() === t.toDateString() && a.status !== 'Storniert'; })
          .sort(function (a, b) { return String(a.zeit).localeCompare(String(b.zeit)); });
        h += '<div class="card zf-tag"><h3>' + (i === 0 ? 'Heute' : i === 1 ? 'Morgen' : WT[t.getDay()]) + ' <small>' + t.getDate() + '. ' + M[t.getMonth()] + '</small></h3>' +
          (l.length ? l.map(function (a) {
            var fest = a.status === 'Bestätigt' || a.status === 'Abgeholt';
            return '<div class="zf-wk' + (fest ? '' : ' blass') + (a.abgeholt ? ' fertig' : '') + '" data-nr="' + esc(a.nr) + '"><span class="z">' + esc(a.uebergabe + (a.zeit ? ' · ' + a.zeit : '')) + '</span><b>' + esc(a.pos.join(', ')) + '</b><small>' + esc(a.name + (a.tel ? ' · ' + a.tel : '')) + '</small>' + (fest ? '' : '<small>noch nicht bestätigt</small>') + (a.abgeholt ? '<small>✓ erledigt</small>' : '') + '</div>';
          }).join('') : '<p class="zf-leer2">Nichts geplant</p>') + '</div>';
      }
      main.innerHTML = h + '</div></div>';
      [].forEach.call(document.querySelectorAll('.zf-wk'), function (x) { x.onclick = function () { detail(x.dataset.nr); }; });
    }).catch(function (e) {
      R().laden(false);
      if (e.zugang) { einrichten(main, 'Der Schlüssel passt nicht. Bitte nochmal eingeben.'); return; }
      main.innerHTML = '<div class="zf"><div class="card">Konnte nicht geladen werden. Bitte Seite neu laden.</div></div>';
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
            vorname: String(r['Name'] || '').split(' ')[0], mail: r['E-Mail'] || '', tel: (function (t) { t = String(t || ''); return /^[1-9]\d{6,}$/.test(t) ? '0' + t : t; })(r['Telefon']),
            betreff: r['Betreff'] || '', text: r['Nachricht'] || '', notiz: r['Notiz'] || '' };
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
    return holeNachrichten().then(function () { R().laden(false); zeichneNachrichten(); }).catch(function (e) {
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
      '<div class="card"><b>Antworten</b>' +
      '<label class="zf-l" for="zfNBetr">Betreff</label><input type="text" id="zfNBetr" value="' + esc('Re: ' + (m.betreff || 'Deine Nachricht an Süßer Fink')) + '">' +
      '<label class="zf-l" for="zfNTxt">Nachricht</label><textarea id="zfNTxt">' + esc('Hallo ' + m.vorname + ',\n\nvielen Dank für deine Nachricht!\n\n') + '</textarea>' +
      '<p class="zf-gruss">Darunter kommt automatisch dein Foto mit „Deine Anjuta“.</p>' +
      '<div class="zf-senden"><small>Geht von office@suesser-fink.at raus, eine Kopie landet in deinem Gmail.</small><button class="btn btn-acc" id="zfNSend">Antwort senden</button></div></div></div></div>';
    $('main').innerHTML = h; window.scrollTo(0, 0);
    var ta = $('zfNTxt'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
    $('zfNZurueck').onclick = zeichneNachrichten;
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
        aktion({ aktion: 'nachricht_antwort', zeile: m.zeile, mail: m.mail, betreff: $('zfNBetr').value.trim(), text: txt }).then(function (r) {
          R().laden(false);
          if (r && r.ok) { R().toast('Antwort ist raus ✓'); NFILTER = 'Neu'; nachrichten(); } else R().toast('Hat nicht geklappt: ' + ((r && r.fehler) || ''), true);
        }).catch(function () { R().laden(false); R().toast('Verbindung unterbrochen. Bitte in Gmail unter „Gesendet“ nachsehen.', true); });
      });
    };
  }

  /* Zähler im Menü auch ohne Klick aktuell halten */
  function zaehlerImHintergrund() { if (key()) { holen().catch(function () { }); holeNachrichten().catch(function () { }); } }

  window.SFAnfragen = { liste: liste, woche: woche, nachrichten: nachrichten, zaehler: zaehlerImHintergrund, offen: function () { return DATEN.length ? offen() : null; } };
})();
