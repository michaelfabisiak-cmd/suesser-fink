/* Süßer Fink · Formulare direkt an Anjutas Google-Script senden (Sheet, Danke-Mail, Benachrichtigung) */
(function () {
  var CFG = window.SF_SCRIPT || {};

  // Foto verkleinern (max. 1600 px, JPEG), damit es schnell und sicher ankommt
  function fotoLesen(file) {
    return new Promise(function (ok) {
      if (!file) return ok(null);
      var roh = function () {
        if (file.size > 9 * 1024 * 1024) return ok(null);
        var r = new FileReader();
        r.onload = function () { ok({ name: file.name, typ: file.type || 'application/octet-stream', daten: String(r.result).split(',')[1] }); };
        r.onerror = function () { ok(null); };
        r.readAsDataURL(file);
      };
      if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return roh();
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        try {
          var max = 1600, f = Math.min(1, max / Math.max(img.width, img.height));
          var c = document.createElement('canvas'); c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
          var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          ok({ name: file.name.replace(/\.[^.]+$/, '') + '.jpg', typ: 'image/jpeg', daten: c.toDataURL('image/jpeg', 0.85).split(',')[1] });
        } catch (e) { roh(); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); roh(); };
      img.src = url;
    });
  }

  function id() { return 'w-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }

  /* ---------- Warte-Animation, damit niemand neu lädt ---------- */
  var SPRUECHE = {
    tortenanfrage: ['Deine Anfrage wird gerade eingepackt …', 'Ich hole schnell den Schneebesen …', 'Biskuit geht auf, bitte nicht stören …',
      'Weniger Zucker, dafür ein bisschen Geduld …', 'Die Sahne wird gerade steif geschlagen …', 'Fast fertig, nur noch die Kirsche obendrauf …',
      'Noch ein Hauch Kakao, gleich geschafft …'],
    kontakt: ['Deine Nachricht fliegt zu mir in die Backstube …', 'Ich wische mir kurz die Hände an der Schürze ab …',
      'Weniger Zucker, dafür ein bisschen Geduld …', 'Fast da, nur noch die Kirsche obendrauf …']
  };
  var CSS = '.sfw{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(251,244,228,.94);backdrop-filter:blur(3px);opacity:0;transition:opacity .25s}' +
    '.sfw.an{opacity:1}.sfw-box{max-width:380px;text-align:center;font-family:Jost,sans-serif;color:#3A2A24}' +
    '.sfw svg{width:150px;height:150px;display:block;margin:0 auto 10px}' +
    '.sfw-l{transform-box:fill-box;transform-origin:center bottom;transform:scaleY(0);animation:sfwL 4.2s infinite ease-out}' +
    '.sfw-l2{animation-delay:.45s}.sfw-l3{animation-delay:.9s}.sfw-c{opacity:0;animation:sfwC 4.2s infinite;animation-delay:1.5s}' +
    '.sfw-f{transform-box:fill-box;transform-origin:center bottom;animation:sfwF .5s infinite alternate ease-in-out}' +
    '@keyframes sfwL{0%{transform:scaleY(0);opacity:1}12%,85%{transform:scaleY(1);opacity:1}100%{transform:scaleY(1);opacity:0}}' +
    '@keyframes sfwC{0%{opacity:0;transform:translateY(-14px)}10%,72%{opacity:1;transform:none}100%{opacity:0;transform:none}}' +
    '@keyframes sfwF{from{transform:scale(.85,1)}to{transform:scale(1.1,.92)}}' +
    '.sfw-t{font-family:"Cormorant Garamond",serif;font-size:1.55rem;font-weight:600;color:#5C1A23;line-height:1.2;min-height:3.8rem;display:flex;align-items:center;justify-content:center;transition:opacity .3s}' +
    '.sfw-bar{height:5px;border-radius:5px;background:rgba(194,149,90,.22);overflow:hidden;margin:16px auto 12px;max-width:260px}' +
    '.sfw-bar i{display:block;height:100%;width:0;background:#C2955A;border-radius:5px;transition:width .6s ease-out}' +
    '.sfw-h{font-size:.9rem;opacity:.75}' +
    '@media (prefers-reduced-motion:reduce){.sfw-l,.sfw-c,.sfw-f{animation:none;transform:none;opacity:1}}';
  var SVG = '<svg viewBox="0 0 120 120" aria-hidden="true">' +
    '<ellipse cx="60" cy="104" rx="46" ry="6" fill="#C2955A" opacity=".35"/>' +
    '<rect class="sfw-l" x="20" y="80" width="80" height="22" rx="6" fill="#5C1A23"/>' +
    '<rect class="sfw-l sfw-l2" x="27" y="60" width="66" height="20" rx="6" fill="#D9B98A"/>' +
    '<rect class="sfw-l sfw-l3" x="34" y="42" width="52" height="18" rx="6" fill="#FFFDF6" stroke="#D9B98A" stroke-width="2"/>' +
    '<g class="sfw-c"><circle cx="60" cy="36" r="6" fill="#B3202E"/><path d="M60 30 q4 -8 10 -10" stroke="#5C7A2E" stroke-width="2" fill="none"/></g>' +
    '</svg>';
  var warte = null;
  function warteAn(formName) {
    if (warte) return;
    var spr = SPRUECHE[formName] || SPRUECHE.tortenanfrage;
    if (!document.getElementById('sfw-css')) { var st = document.createElement('style'); st.id = 'sfw-css'; st.textContent = CSS; document.head.appendChild(st); }
    var el = document.createElement('div'); el.className = 'sfw'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<div class="sfw-box">' + SVG + '<div class="sfw-t"></div><div class="sfw-bar"><i></i></div>' +
      '<div class="sfw-h">Dauert nur ein paar Sekunden.<br>Bitte die Seite nicht neu laden.</div></div>';
    document.body.appendChild(el);
    var t = el.querySelector('.sfw-t'), bar = el.querySelector('.sfw-bar i'), i = 0, p = 8;
    t.textContent = spr[0];
    requestAnimationFrame(function () { el.classList.add('an'); bar.style.width = p + '%'; });
    var iv = setInterval(function () {
      i = (i + 1) % spr.length; t.style.opacity = 0;
      setTimeout(function () { t.textContent = spr[i]; t.style.opacity = 1; }, 300);
    }, 2600);
    var pv = setInterval(function () { p = p + (92 - p) * 0.12; bar.style.width = p + '%'; }, 500);
    warte = { el: el, bar: bar, stop: function () { clearInterval(iv); clearInterval(pv); } };
  }
  function warteAus(ok) {
    if (!warte) return;
    var w = warte; warte = null; w.stop();
    if (ok) { w.bar.style.width = '100%'; return; } // bleibt stehen, bis die Danke-Seite lädt
    w.el.classList.remove('an'); setTimeout(function () { w.el.remove(); }, 250);
  }

  /** sendet {formName, data, file} → Promise({ok, fehler}) */
  window.sfSenden = function (formName, data, file) {
    if (!CFG.url) return Promise.resolve({ ok: false, fehler: 'Nicht eingerichtet' });
    warteAn(formName);
    return sendenIntern(formName, data, file).then(function (r) { warteAus(r && r.ok); return r; });
  };
  window.addEventListener('pageshow', function (e) { if (e.persisted) { warte = null; Array.prototype.forEach.call(document.querySelectorAll('.sfw'), function (x) { x.remove(); }); } });
  function sendenIntern(formName, data, file) {
    return fotoLesen(file).then(function (foto) {
      var body = JSON.stringify({ form_name: formName, id: id(), data: data, foto: foto });
      return fetch(CFG.url + '?key=' + encodeURIComponent(CFG.key), {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body, redirect: 'follow'
      }).then(function (r) { return r.json(); });
    }).catch(function () { return { ok: false, fehler: 'Verbindung' }; });
  }
})();
