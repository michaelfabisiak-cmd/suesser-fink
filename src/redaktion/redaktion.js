/* Süßer Fink · Redaktion
   Eigenes Redaktions-Portal für Anjuta. Liest und schreibt die Inhaltsdateien im GitHub-Repo.
   Anmeldung über den GitHub-OAuth-Dienst von Netlify (derselbe wie beim Sveltia-Portal unter /admin).
   Jedes Speichern ist genau EIN Commit, auch mit Fotos, damit Netlify nur einmal neu baut.
   Welche Felder es gibt, steht in schema.json (wird von tools/gencfg.py aus src/admin/config.yml erzeugt). */
(function () {
  'use strict';
  var REPO = 'michaelfabisiak-cmd/suesser-fink', BRANCH = 'main', API = 'https://api.github.com';
  var TOKEN_KEY = 'sf-redaktion-token';
  var SCHEMA = null, TOKEN = null, USER = null;
  var M = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  var WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

  /* Bereiche in der Seitenleiste. Reihenfolge: was Anjuta oft braucht, zuerst. */
  var BEREICHE = [
    { gruppe: 'Häufig' },
    { id: 'aktuelles', icon: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5' },
    { id: 'termine', icon: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4' },
    { gruppe: 'Website' },
    { id: 'startseite', icon: 'M4 11l8-7 8 7v9H4z', seite: '/' },
    { id: 'sortiment', icon: 'M4 18c0-3 3.6-5 8-5s8 2 8 5M4 18h16M12 13V9M10 9h4', seite: '/sortiment/' },
    { id: 'galerie', icon: 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9h.01', seite: '/galerie/' },
    { id: 'ueberMich', icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-6 8-6s8 2 8 6', seite: '/ueber-mich/' },
    { id: 'bewertungen', icon: 'M5 5h14v10H9l-4 4zM9 9h6M9 12h4', seite: '/' },
    { id: 'anfrage', icon: 'M7 4h10v16H7zM10 8h4M10 12h4M10 16h2', seite: '/anfrage/' },
    { id: 'kontaktseite', icon: 'M4 6h16v12H4zM4 7l8 6 8-6', seite: '/kontakt/' },
    { id: 'kontakt', icon: 'M6 4h4l2 5-2.5 1.5a11 11 0 005 5L16 13l5 2v4a2 2 0 01-2 2A17 17 0 013 6a2 2 0 012-2', seite: '/impressum/' }
  ];
  BEREICHE.forEach(function (b) { if (b.id === 'termine') b.seite = '/aktuelles/'; });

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
    BEREICHE.forEach(function (b) {
      if (b.gruppe) { s.appendChild(el('h6', { text: b.gruppe })); return; }
      var c = SCHEMA[b.id]; if (!c) return;
      s.appendChild(el('button', {
        'data-id': b.id, html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + b.icon + '"/></svg>' + esc(c.label),
        onclick: function () { wechselErlaubt().then(function (ok) { if (ok) gehe(b.id); }); }
      }));
    });
  }
  function gehe(id, nachher) {
    AKTIV = id; FOTOS = {}; setzeDirty(false);
    [].forEach.call($('side').querySelectorAll('button'), function (x) { x.classList.toggle('on', x.dataset.id === id); });
    try { history.replaceState(null, '', '#' + id); } catch (x) { }
    window.scrollTo(0, 0);
    (id === 'aktuelles' ? blogListe() : dateiEditor(id)).then(nachher || function () { }).catch(function (e) { laden(false); if (e.message !== 'abgemeldet') { console.error(e); toast('Laden hat nicht geklappt. Bitte die Seite neu laden.', true); } });
  }

  /* ---------- Blog: Liste ---------- */
  var BLOG = [];
  function blogLaden() {
    return gh('/repos/' + REPO + '/contents/src/aktuelles?ref=' + BRANCH).then(function (l) {
      var md = l.filter(function (f) { return /\.md$/.test(f.name); });
      return Promise.all(md.map(function (f) { return dateiLesen(f.path).then(function (d) { var x = fmLesen(d.text); return { pfad: f.path, sha: d.sha, daten: x.daten, body: x.body }; }); }));
    }).then(function (l) { BLOG = l.sort(function (a, b) { return String(a.daten.datum) < String(b.daten.datum) ? 1 : -1; }); });
  }
  function blogListe() {
    laden(true, 'Beiträge werden geladen …');
    return blogLaden().then(function () {
      laden(false);
      var c = SCHEMA.aktuelles, main = $('main'); main.innerHTML = '';
      var liste = el('div', { 'class': 'list' });
      if (!BLOG.length) liste.appendChild(el('div', { 'class': 'leerliste', text: 'Noch keine Beiträge.' }));
      BLOG.forEach(function (p) {
        liste.appendChild(el('button', { 'class': 'row', onclick: function () { blogEditor(p); } }, [
          p.daten.bild ? el('img', { 'class': 'th', src: p.daten.bild, alt: '', onerror: function () { this.style.visibility = 'hidden'; } }) : el('span', { 'class': 'th' }),
          el('div', {}, [el('div', { 'class': 't', html: esc(p.daten.titel || 'Ohne Überschrift') + (p.daten.entwurf ? '<span class="badge">Entwurf</span>' : '') }), el('div', { 'class': 'm', text: dat(p.daten.datum) })])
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
    return BLOG.filter(function (p) { return !p.daten.entwurf; }).slice(0, 2).map(function (p) {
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
        (d.entwurf ? '<p class="info" style="margin-top:20px">Entwurf: Dieser Beitrag ist auf der Website noch nicht zu sehen.</p>' : '');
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
  function feldBauen(f, obj, key, aendern, tiefe) {
    var w = f.widget || 'string', wert = obj[key], id = 'f' + Math.random().toString(36).slice(2, 9);
    var hint = f.hint ? el('div', { 'class': 'h', text: f.hint }) : null;
    var label = esc(f.label || f.name);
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
      (f.fields || []).forEach(function (x) { inO.appendChild(feldBauen(x, wert, x.name, aendernO, tiefe + 1)); });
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
    return el('div', { 'class': 'f' }, [el('label', { 'for': id, html: label }), inp, hint]);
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
        if (f.fields) f.fields.forEach(function (x) { body.appendChild(feldBauen(x, v, x.name, function () { aendern(); titel.textContent = zusammenfassung(f, v, i); }, tiefe + 1)); });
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

  function dateiEditor(id) {
    var c = SCHEMA[id], datei = c.files[0], pfad = datei.file, b = BEREICHE.filter(function (x) { return x.id === id; })[0] || {};
    laden(true, c.label + ' wird geladen …');
    return dateiLesen(pfad).then(function (d) {
      laden(false);
      var daten = JSON.parse(d.text), sha = d.sha, main = $('main'); main.innerHTML = '';
      var form = el('div', { 'class': 'form' });
      function aendern() { setzeDirty(true); }
      datei.fields.forEach(function (f) { form.appendChild(feldBauen(f, daten, f.name, aendern, 0)); });
      function speichern() {
        laden(true, 'Wird gespeichert …');
        var erw = {}; erw[pfad] = sha;
        var dateien = [{ pfad: pfad, text: JSON.stringify(daten, null, 2) + '\n' }].concat(fotoDateien(daten));
        commit(c.label + ' geändert (Redaktion)', dateien, erw).then(function (neu) {
          sha = neu[pfad]; laden(false); setzeDirty(false); FOTOS = {};
          toast('Gespeichert. In etwa einer Minute ist es auf der Website.');
          var fr = main.querySelector('iframe'); if (fr) setTimeout(function () { try { fr.contentWindow.location.reload(); } catch (x) { } }, 60000);
        }).catch(speicherFehler);
      }
      main.appendChild(el('div', { 'class': 'ebar' }, [
        el('div', { 'class': 'l' }, [el('h1', { text: c.label })]),
        el('div', { 'class': 'r' }, [el('span', { 'class': 'status', id: 'status' }), el('button', { 'class': 'btn btn-acc', id: 'bSave', text: 'Speichern', onclick: speichern })])
      ]));
      if (c.description) main.appendChild(el('p', { 'class': 'ebar-sub', text: c.description }));
      var prev = b.seite ? el('div', { 'class': 'prev iframe' }, [el('div', { 'class': 'ptab', html: '<span>So sieht die Seite gerade aus</span><a href="' + b.seite + '" target="_blank" rel="noopener">In neuem Fenster ↗</a>' }),
        el('iframe', { src: b.seite, title: 'Vorschau ' + c.label, loading: 'lazy' })]) : null;
      main.appendChild(el('div', { 'class': 'ed einzeln' }, [form, prev]));
      setzeDirty(false);
    });
  }

  /* ---------- Start ---------- */
  function start() {
    $('vLogin').classList.add('hidden');
    laden(true, 'Anmeldung wird geprüft …');
    Promise.all([gh('/user'), gh('/repos/' + REPO), SCHEMA ? SCHEMA : fetch('schema.json?v=' + Date.now()).then(function (r) { return r.json(); })]).then(function (r) {
      USER = r[0]; SCHEMA = r[2];
      if (!r[1].permissions || !r[1].permissions.push) { zeigLogin('Dein GitHub-Konto „' + USER.login + '“ darf hier noch nichts ändern. Bitte Michael Bescheid geben, er schaltet dich frei.'); return; }
      $('vApp').classList.remove('hidden');
      var av = $('av'); av.title = USER.name || USER.login;
      if (USER.avatar_url) av.innerHTML = '<img src="' + esc(USER.avatar_url) + '" alt="">'; else av.textContent = (USER.name || USER.login || 'A')[0].toUpperCase();
      seitenleiste();
      var ziel = location.hash.slice(1); if (!SCHEMA[ziel]) ziel = 'aktuelles';
      gehe(ziel);
    }).catch(function (e) {
      if (e.message === 'abgemeldet') return;
      console.error(e);
      if (e.status === 404) zeigLogin('Dein GitHub-Konto hat noch keinen Zugang zur Website. Bitte Michael Bescheid geben.');
      else zeigLogin('Verbindung hat nicht geklappt. Bitte prüfe das Internet und lade die Seite neu.');
    });
  }
  window.addEventListener('hashchange', function () {
    var z = location.hash.slice(1); if (!SCHEMA || !SCHEMA[z] || z === AKTIV) return;
    wechselErlaubt().then(function (ok) { if (ok) gehe(z); else try { history.replaceState(null, '', '#' + AKTIV); } catch (x) { } });
  });
  $('bLogin').addEventListener('click', anmelden);
  $('bLogout').addEventListener('click', function () { wechselErlaubt().then(function (ok) { if (ok) { DIRTY = false; abmelden(); } }); });
  try { TOKEN = localStorage.getItem(TOKEN_KEY); } catch (x) { }
  if (TOKEN) start(); else zeigLogin();
})();
