/* Süßer Fink · Nest (Anfragen, Nachrichten und Website bearbeiten)
   Eigenes Portal für Anjuta. Liest und schreibt die Inhaltsdateien im GitHub-Repo.
   Anmeldung über den GitHub-OAuth-Dienst von Netlify (derselbe wie beim Sveltia-Portal unter /admin).
   Jedes Speichern ist genau EIN Commit, auch mit Fotos, damit Netlify nur einmal neu baut.
   Welche Felder es gibt, steht in schema.json (wird von tools/gencfg.py aus src/admin/config.yml erzeugt). */
(function () {
  'use strict';
  var REPO = 'michaelfabisiak-cmd/suesser-fink', BRANCH = 'main', API = 'https://api.github.com';
  var TOKEN_KEY = 'sf-redaktion-token';
  var SCHEMA = null, TOKEN = null, USER = null;
  var NUR_BEST = false;   // Handy/Tablet ohne GitHub-Anmeldung: nur der Bereich Bestellungen
  var ERLAUBT_OHNE_GITHUB = ['zentrale', 'anfragen', 'nachrichten', 'woche', 'weihnachten', 'kalender', 'kunden'];
  var M = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  var WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

  /* Seitenleiste. Gedacht in Aufgaben, nicht in Dateien: was Anjuta oft braucht, steht oben. */
  var NAV = [
    { id: 'zentrale', label: 'Nest', icon: 'M3 12.5h18c-.6 4.2-4.4 7-9 7s-8.4-2.8-9-7zM5.5 15.5c2 .9 4.2 1.3 6.5 1.3s4.5-.4 6.5-1.3M7.3 10a2.2 2.6 0 1 0 4.4 0a2.2 2.6 0 1 0-4.4 0M12.3 10a2.2 2.6 0 1 0 4.4 0a2.2 2.6 0 1 0-4.4 0', haupt: true },
    { gruppe: 'Bestellungen', art: 'best' },
    { id: 'anfragen', label: 'Anfragen', icon: 'M4 6h16v12H4zM4 7l8 6 8-6' },
    { id: 'nachrichten', label: 'Nachrichten', icon: 'M5 5h14v10H9l-4 4zM9 9h6M9 12h4' },
    { id: 'woche', label: 'Wochenplan', icon: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4' },
    { id: 'weihnachten', label: 'Weihnachten', icon: 'M12 3l1.6 3.6L17 8l-3.4 1.4L12 13l-1.6-3.6L7 8l3.4-1.4zM5 16h14l-1.5 5h-11z' },
    { id: 'kalender', label: 'Kalender', icon: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4M9 14h2M13 14h2M9 17h2' },
    { id: 'kunden', label: 'Kunden', icon: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5M16 4.5a3.3 3.3 0 0 1 0 6.3M18 14.8c1.7.7 2.8 2.5 3 5.2' },
    { gruppe: 'Website bearbeiten', art: 'web' },
    { id: 'aktuelles', label: 'Neuigkeiten', icon: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5' },
    { id: 'termine', label: 'Termine', icon: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4', seite: '/aktuelles/', datei: 'termine', offen: true },
    { id: 'produkte', label: 'Produkte', icon: 'M4 18c0-3 3.6-5 8-5s8 2 8 5M4 18h16M12 13V9M10 9h4' },
    { id: 'preise', label: 'Preise', icon: 'M18 6.5A7 7 0 1 0 18 17.5M4 10h10M4 14h10' },
    { id: 'galerie', label: 'Galerie', icon: 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9h.01' },
    { gruppe: 'Texte der Website', art: 'txt' },
    { id: 'startseite', label: 'Startseite', icon: 'M4 11l8-7 8 7v9H4z', seite: '/', datei: 'startseite' },
    { id: 'ueberMich', label: 'Über mich', icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-6 8-6s8 2 8 6', seite: '/ueber-mich/', datei: 'ueberMich' },
    { id: 'bewertungen', label: 'Bewertungen', icon: 'M5 5h14v10H9l-4 4zM9 9h6M9 12h4', seite: '/', datei: 'bewertungen', offen: true },
    { id: 'sortimentTexte', label: 'Sortiment-Seite', icon: 'M6 4h12v16H6zM9 8h6M9 12h6M9 16h3', seite: '/sortiment/', datei: 'sortiment',
      ohne: ['moussetoertchen', 'moussePreise', 'torten', 'tortenPreise', 'klein', 'wunschBasis.preis', 'wunschExtras.preis', 'wunschAnker', 'weihnachten.an', 'weihnachten.kekse', 'weihnachten.dazu', 'weihnachten.packungen', 'druck.preis'],
      hinweis: 'Überschriften und Texte der Sortiment-Seite. Produkte und Preise änderst du links bei „Produkte“ und „Preise“.' },
    { gruppe: 'Selten gebraucht', art: 'mehr', zu: true },
    { id: 'start', label: 'Letzte Änderungen', icon: 'M4 5h16v14H4zM4 9h16' },
    { id: 'kontakt', ohne: ['lieferzonen'], label: 'Kontaktdaten', icon: 'M6 4h4l2 5-2.5 1.5a11 11 0 005 5L16 13l5 2v4a2 2 0 01-2 2A17 17 0 013 6a2 2 0 012-2', seite: '/impressum/', datei: 'kontakt',
      hinweis: 'Adresse, Telefon und E-Mail erscheinen im Fuß jeder Seite und im Impressum. Bitte nur ändern, wenn sich wirklich etwas geändert hat.' },
    { id: 'kontaktseite', label: 'Kontakt-Seite', icon: 'M4 6h16v12H4zM4 7l8 6 8-6', seite: '/kontakt/', datei: 'kontaktseite' },
    { id: 'anfrage', label: 'Anfrage-Formular', icon: 'M7 4h10v16H7zM10 8h4M10 12h4M10 16h2', seite: '/anfrage/', datei: 'anfrage', ohne: ['wunschStile', 'wunschDekor'],
      hinweis: 'Texte und Auswahlmöglichkeiten im Anfrage-Formular. Hier eher selten etwas ändern. Die Richtpreise für Wunschtorten stehen bei „Preise“.' }
  ];
  function navNach(id) { return NAV.filter(function (n) { return n.id === id; })[0] || {}; }
  /* Felder, die nur für Google oder die Technik da sind. Sie landen eingeklappt ganz unten. */
  var TECHNIK = /^(seo|antwortBlock$|icon$|link$|neuLink$|id$|kurz$|fakten$|galerieAuswahl$|geo|telefonLink$|url$|land$|platzhalterHinweis$|rasterHinweis$|tortenGroesseKurz$|kategorie$|gruendung$|kurzbeschreibung$|presse$|abholzeitLabel$)|Alt$/;

  /* ---------- Hilfen ---------- */
  function $(i) { return document.getElementById(i); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (kids || []).forEach(function (k) { if (k) e.appendChild(typeof k === 'string' ? document.createTextNode(k) : k); });
    return e;
  }
  function dat(d) { if (!d) return ''; var p = String(d).slice(0, 10).split('-'); return p.length < 3 ? d : (+p[2]) + '. ' + M[+p[1] - 1] + ' ' + p[0]; }
  function heute() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function kopie(x) { return JSON.parse(JSON.stringify(x)); }
  function slug(s) {
    return String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'beitrag';
  }
  function b64enc(str) { var b = new TextEncoder().encode(str), s = ''; for (var i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
  function b64dec(b64) { var s = atob(String(b64).replace(/\s/g, '')), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new TextDecoder().decode(a); }

  var toastT;
  function toast(m, fehler) { var t = $('toast'); t.textContent = m; t.classList.toggle('fehler', !!fehler); t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, fehler ? 6000 : 3200); }
  window.SFR = { datei: function (p) { return dateiLesen(p); }, esc: function (s) { return esc(s); }, toast: function (m, f) { return toast(m, f); }, laden: function (a, t) { return laden(a, t); }, frage: function (t, j, n) { return frage(t, j, n); } };
  function laden(an, txt) { $('laden').classList.toggle('aus', !an); if (txt) $('ladenTxt').textContent = txt; }
  function frage(text, ja, nein) {
    return new Promise(function (ok) {
      $('modalTxt').textContent = text; $('modalJa').textContent = ja || 'OK'; $('modalNein').textContent = nein || 'Abbrechen';
      $('modal').classList.remove('hidden');
      function zu(w) { $('modal').classList.add('hidden'); $('modalJa').onclick = $('modalNein').onclick = null; ok(w); }
      $('modalJa').onclick = function () { zu(true); }; $('modalNein').onclick = function () { zu(false); };
      $('modalJa').focus();
    });
  }

  /* ---------- Anmeldung über Netlify ---------- */
  function anmelden() {
    var host = location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') host = 'suesserfink.netlify.app';
    var url = 'https://api.netlify.com/auth?provider=github&site_id=' + encodeURIComponent(host) + '&scope=repo';
    var w = 600, h = 680, left = (screen.width - w) / 2, top = (screen.height - h) / 2;
    var popup = window.open(url, 'SueesserFinkLogin', 'width=' + w + ',height=' + h + ',left=' + left + ',top=' + top);
    if (!popup) { loginFehler('Das Anmeldefenster wurde blockiert. Bitte Pop-ups für diese Seite erlauben und nochmal versuchen.'); return; }
    function hoeren(e) {
      if (e.origin !== 'https://api.netlify.com') return;
      if (e.data === 'authorizing:github') { popup.postMessage(e.data, e.origin); return; }
      var m = /^authorization:github:(success|error):(.*)$/.exec(e.data || '');
      if (!m) return;
      window.removeEventListener('message', hoeren);
      try { popup.close(); } catch (x) { }
      var d = {}; try { d = JSON.parse(m[2]); } catch (x) { }
      if (m[1] === 'success' && d.token) { TOKEN = d.token; try { localStorage.setItem(TOKEN_KEY, TOKEN); } catch (x) { } start(); }
      else loginFehler('Die Anmeldung hat nicht geklappt. Bitte nochmal versuchen.');
    }
    window.addEventListener('message', hoeren);
  }
  function loginFehler(t) { var f = $('loginFehler'); f.textContent = t; f.classList.remove('hidden'); }
  function abmelden() { try { localStorage.removeItem(TOKEN_KEY); } catch (x) { } TOKEN = null; location.reload(); }
  function zeigLogin(fehler) { laden(false); $('vApp').classList.add('hidden'); $('vLogin').classList.remove('hidden'); if (fehler) loginFehler(fehler); }

  /* ---------- GitHub ---------- */
  function gh(pfad, opt) {
    opt = opt || {};
    return fetch(API + pfad, {
      method: opt.method || 'GET', cache: 'no-store',
      headers: { 'Authorization': 'token ' + TOKEN, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json' },
      body: opt.body ? JSON.stringify(opt.body) : undefined
    }).then(function (r) {
      if (r.status === 401) { abmelden(); throw new Error('abgemeldet'); }
      if (!r.ok) return r.text().then(function (t) { var e = new Error('GitHub ' + r.status + ': ' + t.slice(0, 200)); e.status = r.status; throw e; });
      return r.status === 204 ? null : r.json();
    });
  }
  function dateiLesen(pfad) {
    /* Ohne GitHub-Anmeldung (Handy/Tablet) nur lesen, das Repo ist öffentlich */
    if (!TOKEN) return fetch('https://raw.githubusercontent.com/' + REPO + '/' + BRANCH + '/' + encodeURI(pfad) + '?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('Lesen ' + r.status); return r.text(); }).then(function (t) { return { text: t, sha: null }; });
    return gh('/repos/' + REPO + '/contents/' + encodeURI(pfad) + '?ref=' + BRANCH).then(function (d) { return { text: b64dec(d.content), sha: d.sha }; });
  }
  /* Ein Commit mit allen Änderungen. dateien: [{pfad, text} | {pfad, b64} | {pfad, loeschen:true}]
     erwartet: {pfad: sha} der Stand beim Laden, damit nichts überschrieben wird, was inzwischen jemand anderes geändert hat. */
  function commit(nachricht, dateien, erwartet) {
    var ref, basis;
    return gh('/repos/' + REPO + '/git/ref/heads/' + BRANCH).then(function (r) {
      ref = r.object.sha;
      return gh('/repos/' + REPO + '/git/commits/' + ref);
    }).then(function (c) {
      basis = c.tree.sha;
      var pruef = Object.keys(erwartet || {}).map(function (p) {
        return gh('/repos/' + REPO + '/contents/' + encodeURI(p) + '?ref=' + ref).then(function (d) { if (d.sha !== erwartet[p]) throw konflikt(); },
          function (e) { if (e.status === 404 && !erwartet[p]) return; throw e.status === 404 ? konflikt() : e; });
      });
      return Promise.all(pruef);
    }).then(function () {
      return Promise.all(dateien.map(function (d) {
        if (d.loeschen) return { path: d.pfad, mode: '100644', type: 'blob', sha: null };
        return gh('/repos/' + REPO + '/git/blobs', { method: 'POST', body: { content: d.b64 || b64enc(d.text), encoding: 'base64' } })
          .then(function (b) { d.sha = b.sha; return { path: d.pfad, mode: '100644', type: 'blob', sha: b.sha }; });
      }));
    }).then(function (tree) {
      return gh('/repos/' + REPO + '/git/trees', { method: 'POST', body: { base_tree: basis, tree: tree } });
    }).then(function (t) {
      return gh('/repos/' + REPO + '/git/commits', { method: 'POST', body: { message: nachricht, tree: t.sha, parents: [ref] } });
    }).then(function (c) {
      return gh('/repos/' + REPO + '/git/refs/heads/' + BRANCH, { method: 'PATCH', body: { sha: c.sha } });
    }).then(function () {
      var neu = {}; dateien.forEach(function (d) { if (!d.b64) neu[d.pfad] = d.loeschen ? null : d.sha; }); return neu;
    });
  }
  function konflikt() { var e = new Error('konflikt'); e.konflikt = true; return e; }
  function speicherFehler(e) {
    laden(false);
    if (e && e.konflikt) toast('Diese Seite wurde inzwischen woanders geändert. Bitte neu laden (Taste F5) und die Änderung nochmal machen.', true);
    else if (e && e.message !== 'abgemeldet') toast('Speichern hat nicht geklappt. Bitte nochmal versuchen. Wenn es wieder nicht geht, Michael Bescheid geben.', true);
  }

  /* ---------- Fotos ---------- */
  var FOTOS = {}; /* noch nicht gespeicherte Fotos: {'/assets/img/...': {b64, vorschau}} */
  function fotoBild(pfad) { return FOTOS[pfad] ? FOTOS[pfad].vorschau : pfad; }
  function fotoVorbereiten(datei) {
    return new Promise(function (ok, nein) {
      if (!/^image\//.test(datei.type)) return nein(new Error('kein Bild'));
      var img = new Image(), url = URL.createObjectURL(datei);
      img.onload = function () {
        var max = 1600, w = img.naturalWidth, h = img.naturalHeight, f = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(h * f);
        var x = c.getContext('2d');
        var png = datei.type === 'image/png';
        if (!png) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
        x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var typ = png ? 'image/png' : 'image/jpeg', daten = c.toDataURL(typ, 0.86);
        var name = slug(datei.name.replace(/\.[^.]+$/, '')) + '-' + Date.now().toString(36).slice(-4) + (png ? '.png' : '.jpg');
        var pfad = '/assets/img/uploads/' + name;
        FOTOS[pfad] = { b64: daten.split(',')[1], vorschau: daten };
        ok(pfad);
      };
      img.onerror = function () { URL.revokeObjectURL(url); nein(new Error('Bild nicht lesbar')); };
      img.src = url;
    });
  }
  function fotoDateien(daten) {
    /* nur Fotos speichern, die im Inhalt auch wirklich vorkommen */
    var s = JSON.stringify(daten);
    return Object.keys(FOTOS).filter(function (p) { return s.indexOf(p) > -1; }).map(function (p) { return { pfad: 'src' + p, b64: FOTOS[p].b64 }; });
  }

  /* ---------- Front Matter (Blog-Beiträge) ---------- */
  function fmLesen(text) {
    var m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
    if (!m) return { daten: {}, body: text };
    var d = {}, zeilen = m[1].split(/\r?\n/), i = 0;
    while (i < zeilen.length) {
      var z = zeilen[i], k = /^([A-Za-z0-9_]+):\s?(.*)$/.exec(z);
      if (!k) { i++; continue; }
      var v = k[2];
      if (/^[>|][-+]?$/.test(v)) { /* Block über mehrere Zeilen */
        var teile = []; i++;
        while (i < zeilen.length && /^\s+/.test(zeilen[i])) { teile.push(zeilen[i].trim()); i++; }
        d[k[1]] = teile.join(v[0] === '>' ? ' ' : '\n'); continue;
      }
      if (v === 'true' || v === 'false') d[k[1]] = v === 'true';
      else if (/^".*"$/.test(v)) { try { d[k[1]] = JSON.parse(v); } catch (x) { d[k[1]] = v.slice(1, -1); } }
      else if (/^'.*'$/.test(v)) d[k[1]] = v.slice(1, -1).replace(/''/g, "'");
      else d[k[1]] = v;
      i++;
    }
    return { daten: d, body: m[2].replace(/^\n+/, '') };
  }
  function fmWert(v) {
    if (typeof v === 'boolean') return String(v);
    v = String(v == null ? '' : v);
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    if (v === '' || /^[\s\-?:,\[\]{}#&*!|>'"%@`]|: | #|^(true|false|null|yes|no|on|off|~)$|^[\d.+-]+$|\s$/i.test(v) || /\n/.test(v)) return JSON.stringify(v);
    return v;
  }
  function fmSchreiben(daten, body, felder) {
    var z = ['---'], gesehen = {};
    felder.forEach(function (f) { if (f.name === 'body') return; gesehen[f.name] = 1; if (daten[f.name] === undefined) return; z.push(f.name + ': ' + fmWert(daten[f.name])); });
    Object.keys(daten).forEach(function (k) { if (!gesehen[k]) z.push(k + ': ' + fmWert(daten[k])); });
    z.push('---');
    return z.join('\n') + '\n' + String(body || '').replace(/\s+$/, '') + '\n';
  }
  function md(t) {
    var out = [], list = null;
    esc(t).split('\n').forEach(function (l) {
      l = l.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<i>$2</i>').replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
      if (/^[-*] /.test(l)) { if (!list) list = []; list.push('<li>' + l.slice(2) + '</li>'); return; }
      if (list) { out.push('<ul>' + list.join('') + '</ul>'); list = null; }
      if (/^#{1,4} /.test(l)) { out.push('<h3>' + l.replace(/^#+ /, '') + '</h3>'); return; }
      if (l.trim()) out.push('<p>' + l + '</p>');
    });
    if (list) out.push('<ul>' + list.join('') + '</ul>');
    return out.join('');
  }

  /* ---------- Navigation ---------- */
  var AKTIV = null, DIRTY = false;
  function setzeDirty(an) {
    DIRTY = an;
    var s = $('status'), b = $('bSave');
    if (s) { s.textContent = an ? 'Nicht gespeicherte Änderungen' : 'Alles gespeichert'; s.classList.toggle('dirty', an); }
    if (b) b.disabled = !an;
  }
  window.addEventListener('beforeunload', function (e) { if (DIRTY) { e.preventDefault(); e.returnValue = ''; } });
  function wechselErlaubt() { return DIRTY ? frage('Du hast Änderungen, die noch nicht gespeichert sind. Wirklich verwerfen?', 'Verwerfen', 'Zurück') : Promise.resolve(true); }

  function seitenleiste() {
    var s = $('side'); s.innerHTML = '';
    var box = s;
    NAV.forEach(function (b) {
      if (NUR_BEST && b.gruppe && b.art !== 'best') { box = null; return; }
      if (NUR_BEST && !b.gruppe && (!box || ERLAUBT_OHNE_GITHUB.indexOf(b.id) < 0)) return;
      if (b.gruppe) {
        if (b.zu) {
          var d = el('details', { class: 'nav-gr ' + b.art }); d.appendChild(el('summary', { text: b.gruppe }));
          s.appendChild(d); box = d;
        } else { box = el('div', { class: 'nav-gr ' + b.art }); box.appendChild(el('h6', { text: b.gruppe })); s.appendChild(box); }
        return;
      }
      if (b.datei && !SCHEMA[b.datei]) return;
      box.appendChild(el('button', {
        'data-id': b.id, class: b.haupt ? 'nav-haupt' : null,
        html: '<span class="ni"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + b.icon + '"/></svg></span><span class="nl">' + esc(b.label) + '</span>',
        onclick: function () { wechselErlaubt().then(function (ok) { if (ok) gehe(b.id); }); }
      }));
    });
    if (window.SFGeraet && window.SFGeraet.hatSchluessel()) s.appendChild(el('button', { class: 'nav-geraet', html: '<span class="ni">📱</span><span class="nl">Handy oder Tablet verbinden</span>', onclick: function () { window.SFGeraet.dialog(); } }));
    if (NUR_BEST) s.appendChild(el('div', { class: 'nav-nurbest' }, [el('p', { text: 'Auf diesem Gerät siehst du nur deine Bestellungen. Website bearbeiten geht am Laptop, oder hier nach einer Anmeldung.' }),
      el('button', { class: 'btn btn-sec btn-klein', text: 'Für Website anmelden', onclick: anmelden })]));
    s.appendChild(el('a', { class: 'nav-web', href: '/', target: '_blank', rel: 'noopener', html: 'Website ansehen <span>↗</span>' }));
  }
  /* Brotkrümel über jeder Seite: immer ein Weg zurück ins Nest */
  var HAUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12.5h18c-.6 4.2-4.4 7-9 7s-8.4-2.8-9-7zM5.5 15.5c2 .9 4.2 1.3 6.5 1.3s4.5-.4 6.5-1.3"/><ellipse cx="9.5" cy="10" rx="2.2" ry="2.6"/><ellipse cx="14.5" cy="10" rx="2.2" ry="2.6"/></svg>';
  function brot(teile) {
    var b = $('brot'); if (!b) return;
    if (!teile) { b.classList.add('hidden'); b.innerHTML = ''; return; }
    b.classList.remove('hidden');
    b.innerHTML = '<a href="#zentrale" data-zu="zentrale">' + HAUS + 'Nest</a>' + teile.map(function (t) {
      return '<span class="sep">›</span>' + (Array.isArray(t) ? '<a href="#' + esc(t[1]) + '" class="brot-zw" data-zu="' + esc(t[1]) + '">' + esc(t[0]) + '</a>' : '<span>' + esc(t) + '</span>');
    }).join('');
    [].forEach.call(b.querySelectorAll('[data-zu]'), function (x) { x.onclick = function (e) { e.preventDefault(); window.SFGehe(x.dataset.zu); }; });
  }
  window.SFBrot = brot;
  window.SFGehe = function (id) { wechselErlaubt().then(function (ok) { if (ok) gehe(id); }); };
  function gehe(id, nachher) {
    if (NUR_BEST && ERLAUBT_OHNE_GITHUB.indexOf(id) < 0) id = 'zentrale';
    AKTIV = id; FOTOS = {}; setzeDirty(false);
    [].forEach.call($('side').querySelectorAll('button'), function (x) { x.classList.toggle('on', x.dataset.id === id); if (x.dataset.id === id && x.parentNode.tagName === 'DETAILS') x.parentNode.open = true; });
    try { history.replaceState(null, '', '#' + id); } catch (x) { }
    window.scrollTo(0, 0);
    var n = navNach(id), weg;
    brot(id === 'zentrale' ? null : [n.label || id]);
    if (id === 'start') weg = startAnsicht();
    else if (id === 'aktuelles') weg = blogListe();
    else if (id === 'produkte') weg = produkte();
    else if (id === 'preise') weg = preise();
    else if (id === 'galerie') weg = galerie();
    else if (id === 'zentrale') weg = window.SFAnfragen.zentrale() || Promise.resolve();
    else if (id === 'anfragen') weg = window.SFAnfragen.liste() || Promise.resolve();
    else if (id === 'nachrichten') weg = window.SFAnfragen.nachrichten() || Promise.resolve();
    else if (id === 'woche') weg = window.SFAnfragen.woche() || Promise.resolve();
    else if (id === 'weihnachten') weg = (window.SFWeihnachten && window.SFWeihnachten.seite()) || Promise.resolve();
    else if (id === 'kalender') weg = (window.SFKalender && window.SFKalender.seite()) || Promise.resolve();
    else if (id === 'kunden') weg = (window.SFKunden && window.SFKunden.liste()) || Promise.resolve();
    else weg = dateiEditor(n);
    weg.then(nachher || function () { }).catch(function (e) { laden(false); if (e.message !== 'abgemeldet') { console.error(e); toast('Laden hat nicht geklappt. Bitte die Seite neu laden.', true); } });
  }

  /* ---------- Blog: Liste ---------- */
  var BLOG = [];
  function blogLaden() {
    return gh('/repos/' + REPO + '/contents/src/aktuelles?ref=' + BRANCH).then(function (l) {
      var md = l.filter(function (f) { return /\.md$/.test(f.name); });
      return Promise.all(md.map(function (f) { return dateiLesen(f.path).then(function (d) { var x = fmLesen(d.text); return { pfad: f.path, sha: d.sha, daten: x.daten, body: x.body }; }); }));
    }).then(function (l) { BLOG = l.sort(function (a, b) { return String(a.daten.datum) < String(b.daten.datum) ? 1 : -1; }); });
  }
  var SAISON_AN = true;
  function blogListe() {
    laden(true, 'Beiträge werden geladen …');
    return Promise.all([blogLaden(), holeDatei(SORT).then(function (d) { SAISON_AN = !!(d.daten.weihnachten && d.daten.weihnachten.an); }, function () { })]).then(function () {
      laden(false);
      var c = SCHEMA.aktuelles, main = $('main'); main.innerHTML = '';
      var liste = el('div', { 'class': 'list' });
      if (!BLOG.length) liste.appendChild(el('div', { 'class': 'leerliste', text: 'Noch keine Beiträge.' }));
      BLOG.forEach(function (p) {
        liste.appendChild(el('button', { 'class': 'row', onclick: function () { blogEditor(p); } }, [
          p.daten.bild ? el('img', { 'class': 'th', src: p.daten.bild, alt: '', onerror: function () { this.style.visibility = 'hidden'; } }) : el('span', { 'class': 'th' }),
          el('div', {}, [el('div', { 'class': 't', html: esc(p.daten.titel || 'Ohne Überschrift') + (p.daten.entwurf ? '<span class="badge">Entwurf</span>' : '') + (p.daten.saison ? '<span class="badge badge-saison">' + (SAISON_AN ? 'Weihnachten' : 'Weihnachten, gerade ausgeblendet') + '</span>' : '') }), el('div', { 'class': 'm', text: dat(p.daten.datum) })])
        ]));
      });
      main.appendChild(el('section', {}, [
        el('div', { 'class': 'lhead' }, [
          el('div', {}, [el('h1', { text: c.label }), el('p', { text: 'Neuigkeiten aus der Backstube. Die zwei neuesten erscheinen automatisch auf der Startseite.' })]),
          el('button', { 'class': 'btn btn-acc', text: '+ Neuer Beitrag', onclick: function () { blogEditor(null); } })
        ]),
        el('div', { 'class': 'lwrap' }, [liste, el('div', { 'class': 'card' }, [el('h3', { text: 'So steht es gerade auf der Startseite' }), el('div', { 'class': 'mini', html: miniKarten() })])])
      ]));
    });
  }
  function miniKarten() {
    return BLOG.filter(function (p) { return !p.daten.entwurf && !(p.daten.saison && !SAISON_AN); }).slice(0, 2).map(function (p) {
      return '<div class="bk">' + (p.daten.bild ? '<img src="' + esc(fotoBild(p.daten.bild)) + '" alt="" onerror="this.style.visibility=\'hidden\'">' : '<span class="ph"></span>') + '<div><time>' + dat(p.daten.datum) + '</time><b>' + esc(p.daten.titel) + '</b><small>' + esc(p.daten.kurz) + '</small></div></div>';
    }).join('') || '<p style="color:var(--mut)">Noch nichts veröffentlicht.</p>';
  }

  /* ---------- Blog: Editor ---------- */
  function blogEditor(post) {
    FOTOS = {}; setzeDirty(false);
    var felder = SCHEMA.aktuelles.fields;
    var cur = post ? { daten: kopie(post.daten), body: post.body } : { daten: { titel: '', datum: heute(), kurz: '', bild: '', bildAlt: '', entwurf: false }, body: '' };
    var main = $('main'); main.innerHTML = ''; window.scrollTo(0, 0);
    var prevBox = el('div', { 'class': 'sf' });
    function vorschau() {
      var d = cur.daten;
      prevBox.innerHTML = '<div class="zur">← Alle Neuigkeiten</div><time>' + dat(d.datum) + '</time><h2>' + (esc(d.titel) || '<span style="opacity:.35">Deine Überschrift</span>') + '</h2>' +
        (d.kurz ? '<p class="kurz">' + esc(d.kurz) + '</p>' : '') + (d.bild ? '<img class="bild" src="' + esc(fotoBild(d.bild)) + '" alt="">' : '') +
        '<div class="txt">' + (cur.body ? md(cur.body) : '<p class="leer">Hier erscheint dein Text.</p>') + '</div><div class="gruss">Deine Anjuta</div>' +
        (d.entwurf ? '<p class="info" style="margin-top:20px">Entwurf: Dieser Beitrag ist auf der Website noch nicht zu sehen.</p>' : '') +
        (!d.entwurf && d.saison && !SAISON_AN ? '<p class="info" style="margin-top:20px">Gehört zur Weihnachtssaison, die gerade ausgeblendet ist. Er erscheint wieder, sobald du die Weihnachtsbäckerei einblendest.</p>' : '');
    }
    function feld(name) { return felder.filter(function (f) { return f.name === name; })[0] || { name: name, label: name }; }
    function geaendert() { setzeDirty(true); vorschau(); }
    var form = el('div', { 'class': 'form' });
    function text(name, typ, ph, pflicht) {
      var f = feld(name), inp;
      if (typ === 'textarea') inp = el('textarea', { id: 'i_' + name, rows: 2, placeholder: ph || '' });
      else inp = el('input', { type: typ || 'text', id: 'i_' + name, placeholder: ph || '' });
      inp.value = cur.daten[name] || '';
      inp.addEventListener('input', function () { cur.daten[name] = inp.value; box.classList.remove('fehler'); geaendert(); });
      var box = el('div', { 'class': 'f', 'data-feld': name }, [el('label', { 'for': 'i_' + name, html: esc(f.label) + (pflicht ? '' : ' <em>(freiwillig)</em>') }), inp, f.hint ? el('div', { 'class': 'h', text: f.hint }) : null]);
      return box;
    }
    form.appendChild(text('titel', 'text', 'z. B. Neue Sorte: Himbeer-Pistazie', true));
    form.appendChild(text('datum', 'date', '', true));
    form.appendChild(text('kurz', 'textarea', 'Ein bis zwei Sätze.', true));
    form.appendChild(fotoFeld(feld('bild'), function () { return cur.daten.bild; }, function (v) { cur.daten.bild = v; geaendert(); }, true));
    form.appendChild(text('bildAlt', 'text', 'z. B. Himbeertorte mit Goldmedaille', false));
    var ta = el('textarea', { id: 'i_body', rows: 10, placeholder: 'Hier schreibst du den eigentlichen Beitrag. Eine Leerzeile beginnt einen neuen Absatz.' });
    ta.value = cur.body;
    ta.addEventListener('input', function () { cur.body = ta.value; bodyBox.classList.remove('fehler'); geaendert(); });
    function mdKnopf(art, txt, titel) {
      return el('button', { type: 'button', title: titel, text: txt, onclick: function () {
        var s = ta.selectionStart, e = ta.selectionEnd, v = ta.value, sel = v.slice(s, e), ins;
        if (art === 'b') ins = '**' + (sel || 'fett') + '**';
        else if (art === 'l') ins = (s && v[s - 1] !== '\n' ? '\n' : '') + '- ' + (sel || 'Punkt');
        else ins = '[' + (sel || 'Linktext') + '](/anfrage/)';
        ta.value = v.slice(0, s) + ins + v.slice(e); cur.body = ta.value; geaendert(); ta.focus();
      } });
    }
    var bodyBox = el('div', { 'class': 'f', 'data-feld': 'body' }, [el('label', { 'for': 'i_body', text: 'Text' }),
      el('div', { 'class': 'tb' }, [mdKnopf('b', 'B', 'Fett'), mdKnopf('l', '• Liste', 'Aufzählung'), mdKnopf('a', 'Link', 'Link, zum Beispiel zur Anfrage')]), ta,
      el('div', { 'class': 'h', text: 'Ein Link führt anfangs zur Anfrage-Seite. Die Adresse in Klammern kannst du ändern, zum Beispiel auf /sortiment/.' })]);
    form.appendChild(bodyBox);
    var cb = el('input', { type: 'checkbox', id: 'i_entwurf' }); cb.checked = !!cur.daten.entwurf;
    cb.addEventListener('change', function () { cur.daten.entwurf = cb.checked; geaendert(); });
    form.appendChild(el('div', { 'class': 'f' }, [el('label', { 'class': 'sw', 'for': 'i_entwurf' }, [cb, el('span', { 'class': 'k' }), document.createTextNode('Noch nicht veröffentlichen (Entwurf)')]),
      el('div', { 'class': 'h', text: 'Solange der Schalter an ist, sieht niemand den Beitrag auf der Website.' })]));
    form.appendChild(schalter('Gehört zur Weihnachtssaison', !!cur.daten.saison, function (v) { if (v) cur.daten.saison = true; else delete cur.daten.saison; geaendert(); },
      'Wird zusammen mit der Weihnachtsbäckerei ein- und ausgeblendet. Nächstes Jahr ist er automatisch wieder da.'));

    function speichern() {
      var fehlt = [];
      if (!String(cur.daten.titel || '').trim()) fehlt.push('titel');
      if (!cur.daten.datum) fehlt.push('datum');
      if (!String(cur.daten.kurz || '').trim()) fehlt.push('kurz');
      if (!String(cur.body || '').trim()) fehlt.push('body');
      if (fehlt.length) {
        fehlt.forEach(function (n) { var b = form.querySelector('[data-feld="' + n + '"]'); if (b) b.classList.add('fehler'); });
        var erstes = form.querySelector('[data-feld="' + fehlt[0] + '"] input, [data-feld="' + fehlt[0] + '"] textarea'); if (erstes) erstes.focus();
        toast('Bitte noch ausfüllen: ' + fehlt.map(function (n) { return n === 'body' ? 'Text' : feld(n).label.replace(/ \(.*/, ''); }).join(', ') + '.', true);
        return;
      }
      var pfad = post ? post.pfad : 'src/aktuelles/' + cur.daten.datum + '-' + slug(cur.daten.titel) + '.md';
      if (!post && BLOG.some(function (p) { return p.pfad === pfad; })) pfad = pfad.replace(/\.md$/, '-' + Date.now().toString(36).slice(-3) + '.md');
      var dateien = [{ pfad: pfad, text: fmSchreiben(cur.daten, cur.body, felder) }].concat(fotoDateien(cur.daten));
      var erw = {}; erw[pfad] = post ? post.sha : null;
      laden(true, 'Wird gespeichert …');
      commit((post ? 'Beitrag geändert: ' : 'Neuer Beitrag: ') + cur.daten.titel, dateien, erw).then(function () {
        laden(false); setzeDirty(false); FOTOS = {};
        toast(cur.daten.entwurf ? 'Als Entwurf gespeichert. Auf der Website noch unsichtbar.' : 'Gespeichert. In etwa einer Minute ist es auf der Website.');
        blogListe();
      }).catch(speicherFehler);
    }
    function loeschen() {
      frage('Den Beitrag „' + (post.daten.titel || '') + '“ wirklich löschen? Das lässt sich nicht rückgängig machen.', 'Löschen').then(function (ja) {
        if (!ja) return;
        laden(true, 'Wird gelöscht …');
        var erw = {}; erw[post.pfad] = post.sha;
        commit('Beitrag gelöscht: ' + (post.daten.titel || post.pfad), [{ pfad: post.pfad, loeschen: true }], erw).then(function () {
          laden(false); setzeDirty(false); toast('Beitrag gelöscht.'); blogListe();
        }).catch(speicherFehler);
      });
    }
    main.appendChild(el('div', { 'class': 'ebar' }, [
      el('div', { 'class': 'l' }, [el('button', { 'class': 'btn btn-sec', text: '← Zurück', onclick: function () { wechselErlaubt().then(function (ok) { if (ok) { setzeDirty(false); blogListe(); } }); } }), el('h1', { text: post ? 'Beitrag bearbeiten' : 'Neuer Beitrag' })]),
      el('div', { 'class': 'r' }, [el('span', { 'class': 'status', id: 'status' }), post ? el('button', { 'class': 'btn btn-red', text: 'Löschen', onclick: loeschen }) : null, el('button', { 'class': 'btn btn-acc', id: 'bSave', text: 'Speichern', onclick: speichern })])
    ]));
    main.appendChild(el('div', { 'class': 'ed' }, [form, el('div', { 'class': 'prev' }, [el('div', { 'class': 'ptab', text: 'Vorschau, so sieht es auf der Website aus' }), prevBox])]));
    setzeDirty(false); if (!post) { $('bSave').disabled = false; }
    vorschau();
    if (!post) $('i_titel').focus();
  }

  /* ---------- Foto-Feld (für Blog und alle anderen Bereiche) ---------- */
  function fotoFeld(f, holen, setzen, freiwillig) {
    var box = el('div', { 'class': 'f' });
    var inp = el('input', { type: 'file', accept: 'image/*', hidden: true });
    var drop = el('label', { 'class': 'drop' });
    function zeig() {
      var v = holen();
      drop.innerHTML = v ? '<img src="' + esc(fotoBild(v)) + '" alt="">Anderes Foto wählen' : 'Foto hierher ziehen oder <u>auswählen</u>';
      weg.classList.toggle('hidden', !v);
    }
    function nimm(datei) {
      if (!datei) return;
      laden(true, 'Foto wird vorbereitet …');
      fotoVorbereiten(datei).then(function (p) { laden(false); setzen(p); zeig(); }, function () { laden(false); toast('Diese Datei ist kein Foto, das ich lesen kann. Bitte ein JPG oder PNG nehmen.', true); });
    }
    drop.addEventListener('click', function (e) { e.preventDefault(); inp.click(); });
    inp.addEventListener('change', function () { nimm(inp.files[0]); inp.value = ''; });
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('ueber'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('ueber'); if (ev === 'drop') nimm(e.dataTransfer.files[0]); }); });
    var weg = el('button', { type: 'button', 'class': 'btn btn-sec btn-klein', text: 'Foto entfernen', onclick: function () { setzen(''); zeig(); } });
    box.appendChild(el('span', { 'class': 'lbl', html: esc(f.label || 'Foto') + (freiwillig ? ' <em>(freiwillig)</em>' : '') }));
    box.appendChild(drop); box.appendChild(inp); box.appendChild(el('div', { 'class': 'drop-btns' }, [weg]));
    if (f.hint) box.appendChild(el('div', { 'class': 'h', text: f.hint }));
    zeig();
    return box;
  }

  /* ---------- Alle anderen Bereiche: Formular aus dem Schema ---------- */
  function standardWert(f) {
    if (f.widget === 'boolean') return f.default != null ? f.default : false;
    if (f.widget === 'number') return 0;
    if (f.widget === 'list') return [];
    if (f.widget === 'object') { var o = {}; (f.fields || []).forEach(function (x) { o[x.name] = standardWert(x); }); return o; }
    return f.default != null ? f.default : '';
  }
  function zusammenfassung(f, wert, i) {
    if (wert == null) return 'Eintrag ' + (i + 1);
    if (typeof wert !== 'object') return String(wert) || 'Eintrag ' + (i + 1);
    var s = '';
    if (f.summary) s = f.summary.replace(/\{\{\s*fields\.([a-zA-Z0-9_]+)\s*\}\}/g, function (_, k) { return wert[k] == null ? '' : String(wert[k]); }).trim();
    if (!s) { var k = ['name', 'titel', 'title', 'anzeige', 'menge', 'text', 'frage', 'alt'].filter(function (x) { return wert[x]; })[0]; if (k) s = String(wert[k]); }
    if (!s && wert.datum) s = dat(wert.datum);
    s = s.replace(/<br>/g, ' ').replace(/<[^>]+>/g, '');
    return s || 'Eintrag ' + (i + 1);
  }
  function anzeigeAusDatum(d) { var x = new Date(d + 'T12:00:00'); return isNaN(x) ? '' : WT[x.getDay()] + ', ' + x.getDate() + '. ' + M[x.getMonth()]; }

  /* baut ein Feld. obj[key] ist der Wert. aendern() markiert die Seite als geändert. */
  var OHNE = [];
  function feldBauen(f, obj, key, aendern, tiefe, pfad) {
    var w = f.widget || 'string', wert = obj[key], id = 'f' + Math.random().toString(36).slice(2, 9);
    pfad = pfad || String(key);
    var hint = f.hint ? el('div', { 'class': 'h', text: f.hint }) : null;
    var label = esc(f.label || f.name);
    if (/^(allergene|kekseAllergene)$/.test(key) && w === 'string') return allergenFeld(f.label || 'Allergene', function () { return obj[key]; }, function (v) { obj[key] = v; aendern(); });
    if (w === 'string' && /^(preis|neuPreis)$/.test(key) && istEinfacherPreis(wert)) return preisFeld(f.label || 'Preis', function () { return obj[key]; }, function (v) { obj[key] = v; aendern(); }, f.hint);
    if (w === 'number' && /^(preis|abPreis|proPortion)$/.test(key)) return zahlPreisFeld(f.label || 'Preis', function () { return obj[key]; }, function (v) { obj[key] = v; aendern(); }, f.hint);
    if (w === 'boolean') {
      var cb = el('input', { type: 'checkbox', id: id }); cb.checked = !!wert;
      cb.addEventListener('change', function () { obj[key] = cb.checked; aendern(); });
      return el('div', { 'class': 'f' }, [el('label', { 'class': 'sw', 'for': id }, [cb, el('span', { 'class': 'k' }), document.createTextNode(f.label || f.name)]), hint]);
    }
    if (w === 'image') return fotoFeld(f, function () { return obj[key]; }, function (v) { obj[key] = v; aendern(); }, f.required === false);
    if (w === 'number') {
      var n = el('input', { type: 'number', id: id, step: f.value_type === 'int' ? '1' : 'any', inputmode: 'decimal' }); n.value = wert == null ? '' : wert;
      n.addEventListener('input', function () { var v = n.value.replace(',', '.'); obj[key] = v === '' ? '' : (f.value_type === 'int' ? parseInt(v, 10) : parseFloat(v)); aendern(); });
      return el('div', { 'class': 'f' }, [el('label', { 'for': id, html: label }), n, hint]);
    }
    if (w === 'object') {
      /* fehlende Gruppen erst anlegen, wenn wirklich etwas eingetragen wird */
      var neuO = !wert || typeof wert !== 'object'; if (neuO) wert = {};
      var aendernO = function () { if (obj[key] !== wert) obj[key] = wert; aendern(); };
      var inO = el('div', { 'class': 'grp-in' }, [hint]);
      (f.fields || []).forEach(function (x) { if (OHNE.indexOf(pfad + '.' + x.name) > -1 || TECHNIK.test(x.name)) return; inO.appendChild(feldBauen(x, wert, x.name, aendernO, tiefe + 1, pfad + '.' + x.name)); });
      return el('details', { 'class': 'grp', open: tiefe > 0 ? true : false }, [el('summary', { html: label }), inO]);
    }
    if (w === 'list') return listeBauen(f, obj, key, aendern, tiefe, label, hint);
    /* string, text, datetime, markdown */
    var istDatum = w === 'datetime' || /^\d{4}-\d{2}-\d{2}$/.test(String(wert || '')) || (key === 'datum' && !wert);
    var lang = w === 'text' || w === 'markdown' || String(wert || '').length > 90;
    var inp = lang ? el('textarea', { id: id, rows: Math.min(8, Math.max(2, Math.ceil(String(wert || '').length / 70))) }) : el('input', { type: istDatum ? 'date' : 'text', id: id });
    inp.value = wert == null ? '' : wert;
    inp.addEventListener('input', function () {
      obj[key] = inp.value; aendern();
      /* Termine: „So steht es auf der Seite“ automatisch aus dem Datum */
      if (key === 'datum' && 'anzeige' in obj) { var a = anzeigeAusDatum(inp.value); if (a) { obj.anzeige = a; var nb = inp.closest('.item-body, .grp-in'); var af = nb && nb.querySelector('[data-key="anzeige"]'); if (af) af.value = a; } }
    });
    inp.setAttribute('data-key', key);
    var ph = /\{[A-ZÄÖÜ][^{}]{1,40}\}/.test(String(wert || '')) ? el('div', { 'class': 'h ph-hinweis', text: 'Was in {geschweiften Klammern} steht, setzt die Website automatisch aus deinen Preisen ein. Bitte so lassen.' }) : null;
    return el('div', { 'class': 'f' }, [el('label', { 'for': id, html: label }), inp, hint, ph]);
  }
  function listeBauen(f, obj, key, aendern, tiefe, label, hint) {
    /* fehlende Listen erst anlegen, wenn wirklich ein Eintrag dazukommt */
    var arr = Array.isArray(obj[key]) ? obj[key] : [];
    var aendernL = aendern; aendern = function () { if (obj[key] !== arr) obj[key] = arr; aendernL(); };
    var einfach = !f.fields && !(f.field && (f.field.widget === 'object' || f.field.widget === 'list'));
    var unter = f.fields ? { widget: 'object', fields: f.fields } : (f.field || { widget: 'string', label: f.label });
    var inner = el('div', { 'class': 'grp-in' });
    var zaehler = el('small');
    function neuZeichnen(offenIdx) {
      inner.innerHTML = ''; if (hint) inner.appendChild(hint);
      zaehler.textContent = arr.length + (arr.length === 1 ? ' Eintrag' : ' Einträge');
      arr.forEach(function (v, i) {
        if (einfach) {
          var f2 = kopie(unter); f2.label = (f.field && f.field.label) || 'Eintrag ' + (i + 1); f2.hint = null;
          var zeile = el('div', { 'class': 'item-einfach' }, [feldBauen(f2, arr, i, aendern, tiefe + 1),
            el('button', { type: 'button', title: 'Entfernen', text: '✕', onclick: function () { arr.splice(i, 1); aendern(); neuZeichnen(); } })]);
          inner.appendChild(zeile); return;
        }
        var body = el('div', { 'class': 'item-body' });
        if (f.fields) f.fields.filter(function (x) { return !TECHNIK.test(x.name); }).forEach(function (x) { body.appendChild(feldBauen(x, v, x.name, function () { aendern(); titel.textContent = zusammenfassung(f, v, i); }, tiefe + 1)); });
        else body.appendChild(feldBauen(unter, arr, i, aendern, tiefe + 1));
        var titel = el('span', { 'class': 'it', text: zusammenfassung(f, v, i) });
        var item = el('div', { 'class': 'item' + (i === offenIdx ? '' : ' zu') });
        var kopf = el('div', { 'class': 'item-kopf' }, [titel,
          el('button', { type: 'button', title: 'Nach oben', text: '↑', disabled: i === 0, onclick: function (e) { e.stopPropagation(); arr.splice(i - 1, 0, arr.splice(i, 1)[0]); aendern(); neuZeichnen(i - 1); } }),
          el('button', { type: 'button', title: 'Nach unten', text: '↓', disabled: i === arr.length - 1, onclick: function (e) { e.stopPropagation(); arr.splice(i + 1, 0, arr.splice(i, 1)[0]); aendern(); neuZeichnen(i + 1); } }),
          el('button', { type: 'button', title: 'Entfernen', text: '✕', onclick: function (e) { e.stopPropagation(); frage('„' + zusammenfassung(f, v, i) + '“ entfernen?', 'Entfernen').then(function (ja) { if (ja) { arr.splice(i, 1); aendern(); neuZeichnen(); } }); } })
        ]);
        kopf.addEventListener('click', function () { item.classList.toggle('zu'); });
        item.appendChild(kopf); item.appendChild(body); inner.appendChild(item);
      });
      inner.appendChild(el('button', { type: 'button', 'class': 'add', text: '+ ' + (f.label_singular || 'Eintrag') + ' hinzufügen', onclick: function () {
        var neu = standardWert(unter);
        if (unter.widget === 'object' && 'datum' in neu && 'anzeige' in neu) { neu.datum = heute(); neu.anzeige = anzeigeAusDatum(neu.datum); }
        arr.push(neu); aendern(); neuZeichnen(arr.length - 1);
      } }));
    }
    neuZeichnen(-1);
    return el('details', { 'class': 'grp', open: tiefe > 0 }, [el('summary', { html: label }, [zaehler]), inner]);
  }

  function dateiEditor(n) {
    var c = SCHEMA[n.datei], datei = c.files[0], pfad = datei.file;
    laden(true, n.label + ' wird geladen …');
    return dateiLesen(pfad).then(function (d) {
      laden(false);
      var daten = JSON.parse(d.text), sha = d.sha, main = $('main'); main.innerHTML = '';
      var form = el('div', { 'class': 'form' });
      function aendern() {
        if (n.id === 'kontakt' && daten.telefon) { var t = String(daten.telefon).replace(/[^\d+]/g, ''); daten.telefonLink = t.charAt(0) === '+' ? t : t.charAt(0) === '0' ? '+43' + t.slice(1) : t; }
        setzeDirty(true);
      }
      OHNE = n.ohne || [];
      var technik = [];
      datei.fields.forEach(function (f) {
        if (OHNE.indexOf(f.name) > -1) return;
        if (TECHNIK.test(f.name)) { technik.push(f); return; }
        var feld = feldBauen(f, daten, f.name, aendern, 0, f.name);
        if (n.offen && feld.tagName === 'DETAILS') feld.open = true;
        form.appendChild(feld);
      });
      if (technik.length) {
        var tin = el('div', { 'class': 'grp-in' }, [el('p', { 'class': 'h', text: 'Diese Angaben lesen vor allem Google und KI-Suchen. Normalerweise musst du hier nichts ändern.' })]);
        technik.forEach(function (f) { tin.appendChild(feldBauen(f, daten, f.name, aendern, 1, f.name)); });
        form.appendChild(el('details', { 'class': 'grp grp-technik' }, [el('summary', { html: 'Für Google und Technik <small>selten nötig</small>' }), tin]));
      }
      function speichern() {
        laden(true, 'Wird gespeichert …');
        var erw = {}; erw[pfad] = sha;
        var dateien = [{ pfad: pfad, text: JSON.stringify(daten, null, 2) + '\n' }].concat(fotoDateien(daten));
        commit(n.label + ' geändert (Redaktion)', dateien, erw).then(function (neu) {
          sha = neu[pfad]; CACHE[pfad] = null; laden(false); setzeDirty(false); FOTOS = {};
          toast('Gespeichert. In etwa einer Minute ist es auf der Website.');
          var fr = main.querySelector('iframe'); if (fr) setTimeout(function () { try { fr.contentWindow.location.reload(); } catch (x) { } }, 60000);
        }).catch(speicherFehler);
      }
      main.appendChild(kopfLeiste(n.label, null, speichern));
      main.appendChild(el('p', { 'class': 'ebar-sub', text: n.hinweis || c.description || '' }));
      var prev = n.seite ? el('div', { 'class': 'prev iframe' }, [el('div', { 'class': 'ptab', html: '<span>So sieht die Seite gerade aus</span><a href="' + n.seite + '" target="_blank" rel="noopener">In neuem Fenster ↗</a>' }),
        el('iframe', { src: n.seite, title: 'Vorschau ' + n.label, loading: 'lazy' })]) : null;
      main.appendChild(el('div', { 'class': 'ed einzeln' }, [form, prev]));
      setzeDirty(false);
    });
  }
  function kopfLeiste(titel, zurueck, speichern, loeschen) {
    return el('div', { 'class': 'ebar' }, [
      el('div', { 'class': 'l' }, [zurueck ? el('button', { 'class': 'btn btn-sec', text: '← Zurück', onclick: function () { wechselErlaubt().then(function (ok) { if (ok) { setzeDirty(false); zurueck(); } }); } }) : null, el('h1', { text: titel })]),
      el('div', { 'class': 'r' }, [el('span', { 'class': 'status', id: 'status' }), loeschen ? el('button', { 'class': 'btn btn-red', text: 'Löschen', onclick: loeschen }) : null, el('button', { 'class': 'btn btn-acc', id: 'bSave', text: 'Speichern', onclick: speichern })])
    ]);
  }

  /* ---------- Bausteine für Laien: Allergene, Preise, „im Angebot“ ---------- */
  var ALLERGENE = [['A', 'Gluten'], ['B', 'Krebstiere'], ['C', 'Ei'], ['D', 'Fisch'], ['E', 'Erdnuss'], ['F', 'Soja'], ['G', 'Milch'], ['H', 'Nüsse'], ['L', 'Sellerie'], ['M', 'Senf'], ['N', 'Sesam'], ['O', 'Sulfite'], ['P', 'Lupinen'], ['R', 'Weichtiere']];
  function allergenFeld(titel, holen, setzen) {
    var box = el('div', { 'class': 'f' }), wert = String(holen() || '');
    var frei = wert && !/^[A-R](\s*·\s*[A-R])*$/.test(wert.trim());
    var gewaehlt = frei ? [] : (wert.match(/[A-R]/g) || []);
    var chips = el('div', { 'class': 'chips' });
    var freiIn = el('input', { type: 'text', placeholder: 'z. B. je nach Sorte' }); freiIn.value = frei ? wert : '';
    function schreiben() { var v = ALLERGENE.map(function (a) { return a[0]; }).filter(function (b) { return gewaehlt.indexOf(b) > -1; }).join(' · '); setzen(v); freiIn.value = ''; }
    ALLERGENE.forEach(function (a) {
      var b = el('button', { type: 'button', 'class': 'chip' + (gewaehlt.indexOf(a[0]) > -1 ? ' on' : ''), 'aria-pressed': gewaehlt.indexOf(a[0]) > -1, html: '<b>' + a[0] + '</b> ' + a[1] });
      b.addEventListener('click', function () {
        var i = gewaehlt.indexOf(a[0]); if (i > -1) gewaehlt.splice(i, 1); else gewaehlt.push(a[0]);
        b.classList.toggle('on', i < 0); b.setAttribute('aria-pressed', i < 0); schreiben();
      });
      chips.appendChild(b);
    });
    freiIn.addEventListener('input', function () { gewaehlt = []; [].forEach.call(chips.children, function (c) { c.classList.remove('on'); }); setzen(freiIn.value); });
    box.appendChild(el('span', { 'class': 'lbl', text: titel }));
    box.appendChild(chips);
    box.appendChild(el('details', { 'class': 'mini-details', open: !!frei }, [el('summary', { text: 'Stattdessen einen Text schreiben' }), freiIn]));
    box.appendChild(el('div', { 'class': 'h', text: 'Antippen, was drin ist. Die Buchstaben erscheinen dann auf der Website.' }));
    return box;
  }
  function istEinfacherPreis(v) { return v == null || v === '' || /^\s*(ab\s*)?€\s*[\d.]+(,(\d{1,2}|-))?\s*$/.test(String(v)); }
  function preisZahl(v) { var m = String(v || '').replace(/\./g, '').match(/(\d+)(?:,(\d{1,2}))?/); return m ? parseFloat(m[1] + '.' + (m[2] || '0')) : null; }
  function preisText(z, ab) { if (z == null || isNaN(z)) return ''; var r = Math.round(z * 100) / 100; return (ab ? 'ab ' : '') + '€ ' + (r % 1 === 0 ? r.toLocaleString('de-AT') + ',-' : r.toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })); }
  function preisEingabe(holen, setzen) {
    var alt = String(holen() || ''), ab = /^\s*ab/.test(alt), z = preisZahl(alt);
    var inp = el('input', { type: 'text', inputmode: 'decimal', 'class': 'preis-in', placeholder: '0,00' });
    inp.value = z == null ? '' : (z % 1 === 0 ? String(z) : z.toFixed(2).replace('.', ','));
    inp.addEventListener('input', function () { var v = inp.value.trim(); setzen(v === '' ? '' : preisText(parseFloat(v.replace(/\./g, '').replace(',', '.')), ab)); });
    return el('span', { 'class': 'preis-box' }, [el('span', { 'class': 'eur', text: (ab ? 'ab ' : '') + '€' }), inp]);
  }
  function preisFeld(titel, holen, setzen, hint) {
    return el('div', { 'class': 'f' }, [el('span', { 'class': 'lbl', text: titel }), preisEingabe(holen, setzen), hint ? el('div', { 'class': 'h', text: hint }) : null]);
  }
  function zahlPreisFeld(titel, holen, setzen, hint) {
    var inp = el('input', { type: 'text', inputmode: 'decimal', 'class': 'preis-in' }); var z = holen();
    inp.value = z == null || z === '' ? '' : String(z).replace('.', ',');
    inp.addEventListener('input', function () { var v = parseFloat(inp.value.replace(',', '.')); setzen(isNaN(v) ? 0 : v); });
    return el('div', { 'class': 'f' }, [el('span', { 'class': 'lbl', text: titel }), el('span', { 'class': 'preis-box' }, [el('span', { 'class': 'eur', text: '€' }), inp]), hint ? el('div', { 'class': 'h', text: hint }) : null]);
  }
  function schalter(titel, an, setzen, hint) {
    var id = 's' + Math.random().toString(36).slice(2, 8), cb = el('input', { type: 'checkbox', id: id }); cb.checked = !!an;
    cb.addEventListener('change', function () { setzen(cb.checked); });
    return el('div', { 'class': 'f' }, [el('label', { 'class': 'sw', 'for': id }, [cb, el('span', { 'class': 'k' }), document.createTextNode(titel)]), hint ? el('div', { 'class': 'h', text: hint }) : null]);
  }
  /* Tabelle aus Zeilen, z. B. Größe und Preis. spalten: [{key, titel, art:'text'|'preis'|'portionen', ph}] */
  function zeilenTabelle(arr, spalten, aendern, neuText) {
    var box = el('div', { 'class': 'ztab ztab-n' + spalten.length });
    box.style.setProperty('--sp', spalten.length);
    function zeichnen() {
      box.innerHTML = '';
      var kopf = el('div', { 'class': 'zrow zkopf' }); spalten.forEach(function (sp) { kopf.appendChild(el('span', { text: sp.titel })); }); kopf.appendChild(el('span')); box.appendChild(kopf);
      arr.forEach(function (z, i) {
        var row = el('div', { 'class': 'zrow' });
        spalten.forEach(function (sp) {
          if (sp.art === 'preis') { row.appendChild(preisEingabe(function () { return z[sp.key]; }, function (v) { z[sp.key] = v; aendern(); })); return; }
          if (sp.art === 'zahl') { var zi = el('input', { type: 'text', inputmode: 'decimal', 'class': 'preis-in' }); zi.value = z[sp.key] == null ? '' : String(z[sp.key]).replace('.', ','); zi.addEventListener('input', function () { var v = parseFloat(zi.value.replace(',', '.')); z[sp.key] = isNaN(v) ? 0 : v; aendern(); }); row.appendChild(el('span', { 'class': 'preis-box' }, [el('span', { 'class': 'eur', text: '€' }), zi])); return; }
          if (sp.art === 'portionen') {
            var pi = el('input', { type: 'number', min: 1, step: 1, inputmode: 'numeric' }); pi.value = parseInt(z[sp.key], 10) || '';
            pi.addEventListener('input', function () { z[sp.key] = pi.value ? pi.value + ' Portionen' : ''; aendern(); });
            row.appendChild(el('span', { 'class': 'port-box' }, [pi, el('span', { text: 'Portionen' })])); return;
          }
          var ti = el('input', { type: 'text', placeholder: sp.ph || '' }); ti.value = z[sp.key] || '';
          ti.addEventListener('input', function () { z[sp.key] = ti.value; aendern(); }); row.appendChild(ti);
        });
        row.appendChild(el('button', { type: 'button', 'class': 'zweg', title: 'Zeile entfernen', text: '✕', onclick: function () { arr.splice(i, 1); aendern(); zeichnen(); } }));
        box.appendChild(row);
      });
      box.appendChild(el('button', { type: 'button', 'class': 'add', text: '+ ' + (neuText || 'Zeile hinzufügen'), onclick: function () { var o = {}; spalten.forEach(function (sp) { o[sp.key] = ''; }); arr.push(o); aendern(); zeichnen(); var rs = box.querySelectorAll('.zrow'), ins = rs[rs.length - 1].querySelector('input'); if (ins) ins.focus(); } }));
    }
    zeichnen();
    return box;
  }

  /* ---------- Gemeinsamer Speicher für Dateien, die mehrere Ansichten nutzen ---------- */
  var CACHE = {};
  function holeDatei(pfad) {
    if (CACHE[pfad]) return Promise.resolve(CACHE[pfad]);
    return dateiLesen(pfad).then(function (d) { CACHE[pfad] = { daten: JSON.parse(d.text), sha: d.sha }; return CACHE[pfad]; });
  }
  function speichereDateien(nachricht, pfade, extra) {
    var erw = {}, dateien = [];
    pfade.forEach(function (p) { erw[p] = CACHE[p].sha; dateien.push({ pfad: p, text: JSON.stringify(CACHE[p].daten, null, 2) + '\n' }); });
    dateien = dateien.concat(extra || []);
    laden(true, 'Wird gespeichert …');
    return commit(nachricht, dateien, erw).then(function (neu) {
      pfade.forEach(function (p) { CACHE[p].sha = neu[p]; });
      laden(false); setzeDirty(false); FOTOS = {};
    }, function (e) { pfade.forEach(function (p) { CACHE[p] = null; }); speicherFehler(e); throw e; });
  }
  function weg(objekt, pfad) { return pfad.split('.').reduce(function (o, k) { return o ? o[k] : undefined; }, objekt); }
  var SORT = 'src/_data/sortiment.json', ANF = 'src/_data/anfrage.json', START = 'src/_data/startseite.json', GAL = 'src/_data/galerie.json', SITE = 'src/_data/site.json';

  /* ---------- Übersicht: „Was möchtest du heute machen?“ ---------- */
  function startAnsicht() {
    laden(true, 'Einen Moment …');
    return Promise.all([holeDatei(SORT), gh('/repos/' + REPO + '/commits?per_page=30&sha=' + BRANCH).catch(function () { return []; })]).then(function (r) {
      laden(false);
      var sort = r[0].daten, commits = r[1], main = $('main'); main.innerHTML = '';
      var vorname = String((USER && USER.name) || '').split(' ')[0];
      function kachel(titel, text, icon, ziel) {
        return el('button', { 'class': 'kachel', onclick: ziel }, [el('span', { 'class': 'k-ic', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="' + icon + '"/></svg>' }),
          el('span', { 'class': 'k-t', text: titel }), el('span', { 'class': 'k-x', text: text })]);
      }
      var kacheln = el('div', { 'class': 'kacheln' }, [
        kachel('Neuigkeit schreiben', 'Neue Sorte, Markttermin, Urlaub: ein kurzer Beitrag für die Startseite.', 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z', function () { gehe('aktuelles', function () { blogEditor(null); }); }),
        kachel('Termin eintragen', 'Kaffee-Finkerl, Markt, Adventmarkt: wo man dich persönlich trifft.', navNach('termine').icon, function () { gehe('termine'); }),
        kachel('Produkt ändern oder neu anlegen', 'Torten, Moussetörtchen, Kleines und die Weihnachtsbäckerei.', navNach('produkte').icon, function () { gehe('produkte'); }),
        kachel('Preise ändern', 'Alle Preise auf einer Seite. Die Website passt sich überall an.', navNach('preise').icon, function () { gehe('preise'); }),
        kachel('Fotos in die Galerie', 'Deine schönsten Torten zeigen. Mehrere Fotos auf einmal.', navNach('galerie').icon, function () { gehe('galerie'); }),
        kachel('Einen Text ändern', 'Startseite, Über mich und die anderen Seiten.', 'M6 4h12v16H6zM9 8h6M9 12h6M9 16h3', function () { gehe('startseite'); })
      ]);
      /* Weihnachtsbäckerei mit einem Klick an und aus */
      var w = sort.weihnachten || {}, an = !!w.an;
      var wk = el('div', { 'class': 'card saison-karte' + (an ? ' an' : '') }, [
        el('div', {}, [el('h3', { text: 'Weihnachtsbäckerei' }), el('p', { html: an ? '<b>Ist gerade auf der Website zu sehen.</b> Nach der Saison mit einem Klick ausblenden. Es geht nichts verloren.' : '<b>Ist gerade ausgeblendet.</b> Alles ist gespeichert und mit einem Klick wieder da, auch mit den Preisen vom letzten Jahr.' })]),
        el('button', { 'class': 'btn ' + (an ? 'btn-sec' : 'btn-acc'), text: an ? 'Ausblenden' : 'Einblenden', onclick: function () { weihnachtUmschalten(!an); } })
      ]);
      var zuletzt = el('div', { 'class': 'card' }, [el('h3', { text: 'Zuletzt gespeichert' })]);
      var liste = el('ul', { 'class': 'zuletzt' });
      var INHALT = /^(Neuer Beitrag|Beitrag |Neues Produkt|Produkt |Preise |Galerie |Weihnachtsbäckerei |Inhalt geändert|Gelöscht|.+ geändert \(Redaktion\))/;
      (commits || []).filter(function (c) { return INHALT.test(String(c.commit.message)); }).slice(0, 5).forEach(function (c) {
        var msg = String(c.commit.message).split('\n')[0].replace(/\s*\[skip ci\]/, ''), d = new Date(c.commit.author.date);
        liste.appendChild(el('li', {}, [el('span', { text: msg.replace(/ \(Redaktion\)$/, '') }), el('small', { text: d.toLocaleDateString('de-AT', { day: 'numeric', month: 'long' }) + ', ' + d.toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' }) + ' Uhr' })]));
      });
      if (!liste.children.length) liste.appendChild(el('li', {}, [el('span', { text: 'Noch nichts. Hier siehst du später, was du zuletzt geändert hast.' })]));
      zuletzt.appendChild(liste);
      main.appendChild(el('section', { 'class': 'start' }, [
        el('h1', { 'class': 'start-h', text: 'Hallo' + (vorname ? ' ' + vorname : '') + '!' }),
        el('p', { 'class': 'start-sub', text: 'Was möchtest du heute machen?' }),
        kacheln,
        el('div', { 'class': 'start-unten' }, [wk, zuletzt]),
        el('p', { 'class': 'start-hilfe', html: 'Etwas klappt nicht? Michael anrufen: <a href="tel:+436606366189">0660 636 61 89</a>' })
      ]));
    });
  }
  function weihnachtUmschalten(an) {
    frage(an ? 'Weihnachtsbäckerei einblenden? Dann erscheinen wieder: Kekse, Stollen und Lebkuchen, die Wintersorten, die Weihnachts-Beiträge und der Hinweis auf der Startseite. Tipp: Vorher kurz die Preise bei „Preise“ prüfen.' : 'Weihnachtsbäckerei ausblenden? Von der Website verschwinden: Kekse, Stollen und Lebkuchen, die Wintersorten, die Weihnachts-Beiträge und der Hinweis auf der Startseite. Gelöscht wird nichts. Nächstes Jahr holst du alles mit einem Klick zurück.', an ? 'Einblenden' : 'Ausblenden').then(function (ja) {
      if (!ja) return;
      CACHE[SORT] = null; CACHE[START] = null;
      Promise.all([holeDatei(SORT), holeDatei(START)]).then(function () {
        CACHE[SORT].daten.weihnachten.an = an;
        if (an) CACHE[SORT].daten.weihnachten.kekseAn = true; /* neue Saison: Kekse wieder dabei */
        if ('neuAn' in CACHE[START].daten) CACHE[START].daten.neuAn = an;
        return speichereDateien('Weihnachtsbäckerei ' + (an ? 'eingeblendet' : 'ausgeblendet'), [SORT, START]);
      }).then(function () { toast(an ? 'Eingeblendet. In etwa einer Minute ist es auf der Website.' : 'Ausgeblendet. In etwa einer Minute ist es von der Website verschwunden.'); gehe('start'); }).catch(function () { });
    });
  }

  /* ---------- Produkte: Bilderkatalog ---------- */
  var KATS = [
    { id: 'torten', titel: 'Torten', sub: 'Deine Klassiker. Preise und Größen kommen aus der Preistabelle.', pfad: 'torten', neu: 'Neue Torte',
      felder: ['name', 'text', 'allergene', 'foto', 'fotoSchnitt'], mehr: ['abPreis', 'groessenText', 'groessen', 'fotoAlt'] },
    { id: 'moussetoertchen', titel: 'Moussetörtchen', sub: 'Preise und Größen kommen aus der Preistabelle.', pfad: 'moussetoertchen', neu: 'Neues Moussetörtchen', vorName: 'Moussetörtchen ',
      felder: ['beiname', 'name', 'text', 'allergene', 'saison', 'foto', 'fotoSchnitt'], mehr: ['abPreis', 'groessen', 'fotoAlt'] },
    { id: 'klein', titel: 'Kleines', sub: 'Alles, was keine Torte ist: Gugelhupf, Linzertorte, Schokolade, Schnitten …', pfad: 'klein', neu: 'Neues Produkt',
      felder: ['neu', 'name', 'text', 'allergene', 'preise', 'foto', 'fotoSchnitt'], mehr: ['fotoAlt', 'sorten', 'varianten'] },
    { id: 'kekse', titel: 'Weihnachtskekse', sub: 'Alle Sorten kommen in die bunte Mischung. Die Preise je Packung stehen bei „Preise“.', pfad: 'weihnachten.kekse', neu: 'Neue Kekssorte', saisonal: true,
      felder: ['name', 'text', 'foto'], mehr: ['fotoAlt'] },
    { id: 'dazu', titel: 'Weihnachten: Stollen, Lebkuchen & Co.', sub: 'Erscheint unter der Keksbestellung.', pfad: 'weihnachten.dazu', neu: 'Neues Weihnachtsprodukt', saisonal: true,
      felder: ['name', 'preise', 'foto', 'fotoSchnitt'], mehr: ['zweitesFoto'] }
  ];
  function standardPreis(sort, kat) {
    if (kat.id === 'torten' && sort.tortenPreise && sort.tortenPreise[0]) return { ab: 'ab ' + sort.tortenPreise[0].preis, gr: 'Ab ' + sort.tortenPreise[0].groesse + ' · auch für 100 Gäste und mehr' };
    if (kat.id === 'moussetoertchen' && sort.moussePreise && sort.moussePreise[0]) {
      var n = sort.moussePreise.map(function (p) { return parseInt(p.groesse, 10); }).filter(Boolean);
      return { ab: 'ab ' + sort.moussePreise[0].preis, gr: (n.length > 1 ? n.slice(0, -1).join(', ') + ' oder ' + n[n.length - 1] : n[0]) + ' Portionen' };
    }
    return { ab: '', gr: '' };
  }
  function kurzPreis(p, sort, kat) {
    if (kat.id === 'torten' || kat.id === 'moussetoertchen') return p.abPreis || standardPreis(sort, kat).ab;
    if (p.varianten && p.varianten.length) return 'ab ' + p.varianten.map(function (v) { return v.preis; }).sort(function (a, b) { return preisZahl(a) - preisZahl(b); })[0];
    if (p.preise && p.preise.length) { var z = p.preise.map(function (q) { return preisZahl(q.preis); }).filter(function (x) { return x != null; }); if (z.length) return (z.length > 1 ? 'ab ' : '') + preisText(Math.min.apply(null, z)); }
    return kat.id === 'kekse' ? 'in der bunten Mischung' : '';
  }
  function produkte(offenKat) {
    laden(true, 'Produkte werden geladen …');
    return holeDatei(SORT).then(function (d) {
      laden(false);
      var sort = d.daten, main = $('main'); main.innerHTML = '';
      main.appendChild(el('div', { 'class': 'lhead' }, [el('div', {}, [el('h1', { text: 'Produkte' }), el('p', { text: 'Tipp auf ein Produkt, um es zu ändern. Mit „+“ legst du ein neues an.' })])]));
      var reiter = el('div', { 'class': 'reiter' }), inhalt = el('div');
      var kats = KATS.slice();
      if (sort.weihnachten && sort.weihnachten.an) kats = kats.filter(function (k) { return k.saisonal; }).concat(kats.filter(function (k) { return !k.saisonal; }));
      kats.forEach(function (k) { reiter.appendChild(el('a', { href: '#kat-' + k.id, text: k.titel, onclick: function (e) { e.preventDefault(); var z = document.getElementById('kat-' + k.id); if (z) window.scrollTo({ top: z.getBoundingClientRect().top + window.pageYOffset - 70, behavior: 'smooth' }); } })); });
      main.appendChild(reiter);
      kats.forEach(function (k) {
        var liste = weg(sort, k.pfad) || [], raster = el('div', { 'class': 'pkatalog' });
        liste.forEach(function (p, i) {
          var foto = p.foto ? el('img', { src: fotoBild(p.foto), alt: '', loading: 'lazy', onerror: function () { this.replaceWith(el('span', { 'class': 'pk-leer', text: 'Foto folgt' })); } }) : el('span', { 'class': 'pk-leer', text: 'Foto folgt' });
          raster.appendChild(el('button', { 'class': 'pk' + (p.aus || (p.saison && !(sort.weihnachten && sort.weihnachten.an)) ? ' pk-aus' : ''), onclick: function () { produktEditor(k, i); } }, [
            el('span', { 'class': 'pk-bild' }, [foto, p.aus ? el('span', { 'class': 'pk-badge', text: 'Nicht im Angebot' }) : (p.saison && !(sort.weihnachten && sort.weihnachten.an)) ? el('span', { 'class': 'pk-badge', text: 'Saison ausgeblendet' }) : (p.neu ? el('span', { 'class': 'pk-badge neu', text: 'Neu' }) : null)]),
            el('span', { 'class': 'pk-name', text: (p.beiname ? p.beiname + ': ' : '') + (p.name || 'Ohne Namen') }),
            el('span', { 'class': 'pk-preis', text: kurzPreis(p, sort, k) })
          ]));
        });
        raster.appendChild(el('button', { 'class': 'pk pk-neu', onclick: function () { produktEditor(k, null); } }, [el('span', { 'class': 'pk-plus', text: '+' }), el('span', { 'class': 'pk-name', text: k.neu })]));
        inhalt.appendChild(el('section', { 'class': 'kat', id: 'kat-' + k.id }, [
          el('div', { 'class': 'kat-kopf' }, [el('h2', { text: k.titel }), k.saisonal && !(sort.weihnachten && sort.weihnachten.an) ? el('span', { 'class': 'badge', text: 'gerade ausgeblendet' }) : null]),
          el('p', { 'class': 'kat-sub', text: k.sub }), raster
        ]));
      });
      main.appendChild(inhalt);
      if (offenKat) setTimeout(function () { var z = document.getElementById('kat-' + offenKat); if (z) window.scrollTo(0, z.getBoundingClientRect().top + window.pageYOffset - 70); }, 30);
    });
  }
  /* ---------- Ein Produkt bearbeiten ---------- */
  function schemaFeld(pfad) {
    /* holt die Feldbeschreibung aus dem Schema, z. B. 'klein.sorten' */
    var teile = pfad.split('.'), fs = SCHEMA.sortiment.files[0].fields, f = null;
    teile.forEach(function (t) { f = (fs || []).filter(function (x) { return x.name === t; })[0]; fs = f && (f.fields || (f.field && f.field.fields)); });
    return f;
  }
  function produktEditor(kat, index) {
    var d = CACHE[SORT], sort = d.daten, liste = weg(sort, kat.pfad);
    if (!liste) { liste = []; var teile = kat.pfad.split('.'), o = sort; teile.slice(0, -1).forEach(function (t) { o = o[t] = o[t] || {}; }); o[teile[teile.length - 1]] = liste; }
    var istNeu = index == null, p = istNeu ? { name: '' } : kopie(liste[index]), pos = istNeu ? liste.length : index;
    if (istNeu && (kat.id === 'klein' || kat.id === 'dazu')) p.preise = [{}];
    FOTOS = {}; setzeDirty(false);
    var main = $('main'); main.innerHTML = ''; window.scrollTo(0, 0);
    var std = standardPreis(sort, kat), karte = el('div', { 'class': 'vk-wrap' });
    function geaendert() { setzeDirty(true); vorschau(); }
    var form = el('div', { 'class': 'form' });
    /* 1. Im Angebot */
    form.appendChild(el('div', { 'class': 'angebot' + (p.aus ? ' aus' : '') }, [schalter('Gerade im Angebot', !p.aus, function (v) { if (v) delete p.aus; else p.aus = true; form.querySelector('.angebot').classList.toggle('aus', !v); geaendert(); },
      'Ausgeschaltet verschwindet es von der Website und aus der Anfrage, bleibt aber hier gespeichert. Praktisch für Saisonsorten.')]));
    function textFeld(key, titel, ph, hint, lang, frei) {
      var id = 'p_' + key, inp = lang ? el('textarea', { id: id, rows: 3, placeholder: ph || '' }) : el('input', { type: 'text', id: id, placeholder: ph || '' });
      inp.value = p[key] || '';
      inp.addEventListener('input', function () { if (inp.value === '' && frei) delete p[key]; else p[key] = inp.value; box.classList.remove('fehler'); geaendert(); });
      var box = el('div', { 'class': 'f', 'data-feld': key }, [el('label', { 'for': id, html: esc(titel) + (frei ? ' <em>(freiwillig)</em>' : '') }), inp, hint ? el('div', { 'class': 'h', text: hint }) : null]);
      return box;
    }
    function foto(key, titel, hint, frei) { return fotoFeld({ label: titel, hint: hint }, function () { return p[key]; }, function (v) { if (v) p[key] = v; else delete p[key]; geaendert(); }, frei); }
    var BAU = {
      name: function () { return textFeld('name', 'Name', kat.id === 'kekse' ? 'z. B. Vanillekipferl' : kat.id === 'klein' ? 'z. B. Cremeschnitten' : 'z. B. Himbeer-Pistazie'); },
      beiname: function () { return textFeld('beiname', 'Kleine Zeile über dem Namen', 'z. B. Winterwunder I', null, false, true); },
      text: function () { return textFeld('text', 'Beschreibung', 'Was steckt drin, was macht sie besonders?', 'Zwei, drei Sätze reichen. Ohne Anführungszeichen.', true); },
      allergene: function () { return allergenFeld('Allergene', function () { return p.allergene; }, function (v) { if (v) p.allergene = v; else delete p.allergene; geaendert(); }); },
      saison: function () { return schalter('Wintersorte', !!p.saison, function (v) { if (v) p.saison = true; else delete p.saison; geaendert(); }, 'Bekommt das Abzeichen „Winter“ und wird zusammen mit der Weihnachtsbäckerei ein- und ausgeblendet.'); },
      neu: function () { return schalter('Als „Neu“ markieren', !!p.neu, function (v) { p.neu = v; geaendert(); }, 'Ein kleines Abzeichen „Neu“ auf dem Foto.'); },
      foto: function () { return foto('foto', 'Foto', 'Am schönsten: quadratisch, heller Hintergrund, von schräg oben.', false); },
      fotoSchnitt: function () { return foto('fotoSchnitt', kat.id === 'dazu' ? 'Zweites Foto, zum Beispiel verpackt' : 'Foto angeschnitten', 'Erscheint, wenn man über das Foto fährt oder auf „' + (kat.id === 'dazu' ? 'Verpackt' : 'Anschnitt') + '“ tippt.', true); },
      preise: function () {
        if (!Array.isArray(p.preise)) p.preise = [];
        var sp = kat.id === 'dazu' ? [{ key: 'menge', titel: 'Menge', ph: 'z. B. 250 g' }, { key: 'preis', titel: 'Preis', art: 'preis' }]
          : [{ key: 'groesse', titel: 'Größe', ph: 'z. B. Klein' }, { key: 'zusatz', titel: 'Info (freiwillig)', ph: 'z. B. ∅ 12 cm, 3 Portionen' }, { key: 'preis', titel: 'Preis', art: 'preis' }];
        return el('div', { 'class': 'f', 'data-feld': 'preise' }, [el('span', { 'class': 'lbl', text: 'Größen und Preise' }), zeilenTabelle(p.preise, sp, geaendert, 'Weitere Größe'),
          el('div', { 'class': 'h', text: kat.id === 'klein' ? 'Gibt es nur eine Größe? Dann nur eine Zeile ausfüllen, zum Beispiel „Stück“.' : '' })]);
      },
      abPreis: function () { return textFeld('abPreis', 'Preis auf der Karte', std.ab, 'Leer lassen: dann steht automatisch „' + std.ab + '“ aus deiner Preistabelle.', false, true); },
      groessenText: function () { return textFeld('groessenText', 'Größen auf der Karte', std.gr, 'Leer lassen: dann steht „' + std.gr + '“.', false, true); },
      groessen: function () { return textFeld('groessen', 'Welche Größen kann man anfragen?', 'alle Größen', 'Leer lassen: alle Größen aus der Preistabelle. Nur einschränken, wenn nötig, z. B. „6 bis 20 Portionen“.', false, true); },
      fotoAlt: function () { return textFeld('fotoAlt', 'Bildbeschreibung für Google', (p.name || 'Name') + ' von Süßer Fink', 'Leer lassen: dann steht dort der Name.', false, true); },
      zweitesFoto: function () { return textFeld('zweitesFoto', 'Name des zweiten Fotos', 'verpackt', 'So heißt der Knopf zum Umschalten.', false, true); },
      sorten: function () { var f = schemaFeld('klein.sorten'); return f ? feldBauen(f, p, 'sorten', geaendert, 1, 'sorten') : null; },
      varianten: function () { var f = schemaFeld('klein.varianten'); return f ? feldBauen(f, p, 'varianten', geaendert, 1, 'varianten') : null; }
    };
    OHNE = [];
    kat.felder.forEach(function (k) { var x = BAU[k] && BAU[k](); if (x) form.appendChild(x); });
    var mehrIn = el('div', { 'class': 'grp-in' });
    kat.mehr.forEach(function (k) { var x = BAU[k] && BAU[k](); if (x) mehrIn.appendChild(x); });
    if (kat.id === 'klein') mehrIn.insertBefore(el('p', { 'class': 'h', text: 'Sorten: wie beim Gugelhupf, eine Auswahl unter dem Produkt. Sorten im Fenster: wie bei der Bruchschokolade, jede Sorte mit eigenem Foto und Preis.' }), mehrIn.children[1] || null);
    form.appendChild(el('details', { 'class': 'grp grp-technik' }, [el('summary', { html: 'Mehr Einstellungen <small>selten nötig</small>' }), mehrIn]));
    /* Reihenfolge */
    if (!istNeu && liste.length > 1) {
      form.appendChild(el('div', { 'class': 'f reihe' }, [el('span', { 'class': 'lbl', text: 'Position auf der Website' }),
        el('div', { 'class': 'reihe-btns' }, [
          el('button', { type: 'button', 'class': 'btn btn-sec btn-klein', text: '← Weiter nach vorne', disabled: pos === 0, onclick: function () { if (pos > 0) { pos--; geaendert(); posTxt.textContent = (pos + 1) + '. von ' + liste.length; } } }),
          el('button', { type: 'button', 'class': 'btn btn-sec btn-klein', text: 'Weiter nach hinten →', disabled: pos === liste.length - 1, onclick: function () { if (pos < liste.length - 1) { pos++; geaendert(); posTxt.textContent = (pos + 1) + '. von ' + liste.length; } } })
        ])]));
      var posTxt = el('div', { 'class': 'h', text: (pos + 1) + '. von ' + liste.length });
      form.appendChild(posTxt);
    }

    function vorschau() {
      var name = (kat.vorName || '') + (p.name || ''), bild = p.foto ? '<img src="' + esc(fotoBild(p.foto)) + '" alt="">' : '<span class="vk-leer"><img src="/assets/img/logo-suesser-fink.png" alt=""><span>Foto folgt</span></span>';
      var h = '<div class="vk' + (p.aus ? ' vk-aus' : '') + '"><div class="vk-bild">' + bild + (p.saison ? '<span class="vk-badge">Winter</span>' : p.neu ? '<span class="vk-badge">Neu</span>' : '') + '</div><div class="vk-body">';
      if (p.beiname) h += '<span class="vk-kicker">' + esc(p.beiname) + '</span>';
      h += '<h3>' + (esc(name) || '<span style="opacity:.35">Name</span>') + '</h3>';
      if (kat.id === 'torten' || kat.id === 'moussetoertchen') h += '<span class="vk-preis">' + esc(p.abPreis || std.ab) + '</span><span class="vk-gr">' + esc(p.groessenText || p.groessen || std.gr) + '</span>';
      if (p.text) h += '<p>' + esc(p.text) + '</p>';
      if (p.preise && p.preise.length) h += '<ul class="vk-pz">' + p.preise.filter(function (q) { return q.preis || q.groesse || q.menge; }).map(function (q) { return '<li><span>' + esc(q.groesse || q.menge || '') + (q.zusatz ? '<small>' + esc(q.zusatz) + '</small>' : '') + '</span><b>' + esc(q.preis || '') + '</b></li>'; }).join('') + '</ul>';
      if (p.allergene) h += '<span class="vk-al">Allergene ' + esc(p.allergene) + '</span>';
      if (kat.id === 'torten' || kat.id === 'moussetoertchen') h += '<span class="vk-cta">Anfragen +</span>';
      h += '</div></div>';
      if (p.aus) h += '<p class="info" style="margin-top:14px">Nicht im Angebot: Dieses Produkt ist auf der Website gerade nicht zu sehen.</p>';
      karte.innerHTML = h;
    }
    function zurueck() { produkte(kat.id); }
    function speichern() {
      if (!String(p.name || '').trim()) { var b = form.querySelector('[data-feld="name"]'); b.classList.add('fehler'); b.querySelector('input').focus(); toast('Bitte einen Namen eintragen.', true); return; }
      if (p.preise) p.preise = p.preise.filter(function (q) { return q.preis || q.groesse || q.menge || q.zusatz; });
      if (kat.id === 'klein' && !p.id) { var basis = slug(p.name), id = basis, n = 2; while (liste.some(function (x) { return x.id === id; })) id = basis + '-' + n++; p.id = id; }
      if (kat.id === 'klein' && p.neu === undefined) p.neu = false;
      var alt = liste.slice();
      if (istNeu) liste.push(p); else liste[index] = p;
      if (pos !== (istNeu ? liste.length - 1 : index)) { var x = liste.splice(istNeu ? liste.length - 1 : index, 1)[0]; liste.splice(pos, 0, x); }
      speichereDateien((istNeu ? 'Neues Produkt: ' : 'Produkt geändert: ') + p.name, [SORT], fotoDateien(p)).then(function () {
        toast('Gespeichert. In etwa einer Minute ist es auf der Website.'); produkte(kat.id);
      }).catch(function () { liste.length = 0; [].push.apply(liste, alt); });
    }
    function loeschen() {
      frage('„' + (p.name || 'Dieses Produkt') + '“ endgültig löschen? Tipp: Wenn es nur vorübergehend nicht angeboten wird, schalte lieber „Gerade im Angebot“ aus.', 'Endgültig löschen').then(function (ja) {
        if (!ja) return;
        var alt = liste.slice(); liste.splice(index, 1);
        speichereDateien('Produkt gelöscht: ' + (p.name || ''), [SORT]).then(function () { toast('Gelöscht.'); produkte(kat.id); }).catch(function () { liste.length = 0; [].push.apply(liste, alt); });
      });
    }
    main.appendChild(kopfLeiste(istNeu ? kat.neu : (p.name || 'Produkt'), zurueck, speichern, istNeu ? null : loeschen));
    main.appendChild(el('p', { 'class': 'ebar-sub', text: kat.titel + ': ' + kat.sub }));
    main.appendChild(el('div', { 'class': 'ed' }, [form, el('div', { 'class': 'prev' }, [el('div', { 'class': 'ptab', text: 'So sieht es auf der Website aus' }), el('div', { 'class': 'vk-buehne' }, [karte])])]));
    setzeDirty(false); if (istNeu) $('bSave').disabled = false;
    vorschau();
    if (istNeu) { var nf = form.querySelector('[data-feld="name"] input'); if (nf) nf.focus(); }
  }
  /* ---------- Preise: alles auf einer Seite ---------- */
  function preise() {
    laden(true, 'Preise werden geladen …');
    CACHE[SORT] = null; CACHE[ANF] = null; CACHE[SITE] = null;
    return Promise.all([holeDatei(SORT), holeDatei(ANF), holeDatei(SITE)]).then(function () {
      laden(false);
      var s = CACHE[SORT].daten, a = CACHE[ANF].daten, main = $('main'); main.innerHTML = '';
      var geaendert = { s: false, a: false, k: false };
      function aS() { geaendert.s = true; setzeDirty(true); }
      function aA() { geaendert.a = true; setzeDirty(true); }
      function block(titel, sub, kids) { return el('section', { 'class': 'card pblock' }, [el('h2', { text: titel }), sub ? el('p', { 'class': 'h', text: sub }) : null].concat(kids)); }
      function hinweisFeld(obj, key, titel, art) { var f = { name: key, label: titel, widget: 'text' }; return feldBauen(f, obj, key, art, 1, key); }
      var inhalt = el('div', { 'class': 'pspalten' });
      /* Torten und Moussetörtchen */
      inhalt.appendChild(block('Torten', 'Gilt für alle Torten. Der kleinste Preis erscheint automatisch als „ab …“ auf den Torten-Karten.', [
        zeilenTabelle(s.tortenPreise = s.tortenPreise || [], [{ key: 'groesse', titel: 'Größe', art: 'portionen' }, { key: 'preis', titel: 'Preis', art: 'preis' }], aS, 'Weitere Größe'),
        hinweisFeld(s, 'tortenHinweis', 'Satz unter der Tabelle', aS)]));
      inhalt.appendChild(block('Moussetörtchen', 'Gilt für alle Moussetörtchen.', [
        zeilenTabelle(s.moussePreise = s.moussePreise || [], [{ key: 'groesse', titel: 'Größe', art: 'portionen' }, { key: 'preis', titel: 'Preis', art: 'preis' }], aS, 'Weitere Größe'),
        hinweisFeld(s, 'mousseHinweis', 'Satz unter der Tabelle', aS)]));
      /* Kleines */
      var kl = [];
      (s.klein || []).forEach(function (p) {
        kl.push(el('h3', { text: p.name + (p.aus ? ' (nicht im Angebot)' : '') }));
        if (p.varianten && p.varianten.length) kl.push(zeilenTabelle(p.varianten, [{ key: 'name', titel: 'Sorte' }, { key: 'preis', titel: 'Preis', art: 'preis' }], aS, 'Weitere Sorte'));
        kl.push(zeilenTabelle(p.preise = p.preise || [], [{ key: 'groesse', titel: 'Größe' }, { key: 'zusatz', titel: 'Info' }, { key: 'preis', titel: 'Preis', art: 'preis' }], aS, 'Weitere Größe'));
      });
      inhalt.appendChild(block('Kleines', 'Gugelhupf, Linzertorte, Schokolade und alles andere. Neue Produkte legst du bei „Produkte“ an.', kl));
      /* Weihnachten */
      var w = s.weihnachten || {}, wk = [];
      (w.packungen || []).forEach(function (pk) { wk.push(el('h3', { text: 'Kekse ' + (pk.kurz === 'Keksdose' ? 'in der Keksdose' : 'im ' + (pk.kurz || pk.titel)) })); wk.push(zeilenTabelle(pk.preise = pk.preise || [], [{ key: 'menge', titel: 'Menge', ph: 'z. B. 300 g' }, { key: 'preis', titel: 'Preis', art: 'preis' }], aS, 'Weitere Größe')); });
      (w.dazu || []).forEach(function (x) { wk.push(el('h3', { text: x.name })); wk.push(zeilenTabelle(x.preise = x.preise || [], [{ key: 'menge', titel: 'Menge' }, { key: 'preis', titel: 'Preis', art: 'preis' }], aS, 'Weitere Größe')); });
      inhalt.appendChild(block('Weihnachtsbäckerei', w.an ? 'Ist gerade auf der Website zu sehen.' : 'Ist gerade ausgeblendet. Du kannst die Preise trotzdem schon vorbereiten.', wk));
      /* Wunschtorten: eine Quelle für Website und Anfrage */
      var wu = [];
      wu.push(el('h3', { text: 'Grundformen' }));
      wu.push(el('p', { 'class': 'h', text: 'Gilt für beides: die Preise auf der Sortiment-Seite und den ungefähren Preis, den die Anfrage ausrechnet. Der Preis pro Portion der ersten Zeile steht überall als „Wunschtorten ab …“.' }));
      wu.push(zeilenTabelle(a.wunschStile = a.wunschStile || [], [{ key: 'titel', titel: 'Grundform' }, { key: 'abPreis', titel: 'Mindestpreis', art: 'zahl' }, { key: 'proPortion', titel: 'pro Portion', art: 'zahl' }], aA, 'Weitere Grundform'));
      wu.push(el('h3', { text: 'Dekor: so steht es auf der Website' }));
      (s.wunschExtras || []).forEach(function (b) { if (/fotodruck/i.test(b.titel)) return; wu.push(feldBauen({ name: 'preis', label: b.titel, widget: 'string' }, b, 'preis', aS, 1)); });
      wu.push(el('h3', { text: 'Dekor: zum Ankreuzen in der Anfrage' }));
      wu.push(el('p', { 'class': 'h', text: 'Damit rechnet die Anfrage den ungefähren Preis. Bitte gleich halten mit der Liste darüber.' }));
      var dekorOhneDruck = (a.wunschDekor = a.wunschDekor || []);
      wu.push(zeilenTabelle(dekorOhneDruck, [{ key: 'titel', titel: 'Dekor' }, { key: 'preis', titel: 'ab Preis', art: 'zahl' }], aA, 'Weiteres Dekor'));
      if (s.druck) wu.push(el('h3', { text: 'Essbarer Fotodruck' }), feldBauen({ name: 'preis', label: 'Preis pro A4-Druck', widget: 'string', hint: 'Gilt überall: im Fotodruck-Abschnitt, in der Dekor-Liste und in der Anfrage.' }, s.druck, 'preis', function () { aS(); aA(); }, 1));
      inhalt.appendChild(block('Wunschtorten', null, wu));
      /* Lieferung */
      var site = CACHE[SITE].daten;
      inhalt.appendChild(block('Lieferung', 'Erscheint bei „Gut zu wissen“, in den häufigen Fragen und auf der Startseite.', [
        feldBauen({ name: 'lieferzonen', label: 'Lieferpreise', widget: 'string', hint: 'z. B. bis 5 km € 10, bis 10 km € 20, bis 15 km € 25' }, site, 'lieferzonen', function () { geaendert.k = true; setzeDirty(true); }, 1)]));
      function speichern() {
        /* Fotodruck: ein Preis für alle drei Stellen */
        if (s.druck && s.druck.preis) {
          (s.wunschExtras || []).forEach(function (b) { if (/fotodruck/i.test(b.titel) && b.preis !== s.druck.preis) { b.preis = s.druck.preis; geaendert.s = true; } });
          var zd = preisZahl(s.druck.preis); (a.wunschDekor || []).forEach(function (d) { if (/fotodruck|lebensmitteldruck/i.test(d.titel) && zd != null && d.preis !== zd) { d.preis = zd; geaendert.a = true; } });
        }
        var pf = []; if (geaendert.s) pf.push(SORT); if (geaendert.a) pf.push(ANF); if (geaendert.k) pf.push(SITE);
        if (!pf.length) return;
        speichereDateien('Preise geändert (Redaktion)', pf).then(function () { geaendert.s = geaendert.a = geaendert.k = false; toast('Gespeichert. In etwa einer Minute stehen die neuen Preise auf der Website.'); }).catch(function () { });
      }
      main.appendChild(kopfLeiste('Preise', null, speichern));
      main.appendChild(el('p', { 'class': 'ebar-sub', text: 'Alle Preise auf einer Seite. Erst alles ändern, dann einmal oben auf „Speichern“.' }));
      main.appendChild(el('div', { 'class': 'info info-gruen' }, [el('b', { text: 'Du musst Preise nur hier ändern. ' }), document.createTextNode('Die Website setzt sie automatisch überall ein: auf den Produktkarten, in der Anfrage, in den häufigen Fragen, auf der Startseite und in den Angaben für Google.')]));
      main.appendChild(inhalt);
      setzeDirty(false);
    });
  }

  /* ---------- Galerie: Fotoraster ---------- */
  function galerie(filter) {
    laden(true, 'Galerie wird geladen …');
    CACHE[START] = null;
    return Promise.all([holeDatei(GAL), holeDatei(START)]).then(function (r) {
      laden(false);
      var d = r[0], startD = CACHE[START].daten, startGeaendert = false;
      startD.galerieAuswahl = startD.galerieAuswahl || [];
      function aufStart(b) { return startD.galerieAuswahl.some(function (x) { return x && b.datei.indexOf(x) > -1; }); }
      function setzeStart(b, an) {
        startD.galerieAuswahl = startD.galerieAuswahl.filter(function (x) { return !(x && b.datei.indexOf(x) > -1); });
        if (an) startD.galerieAuswahl.push(b.datei);
        startGeaendert = true; setzeDirty(true);
      }
      var g = d.daten, bilder = g.bilder = g.bilder || [], kats = g.kategorien || [], main = $('main'); main.innerHTML = '';
      var aktiv = filter || 'alle', neuKat = kats[0] ? kats[0].id : '';
      function katName(id) { var k = kats.filter(function (x) { return x.id === id; })[0]; return k ? (k.kurz || k.titel) : id; }
      var chips = el('div', { 'class': 'chips gfilter' }), raster = el('div', { 'class': 'graster' });
      function zeichnen() {
        chips.innerHTML = '';
        [{ id: 'alle', titel: 'Alle' }].concat(kats).forEach(function (k) {
          var n = k.id === 'alle' ? bilder.length : bilder.filter(function (b) { return b.kat === k.id; }).length;
          chips.appendChild(el('button', { type: 'button', 'class': 'chip' + (aktiv === k.id ? ' on' : ''), html: esc(k.kurz || k.titel) + ' <small>' + n + '</small>', onclick: function () { aktiv = k.id; zeichnen(); } }));
        });
        raster.innerHTML = '';
        bilder.forEach(function (b, i) {
          if (aktiv !== 'alle' && b.kat !== aktiv) return;
          raster.appendChild(el('button', { 'class': 'gb', onclick: function () { fotoBearbeiten(i); } }, [el('img', { src: fotoBild(b.datei), alt: b.alt || '', loading: 'lazy', onerror: function () { this.style.visibility = 'hidden'; } }), FOTOS[b.datei] ? el('span', { 'class': 'gb-neu', text: 'Neu, noch nicht gespeichert' }) : (aktiv === 'alle' ? el('span', { text: katName(b.kat) }) : null), aufStart(b) ? el('i', { 'class': 'gb-stern', title: 'Auf der Startseite', text: '★' }) : null]));
        });
      }
      /* mehrere Fotos auf einmal */
      var multi = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
      var katWahl = el('select', { 'class': 'sel' }); kats.forEach(function (k) { var o = el('option', { value: k.id, text: k.titel }); katWahl.appendChild(o); });
      multi.addEventListener('change', function () {
        var dateien = [].slice.call(multi.files); multi.value = ''; if (!dateien.length) return;
        laden(true, dateien.length === 1 ? 'Foto wird vorbereitet …' : dateien.length + ' Fotos werden vorbereitet …');
        var neu = [];
        dateien.reduce(function (pr, f) { return pr.then(function () { return fotoVorbereiten(f).then(function (pfad) { neu.push({ datei: pfad, kat: katWahl.value, alt: '', anlass: '' }); }, function () { }); }); }, Promise.resolve()).then(function () {
          laden(false);
          if (!neu.length) { toast('Diese Dateien sind keine Fotos, die ich lesen kann.', true); return; }
          [].unshift.apply(bilder, neu); aktiv = katWahl.value; setzeDirty(true); zeichnen();
          toast(neu.length === 1 ? 'Foto ist dazugekommen. Jetzt noch speichern.' : neu.length + ' Fotos sind dazugekommen. Jetzt noch speichern.');
        });
      });
      var upload = el('div', { 'class': 'card gupload' }, [el('h3', { text: 'Neue Fotos hinzufügen' }), el('div', { 'class': 'gup-zeile' }, [el('label', { text: 'Kategorie' }), katWahl,
        el('button', { 'class': 'btn btn-acc', text: 'Fotos auswählen', onclick: function () { multi.click(); } }), multi]), el('p', { 'class': 'h', text: 'Du kannst mehrere Fotos auf einmal auswählen. Neue Fotos erscheinen ganz vorne.' })]);
      function fotoBearbeiten(i) {
        var b = bilder[i], box = el('div', { 'class': 'modal' }), sel = el('select', { 'class': 'sel' });
        kats.forEach(function (k) { var o = el('option', { value: k.id, text: k.titel }); if (k.id === b.kat) o.selected = true; sel.appendChild(o); });
        var alt = el('input', { type: 'text', placeholder: 'z. B. Hochzeitstorte mit weißen Rosen' }); alt.value = b.alt || '';
        function zu() { box.remove(); zeichnen(); }
        box.appendChild(el('div', { 'class': 'modal-box gmodal' }, [
          el('img', { src: fotoBild(b.datei), alt: '' }),
          el('div', { 'class': 'f' }, [el('span', { 'class': 'lbl', text: 'Kategorie' }), sel]),
          el('div', { 'class': 'f' }, [el('span', { 'class': 'lbl', text: 'Was ist zu sehen? (freiwillig)' }), alt, el('div', { 'class': 'h', text: 'Hilft Google und Menschen, die nicht sehen können.' })]),
          schalter('Auch auf der Startseite zeigen', aufStart(b), function (v) { setzeStart(b, v); }, 'Die Startseite zeigt eine kleine Auswahl deiner Galerie. Ausgewählte Fotos haben hier einen Stern ★. Gerade ausgewählt: ' + startD.galerieAuswahl.length + '.'),
          el('div', { 'class': 'modal-btns gm-btns' }, [
            el('button', { 'class': 'btn btn-red', text: 'Foto entfernen', onclick: function () { frage('Dieses Foto aus der Galerie entfernen?', 'Entfernen').then(function (ja) { if (ja) { if (aufStart(b)) setzeStart(b, false); bilder.splice(i, 1); setzeDirty(true); zu(); } }); } }),
            i > 0 ? el('button', { 'class': 'btn btn-sec', text: 'Ganz nach vorne', onclick: function () { bilder.unshift(bilder.splice(i, 1)[0]); setzeDirty(true); zu(); } }) : null,
            el('button', { 'class': 'btn btn-acc', text: 'Fertig', onclick: function () { if (sel.value !== b.kat || alt.value !== (b.alt || '')) { b.kat = sel.value; b.alt = alt.value; setzeDirty(true); } zu(); } })
          ])
        ]));
        box.addEventListener('click', function (e) { if (e.target === box) zu(); });
        document.body.appendChild(box);
      }
      function speichern() {
        speichereDateien('Galerie geändert (Redaktion)', startGeaendert ? [GAL, START] : [GAL], fotoDateien(g)).then(function () { startGeaendert = false; toast('Gespeichert. In etwa einer Minute ist die Galerie aktuell.'); }).catch(function () { CACHE[GAL] = null; });
      }
      main.appendChild(kopfLeiste('Galerie', null, speichern));
      main.appendChild(el('p', { 'class': 'ebar-sub', text: 'Tipp auf ein Foto, um die Kategorie zu ändern oder es zu entfernen. Erst alles ändern, dann einmal speichern.' }));
      main.appendChild(upload); main.appendChild(chips); main.appendChild(raster);
      zeichnen(); setzeDirty(false);
    });
  }

  /* ---------- Start ---------- */
  function start() {
    NUR_BEST = false; document.body.classList.remove('nur-best');
    $('vLogin').classList.add('hidden');
    laden(true, 'Anmeldung wird geprüft …');
    Promise.all([gh('/user'), gh('/repos/' + REPO), SCHEMA ? SCHEMA : fetch('schema.json?v=' + Date.now()).then(function (r) { return r.json(); })]).then(function (r) {
      USER = r[0]; SCHEMA = r[2];
      if (!r[1].permissions || !r[1].permissions.push) { zeigLogin('Dein GitHub-Konto „' + USER.login + '“ darf hier noch nichts ändern. Bitte Michael Bescheid geben, er schaltet dich frei.'); return; }
      $('vApp').classList.remove('hidden');
      var av = $('av'); av.title = USER.name || USER.login;
      av.innerHTML = '<img src="/icon-192.png" alt="">'; // immer der Süßer-Fink-Vogel statt GitHub-Profilbild
      seitenleiste();
      if (window.SFAnfragen) window.SFAnfragen.zaehler();
      var ziel = location.hash.slice(1); if (!navNach(ziel).id) ziel = 'zentrale';
      if (/[?&]anfrage=/.test(location.search)) ziel = 'anfragen'; else if (/[?&]nachricht=/.test(location.search)) ziel = 'nachrichten';
      gehe(ziel);
    }).catch(function (e) {
      if (e.message === 'abgemeldet') return;
      console.error(e);
      if (e.status === 404) zeigLogin('Dein GitHub-Konto hat noch keinen Zugang zur Website. Bitte Michael Bescheid geben.');
      else zeigLogin('Verbindung hat nicht geklappt. Bitte prüfe das Internet und lade die Seite neu.');
    });
  }
  /* Handy/Tablet: nur mit Zugangsschlüssel, ohne GitHub. Zeigt nur den Bereich Bestellungen. */
  function startOhneGithub() {
    NUR_BEST = true; document.body.classList.add('nur-best');
    $('vLogin').classList.add('hidden');
    laden(true, 'Nest wird vorbereitet …');
    (SCHEMA ? Promise.resolve(SCHEMA) : fetch('schema.json?v=' + Date.now()).then(function (r) { return r.json(); })).then(function (sc) {
      SCHEMA = sc;
      $('vApp').classList.remove('hidden');
      $('av').innerHTML = '<img src="/icon-192.png" alt="">';
      $('bLogout').textContent = 'Gerät abmelden';
      seitenleiste();
      if (window.SFAnfragen) window.SFAnfragen.zaehler();
      var ziel = location.hash.slice(1); if (!navNach(ziel).id) ziel = 'zentrale';
      if (/[?&]anfrage=/.test(location.search)) ziel = 'anfragen'; else if (/[?&]nachricht=/.test(location.search)) ziel = 'nachrichten';
      gehe(ziel);
    }).catch(function (e) { console.error(e); zeigLogin('Verbindung hat nicht geklappt. Bitte prüfe das Internet und lade die Seite neu.'); });
  }
  function geraetAbmelden() {
    frage('Dieses Gerät vom Nest abmelden? Danach braucht es wieder einen Code vom Laptop.', 'Abmelden', 'Abbrechen').then(function (ja) {
      if (!ja) return;
      try { localStorage.removeItem('sf-zentrale-key'); localStorage.removeItem(TOKEN_KEY); } catch (x) { }
      location.reload();
    });
  }
  window.addEventListener('hashchange', function () {
    var z = location.hash.slice(1); if (!SCHEMA || !navNach(z).id || z === AKTIV) return;
    wechselErlaubt().then(function (ok) { if (ok) gehe(z); else try { history.replaceState(null, '', '#' + AKTIV); } catch (x) { } });
  });
  $('brand').addEventListener('click', function (e) { e.preventDefault(); if (SCHEMA) window.SFGehe('zentrale'); });
  $('bLogin').addEventListener('click', anmelden);
  $('bLogout').addEventListener('click', function () { if (NUR_BEST) { geraetAbmelden(); return; } wechselErlaubt().then(function (ok) { if (ok) { DIRTY = false; abmelden(); } }); });
  /* „Mit Code verbinden“ auf der Anmeldeseite (Handy/Tablet) */
  var bCode = $('bCode');
  if (bCode && window.SFGeraet) bCode.addEventListener('click', function () {
    bCode.classList.add('hidden');
    window.SFGeraet.feld($('codeFeld'), function () { startOhneGithub(); });
  });
  function weiter() {
    try { TOKEN = localStorage.getItem(TOKEN_KEY); } catch (x) { }
    if (TOKEN) start();
    else if (window.SFGeraet && window.SFGeraet.hatSchluessel()) startOhneGithub();
    else zeigLogin();
  }
  var ausQr = window.SFGeraet && window.SFGeraet.ausAdresse();
  if (ausQr) { laden(true, 'Gerät wird verbunden …'); ausQr.then(function () { toast('Verbunden ✓ Dieses Gerät ist jetzt eingerichtet.'); weiter(); }, function (e) { weiter(); setTimeout(function () { toast(e.message, true); }, 400); }); }
  else weiter();
})();
