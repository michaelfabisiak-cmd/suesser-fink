/* Süßer Fink · Nest: Handy oder Tablet verbinden
   Am Gerät, das schon eingerichtet ist (z. B. Laptop), zeigt „Handy oder Tablet verbinden“ einen 6-stelligen Code
   und einen QR-Code. Am neuen Gerät gibt Anjuta den Code ein (oder scannt den QR-Code), das Script tauscht ihn
   gegen den Zugangsschlüssel. Der Code gilt 10 Minuten und nur einmal. Den langen Schlüssel muss niemand abtippen.
   Braucht Script v23 (Aktion „koppeln_start“, Einlösen über ?koppeln=1). */
(function () {
  'use strict';
  var URL_SCRIPT = 'https://script.google.com/macros/s/AKfycbyZyFvddXPg7hKZQNbWyEa4aS_FhcTI4axRd7tznned8RWLDbnRt6IzFf8noaa8Q-7Gkw/exec';
  var KEY_NAME = 'sf-zentrale-key';

  function key() { try { return localStorage.getItem(KEY_NAME) || ''; } catch (e) { return ''; } }
  function setzKey(k) { try { localStorage.setItem(KEY_NAME, k); } catch (e) { } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function post(query, obj) {
    return fetch(URL_SCRIPT + query, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(obj), redirect: 'follow'
    }).then(function (r) { return r.json(); });
  }
  function nurZiffern(s) { return String(s || '').replace(/\D/g, ''); }

  /* Am neuen Gerät: Code gegen Schlüssel tauschen. Liefert den Schlüssel oder wirft einen Fehler mit lesbarem Text. */
  function einloesen(code) {
    code = nurZiffern(code);
    if (code.length !== 6) return Promise.reject(new Error('Der Code hat 6 Ziffern.'));
    return post('?koppeln=1', { code: code }).then(function (j) {
      if (!j || !j.ok || !j.schluessel) throw new Error((j && j.fehler) || 'Das hat nicht geklappt.');
      setzKey(j.schluessel); return j.schluessel;
    }, function () { throw new Error('Keine Verbindung. Bitte prüf das Internet.'); });
  }

  /* Eingabe kann Code (6 Ziffern) oder der lange Schlüssel sein. */
  function eingabe(wert) {
    var v = String(wert || '').trim();
    if (!v) return Promise.reject(new Error('Bitte den Code eingeben.'));
    if (/^[\d\s-]{6,9}$/.test(v)) return einloesen(v);
    setzKey(v); return Promise.resolve(v);
  }

  /* #koppeln=123456 in der Adresse (aus dem QR-Code) */
  function ausAdresse() {
    var m = /^#koppeln=(\d{6})$/.exec(location.hash || '');
    if (!m) return null;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
    return einloesen(m[1]);
  }

  /* Am eingerichteten Gerät: Code holen und groß anzeigen */
  function dialog() {
    if (!key()) { if (window.SFR) window.SFR.toast('Dieses Gerät ist selbst noch nicht eingerichtet.', true); return; }
    var alt = document.getElementById('gvOverlay'); if (alt) alt.remove();
    var o = document.createElement('div'); o.id = 'gvOverlay'; o.className = 'gv-ov';
    o.innerHTML = '<div class="gv-box"><button class="gv-zu" aria-label="Schließen">×</button>' +
      '<h2>Handy oder Tablet verbinden</h2><div class="gv-inhalt"><p class="gv-warte">Code wird erstellt …</p></div></div>';
    document.body.appendChild(o);
    var uhr = null;
    function zu() { clearInterval(uhr); o.remove(); }
    o.querySelector('.gv-zu').onclick = zu;
    o.addEventListener('click', function (e) { if (e.target === o) zu(); });

    post('?key=' + encodeURIComponent(key()), { aktion: 'koppeln_start' }).then(function (j) {
      if (!j || !j.ok || !j.code) throw new Error((j && j.fehler) || 'Fehler');
      var code = String(j.code), link = location.origin + '/nest/#koppeln=' + code, qr = '';
      if (window.qrcode) { var q = window.qrcode(0, 'M'); q.addData(link); q.make(); qr = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }
      var bis = Date.now() + (Number(j.gueltig) || 600) * 1000;
      o.querySelector('.gv-inhalt').innerHTML =
        '<ol class="gv-schritte">' +
        '<li>Am Handy oder Tablet <b>suesser-fink.at/nest</b> öffnen, am besten über das Nest-Symbol am Startbildschirm.</li>' +
        '<li>Auf <b>„Mit Code verbinden“</b> tippen und diesen Code eingeben:</li></ol>' +
        '<div class="gv-code">' + esc(code.slice(0, 3)) + '&nbsp;' + esc(code.slice(3)) + '</div>' +
        '<p class="gv-zeit">Gilt noch <b id="gvRest">10:00</b> Minuten und nur für ein Gerät.</p>' +
        (qr ? '<div class="gv-qr-wrap"><div class="gv-qr">' + qr + '</div><p>Oder diesen QR-Code mit der Handy-Kamera scannen.</p></div>' : '') +
        '<button class="btn btn-sec gv-neu">Neuen Code</button>';
      o.querySelector('.gv-neu').onclick = function () { zu(); dialog(); };
      function tick() {
        var s = Math.max(0, Math.round((bis - Date.now()) / 1000)), r = document.getElementById('gvRest');
        if (r) r.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
        if (!s) { clearInterval(uhr); o.querySelector('.gv-code').classList.add('abgelaufen'); o.querySelector('.gv-zeit').textContent = 'Der Code ist abgelaufen. Bitte einen neuen holen.'; }
      }
      tick(); uhr = setInterval(tick, 1000);
    }).catch(function (e) {
      o.querySelector('.gv-inhalt').innerHTML = '<p class="gv-fehler">Der Code konnte gerade nicht erstellt werden. ' +
        (/Aktion|Zugriff/.test(e.message) ? 'Das Script ist noch nicht auf dem neuesten Stand, bitte Michael Bescheid geben.' : 'Bitte prüf das Internet und versuch es nochmal.') + '</p>';
    });
  }

  /* Eingabefeld „Code eingeben“, wiederverwendbar (Anmeldeseite und Einrichten-Karte) */
  function feld(ziel, fertig) {
    ziel.innerHTML = '<div class="gv-feld"><input type="text" inputmode="numeric" autocomplete="one-time-code" placeholder="6-stelliger Code" class="gv-eingabe" aria-label="Code">' +
      '<button class="btn btn-acc gv-ok">Verbinden</button></div><p class="gv-meldung hidden"></p>';
    var inp = ziel.querySelector('.gv-eingabe'), btn = ziel.querySelector('.gv-ok'), msg = ziel.querySelector('.gv-meldung');
    function los() {
      btn.disabled = true; msg.classList.add('hidden');
      eingabe(inp.value).then(function () { fertig(); }, function (e) {
        btn.disabled = false; msg.textContent = e.message; msg.classList.remove('hidden');
      });
    }
    btn.onclick = los;
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') los(); });
    setTimeout(function () { try { inp.focus(); } catch (e) { } }, 50);
  }

  window.SFGeraet = { dialog: dialog, einloesen: einloesen, eingabe: eingabe, ausAdresse: ausAdresse, feld: feld, hatSchluessel: function () { return !!key(); } };
})();
