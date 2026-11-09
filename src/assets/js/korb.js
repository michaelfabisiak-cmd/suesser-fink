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

  /* ---------- Kekse bestellen ----------
     Ablauf nach Anjutas Wunsch (07.11.2026): 1 Verpackung, 2 Größe, 3 Inhalt.
     Inhalt ist die bunte Mischung (Standard) oder eigene Sorten ohne Grammangabe,
     Anjuta teilt sie gleichmäßig auf die Packung auf. Preis = Packungspreis.
     Wird im Sortiment (modus 'seite', eigener Knopf) und in der Anfrage verwendet. */
  K.keksNorm = function (z) {
    z = z || {};
    return { verp: z.verp || '', groesse: z.groesse || '', preis: +z.preis || 0, inhalt: z.inhalt || 'mischung', sorten: Array.isArray(z.sorten) ? z.sorten : [], anzahl: Math.max(1, +z.anzahl || 1) };
  };
  K.keksFertig = function (z) { return !!(z && z.verp && z.groesse && (z.inhalt !== 'auswahl' || (z.sorten && z.sorten.length))); };
  K.keksBegonnen = function (z) { return !!(z && (z.verp || z.groesse || (z.sorten && z.sorten.length))); };
  K.keksdose = function (box, opts) {
    var D = opts.daten, st = K.keksNorm(opts.zustand), alle = (D.kekse || []).length;
    function pack() { return (D.packungen || []).filter(function (p) { return p.kurz === st.verp; })[0] || null; }
    function abPreis(p) { var m = null; p.preise.forEach(function (q) { var n = num(q.preis); if (m === null || n < m) m = n; }); return m; }
    function nr(n, fertig) { return '<span class="kd2-nr' + (fertig ? ' ok' : '') + '" aria-hidden="true">' + (fertig ? '✓' : n) + '</span>'; }
    function schritt1() {
      var h = '<div class="kd2-step">' + nr(1, !!st.verp) + '<div class="kd2-body"><h3 class="kd2-h">Wie soll ich deine Kekse verpacken?</h3><div class="kd2-verp">';
      (D.packungen || []).forEach(function (p) {
        var sel = st.verp === p.kurz;
        h += '<button type="button" data-kd="verp" data-v="' + esc(p.kurz) + '" class="kd2-vk' + (sel ? ' sel' : '') + '" aria-pressed="' + sel + '">' +
          (p.foto ? '<img src="' + esc(p.foto) + '" alt="" loading="lazy" width="720" height="720">' : '') +
          '<span class="kd2-vt">' + esc(p.kurz) + '</span><span class="kd2-vx">' + esc(p.text || '') + '</span><span class="kd2-vp">ab ' + eur(abPreis(p)) + '</span></button>';
      });
      return h + '</div></div></div>';
    }
    function schritt2() {
      var p = pack();
      var h = '<div class="kd2-step' + (p ? '' : ' aus') + '">' + nr(2, !!st.groesse) + '<div class="kd2-body"><h3 class="kd2-h">Wie viel darf es sein?</h3>';
      if (!p) return h + '<p class="kd2-wait">Wähl zuerst die Verpackung.</p></div></div>';
      h += '<div class="kd2-gr">';
      p.preise.forEach(function (q) {
        var sel = st.groesse === q.menge;
        h += '<button type="button" data-kd="gr" data-m="' + esc(q.menge) + '" data-p="' + num(q.preis) + '" class="' + (sel ? 'sel' : '') + '" aria-pressed="' + sel + '"><span>' + esc(q.menge) + '</span><b>' + esc(q.preis) + '</b></button>';
      });
      return h + '</div></div></div>';
    }
    function schritt3() {
      var bereit = !!st.groesse;
      var h = '<div class="kd2-step' + (bereit ? '' : ' aus') + '">' + nr(3, K.keksFertig(st)) + '<div class="kd2-body"><h3 class="kd2-h">Was kommt hinein?</h3>';
      if (!bereit) return h + '<p class="kd2-wait">Wähl zuerst die Größe.</p></div></div>';
      var mix = st.inhalt !== 'auswahl';
      h += '<div class="kd2-inh">' +
        '<button type="button" data-kd="inh" data-v="mischung" class="kd2-ik' + (mix ? ' sel' : '') + '" aria-pressed="' + mix + '"><span class="kd2-tag">Am beliebtesten</span><span class="kd2-it">Bunte Mischung</span><span class="kd2-ix">Alle ' + (['','eine','zwei','drei','vier','fünf','sechs','sieben','acht','neun','zehn','elf','zwölf'][alle] || alle) + ' Sorten, schön gemischt.</span></button>' +
        '<button type="button" data-kd="inh" data-v="auswahl" class="kd2-ik' + (!mix ? ' sel' : '') + '" aria-pressed="' + !mix + '"><span class="kd2-it">Meine Lieblingssorten</span><span class="kd2-ix">Du wählst die Sorten, ich teile sie gleichmäßig auf.</span></button></div>';
      if (!mix) {
        h += '<div class="kd2-sorten" role="group" aria-label="Sorten wählen">';
        D.kekse.forEach(function (k) {
          var on = st.sorten.indexOf(k.name) > -1;
          h += '<button type="button" data-kd="sorte" data-k="' + esc(k.name) + '" class="kd2-s' + (on ? ' on' : '') + '" aria-pressed="' + on + '">' +
            '<img src="' + esc(k.foto) + '" alt="" loading="lazy" width="720" height="720"><span>' + esc(k.name) + '</span><i aria-hidden="true">' + (on ? '✓' : '+') + '</i></button>';
        });
        h += '</div><p class="kd2-hint">' + (st.sorten.length ? st.sorten.length + (st.sorten.length === 1 ? ' Sorte' : ' Sorten') + ' gewählt. Ich teile sie gleichmäßig auf deine ' + esc(st.groesse) + ' auf.' : 'Tipp die Sorten an, die hinein sollen.') + '</p>';
      }
      return h + '</div></div>';
    }
    function summe() {
      if (!K.keksFertig(st)) return '';
      var t = st.verp + ' ' + st.groesse + ' · ' + (st.inhalt === 'auswahl' ? st.sorten.length + (st.sorten.length === 1 ? ' Sorte' : ' Sorten') : 'bunte Mischung');
      var h = '<div class="kd2-sum"><div class="kd2-sum-t"><span class="kd2-lbl">Deine Kekse</span><b>' + esc(t) + '</b></div>' +
        '<div class="kd2-anz"><button type="button" data-kd="minus" aria-label="Eine Packung weniger"' + (st.anzahl > 1 ? '' : ' disabled') + '>−</button><output>' + st.anzahl + ' ×</output><button type="button" data-kd="plus" aria-label="Eine Packung mehr">+</button></div>' +
        '<div class="kd2-preis">' + eur(st.preis * st.anzahl) + '</div>';
      if (opts.modus === 'seite') h += '<button type="button" class="btn btn-primary kd2-add" data-kd="add">Zur Anfrage hinzufügen</button>';
      return h + '</div>';
    }
    function render(still) {
      var y = window.pageYOffset;
      box.innerHTML = '<div class="kd2">' + schritt1() + schritt2() + schritt3() + summe() + '</div>';
      if (opts.onChange && !still) opts.onChange(st);
      window.scrollTo(0, y);
    }
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-kd]'); if (!b) return;
      var a = b.dataset.kd;
      if (a === 'verp') { if (st.verp !== b.dataset.v) { st.verp = b.dataset.v; st.groesse = ''; st.preis = 0; } }
      if (a === 'gr') { st.groesse = b.dataset.m; st.preis = +b.dataset.p; }
      if (a === 'inh') st.inhalt = b.dataset.v;
      if (a === 'sorte') { var i = st.sorten.indexOf(b.dataset.k); if (i > -1) st.sorten.splice(i, 1); else st.sorten.push(b.dataset.k); }
      if (a === 'plus') st.anzahl++;
      if (a === 'minus') st.anzahl = Math.max(1, st.anzahl - 1);
      if (a === 'add') { K.add(K.keksItem(st)); toast('Deine Kekse liegen in der Anfrage.'); st = K.keksNorm(); }
      render();
    });
    render(true);
    return { zustand: function () { return st; }, neu: function (z) { st = K.keksNorm(z); render(); } };
  };
  /* Aus der Keks-Auswahl einen Eintrag machen */
  K.keksItem = function (z) {
    var st = K.keksNorm(z), zeilen = [];
    zeilen.push(['Verpackung', st.verp]);
    zeilen.push(['Größe', st.groesse]);
    zeilen.push(['Inhalt', st.inhalt === 'auswahl' ? st.sorten.join(', ') + ' (gleichmäßig aufgeteilt)' : 'Bunte Mischung aus allen Sorten']);
    var titel = (st.anzahl > 1 ? st.anzahl + ' × ' : '') + 'Kekse ' + (st.verp === 'Keksdose' ? 'in der Keksdose' : 'im ' + st.verp) + ' ' + st.groesse + ', ' + (st.inhalt === 'auswahl' ? 'eigene Auswahl' : 'bunte Mischung');
    return { art: 'keksdose', titel: titel, zeilen: zeilen, preis: st.preis * st.anzahl, ab: false, vorlauf: 4, gruppe: 'kekse', data: JSON.parse(JSON.stringify(st)) };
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
    if (kd && window.SF_KEKSE) K.keksdose(kd, { daten: window.SF_KEKSE, modus: 'seite' });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.addEventListener('storage', function (e) { if (e.key === KEY) { lesen(); zaehler(); } });
})();
