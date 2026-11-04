/* Süßer Fink · Anfragekorb
   Gemeinsamer Speicher für alles, was jemand anfragen möchte (Torten, Kekse, Kleines).
   Gilt auf allen Seiten: Zähler im Menü, Keksdose und Schokoladen-Fenster im Sortiment,
   Foto-Wechsel ganze Torte / Anschnitt. Die Anfrage-Strecke (anfrage.js) nutzt denselben Speicher.
   Gespeichert wird nur die Auswahl (keine Namen, keine Kontaktdaten), im Browser der Besucherin. */
(function () {
  'use strict';
  if (window.SFKorb) return; /* schon geladen (Anfrage-Seite lädt korb.js vorab) */
  var KEY = 'sf-korb-v1', TAGE = 21;
  var mem = { items: [], t: Date.now() };
  var hoerer = [];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function eur(n) { if (n == null) return ''; var r = Math.round(n * 100) / 100; return '€ ' + (r % 1 === 0 ? r.toLocaleString('de-AT') + ',-' : r.toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })); }
  function num(s) { var m = String(s).replace(/\./g, '').match(/(\d+)(?:,(\d+))?/); return m ? parseFloat(m[1] + '.' + (m[2] && m[2] !== '-' ? m[2] : '0')) : 0; }
  function uid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function lesen() {
    try {
      var x = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (x && x.items) { if (Date.now() - (x.t || 0) > TAGE * 864e5) x = { items: [], t: Date.now() }; mem = x; }
    } catch (e) { }
    return mem;
  }
  function schreiben() {
    mem.t = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { }
    hoerer.forEach(function (f) { try { f(mem.items); } catch (e) { } });
    zaehler();
  }
  lesen();

  /* Gleiche einfache Artikel zusammenfassen (z. B. zweimal Goldkarton 300 g) */
  function gleich(a, b) { return a.art === 'artikel' && b.art === 'artikel' && a.data && b.data && a.data.name === b.data.name && (a.data.sorte || '') === (b.data.sorte || ''); }

  var K = {
    items: function () { return lesen().items.slice(); },
    anzahl: function () { return lesen().items.length; },
    add: function (it) {
      lesen(); it.id = it.id || uid();
      for (var i = 0; i < mem.items.length; i++) {
        if (gleich(mem.items[i], it)) { var x = mem.items[i]; x.data.menge += it.data.menge; K.artikelText(x); schreiben(); return x.id; }
      }
      if (typeof it.pos === 'number' && it.pos >= 0 && it.pos <= mem.items.length) { var p = it.pos; delete it.pos; mem.items.splice(p, 0, it); }
      else mem.items.push(it);
      schreiben(); return it.id;
    },
    remove: function (id) { lesen(); mem.items = mem.items.filter(function (x) { return x.id !== id; }); schreiben(); },
    get: function (id) { lesen(); for (var i = 0; i < mem.items.length; i++) if (mem.items[i].id === id) return mem.items[i]; return null; },
    index: function (id) { lesen(); for (var i = 0; i < mem.items.length; i++) if (mem.items[i].id === id) return i; return -1; },
    setMenge: function (id, n) { var x = K.get(id); if (!x || x.art !== 'artikel') return; if (n < 1) return K.remove(id); x.data.menge = n; K.artikelText(x); schreiben(); },
    leeren: function () { mem = { items: [], t: Date.now() }; schreiben(); },
    onChange: function (f) { hoerer.push(f); },
    /* Ein einfacher Artikel mit Stückpreis */
    artikel: function (name, preis, menge, extra) {
      var it = { art: 'artikel', data: { name: name, preis: preis, menge: menge || 1, sorte: extra && extra.sorte || '' }, vorlauf: (extra && extra.vorlauf) || 4, gruppe: extra && extra.gruppe || '' };
      return K.artikelText(it);
    },
    artikelText: function (it) {
      var d = it.data;
      it.titel = d.menge + ' × ' + d.name + (d.sorte ? ' (' + d.sorte + ')' : '');
      it.preis = d.preis * d.menge; it.ab = false; it.zeilen = [];
      return it;
    },
    summe: function (items) {
      var s = 0, offen = 0, ab = false;
      (items || K.items()).forEach(function (x) { if (x.preis == null) offen++; else { s += x.preis; if (x.ab) ab = true; } });
      return { summe: s, offen: offen, ab: ab };
    },
    eur: eur, esc: esc, num: num
  };
  window.SFKorb = K;

  /* ---------- Zähler im Menü ---------- */
  function zaehler() {
    var el = document.querySelector('#navKorb .korb-zahl'); if (!el) return;
    var n = mem.items.length;
    el.hidden = !n; el.textContent = n;
    var t = document.querySelector('#navKorb .nav-cta-t'); if (t) t.textContent = n ? 'Deine Anfrage' : 'Anfrage';
  }

  /* ---------- Kurze Rückmeldung ---------- */
  var toastEl, toastT;
  function toast(text) {
    if (!toastEl) {
      toastEl = document.createElement('div'); toastEl.className = 'korb-toast'; toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.innerHTML = '<span class="korb-toast-ok" aria-hidden="true">✓</span><span>' + esc(text) + '</span><a href="/anfrage/" class="korb-toast-a">Zur Anfrage &rarr;</a>';
    toastEl.classList.add('on'); clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 4200);
  }
  K.toast = toast;

  /* ---------- Foto-Wechsel: ganze Torte / Anschnitt ----------
     Maus: beim Drüberfahren. Touch: Antippen des kleinen Knopfs wechselt. */
  function fotoWechsel(root) {
    (root || document).querySelectorAll('.swap').forEach(function (sw) {
      if (sw.dataset.ok) return; sw.dataset.ok = '1';
      var b = sw.querySelector('.swap-btn');
      if (b) b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        var an = sw.classList.toggle('zeigt');
        b.setAttribute('aria-pressed', an ? 'true' : 'false');
        b.querySelector('span').textContent = an ? (b.dataset.zurueck || 'Ganze Torte') : (b.dataset.label || 'Anschnitt');
      });
    });
  }
  K.fotoWechsel = fotoWechsel;

  /* ---------- Keksdose ----------
     Wird im Sortiment und in der Anfrage verwendet. opts.modus 'seite' zeigt den eigenen Knopf. */
  K.keksdose = function (box, opts) {
    var D = opts.daten, schritt = opts.schritt || 100;
    var st = opts.zustand || { g: {}, verpackung: '', notiz: '' };
    function gesamt() { var s = 0; Object.keys(st.g).forEach(function (k) { s += st.g[k] || 0; }); return s; }
    function fuell() { return Math.min(1, gesamt() / 1000); }
    function dose() {
      var f = fuell(), h = Math.round(70 * f);
      return '<svg class="kd-svg" viewBox="0 0 120 110" aria-hidden="true"><defs><clipPath id="kdClip"><path d="M14 32h92v58c0 7-20.6 12-46 12S14 97 14 90z"/></clipPath>' +
        '<pattern id="kdMuster" width="14" height="12" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="4.2" fill="#C99A5B"/><circle cx="11.5" cy="9" r="3.4" fill="#8A5A34"/><circle cx="3" cy="11" r="2.4" fill="#E5C68F"/></pattern></defs>' +
        '<g clip-path="url(#kdClip)"><rect x="14" y="' + (102 - h) + '" width="92" height="' + (h + 4) + '" fill="url(#kdMuster)" class="kd-fill"/></g>' +
        '<path d="M14 32h92v58c0 7-20.6 12-46 12S14 97 14 90z" fill="none" stroke="#5C1A23" stroke-width="2.4"/>' +
        '<ellipse cx="60" cy="32" rx="46" ry="10" fill="#FFFDF6" stroke="#5C1A23" stroke-width="2.4"/>' +
        '<path d="M14 46c0 6 20.6 10 46 10s46-4 46-10" fill="none" stroke="#C2955A" stroke-width="1.6"/>' +
        '<path d="M60 10l2.6 5.4 6 .9-4.3 4.2 1 5.9L60 23.6l-5.3 2.8 1-5.9-4.3-4.2 6-.9z" fill="#C2955A" transform="translate(0 -4)"/></svg>';
    }
    function karten() {
      var h = '<div class="kd-grid">';
      D.kekse.forEach(function (k) {
        var g = st.g[k.name] || 0;
        h += '<div class="kd-keks' + (g ? ' on' : '') + '"><div class="kd-bild"><img src="' + esc(k.foto) + '" alt="' + esc(k.fotoAlt || k.name) + '" loading="lazy" width="720" height="720">' +
          (g ? '<span class="kd-badge">' + g + ' g</span>' : '') + '</div>' +
          '<div class="kd-t">' + esc(k.name) + '</div><p class="kd-x">' + esc(k.text) + '</p>' +
          '<div class="kd-step"><button type="button" data-kd="minus" data-k="' + esc(k.name) + '" aria-label="' + esc(k.name) + ': ' + schritt + ' g weniger"' + (g ? '' : ' disabled') + '>−</button>' +
          '<output>' + (g ? g + ' g' : '0 g') + '</output>' +
          '<button type="button" data-kd="plus" data-k="' + esc(k.name) + '" aria-label="' + esc(k.name) + ': ' + schritt + ' g mehr">+</button></div></div>';
      });
      return h + '</div>';
    }
    function panel() {
      var s = gesamt(), gew = Object.keys(st.g).filter(function (k) { return st.g[k]; });
      var h = '<div class="kd-panel-in"><div class="kd-panel-t">' + esc(D.titel || 'Deine Keksdose') + '</div>' + dose() +
        '<div class="kd-summe"><strong>' + s + ' g</strong>' + (s ? ' · ' + gew.length + (gew.length === 1 ? ' Sorte' : ' Sorten') : '') + '</div>';
      if (!s) h += '<p class="kd-leer">Noch leer. Tipp bei einer Sorte auf Plus.</p>';
      else {
        h += '<ul class="kd-liste">'; gew.forEach(function (k) { h += '<li><span>' + esc(k) + '</span><span>' + st.g[k] + ' g</span></li>'; }); h += '</ul>';
        h += '<div class="kd-verp"><span class="kd-lbl">Verpackt in</span><div class="kd-pills">';
        (D.verpackungen || []).forEach(function (v) { h += '<button type="button" data-kd="verp" data-v="' + esc(v) + '" class="' + (st.verpackung === v ? 'sel' : '') + '" aria-pressed="' + (st.verpackung === v) + '">' + esc(v) + '</button>'; });
        h += '</div></div><p class="kd-hint">' + esc(D.hinweisSorten || '') + '</p>';
        if (opts.modus === 'seite') h += '<button type="button" class="btn btn-primary kd-add" data-kd="add">In die Anfrage legen</button><button type="button" class="kd-reset" data-kd="reset">Dose leeren</button>';
        else h += '<button type="button" class="kd-reset" data-kd="reset">Dose leeren</button>';
      }
      return h + '</div>';
    }
    function mix() {
      var h = '<div class="kd-mix"><div class="kd-mix-t"><span class="kicker">Lieber die bunte Mischung?</span><p>Aus allen zehn Sorten, am beliebtesten.</p></div><div class="kd-mix-grid">';
      (D.packungen || []).forEach(function (p) {
        h += '<div class="kd-pack">' + (p.foto ? '<img src="' + esc(p.foto) + '" alt="" loading="lazy" width="720" height="720">' : '') + '<div class="kd-pack-t">' + esc(p.titel) + '</div><div class="kd-pack-p">';
        p.preise.forEach(function (q) {
          var anzahl = (st.mix || {})[p.kurz + ' ' + q.menge] || 0;
          h += '<button type="button" data-kd="mix" data-n="' + esc(p.kurz + ' ' + q.menge) + '" data-p="' + num(q.preis) + '" class="' + (anzahl ? 'sel' : '') + '"><span>' + esc(q.menge) + '</span><b>' + esc(q.preis) + '</b>' +
            (opts.modus === 'seite' ? '<i aria-hidden="true">+</i>' : (anzahl ? '<i>' + anzahl + ' ×</i>' : '<i aria-hidden="true">+</i>')) + '</button>';
        });
        h += '</div></div>';
      });
      return h + '</div>' + (opts.modus !== 'seite' && st.mix && Object.keys(st.mix).some(function (k) { return st.mix[k]; }) ? '<button type="button" class="kd-reset" data-kd="mixreset">Mischung zurücksetzen</button>' : '') + '</div>';
    }
    function render() {
      var y = window.pageYOffset;
      box.innerHTML = '<div class="kd"><div class="kd-main">' + karten() + '<div class="kd-mbar" hidden></div></div><aside class="kd-panel" aria-live="polite">' + panel() + '</aside></div>' + mix();
      mbar();
      if (opts.onChange) opts.onChange(st);
      window.scrollTo(0, y);
    }
    function mbar() {
      var m = box.querySelector('.kd-mbar'); if (!m) return; var s = gesamt();
      m.hidden = !s;
      m.innerHTML = '<span><b>' + s + ' g</b> in deiner Dose</span>' + (opts.modus === 'seite' ? '<button type="button" data-kd="add">In die Anfrage</button>' : '<button type="button" data-kd="zurdose">Ansehen</button>');
    }
    function nurPanel() {
      var p = box.querySelector('.kd-panel'); if (p) p.innerHTML = panel(); mbar();
      if (opts.onChange) opts.onChange(st);
    }
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-kd]'); if (!b) return;
      var a = b.dataset.kd, k = b.dataset.k;
      if (a === 'plus') { st.g[k] = (st.g[k] || 0) + schritt; if (!st.verpackung && D.verpackungen) st.verpackung = D.verpackungen[0]; }
      if (a === 'minus') { st.g[k] = Math.max(0, (st.g[k] || 0) - schritt); if (!st.g[k]) delete st.g[k]; }
      if (a === 'verp') { st.verpackung = b.dataset.v; return nurPanel(); }
      if (a === 'zurdose') { var pn = box.querySelector('.kd-panel'); if (pn) pn.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      if (a === 'reset') { st.g = {}; st.verpackung = ''; }
      if (a === 'mixreset') { st.mix = {}; }
      if (a === 'mix') {
        if (opts.modus === 'seite') { K.add(K.artikel(b.dataset.n + ', bunte Mischung', +b.dataset.p, 1, { gruppe: 'kekse', vorlauf: 4 })); toast(b.dataset.n + ', bunte Mischung, liegt in deiner Anfrage.'); return; }
        st.mix = st.mix || {}; st.mix[b.dataset.n] = (st.mix[b.dataset.n] || 0) + 1; st.mixPreis = st.mixPreis || {}; st.mixPreis[b.dataset.n] = +b.dataset.p;
      }
      if (a === 'add') {
        K.add(K.keksItem(st)); toast('Deine Keksdose liegt in der Anfrage.');
        st.g = {}; st.verpackung = '';
      }
      if (a === 'plus' || a === 'minus') {
        /* nur die betroffene Karte und das Panel neu zeichnen, damit nichts springt */
        var card = b.closest('.kd-keks'), g = st.g[k] || 0;
        card.classList.toggle('on', !!g);
        card.querySelector('output').textContent = g + ' g';
        card.querySelector('[data-kd="minus"]').disabled = !g;
        var bd = card.querySelector('.kd-badge'); if (g) { if (!bd) { bd = document.createElement('span'); bd.className = 'kd-badge'; card.querySelector('.kd-bild').appendChild(bd); } bd.textContent = g + ' g'; } else if (bd) bd.remove();
        return nurPanel();
      }
      render();
    });
    render();
    return { zustand: function () { return st; }, neu: function (z) { st = z; render(); } };
  };
  /* Aus dem Keksdosen-Zustand einen Eintrag machen */
  K.keksItem = function (st) {
    var z = [], s = 0;
    Object.keys(st.g).forEach(function (k) { if (st.g[k]) { z.push([k, st.g[k] + ' g']); s += st.g[k]; } });
    if (st.verpackung) z.push(['Verpackung', st.verpackung]);
    if (st.notiz) z.push(['Wunsch', st.notiz]);
    return { art: 'keksdose', titel: 'Keksdose nach Wunsch, ' + s + ' g', zeilen: z, preis: null, ab: false, vorlauf: 4, gruppe: 'kekse', data: JSON.parse(JSON.stringify(st)) };
  };

  /* ---------- Fenster (z. B. Bruchschokolade) ---------- */
  function fensterAuf(dlg) {
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    document.documentElement.classList.add('dlg-offen');
    fotoWechsel(dlg);
  }
  function fensterZu(dlg) { if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open'); document.documentElement.classList.remove('dlg-offen'); }
  document.addEventListener('click', function (e) {
    var auf = e.target.closest('[data-fenster]');
    if (auf) { var d = document.getElementById(auf.dataset.fenster); if (d) { e.preventDefault(); fensterAuf(d); } return; }
    var zu = e.target.closest('[data-fenster-zu]');
    if (zu) { fensterZu(zu.closest('dialog')); return; }
    if (e.target.tagName === 'DIALOG') fensterZu(e.target); /* Klick neben das Fenster */
    var add = e.target.closest('[data-korb-add]');
    if (add) {
      e.preventDefault();
      var d2 = JSON.parse(add.dataset.korbAdd), menge = 1;
      if (d2.mengeVon) { var o = document.getElementById(d2.mengeVon); menge = o ? +o.value || 1 : 1; }
      var sorte = '';
      if (d2.sorteVon) { var se = document.getElementById(d2.sorteVon); sorte = se ? se.value : ''; }
      K.add(K.artikel(d2.name, d2.preis, menge, { sorte: sorte, gruppe: d2.gruppe || 'klein', vorlauf: d2.vorlauf || 4 }));
      toast(menge + ' × ' + d2.name + (sorte ? ' (' + sorte + ')' : '') + ' liegt in deiner Anfrage.');
      add.classList.add('ok'); setTimeout(function () { add.classList.remove('ok'); }, 1400);
    }
    var st = e.target.closest('[data-stepper]');
    if (st) {
      var out = document.getElementById(st.dataset.stepper), v = +out.value || 1;
      v = Math.max(1, Math.min(20, v + (st.dataset.d === '+' ? 1 : -1))); out.value = v;
    }
  });

  /* ---------- Start ---------- */
  function init() {
    zaehler(); fotoWechsel();
    /* Nach dem Absenden (Danke-Seite) ist die Anfrage erledigt: Korb leeren */
    var gesendet = false; try { gesendet = sessionStorage.getItem('sf-gesendet') === '1'; } catch (e) { }
    if (location.pathname === '/danke/' && gesendet) { K.leeren(); try { sessionStorage.removeItem('sf-gesendet'); } catch (e) { } }
    var kd = document.getElementById('keksdoseBox');
    if (kd && window.SF_KEKSE) K.keksdose(kd, { daten: window.SF_KEKSE, modus: 'seite', schritt: window.SF_KEKSE.schritt || 100 });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.addEventListener('storage', function (e) { if (e.key === KEY) { lesen(); zaehler(); } });
})();
