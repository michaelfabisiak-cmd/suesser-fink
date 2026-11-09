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

  /** sendet {formName, data, file} → Promise({ok, fehler}) */
  window.sfSenden = function (formName, data, file) {
    if (!CFG.url) return Promise.resolve({ ok: false, fehler: 'Nicht eingerichtet' });
    return fotoLesen(file).then(function (foto) {
      var body = JSON.stringify({ form_name: formName, id: id(), data: data, foto: foto });
      return fetch(CFG.url + '?key=' + encodeURIComponent(CFG.key), {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body, redirect: 'follow'
      }).then(function (r) { return r.json(); });
    }).catch(function () { return { ok: false, fehler: 'Verbindung' }; });
  };
})();
